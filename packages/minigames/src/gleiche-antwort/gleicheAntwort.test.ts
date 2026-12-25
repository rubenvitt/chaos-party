import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import {
  ANSWERS,
  ANTWORT_MS,
  ANTWORT_RULES,
  ANTWORT_SCRIPT,
  AntwortLogic,
  type AnswerId,
  type AnswerPicks,
} from './logic.ts';
import { QUESTIONS } from './questions.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new AntwortLogic(slots, createMinigameRng(seed), ANTWORT_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: AntwortLogic, phase: AntwortLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}

describe('Gleiche Antwort', () => {
  it('die größte Gruppe bekommt so viele Punkte, wie sie groß ist', () => {
    const logic = make();
    until(logic, 'antworten');
    for (const slot of [1, 2, 3] as const) logic.choose(slot, 'eins');
    logic.choose(4, 'zwei');
    until(logic, 'zeigen');
    expect(logic.together).toEqual([1, 2, 3]);
    for (const slot of [1, 2, 3] as const) {
      const liked = logic.favouriteOf(slot) === 'eins' ? ANTWORT_RULES.favourite : 0;
      expect(logic.board.get(slot)).toBe(3 + liked);
    }
    expect(logic.board.get(4)).toBe(0);
  });

  it('zwei gleich große Gruppen bekommen beide etwas, lauter Einzelne nichts', () => {
    const logic = make();
    const picks = (...ids: AnswerId[]): AnswerPicks => {
      return new Map(ids.map((id, n) => [(n + 1) as Slot, id]));
    };
    expect(logic.crowd(picks('eins', 'eins', 'vier', 'vier'))).toEqual([1, 2, 3, 4]);
    expect(logic.crowd(picks('eins', 'zwei', 'drei', 'vier'))).toEqual([]);
    expect(logic.crowd(new Map())).toEqual([]);
  });

  it('jeder hat einen anderen Liebling und sieht nur seinen', () => {
    const logic = make();
    until(logic, 'antworten');
    expect(new Set(logic.slots.map((slot) => logic.favouriteOf(slot))).size).toBe(4);
    for (const slot of logic.slots) {
      const starred = logic.secretOf(slot)?.options.filter(({ icon }) => icon.includes('⭐'));
      expect(starred?.map(({ id }) => id)).toEqual([logic.favouriteOf(slot)]);
    }
  });

  it('jede Frage passt aufs Handy', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(ANTWORT_SCRIPT.rounds);
    const logic = make();
    until(logic, 'antworten');
    for (const question of QUESTIONS) {
      logic.question = question;
      const own = logic.secretOf(1);
      expect(own && checkSecret(own), question.text).toEqual({ ok: true });
      expect(new Set(question.answers.map(({ label }) => label)).size).toBe(ANSWERS.length);
    }
  });
});
