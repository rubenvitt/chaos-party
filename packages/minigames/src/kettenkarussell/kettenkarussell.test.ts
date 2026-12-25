import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RIDE_RULES, RideLogic, type RideEvent, type Seat } from './logic.ts';

const R = RIDE_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: RideLogic; seat: Seat } {
  const logic = new RideLogic(slots, createMinigameRng(seed), 45_000);
  const seat = logic.seats[0];
  if (!seat) throw new Error('kein Sitz');
  return { logic, seat };
}

/** Lässt das Karussell `seconds` laufen und hält alle Sitze auf `reach`. */
function run(logic: RideLogic, seconds: number, reach: number): RideEvent[] {
  const events: RideEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    for (const seat of logic.seats) Object.assign(seat, { reach, reachSpeed: 0 });
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Kettenkarussell', () => {
  it('ein Griff im richtigen Moment bringt den Ring, danach hängt ein neuer', () => {
    const { logic, seat } = make();
    run(logic, 3, 3.9);
    const [ring] = logic.rings;
    if (!ring) throw new Error('kein Ring');
    ring.reach = seat.reach;
    for (let n = 0; n < 60 * 8 && Math.abs(logic.timeTo(seat, ring)) > 0.02; n++) {
      run(logic, STEP, 3.9);
    }
    const golden = ring.golden;
    expect(logic.press(1)).toMatchObject({ type: 'ring', slot: 1, golden });
    expect(logic.board.get(1)).toBe(golden ? 3 : 1);
    expect(logic.hangs(ring)).toBe(false);
    expect(run(logic, R.ring.backS + 0.1, 3.9)).toContainEqual({ type: 'back', ring });
  });

  it('ein Griff ins Leere sperrt kurz', () => {
    const { logic } = make();
    run(logic, 3, 2.5);
    for (const ring of logic.rings) ring.reach = R.reach.max;
    expect(logic.press(1)).toEqual({ type: 'miss', slot: 1 });
    expect(logic.press(1)).toBeNull();
    run(logic, R.missS + 0.05, 2.5);
    expect(logic.press(1)).toEqual({ type: 'miss', slot: 1 });
  });

  it('mit dem Stick schwingt man hinaus und wieder hinein', () => {
    const { logic, seat } = make();
    const sway = (y: number): number => {
      logic.steer(1, 0, y);
      for (let n = 0; n < 120; n++) logic.step(STEP);
      return seat.reach;
    };
    expect(sway(1)).toBeGreaterThan(R.reach.max - 0.4);
    expect(sway(-1)).toBeLessThan(R.reach.min + 0.4);
  });

  it('holt man jemanden auf gleicher Höhe ein, verheddern sich beide', () => {
    const { logic } = make([1, 2, 3, 4]);
    for (const seat of logic.seats) seat.reach = 4;
    const [blue, orange] = logic.seats;
    if (!blue || !orange) throw new Error('zu wenige Sitze');
    blue.lead = R.lead.max;
    orange.lead = R.lead.max - Math.PI / 2 + 0.1;
    expect(logic.step(STEP)).toContainEqual({ type: 'tangle', a: 1, b: 2 });
    expect(logic.press(1)).toBeNull();
    expect(logic.tangled(orange)).toBe(true);
  });
});
