import type { ControllerBoardInfo, ControllerDuelInfo } from '@chaos-party/protocol';
import { describe, expect, it } from 'vitest';
import { offeredActions, describePlay } from '../minigame/view.ts';
import type { SlotContext } from '../state/reducer.ts';
import { describeSlotScreen } from '../state/screen.ts';
import { DUEL_CARD_HEIGHT, layoutZoneControls, BADGE_STRIP } from '../zones/geometry.ts';
import { zoneControlsInput } from '../zones/zoneInput.ts';
import { activateDuel, describeDuel, duelAlertId } from './duel.ts';

const DUEL: ControllerDuelInfo = {
  role: 'target',
  opponent: { slot: 2, name: 'Mia' },
  presses: 11,
  opponentPresses: 14,
  stake: 6,
  amount: 4,
  startsInMs: 0,
  remainingMs: 4000,
  playMs: 4000,
};

function context(duel: Partial<ControllerDuelInfo> = {}, extra: Partial<SlotContext> = {}) {
  const info = { ...DUEL, ...duel };
  const board: ControllerBoardInfo = {
    gamePhase: 'reaction-window',
    round: 2,
    rounds: 5,
    coins: 12,
    trophies: 1,
    items: ['shield'],
    activeSlot: 2,
    paused: false,
    character: 'robot',
    minigameWins: 0,
    duel: info,
  };
  const value: SlotContext = {
    phase: 'board',
    layout: info.result === undefined ? 'joystick-buttons' : 'board',
    actions: info.result === undefined ? ['button-a', 'button-b'] : [],
    board,
    duelTimer: activateDuel(info, undefined, 1000),
    ...extra,
  };
  return value;
}

const view = (duel: Partial<ControllerDuelInfo> = {}) => {
  const result = describeDuel(context(duel));
  if (!result) throw new Error('Duell fehlt');
  return result;
};

describe('Münzklau-Duell am Controller (CHAOS-262)', () => {
  it('führt durch Ansage, Drücken und Ergebnis aus eigener Sicht', () => {
    expect(view({ startsInMs: 1500, remainingMs: 5500 })).toMatchObject({
      stage: 'intro',
      title: 'Mia will klauen!',
      timer: { deadlineAt: 2500, totalMs: 1500 },
    });
    expect(view()).toMatchObject({
      stage: 'mash',
      title: 'Halt fest!',
      lead: 'In Gefahr: 4 von 6 Münzen',
      share: 0.44,
      timer: { deadlineAt: 5000, totalMs: 4000 },
    });
    expect(view({ role: 'attacker' })).toMatchObject({ lead: 'Beute: 4 von 6 Münzen' });
    expect(view({ presses: 0, opponentPresses: 0 }).share).toBe(0.5);
  });

  it('wertet das Ergebnis je Rolle', () => {
    expect(view({ result: 'mash' })).toMatchObject({
      title: '4 Münzen weg!',
      lead: '2 Münzen hast du gerettet.',
      outcome: 'bad',
      timer: null,
    });
    expect(view({ result: 'mash', amount: 1 })).toMatchObject({
      title: '5 Münzen gerettet!',
      lead: 'Mia bekommt nur 1.',
      outcome: 'good',
    });
    expect(view({ result: 'mash', amount: 0 }).title).toBe('Alles gerettet!');
    expect(view({ role: 'attacker', result: 'mash' }).title).toBe('4 Münzen geklaut!');
    expect(view({ role: 'attacker', result: 'mash', amount: 0 }).outcome).toBe('bad');
    expect(view({ role: 'attacker', result: 'shield', amount: 0 }).title).toBe('Schild!');
    expect(view({ result: 'shield', amount: 0 }).title).toBe('Abgewehrt!');
  });

  it('hat einen eigenen Bildschirm; die Pause geht vor', () => {
    expect(describeSlotScreen(context())).toBe('duel');
    expect(describeSlotScreen(context({ result: 'mash' }))).toBe('duel');
    const paused = context();
    expect(
      describeSlotScreen({
        ...paused,
        ...(paused.board && { board: { ...paused.board, paused: true } }),
      }),
    ).toBe('pause');
  });

  it('beschriftet A und B und lässt in der iPad-Zone Platz für die Karte', () => {
    expect(describePlay(context()).buttons).toEqual([
      { button: 'a', label: 'Festhalten!' },
      { button: 'b', label: 'Schild!' },
    ]);
    expect(describePlay(context({ role: 'attacker' })).buttons[0]?.label).toBe('Klauen!');
    expect(offeredActions(context())).toEqual(['button-a', 'button-b']);
    // Kleinste Zonen: iPad quer mit vier Plätzen und iPad hoch mit zwei.
    for (const size of [
      { width: 597, height: 417 },
      { width: 834, height: 597 },
      { width: 417, height: 597 },
    ]) {
      const controls = layoutZoneControls(size, zoneControlsInput(context(), undefined, 1));
      expect(controls.map((c) => c.kind).sort()).toEqual(['button-a', 'button-b']);
      for (const control of controls) {
        expect(control.hit.y).toBeGreaterThanOrEqual(BADGE_STRIP + DUEL_CARD_HEIGHT);
        expect(control.rect.y + control.rect.height).toBeLessThanOrEqual(size.height);
      }
    }
  });

  it('warnt nur das Opfer und nur, solange das Duell läuft', () => {
    expect(duelAlertId(context())).toBeLessThan(0);
    expect(duelAlertId(context({ role: 'attacker' }))).toBeNull();
    expect(duelAlertId(context({ result: 'mash' }))).toBeNull();
  });
});
