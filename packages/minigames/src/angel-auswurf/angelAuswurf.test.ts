import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ANGEL_RULES as R, AngelLogic, castDepth, type AngelEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new AngelLogic([1, 2], createMinigameRng(8), 60_000);
  const me = logic.angler(1);
  const [fish] = logic.fish;
  if (!me || !fish) throw new Error('Aufbau fehlt');
  // Freies Wasser: Alle Schatten stehen weit weg.
  for (const each of logic.fish) Object.assign(each, { x: 7.5, z: 40 });
  return { logic, me, fish };
}
function wait(logic: AngelLogic, seconds: number, each?: () => void): AngelEvent[] {
  const events: AngelEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    each?.();
    events.push(...logic.step(STEP));
  }
  return events;
}
/** Bringt Platz 1 mit einem Fisch dieser Art in den Drill. */
function hook(kind: number) {
  const setup = game();
  const { fish, logic, me } = setup;
  logic.press(1);
  wait(logic, 0.4);
  logic.release(1);
  Object.assign(fish, { kind, x: me.x, z: me.bobZ, dir: 1 });
  wait(logic, R.castS + 0.1, () => {
    if (me.phase === 'wurf') fish.x = me.x;
  });
  expect(me.phase).toBe('drill');
  return setup;
}

describe('Angel-Auswurf', () => {
  it('länger halten wirft weiter, wer zu lange hält, verliert wieder Kraft', () => {
    const { logic, me } = game();
    logic.press(1);
    wait(logic, R.chargeS / 2);
    const half = me.power;
    wait(logic, R.chargeS / 2);
    expect(me.power).toBeGreaterThan(half + 0.4);
    wait(logic, R.chargeS / 2);
    expect(me.power).toBeCloseTo(half, 1);
    logic.release(1);
    expect(me.bobZ).toBeCloseTo(castDepth(me.power));
  });

  it('mit Gegenhalten bringt Kurbeln deutlich mehr als ohne', () => {
    const gain = (stick: number) => {
      const { logic, me } = hook(0);
      logic.setStick(1, stick);
      me.dir = 1;
      wait(logic, 0.3);
      const before = me.progress;
      logic.press(1);
      return me.progress - before;
    };
    expect(gain(-1)).toBeCloseTo(R.tapGain);
    expect(gain(1)).toBeCloseTo(R.tapGain * R.slack);
  });

  it('hastiges Tippen bringt anteilig weniger', () => {
    const { logic, me } = hook(0);
    logic.setStick(1, -me.dir);
    logic.press(1);
    const before = me.progress;
    wait(logic, 0.05);
    logic.press(1);
    expect(me.progress - before).toBeLessThan(R.tapGain * 0.4);
  });

  it('gelandete Fische zählen nach Gewicht, große ziehen einen ins Wasser', () => {
    const { logic: won, me: winner } = hook(1);
    winner.progress = 1.2;
    expect(wait(won, 0.05).map(({ type }) => type)).toContain('catch');
    expect(won.board.get(1)).toBe(R.kinds[1].kg);
    const { logic, me } = hook(2);
    expect(wait(logic, 4).map(({ type }) => type)).toContain('splash');
    expect(me.phase === 'nass' || me.phase === 'bereit').toBe(true);
    expect(logic.board.get(1)).toBe(0);
  });

  it('mit 20 Kilo ist Schluss', () => {
    const { logic } = game();
    logic.board.add(2, R.goalKg);
    expect(logic.finished).toBe(true);
  });
});
