/**
 * Vorlade-Hinweis `BoardView.nextMinigame` über die echte Session (CHAOS-225): der Host kennt das
 * nächste Minispiel vor der Anleitung, die Controller erfahren nichts davon.
 */
import { describe, expect, it } from 'vitest';
import { Harness } from './testHarness.ts';

function lobby(): Harness {
  const h = new Harness({ game: { seed: 5, rounds: 4 } });
  h.host();
  h.join(1);
  h.join(2);
  h.ready(1);
  h.ready(2);
  return h;
}

describe('Nächstes Minispiel vorab an den Host (CHAOS-225)', () => {
  it('Hinweis kommt vor der Anleitung und stimmt; Controller sehen ihn nie', () => {
    const h = lobby();
    h.start();
    h.runToEnd(undefined, () => {
      const hint = h.boards.at(-1)?.view.nextMinigame;
      if (hint === undefined) return;
      const contexts = JSON.stringify([...h.contexts.values()]);
      expect(contexts).not.toContain('nextMinigame');
      expect(contexts).not.toContain(hint);
    });

    const intros = h.boards.flatMap((board, index) => {
      const started = board.events.find((event) => event.type === 'minigame-started');
      return started ? [{ id: started.minigame, before: h.boards[index - 1]?.view, board }] : [];
    });
    expect(intros).toHaveLength(4);
    for (const { id, before, board } of intros) {
      expect(before?.gamePhase).toBe('turn-end');
      expect(before?.minigame).toBeNull();
      expect(before?.nextMinigame).toBe(id);
      // Ab der Anleitung ist `minigame` maßgeblich, der Hinweis entfällt.
      expect(board.view.nextMinigame).toBeUndefined();
    }
  });

  it('Übungsrunde startet ohne Hinweis', () => {
    const h = lobby();
    h.startPractice('sockenregen');
    expect(h.boards.at(-1)?.view.minigame?.id).toBe('sockenregen');
    expect(h.boards.every((board) => board.view.nextMinigame === undefined)).toBe(true);
  });
});
