import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DENS, type Den, FUCHS_MS, FUCHS_RULES, FuchsLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new FuchsLogic(slots, createMinigameRng(seed), FUCHS_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: FuchsLogic, phase: FuchsLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: FuchsLogic) => logic.board.entries().map(({ score }) => score);

/** Versteckt und tippt alle wie angegeben und gräbt. */
function play(logic: FuchsLogic, hides: readonly Den[], tips: readonly (Den | null)[]): void {
  until(logic, 'verstecken');
  for (const [n, den] of hides.entries()) logic.choose((n + 1) as Slot, den);
  until(logic, 'petzen');
  logic.track = 'unten';
  for (const [n, den] of tips.entries()) if (den) logic.choose((n + 1) as Slot, den);
  until(logic, 'zeigen');
}

describe('Fuchs und Baue', () => {
  it('gräbt, wohin die meisten zeigen; der Petzer kassiert, der Erwischte geht leer aus', () => {
    const logic = make([1, 2, 3]);
    play(logic, ['links', 'oben', 'rechts'], ['oben', 'links', 'oben']);
    expect(logic.shown?.dug).toBe('oben');
    expect(logic.caught).toEqual([2]);
    const { tip } = FUCHS_RULES;
    expect(scores(logic)).toEqual([logic.worth('links') + tip, 0, logic.worth('rechts') + tip]);
  });

  it('die frische Spur zählt wie eine Stimme', () => {
    const logic = make([1, 2]);
    play(logic, ['unten', 'links'], [null, 'unten']);
    expect(logic.shown?.dug).toBe('unten');
    expect(logic.caught).toEqual([1]);
  });

  it('niemand petzt sich mit dem eigenen Versteck Punkte zusammen', () => {
    const logic = make([1, 2]);
    play(logic, ['links', 'oben'], ['links', 'links']);
    expect(logic.caught).toEqual([1]);
    expect(scores(logic)[0]).toBe(0);
  });

  it('verrät Verstecke vorher nur dem eigenen Handy', () => {
    const logic = make([1, 2]);
    until(logic, 'verstecken');
    expect(DENS.map((den) => logic.worth(den)).sort()).toEqual([...FUCHS_RULES.carrots]);
    logic.choose(1, 'rechts');
    logic.choose(2, 'oben');
    until(logic, 'petzen');
    expect(logic.shown).toBeNull();
    expect(logic.secretOf(1)?.prompt).toContain('rechts');
    expect(logic.secretOf(2)?.prompt).not.toContain('rechts');
    const own = logic.secretOf(1);
    expect(own && checkSecret(own)).toEqual({ ok: true });
  });
});
