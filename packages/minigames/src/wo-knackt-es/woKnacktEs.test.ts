import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KNACK_RULES as R, KnackLogic } from './logic.ts';

const STEP = 1 / 60;

function until(logic: KnackLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
const make = (seed = 8) => new KnackLogic([1, 2], createMinigameRng(seed), 56_000);

describe('Wo knackt es?', () => {
  it('nahe Farne zucken zuerst, direkt an der Stelle bleibt es still', () => {
    const logic = make();
    until(logic, 'fragen');
    const first = new Map<number, number>();
    for (let t = 0; t < R.repeatS - STEP; t += STEP) {
      for (const [n, fern] of logic.ferns.entries()) {
        if (logic.twitch(fern) > 0 && !first.has(n)) first.set(n, t);
      }
      logic.step(STEP);
    }
    expect(first.size).toBeGreaterThan(20);
    for (const [n, at] of first) {
      const fern = logic.ferns[n];
      const gap = Math.hypot((fern?.x ?? 0) - logic.origin.x, (fern?.z ?? 0) - logic.origin.z);
      expect(gap).toBeGreaterThan(R.quiet);
      expect(Math.abs(at - gap / R.wave)).toBeLessThan(0.06);
    }
  });

  it('das Echo kommt erst ab der dritten Runde, später und schwächer', () => {
    const logic = make();
    for (let round = 0; round < R.rounds; round++) {
      until(logic, 'fragen');
      expect(logic.echo !== null).toBe(round >= R.echoFrom);
      if (!logic.echo) continue;
      for (const fern of logic.ferns) fern.hears = false;
      let strongest = 0;
      while (logic.rounds.phase === 'fragen') {
        const now = Math.max(...logic.ferns.map((fern) => logic.twitch(fern)));
        if (logic.rounds.since(logic.clock.time) < R.echoDelayS) expect(now).toBe(0);
        strongest = Math.max(strongest, now);
        logic.step(STEP);
      }
      expect(strongest).toBeGreaterThan(0.3);
      expect(strongest).toBeLessThan(0.5);
    }
  });

  it('Punkte nach Nähe, der Nächste bekommt etwas extra', () => {
    const logic = make();
    until(logic, 'fragen');
    const { x, z } = logic.origin;
    Object.assign(logic.lamp(1) ?? {}, { x, y: z });
    Object.assign(logic.lamp(2) ?? {}, { x: x > 0 ? x - 1 : x + 1, y: z });
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(R.points + R.closest);
    expect(logic.board.get(2)).toBe(Math.round(R.points - R.perMeter));
  });
});
