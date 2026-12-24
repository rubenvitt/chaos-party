import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KANU_RULES as R, KanuLogic, type Blade, type Canoe, type KanuEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KanuLogic([1, 2], createMinigameRng(7), 45_000);
  const [one, two] = logic.canoes;
  if (!one || !two) throw new Error('Kanu fehlt');
  return { logic, one, two };
}

/** Paddelt `seconds` lang alle `gap` Sekunden; `blade` wählt die Seite. */
function row(logic: KanuLogic, canoe: Canoe, seconds: number, gap: number, blade?: Blade) {
  const events: KanuEvent[] = [];
  const end = logic.clock.time + seconds;
  let next = logic.clock.time;
  while (logic.clock.time < end && !logic.finished) {
    if (logic.clock.time >= next) {
      next += gap;
      const event = logic.paddle(canoe.slot, blade ?? (canoe.blade === 'a' ? 'b' : 'a'));
      if (event) events.push(event);
    }
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Kanu-Paddel', () => {
  it('gleichmäßiger Wechsel bringt Fluss und mehr Fahrt als Hämmern', () => {
    const calm = game();
    row(calm.logic, calm.one, 4, 0.35);
    const hasty = game();
    row(hasty.logic, hasty.one, 4, 0.08);
    expect(calm.one.flow).toBeGreaterThan(0.8);
    expect(hasty.one.flow).toBe(0);
    expect(calm.one.distance).toBeGreaterThan(hasty.one.distance * 2);
  });

  it('dieselbe Seite dreht das Kanu ans Schilf', () => {
    const { logic, one } = game();
    const events = row(logic, one, 6, 0.4, 'a');
    expect(events).toContainEqual({ type: 'bank', canoe: one });
    expect(one.flow).toBeLessThan(0.5);
  });

  it('ein Strudel dreht, und jedes Kanu nimmt ihm Kraft', () => {
    const { logic, one, two } = game();
    const [pool] = logic.whirlpools;
    if (!pool) throw new Error('Strudel fehlt');
    Object.assign(one, { distance: pool.at - 0.5, speed: 1 });
    logic.step(STEP);
    for (let i = 0; i < 20; i++) logic.step(STEP);
    expect(Math.sign(one.heading)).toBe(pool.spin);
    Object.assign(one, { distance: pool.at + R.whirl.radius - 0.001, speed: 2, heading: 0 });
    logic.step(STEP);
    expect(pool.power).toBeCloseTo(R.whirl.calm);
    expect(two.heading).toBe(0);
  });

  it('wer zuerst im Ziel ist, beendet das Rennen allein auf Platz eins', () => {
    const { logic, one, two } = game();
    Object.assign(one, { distance: R.course - 0.01, speed: 3 });
    Object.assign(two, { distance: R.course - 0.02, speed: 3 });
    expect(logic.step(STEP)).toContainEqual({ type: 'finish', canoe: one });
    expect(logic.finished).toBe(true);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([R.course, R.course - 1]);
  });
});
