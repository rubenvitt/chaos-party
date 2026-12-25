import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DogLogic, PIPE_RULES, type Dog, type DogEvent } from './logic.ts';

const R = PIPE_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1]): { logic: DogLogic; dog: Dog } {
  const logic = new DogLogic(slots, createMinigameRng(3), 45_000);
  const dog = logic.dogs[0];
  if (!dog) throw new Error('kein Hund');
  return { logic, dog };
}

/** Läuft bis zum nächsten Ereignis der Art. */
function until(logic: DogLogic, type: DogEvent['type']): DogEvent {
  for (let n = 0; n < 60 * 10; n++) {
    const event = logic.step(STEP).find((one) => one.type === type);
    if (event) return event;
  }
  throw new Error(`kein ${type}`);
}

describe('Skateboard-Hund', () => {
  it('Druck an der Kante gibt mehr Luft, auch kurz danach noch', () => {
    const plain = make();
    until(plain.logic, 'jump');
    const air = plain.dog.until - plain.dog.since;
    const early = make();
    while (early.logic.clock.time < early.dog.until - 0.02) early.logic.step(STEP);
    early.logic.press(1);
    expect(until(early.logic, 'jump')).toMatchObject({ grade: 'perfect' });
    expect(early.dog.until - early.dog.since).toBeCloseTo(air + R.air.perfect, 5);
    const late = make();
    until(late.logic, 'jump');
    late.logic.step(STEP);
    expect(late.logic.press(1)).toMatchObject({ type: 'jump', grade: 'perfect' });
    expect(late.dog.until - late.dog.since).toBeCloseTo(air + R.air.perfect, 5);
    // Zweimal drücken zählt nicht doppelt.
    expect(late.logic.press(1)).toBeNull();
  });

  it('eine ganze Drehung zählt, mehrere in einem Flug zählen mehr', () => {
    const points = [1, 2].map((turns) => {
      const { logic, dog } = make();
      until(logic, 'jump');
      dog.turned = turns * Math.PI * 2;
      const event = until(logic, 'land');
      return event.type === 'land' ? event.points : 0;
    });
    expect(points).toEqual([9, 21]);
  });

  it('schief gelandet heißt Bauchlandung und der Schwung ist weg', () => {
    const { logic, dog } = make();
    dog.flow = 3;
    until(logic, 'jump');
    dog.turned = Math.PI;
    until(logic, 'crash');
    expect(dog.flow).toBe(0);
    expect(logic.board.get(1)).toBe(0);
  });

  it('wer nichts tut, bekommt nichts', () => {
    const { logic } = make();
    while (!logic.finished) logic.step(STEP);
    expect(logic.board.get(1)).toBe(0);
  });
});
