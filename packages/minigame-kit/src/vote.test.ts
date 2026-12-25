import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOT_PROFILES } from './bots.ts';
import type { HighlightRule } from './highlights.ts';
import { drawWeighted, stickIndex, VoteBot, voteMs, VoteRules, type Picks } from './vote.ts';

const STEP = 1 / 60;
const SCRIPT = {
  rounds: 3,
  leadS: 0.5,
  phases: [
    { name: 'erst', s: 2, ask: true },
    { name: 'dann', s: 2, ask: true },
    { name: 'zeigen', s: 1 },
  ],
} as const;
type Phase = 'erst' | 'dann' | 'zeigen';
type Option = 'a' | 'b' | 'c';

class Probe extends VoteRules<Phase, Option, never> {
  protected readonly highlightRules: readonly HighlightRule[] = [];
  readonly decided: [Phase, (Option | null)[]][] = [];

  menu() {
    return (['a', 'b', 'c'] as const).map((id) => ({ id, icon: id, label: id }));
  }

  protected prompt(): string {
    return 'Was?';
  }

  protected enter(): never[] {
    return [];
  }

  protected decide(phase: Phase, picks: ReadonlyMap<Slot, Option | null>): void {
    this.decided.push([phase, [...picks.values()]]);
    if (phase === 'dann') this.pay(1, this.factor);
  }
}

class LastAim extends Probe {
  protected override readonly aimCounts = true;
}

class ProbeBot extends VoteBot<Probe> {
  protected hunch(): string {
    return 'b';
  }

  /** Lohnt sich nur, wo die anderen nicht sind. */
  protected gain(_game: Probe, slot: Slot, picks: Picks): number {
    const alone = [...picks].every(([other, pick]) => other === slot || pick !== picks.get(slot));
    return picks.get(slot) === 'c' && alone ? 1 : 0;
  }
}

const make = (Logic = Probe) => new Logic([1, 2], createMinigameRng(1), voteMs(SCRIPT), SCRIPT);
const run = (logic: Probe, seconds: number) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) logic.step(STEP);
};

describe('Runden mit geheimer Wahl', () => {
  it('der Stick zeigt links, oben, rechts, unten', () => {
    expect([stickIndex(-1, 0), stickIndex(0, 1), stickIndex(1, 0), stickIndex(0, -1)]).toEqual([
      0, 1, 2, 3,
    ]);
    expect(stickIndex(0.2, 0.2)).toBeNull();
  });

  it('dauert ohne Eingaben genau so lange wie das Drehbuch', () => {
    const logic = make();
    let steps = 0;
    while (!logic.finished && steps < 10_000) {
      logic.step(STEP);
      steps++;
    }
    expect(logic.phase).toBe('ende');
    expect(Math.abs((steps * 1000) / 60 - voteMs(SCRIPT))).toBeLessThan(50);
    expect(logic.decided).toHaveLength(6);
  });

  it('deckt früher auf, sobald alle gewählt haben, und trennt die Abschnitte', () => {
    const logic = make();
    run(logic, 0.6);
    expect(logic.choose(1, 'b')).toEqual({ type: 'chosen', slot: 1 });
    expect(logic.choose(1, 'a')).toBeNull();
    logic.aim(2, 1, 0);
    expect(logic.press(2, 'b')).toBeNull();
    expect(logic.press(2, 'a')).toEqual({ type: 'chosen', slot: 2 });
    expect(logic.phase).toBe('erst');
    run(logic, 0.5);
    expect(logic.phase).toBe('dann');
    expect(logic.decided).toEqual([['erst', ['b', 'c']]]);
    expect(logic.hasChosen(1)).toBe(false);
  });

  it('zeigt Ziel und Wahl nur am eigenen Handy, nach dem Schluss gesperrt', () => {
    const logic = make();
    expect(logic.secretOf(1)).toBeNull();
    run(logic, 0.6);
    logic.choose(1, 'b');
    logic.aim(2, -1, 0);
    expect(logic.secretOf(1)).toMatchObject({ pick: 'b', aim: null, locked: false });
    expect(logic.secretOf(2)).toMatchObject({ pick: null, aim: 'a', locked: false });
    expect(logic.secretOf(3)).toBeNull();
    // Was gewählt wurde, steht nirgends offen an der Logik.
    expect(JSON.stringify(logic)).not.toContain('"b"');
    run(logic, 4.1);
    expect(logic.phase).toBe('zeigen');
    expect(logic.secretOf(1)?.locked).toBe(true);
    expect(logic.choose(1, 'a')).toBeNull();
  });

  it('mit aimCounts zählt ohne A, wohin der Stick zuletzt zeigte', () => {
    const logic = make(LastAim);
    run(logic, 0.6);
    logic.aim(1, -1, 0);
    expect(logic.hasChosen(1)).toBe(true);
    run(logic, 2);
    expect(logic.decided[0]).toEqual(['erst', ['a', null]]);
  });

  it('im Endspurt zählt es doppelt', () => {
    const logic = make();
    run(logic, 5);
    expect(logic.board.get(1)).toBe(1);
    run(logic, 5);
    expect(logic.board.get(1)).toBe(3);
  });

  it('Gewichte entscheiden, was gezogen wird', () => {
    const rng = createMinigameRng(2);
    for (let n = 0; n < 20; n++) {
      expect(drawWeighted(['x', 'y'], (item) => (item === 'y' ? 2 : 0), rng)).toBe('y');
    }
    expect(['x', 'y']).toContain(drawWeighted(['x', 'y'], () => 0, rng));
  });

  it('wer nachdenkt, weicht dem Bauchgefühl der anderen aus', () => {
    const clever = { ...BOT_PROFILES.profi, judgement: 1, lapse: 0 };
    const naive = { ...BOT_PROFILES.neuling, judgement: 0, lapse: 0 };
    for (const [profile, expected] of [
      [clever, 'c'],
      [naive, 'b'],
    ] as const) {
      const logic = make();
      const bot = new ProbeBot(1, profile, createMinigameRng(4));
      while (logic.decided.length === 0) {
        const action = bot.act(logic);
        if (action?.stick) logic.aim(1, action.stick.x, action.stick.y);
        for (const button of action?.press ?? []) logic.press(1, button);
        logic.step(STEP);
      }
      expect(logic.decided[0]?.[1][0]).toBe(expected);
    }
  });
});
