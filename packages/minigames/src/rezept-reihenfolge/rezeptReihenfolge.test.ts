import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { REZEPT_RULES as R, RezeptLogic, type RezeptEvent } from './logic.ts';

const STEP = 1 / 60;

function wait(logic: RezeptLogic, seconds: number): RezeptEvent[] {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Offene Küche mit bekanntem Rezept. */
function kitchen(slots: readonly Slot[] = [1, 2, 3, 4]) {
  const logic = new RezeptLogic(slots, createMinigameRng(2), 60_000);
  while (!logic.cooking) logic.step(STEP);
  logic.recipe = [0, 1, 2];
  return logic;
}

/** Dreht den Teller so, dass die Zutat vor diesem Platz liegt, und wirft sie. */
function toss(logic: RezeptLogic, slot: Slot, kind: number) {
  const cook = logic.cook(slot);
  if (!cook) throw new Error('fehlt');
  logic.turn += cook.angle - logic.angleOf(kind);
  const thrown = logic.throwIn(slot);
  return [...(thrown ? [thrown] : []), ...wait(logic, R.flightS + 0.02)];
}

const types = (events: readonly RezeptEvent[]) => events.map(({ type }) => type);

describe('Rezept-Reihenfolge', () => {
  it('solange das Rezept offen steht, bleibt der Topf zu', () => {
    const logic = new RezeptLogic([1], createMinigameRng(2), 60_000);
    wait(logic, 0.6);
    expect(logic.showing).toBe(true);
    expect(toss(logic, 1, 0)).toEqual([]);
  });

  it('nur die nächste Zutat des Rezepts bringt einen Punkt', () => {
    const logic = kitchen();
    expect(types(toss(logic, 1, 0))).toEqual(['throw', 'right']);
    expect(types(toss(logic, 3, 1))).toEqual(['throw', 'right']);
    expect([logic.board.get(1), logic.board.get(3), logic.done]).toEqual([1, 1, 2]);
  });

  it('die falsche kostet einen Punkt und bekleckert die Nachbarn, nicht das Gegenüber', () => {
    const logic = kitchen();
    logic.board.add(1, 3);
    const events = toss(logic, 1, 5);
    const wet = events.flatMap((event) => (event.type === 'splash' ? [event.cook.slot] : []));
    expect(wet.sort()).toEqual([2, 4]);
    expect(logic.board.get(1)).toBe(2);
    expect(logic.done).toBe(0);
    expect(toss(logic, 2, 0)).toEqual([]);
    expect(types(toss(logic, 3, 0))).toContain('right');
  });

  it('eine geworfene Zutat fehlt eine Weile auf dem Teller', () => {
    const logic = kitchen();
    toss(logic, 1, 0);
    expect(toss(logic, 3, 0)).toEqual([]);
    wait(logic, R.refillS);
    expect(types(toss(logic, 3, 0))).toContain('throw');
  });

  it('kommt lange nichts Richtiges, geht der nächste Deckel auf', () => {
    const logic = kitchen();
    expect(logic.hinted).toBe(false);
    wait(logic, R.hintS + 0.1);
    expect(logic.hinted).toBe(true);
    toss(logic, 1, 0);
    expect(logic.hinted).toBe(false);
  });

  it('ein fertiges Rezept macht einem längeren Platz, andersherum gedreht', () => {
    const logic = kitchen();
    const spin = logic.spin;
    for (const kind of [0, 1, 2]) toss(logic, kind === 1 ? 3 : 1, kind);
    expect(logic.cooked).toBe(1);
    expect(Math.sign(logic.spin)).toBe(-Math.sign(spin));
    wait(logic, R.serveS + 0.1);
    expect(logic.recipe).toHaveLength(R.lengths[1]);
    expect(logic.showing).toBe(true);
  });

  it('wer zuerst genug Zutaten hat, gewinnt', () => {
    const logic = kitchen([1, 2]);
    logic.board.set(2, R.goal - 1);
    toss(logic, 2, 0);
    expect(logic.winner).toBe(2);
    expect(logic.finished).toBe(true);
  });
});
