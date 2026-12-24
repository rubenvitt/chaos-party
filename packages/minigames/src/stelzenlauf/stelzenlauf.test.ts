import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { layCourse, STELZEN_RULES as R, StelzenLogic, type StelzenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new StelzenLogic([1, 2], createMinigameRng(7), 50_000);
  const me = logic.stilter(1);
  if (!me) throw new Error('Läufer fehlt');
  return { logic, me };
}
function run(logic: StelzenLogic, seconds: number): StelzenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}
const lengthOf = (event: StelzenEvent | null) => (event?.type === 'step' ? event.length : 0);

describe('Stelzenlauf', () => {
  it('die linke Stelze stößt nach rechts und umgekehrt', () => {
    const { logic, me } = game();
    logic.tread(1, -1);
    expect(me.rate).toBeGreaterThan(0);
    run(logic, 0.4);
    expect(me.lean).toBeGreaterThan(0);
    logic.tread(1, 1);
    expect(me.rate).toBeLessThan(0);
  });

  it('ruhige gerade Schritte sind lang, hastige, schiefe und doppelte kurz', () => {
    const stride = (change: object) => {
      const { logic, me } = game();
      Object.assign(me, { leg: 1, stepAt: -9, ...change });
      return lengthOf(logic.tread(1, -1));
    };
    const best = stride({});
    expect(best).toBeCloseTo(R.stride);
    expect(stride({ stepAt: -0.25 })).toBeLessThan(best * 0.4);
    expect(stride({ lean: 0.7 })).toBeLessThan(best * 0.6);
    expect(stride({ leg: -1 })).toBeLessThan(best * 0.5);
  });

  it('Matsch halbiert die Schritte, schiefe Stege ziehen zur Seite', () => {
    const { logic, me } = game();
    const at = (ground: string) => logic.course.find((part) => part.ground === ground)?.from ?? -1;
    me.distance = at('matsch') + 0.1;
    expect(lengthOf(logic.tread(1, -1))).toBeCloseTo(R.stride * R.mud);
    for (const [ground, side] of [
      ['links', -1],
      ['rechts', 1],
    ] as const) {
      Object.assign(me, { distance: at(ground) + 0.1, lean: 0, rate: 0, leg: 1 });
      run(logic, 0.3);
      expect(Math.sign(me.lean)).toBe(side);
    }
  });

  it('umgekippt liegt man eine Weile und steht dann wieder gerade', () => {
    const { logic, me } = game();
    Object.assign(me, { leg: 1, lean: 0.98, rate: 2 });
    expect(run(logic, 0.1)).toContainEqual({ type: 'fall', slot: 1 });
    expect(logic.tread(1, -1)).toBeNull();
    expect(run(logic, R.fallS)).toContainEqual({ type: 'up', slot: 1 });
    expect(me.lean).toBe(0);
  });

  it('jede Strecke hat festen Boden am Start und am Ziel', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const course = layCourse(createMinigameRng(seed));
      expect(course[0]?.from).toBeGreaterThanOrEqual(5);
      expect(course.at(-1)?.to).toBeLessThanOrEqual(R.course - 2);
    }
  });
});
