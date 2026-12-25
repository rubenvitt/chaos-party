import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SOCKE_MS, SOCKE_RULES, SockeLogic, beats } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new SockeLogic(slots, createMinigameRng(seed), SOCKE_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: SockeLogic, phase: SockeLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: SockeLogic) => logic.board.entries().map(({ score }) => score);

describe('Schere, Stein, Socke', () => {
  it('kennt die alten Regeln, und die Socke gewinnt nur allein', () => {
    expect(beats('stein', 'schere', 0)).toBe(true);
    expect(beats('schere', 'stein', 0)).toBe(false);
    expect(beats('socke', 'stein', 1)).toBe(true);
    expect(beats('socke', 'stein', 2)).toBe(false);
    expect(beats('papier', 'socke', 2)).toBe(true);
    expect(beats('papier', null, 0)).toBe(true);
  });

  it('wirft Geschlagene raus und krönt den Letzten', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'werfen');
    logic.star = 'papier';
    logic.choose(1, 'stein');
    logic.choose(2, 'schere');
    logic.choose(3, 'schere');
    until(logic, 'zeigen');
    expect(logic.standing).toEqual([1]);
    expect(scores(logic)).toEqual([2 * SOCKE_RULES.hit + SOCKE_RULES.crown, 0, 0]);
    until(logic, 'werfen');
    expect(logic.standing).toEqual([1, 2, 3]);
  });

  it('nach einem Unentschieden stehen alle noch', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'werfen');
    logic.choose(1, 'stein');
    logic.choose(2, 'schere');
    logic.choose(3, 'papier');
    until(logic, 'zeigen');
    expect(logic.standing).toEqual([1, 2, 3]);
    expect(scores(logic)).toEqual([0, 0, 0]);
  });

  it('die geworfene Socke fehlt so lange, wie sie auf der Leine hängt', () => {
    const logic = make([1, 2]);
    until(logic, 'werfen');
    expect(logic.menu(1).map(({ id }) => id)).toContain('socke');
    logic.choose(1, 'socke');
    for (let n = 0; n < SOCKE_RULES.washRounds; n++) {
      until(logic, 'zeigen');
      until(logic, 'werfen');
      expect(logic.menu(1).map(({ id }) => id)).not.toContain('socke');
    }
    until(logic, 'zeigen');
    until(logic, 'werfen');
    expect(logic.menu(1).map(({ id }) => id)).toContain('socke');
  });

  it('wer raus ist, darf bis zum nächsten Durchgang nicht mitwerfen', () => {
    const logic = make();
    until(logic, 'werfen');
    logic.choose(1, 'stein');
    logic.choose(2, 'stein');
    logic.choose(3, 'stein');
    until(logic, 'zeigen');
    until(logic, 'werfen');
    expect(logic.standing).toEqual([1, 2, 3]);
    expect(logic.choose(4, 'stein')).toBeNull();
    expect(logic.secretOf(4)?.locked).toBe(true);
    const own = logic.secretOf(1);
    expect(own && checkSecret(own)).toEqual({ ok: true });
  });
});
