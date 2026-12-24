import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ANIMALS, choiceOf, FEHLT_RULES as R, FehltLogic } from './logic.ts';

const STEP = 1 / 60;

function until(logic: FehltLogic, done: () => boolean): void {
  while (!done() && !logic.finished) logic.step(STEP);
}
const wait = (logic: FehltLogic, seconds: number) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) logic.step(STEP);
};
/** Kennung des fehlenden oder eines falschen Tiers. */
const pick = (logic: FehltLogic, right: boolean) =>
  ANIMALS[logic.options.find((animal) => (animal === logic.missing) === right) ?? 0]?.id;
const choose = (logic: FehltLogic, slot: Slot, right: boolean) =>
  logic.choose(slot, pick(logic, right));

describe('Wer fehlt?', () => {
  it('genau ein Tier fehlt, eines der vier war nie dabei', () => {
    const logic = new FehltLogic([1, 2], createMinigameRng(3), 55_000);
    for (const size of R.groups) {
      until(logic, () => logic.asking);
      expect(logic.before).toHaveLength(size);
      expect([...logic.after, logic.missing].sort()).toEqual([...logic.before].sort());
      expect(new Set(logic.options).size).toBe(4);
      expect(logic.options.filter((animal) => !logic.before.includes(animal))).toHaveLength(1);
      expect(logic.options.filter((animal) => logic.after.includes(animal))).toHaveLength(2);
      until(logic, () => logic.rounds.phase === 'zeigen' || logic.rounds.phase === 'ende');
    }
  });

  it('Stickrichtung wählt, in Ruhe nichts', () => {
    expect([choiceOf(0, 1), choiceOf(1, 0), choiceOf(0, -1), choiceOf(-1, 0)]).toEqual([
      0, 1, 2, 3,
    ]);
    expect(choiceOf(0.1, 0.1)).toBeNull();
  });

  it('früher bringt mehr, falsche Antworten beschenken die Kenner', () => {
    const logic = new FehltLogic([1, 2, 3], createMinigameRng(5), 55_000);
    until(logic, () => logic.asking);
    expect(choose(logic, 1, true)?.type).toBe('chosen');
    expect(choose(logic, 1, false)).toBeNull();
    wait(logic, R.dropS + 0.1);
    choose(logic, 2, true);
    choose(logic, 3, false);
    expect(logic.board.get(1)).toBe(0);
    until(logic, () => logic.rounds.phase === 'loesen');
    expect([1, 2, 3].map((slot) => logic.board.get(slot as Slot))).toEqual([R.most + 1, R.most, 0]);
  });

  it('die Wahl geht nur an den eigenen Controller', () => {
    const logic = new FehltLogic([1, 2], createMinigameRng(5), 55_000);
    until(logic, () => logic.asking);
    choose(logic, 1, true);
    expect(logic.secretOf(1)?.pick).toBe(pick(logic, true));
    expect(logic.secretOf(2)?.pick).toBeNull();
    expect(logic.guesses[0]?.shown).toBeNull();
    expect(logic.secretOf(3)).toBeNull();
  });
});
