import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { COURSE, HUTS, SPUREN_RULES as R, SpurenLogic, treadOf } from './logic.ts';

const STEP = 1 / 60;
const start = () => new SpurenLogic([1, 2], createMinigameRng(4), 55_000);

function wait(logic: SpurenLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Hüpft auf den richtigen (oder einen falschen) Tritt und wartet die Landung ab. */
function hop(logic: SpurenLogic, slot: Slot, right = true) {
  const me = logic.hiker(slot);
  const path = me?.path[me.distance] ?? 0;
  const tread = right ? path : path === 0 ? 1 : 0;
  const events = logic.setStick(slot, tread * 0.8, tread === 0 ? 1 : 0.6);
  logic.setStick(slot, 0, 0);
  return [...events, ...wait(logic, R.hopS + 0.02)];
}

describe('Spuren im Schnee', () => {
  it('Stick zeigt links, geradeaus oder rechts', () => {
    expect([treadOf(-1, 0.2), treadOf(0, 1), treadOf(0.8, 0.6)]).toEqual([-1, 0, 1]);
    expect([treadOf(0, 0.2), treadOf(0, -1)]).toEqual([null, null]);
  });

  it('richtig bringt eine Reihe, falsch steckt fest und merkt das Loch', () => {
    const logic = start();
    expect(hop(logic, 1)[0]).toEqual({ type: 'hop', slot: 1 });
    expect(hop(logic, 1, false)[0]).toEqual({ type: 'stuck', slot: 1 });
    const me = logic.hiker(1);
    expect(me?.distance).toBe(1);
    expect(me?.holes.size).toBe(1);
    expect(hop(logic, 1)).toEqual([]);
    wait(logic, R.stuckS);
    hop(logic, 1);
    expect(me?.distance).toBe(2);
    expect(me?.holes.size).toBe(0);
  });

  it('ein gehaltener Stick hüpft nur einmal', () => {
    const logic = start();
    const me = logic.hiker(1);
    if (!me) throw new Error('fehlt');
    Object.assign(me, { path: Array.from({ length: COURSE }, () => 0) });
    logic.setStick(1, 0, 1);
    wait(logic, 1);
    expect(logic.setStick(1, 0, 1)).toEqual([]);
    expect(me.distance).toBe(1);
  });

  it('die Spuren schneien Reihe für Reihe zu, hinter der nächsten Hütte sieht man nichts', () => {
    const logic = start();
    const me = logic.hiker(1);
    if (!me) throw new Error('fehlt');
    expect([0, 3, 4].map((row) => logic.cover(me, row))).toEqual([0, 0, 1]);
    wait(logic, R.coverS + 0.1);
    expect(logic.cover(me, 0)).toBe(1);
    expect(logic.cover(me, 3)).toBeLessThan(1);
    wait(logic, 1);
    expect(logic.cover(me, 3)).toBe(1);
  });

  it('ein fehlerfreies Stück schickt den anderen eine Böe, ein fehlerhaftes nicht', () => {
    const logic = start();
    const other = logic.hiker(2);
    const before = other?.coverAt ?? 0;
    const events = Array.from({ length: HUTS[1] ?? 0 }, () => hop(logic, 1)).flat();
    expect(events).toContainEqual({ type: 'gust', slot: 2 });
    expect(other?.coverAt).toBeCloseTo(before - R.gustS);
    hop(logic, 1, false);
    wait(logic, R.stuckS);
    const more = Array.from({ length: R.parts[1] }, () => hop(logic, 1)).flat();
    expect(more).toContainEqual({ type: 'hut', slot: 1 });
    expect(more).not.toContainEqual({ type: 'gust', slot: 2 });
  });

  it('ein Schlitten zieht den Letzten an der Hütte heran, aber nicht vorbei', () => {
    const logic = start();
    const [me, lead] = [logic.hiker(1), logic.hiker(2)];
    if (!me || !lead) throw new Error('fehlt');
    const hut = HUTS[1] ?? 0;
    lead.distance = hut + 2;
    const events = Array.from({ length: hut }, () => hop(logic, 1)).flat();
    expect(events).toContainEqual({ type: 'sled', slot: 1 });
    expect(me.distance).toBe(lead.distance);
  });

  it('wer die letzte Reihe schafft, gewinnt', () => {
    const logic = start();
    for (let n = 0; n < COURSE; n++) hop(logic, 1);
    expect(logic.winner).toBe(1);
    expect(logic.finished).toBe(true);
    expect(logic.board.get(1)).toBe(COURSE);
  });
});
