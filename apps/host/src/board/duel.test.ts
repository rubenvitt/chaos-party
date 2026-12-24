import { createMessage, type BoardEvent, type BoardView } from '@chaos-party/protocol';
import { describe, expect, it } from 'vitest';
import { boardEventSound } from '../fx/boardSounds.ts';
import { cameraShot } from './camera.ts';
import { DEMO_VIEW } from './demo.ts';
import { createBoardDirector } from './director.ts';
import { duelShare, duelText, hudDuel } from './duel.ts';
import { getBoard } from '@chaos-party/game-core';

/** Orange (2) klaut Blau (1); Drücker Dieb/Opfer. */
function duelView(
  attacker: number,
  target: number,
  extra: Partial<NonNullable<BoardView['duel']>> = {},
): BoardView {
  return {
    ...DEMO_VIEW,
    gamePhase: 'reaction-window',
    activeSlot: 2,
    prompt: null,
    duel: {
      attacker: 2,
      target: 1,
      presses: { attacker, target },
      stake: 6,
      amount: 4,
      startsInMs: 0,
      remainingMs: 4000,
      playMs: 4000,
      ...extra,
    },
  };
}

const RESOLVED: Extract<BoardEvent, { type: 'duel-resolved' }> = {
  type: 'duel-resolved',
  attacker: 2,
  target: 1,
  stake: 6,
  presses: { attacker: 20, target: 14 },
  by: 'mash',
  amount: 4,
};

describe('Münzklau-Duell am Host (CHAOS-262)', () => {
  it('zählt Ansage und Drückphase ab dem Empfang selbst herunter', () => {
    const duel = duelView(0, 0, { startsInMs: 1500, remainingMs: 5500 }).duel;
    expect(hudDuel(duel, 0, null)).toMatchObject({ stage: 'intro', seconds: 2 });
    expect(hudDuel(duel, 1600, null)).toMatchObject({ stage: 'mash', seconds: 4 });
    expect(hudDuel(duel, 9000, null)).toMatchObject({ stage: 'mash', seconds: 0 });
    expect(hudDuel(undefined, 0, null)).toBeNull();
  });

  it('zeigt die Karte im HUD und das Ergebnis schon mit dem Ereignis, bis der Stand folgt', () => {
    const director = createBoardDirector();
    director.receive(createMessage('board', { view: duelView(3, 5), events: [], eventSeq: 0 }));
    director.advance(10);
    expect(director.getHud().duel).toMatchObject({
      stage: 'mash',
      presses: { attacker: 3, target: 5 },
    });
    director.receive(
      createMessage('board', {
        view: duelView(20, 14, { remainingMs: 0, result: 'mash' }),
        events: [RESOLVED, { type: 'coins-stolen', from: 1, to: 2, amount: 4 }],
        eventSeq: 0,
      }),
    );
    director.advance(50);
    expect(director.getHud().animating).toBe(true);
    expect(director.getHud().duel).toMatchObject({ stage: 'result', amount: 4, seconds: null });
    director.advance(1500);
    expect(director.getHud().duel).toMatchObject({ stage: 'result', by: 'mash' });
    director.receive(createMessage('board', { view: DEMO_VIEW, events: [], eventSeq: 2 }));
    director.advance(10);
    expect(director.getHud().duel).toBeNull();
  });

  it('meldet eine erfolgreiche Abwehr als Abwehr, nicht als leere Tasche', () => {
    const director = createBoardDirector();
    director.receive(createMessage('board', { view: duelView(3, 5), events: [], eventSeq: 0 }));
    director.receive(
      createMessage('board', {
        view: duelView(2, 20, { remainingMs: 0, result: 'mash', amount: 0 }),
        events: [
          { ...RESOLVED, amount: 0 },
          { type: 'coins-stolen', from: 1, to: 2, amount: 0 },
        ],
        eventSeq: 0,
      }),
    );
    director.advance(50);
    expect(director.getHud().messages.map((m) => m.text)).toContain('Blau wehrt Orange ab!');
    expect(director.getFrame().popups.map((p) => p.text)).toContain('Nichts!');
  });

  it('nennt je Stand die passenden Texte und den Anteil des Diebs', () => {
    const at = (view: BoardView) => {
      const duel = hudDuel(view.duel, 0, null);
      if (!duel) throw new Error('Duell fehlt');
      return duel;
    };
    const text = (view: BoardView) => duelText(at(view), view);
    expect(text(duelView(0, 0, { startsInMs: 900 })).lead).toContain('Orange gegen Blau');
    expect(text(duelView(3, 1)).lead).toBe('In Gefahr: 4 von 6 Münzen');
    expect(text(duelView(3, 1, { result: 'mash' }))).toEqual({
      title: 'Orange klaut 4 Münzen!',
      lead: 'Blau rettet 2 Münzen.',
    });
    expect(text(duelView(0, 1, { result: 'shield', amount: 0 })).title).toBe('Schild!');
    expect(text(duelView(0, 1, { result: 'mash', amount: 0 })).title).toBe('Abgewehrt!');
    expect(duelShare(at(duelView(0, 0)))).toBe(0.5);
    expect(duelShare(at(duelView(3, 1)))).toBe(0.75);
  });

  it('hält Dieb und Opfer im Bild und kündigt das Duell mit einem Klang an', () => {
    const board = getBoard('wackelwald');
    if (!board) throw new Error('Brett fehlt');
    const pawns = [
      { slot: 1, x: 0, z: 0 },
      { slot: 2, x: 6, z: 2 },
    ];
    const shot = cameraShot({
      board,
      view: duelView(1, 1),
      cues: [],
      pawns,
    });
    expect(shot.kind).toBe('fit');
    expect(
      boardEventSound({
        type: 'duel-opened',
        attacker: 2,
        target: 1,
        stake: 6,
        introMs: 2000,
        playMs: 4000,
      }),
    ).not.toBeNull();
  });
});
