import { describe, expect, it } from 'vitest';
import { ROTATION } from '../catalog.ts';
import { getMinigameModule } from '../index.ts';
import { fitSkill, placementRun } from './strengthPlacements.ts';

const only = process.env.GAMES?.split(',') ?? ROTATION;

describe.runIf(process.env.EXPERIMENTS === 'skill')('EXP-045: Können je Minispiel', () => {
  it('druckt Plätze und Können-Wirkung', async () => {
    for (const id of only) {
      const seeds = getMinigameModule(id)?.info.physics ? 200 : 400;
      const fit = await fitSkill(id, seeds);
      const low = await placementRun(id, 0, seeds / 2);
      const mid = await placementRun(id, 0.5, seeds / 2);
      const high = await placementRun(id, 1, seeds / 2);
      const f = (r: typeof low) => `${r.meanPlace.toFixed(2)} (${(r.wins * 100).toFixed(0)} %)`;
      console.log(
        `| ${id} | ${f(low)} | ${f(mid)} | ${f(high)} | ${fit.low.toFixed(2)} | ${fit.high.toFixed(2)} |`,
      );
      expect(fit.pairs).toBeGreaterThan(0);
    }
  }, 1_800_000);
});
