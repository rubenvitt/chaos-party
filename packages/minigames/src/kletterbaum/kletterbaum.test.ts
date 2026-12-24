import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KLETTER_RULES as R, KletterLogic, type KletterEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KletterLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.climber(1);
  const other = logic.climber(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: KletterLogic, seconds: number): KletterEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Kletterbaum', () => {
  it('Klettern kostet Kraft, ohne Kraft rutscht man ab', () => {
    const { logic, me } = game();
    Object.assign(me, { distance: 6, power: 0.1, x: 0 });
    logic.steer(1, 0, 1);
    expect(run(logic, 0.7)).toContainEqual({ type: 'tired', slot: 1 });
    run(logic, 0.2);
    expect(me.distance).toBeLessThan(6);
  });

  it('auf einem Ast kommt die Kraft zurück, ein dünner bricht', () => {
    const { logic, me } = game();
    const thin = logic.branches.find((branch) => branch.thin);
    if (!thin) throw new Error('kein dünner Ast');
    Object.assign(me, { distance: thin.y, x: thin.x, power: 0.2 });
    run(logic, 0.5);
    expect(me.power).toBeCloseTo(0.2 + 0.5 * R.rest, 1);
    expect(run(logic, R.branch.thinS)).toContainEqual({ type: 'snap', branch: thin });
    expect(logic.branchNear(me)).toBeNull();
  });

  it('Nüsse werfen herunter, wer sich festhält, bleibt oben', () => {
    const { logic, me, other } = game();
    for (const climber of [me, other]) Object.assign(climber, { distance: 8, x: 0 });
    logic.falls = [{ id: 9, x: 0, from: 0, at: 0.3 }];
    logic.cling(2, true);
    const events = run(logic, 1);
    expect(events).toContainEqual({ type: 'hit', slot: 1 });
    expect(events).toContainEqual({ type: 'held', slot: 2 });
    expect(me.distance).toBeCloseTo(8 - R.nuts.back);
    expect(other.distance).toBe(8);
  });

  it('wer zu weit zurückfällt, wird mitgezogen, die Meter zählen aber nicht', () => {
    const { logic, me, other } = game();
    other.distance = 40;
    logic.step(STEP);
    expect(me.distance).toBeCloseTo(40 - R.maxGap);
    expect(me.towed).toBeCloseTo(40 - R.maxGap);
  });
});
