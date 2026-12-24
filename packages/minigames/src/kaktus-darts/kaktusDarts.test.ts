import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KAKTUS_RULES as R, KaktusLogic, type KaktusEvent } from './logic.ts';

const STEP = 1 / 60;

function game(slots: readonly Slot[] = [1, 2]) {
  const logic = new KaktusLogic(slots, createMinigameRng(5), 43_000);
  return logic;
}
function wait(logic: KaktusLogic, seconds: number, still = true): KaktusEvent[] {
  const events: KaktusEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    if (still) logic.spin = 0;
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Kaktus-Darts', () => {
  it('der Stachel besetzt das Feld, das gerade vorbeikommt', () => {
    const logic = game();
    const field = logic.fieldAt(logic.darter(1)?.side ?? 0);
    logic.throwSpike(1);
    expect(wait(logic, 0.4)).toContainEqual({ type: 'stick', slot: 1, field });
    expect(logic.owners[field]).toBe(1);
  });

  it('auf ein besetztes Feld geworfen pikst und kostet den Stachel', () => {
    const logic = game();
    const field = logic.fieldAt(logic.darter(1)?.side ?? 0);
    logic.owners[field] = 2;
    logic.throwSpike(1);
    expect(wait(logic, 0.4)).toContainEqual({ type: 'ouch', slot: 1, field });
    expect(logic.darter(1)?.spikes).toBe(R.spikes - 1);
    wait(logic, R.restS);
    expect(logic.throwSpike(1)).toBeNull();
  });

  it('zwei von drei Feldern einer Farbe bringen ihre Punkte, eins nicht', () => {
    const logic = game();
    logic.owners[0] = logic.owners[1] = 1;
    logic.owners[3] = 2;
    const [first = 0] = logic.values;
    wait(logic, R.roundS + R.pauseS + R.zones * R.zoneS);
    expect(logic.board.get(1)).toBe(first);
    expect(logic.board.get(2)).toBe(0);
  });

  it('nach der Wertung ist die Scheibe leer, nach der letzten Runde Schluss', () => {
    const logic = game();
    logic.owners[0] = 1;
    const events = wait(logic, R.roundS + 5);
    expect(events.map(({ type }) => type)).toContain('round');
    expect(logic.owners.every((owner) => owner === null)).toBe(true);
    wait(logic, 40);
    expect(logic.finished).toBe(true);
  });

  it('alle zielen auf eine eigene Stelle, zu zweit, zu dritt und zu viert', () => {
    const casts: readonly (readonly Slot[])[] = [
      [1, 2],
      [1, 2, 3],
      [1, 2, 3, 4],
    ];
    for (const slots of casts) {
      const sides = game(slots).darters.map(({ side }) => side);
      expect(new Set(sides).size).toBe(slots.length);
    }
  });
});
