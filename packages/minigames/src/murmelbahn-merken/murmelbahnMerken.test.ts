import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { cell, columns, MURMEL_RULES as R, MurmelLogic, type Side } from './logic.ts';

const STEP = 1 / 60;

function until(logic: MurmelLogic, done: () => boolean) {
  const events = [];
  for (let i = 0; i < 4000 && !done(); i++) events.push(...logic.step(STEP));
  return events;
}

/** Brett ohne Sterne und Löcher, Murmeln an den gewünschten Spalten. */
function board(...starts: number[]) {
  const logic = new MurmelLogic([1, 2], createMinigameRng(7), 48_000);
  until(logic, () => logic.rounds.phase === 'fragen');
  logic.fixtures.clear();
  for (const [index, marble] of logic.marbles.entries()) {
    const x = starts[index] ?? 5;
    Object.assign(marble, { from: x, x });
  }
  return logic;
}

/** Lenkt beide Murmeln und wartet, bis sie eine Reihe weiter sind. */
function row(logic: MurmelLogic, first: Side, second: Side) {
  logic.steer(1, first);
  logic.steer(2, second);
  const next = logic.row + 1;
  return until(logic, () => logic.row === next);
}

const at = (logic: MurmelLogic) => logic.marbles.map(({ x }) => x);

describe('Murmelbahn-Merken', () => {
  it('jede Reihe hat ihre Spalten, versetzt zur vorigen', () => {
    expect(columns(0)).toEqual([-5, -3, -1, 1, 3, 5]);
    expect(columns(1)).toEqual([-4, -2, 0, 2, 4]);
  });

  it('A und B lenken, an der Wand geht es nur zurück', () => {
    const logic = board(-5, 1);
    row(logic, -1, 1);
    expect(at(logic)).toEqual([-4, 2]);
    row(logic, 1, -1);
    expect(at(logic)).toEqual([-3, 1]);
  });

  it('zwei Murmeln mit demselben Ziel prallen ab', () => {
    const logic = board(-1, 1);
    const events = row(logic, 1, -1);
    expect(at(logic)).toEqual([-2, 2]);
    expect(events.filter(({ type }) => type === 'bump')).toHaveLength(2);
  });

  it('Sterne bringen Punkte, Löcher kosten welche und bleiben danach offen', () => {
    const logic = board(-3, 3);
    logic.fixtures.set(cell(1, -2), 'stern').set(cell(2, -1), 'loch');
    row(logic, 1, 1);
    expect(logic.board.get(1)).toBe(R.points.stern);
    row(logic, 1, 1);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.found).toEqual(new Set([cell(1, -2), cell(2, -1)]));
  });

  it('das eigene Glas zählt voll, im fremden freut sich der andere', () => {
    const logic = board(-5, 3);
    logic.glasses.clear();
    logic.glasses.set(-5, 1).set(5, 1);
    for (let n = 0; n < R.rows; n++) row(logic, n % 2 ? -1 : 1, 1);
    until(logic, () => logic.rounds.phase === 'loesen');
    expect(at(logic)).toEqual([-5, 5]);
    expect(logic.board.get(1)).toBe(R.points.glas + R.points.gast);
    expect(logic.board.get(2)).toBe(0);
  });

  it('jedes Glas ist erreichbar und gehört genau einem', () => {
    for (let seed = 1; seed < 40; seed++) {
      const logic = new MurmelLogic([1, 2, 3, 4], createMinigameRng(seed), 48_000);
      until(logic, () => logic.rounds.phase === 'zeigen');
      expect(new Set(logic.glasses.values()).size).toBe(4);
      for (const { x } of logic.marbles) expect(columns(0)).toContain(x);
    }
  });

  it('spielt fünf Runden innerhalb der Spielzeit', () => {
    const logic = new MurmelLogic([1, 2, 3], createMinigameRng(2), 48_000);
    until(logic, () => logic.finished);
    expect(logic.rounds.phase).toBe('ende');
    expect(logic.rounds.round).toBe(4);
  });
});
