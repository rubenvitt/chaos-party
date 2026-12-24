import { describe, expect, it } from 'vitest';
import {
  createDiceMotion,
  DICE_LAND_MS,
  DICE_REST_MS,
  DIE_SIZE,
  FACE_NORMALS,
  faceUp,
  pipCenters,
  rotate,
  SHAKE_STALE_MS,
  type DiceMotion,
} from './dice.ts';

const ME = { slot: 1, spaceId: 's07', ai: false };
const FACES = [1, 2, 3, 4, 5, 6];

function run(motion: DiceMotion, ms: number, target: typeof ME | null = ME, each?: () => void) {
  for (let t = 0; t < ms; t += 16) {
    each?.();
    motion.advance(16, target, 1);
  }
}

/** Größter Ausschlag um den Schwebeplatz (Höhe) während `ms`. */
function swing(motion: DiceMotion, ms: number, power: number | null): number {
  let low = Infinity;
  let high = -Infinity;
  run(motion, ms, ME, () => {
    if (power !== null) motion.shake(1, power);
    const y = motion.frame()[0]?.offset.y;
    if (y === undefined) return;
    low = Math.min(low, y);
    high = Math.max(high, y);
  });
  return high - low;
}

describe('Würfel auf dem Brett (CHAOS-263)', () => {
  it('hat 21 Augen, gegenüberliegende Seiten ergeben 7', () => {
    expect(pipCenters()).toHaveLength(21);
    for (const face of FACES) {
      expect(pipCenters().filter((p) => p.face === face)).toHaveLength(face);
      const a = FACE_NORMALS[face];
      const b = FACE_NORMALS[7 - face];
      expect([(a?.x ?? 0) + (b?.x ?? 0), (a?.y ?? 0) + (b?.y ?? 0)]).toEqual([0, 0]);
    }
  });

  it.each(FACES)('Seite %i liegt nach dem Wurf oben und der Würfel auf dem Feld', (face) => {
    const n = FACE_NORMALS[face];
    if (!n) throw new Error('Seite fehlt');
    expect(rotate(faceUp(face), n).y).toBeCloseTo(1);
    const motion = createDiceMotion();
    run(motion, 300);
    motion.roll(1, 's07', [face]);
    run(motion, DICE_LAND_MS + 20, null);
    const die = motion.frame()[0];
    if (!die) throw new Error('kein Würfel');
    expect(rotate(die.rotation, n).y).toBeCloseTo(1);
    expect(die.offset.y).toBeCloseTo(DIE_SIZE / 2);
  });

  it('folgt der Kraft und beruhigt sich, wenn nichts mehr kommt', () => {
    const motion = createDiceMotion();
    const calm = swing(motion, 800, null);
    const weak = swing(motion, 800, 0.3);
    const strong = swing(motion, 800, 1);
    expect(weak).toBeGreaterThan(calm);
    expect(strong).toBeGreaterThan(weak * 1.5);
    run(motion, SHAKE_STALE_MS + 600);
    expect(swing(motion, 800, null)).toBeLessThan(calm + 0.05);
  });

  it('klappert nur beim Schütteln und ignoriert fremde Slots', () => {
    const knocks: number[] = [];
    const motion = createDiceMotion((power) => knocks.push(power));
    run(motion, 1000);
    run(motion, 1000, ME, () => {
      motion.shake(2, 1);
    });
    expect(knocks).toEqual([]);
    run(motion, 1000, ME, () => {
      motion.shake(1, 1);
    });
    expect(knocks.length).toBeGreaterThan(3);
    expect(knocks.length).toBeLessThan(10);
  });

  it('eine KI schüttelt von allein', () => {
    const knocks: number[] = [];
    const motion = createDiceMotion((power) => knocks.push(power));
    run(motion, 1500, { ...ME, ai: true });
    expect(knocks.length).toBeGreaterThan(2);
  });

  it('springt beim Loslassen nicht und bleibt über dem Feld', () => {
    const motion = createDiceMotion();
    run(motion, 1000, ME, () => {
      motion.shake(1, 1);
    });
    let last = motion.frame()[0];
    motion.roll(1, 's07', [5]);
    for (let t = 0; t < DICE_LAND_MS; t += 16) {
      motion.advance(16, null, 1);
      const die = motion.frame()[0];
      if (!die || !last) throw new Error('kein Würfel');
      expect(Math.abs(die.offset.y - last.offset.y)).toBeLessThan(0.45);
      expect(die.offset.y).toBeGreaterThan(DIE_SIZE / 2 - 0.01);
      last = die;
    }
  });

  it('kräftig geworfen fliegt höher', () => {
    const peak = (power: number) => {
      const motion = createDiceMotion();
      run(motion, 600, ME, () => {
        motion.shake(1, power);
      });
      motion.roll(1, 's07', [2]);
      let top = 0;
      run(motion, DICE_LAND_MS, null, () => {
        top = Math.max(top, motion.frame()[0]?.offset.y ?? 0);
      });
      return top;
    };
    expect(peak(1)).toBeGreaterThan(peak(0) + 0.4);
  });

  it('zeigt beim Doppelwürfel zwei Würfel und räumt sie danach weg', () => {
    const motion = createDiceMotion();
    motion.advance(16, ME, 2);
    expect(motion.frame()).toHaveLength(2);
    motion.roll(1, 's07', [6, 1]);
    expect(motion.frame().map((d) => d.id)).toEqual([0, 1]);
    run(motion, DICE_LAND_MS + DICE_REST_MS + 400, null);
    expect(motion.frame()).toEqual([]);
  });
});
