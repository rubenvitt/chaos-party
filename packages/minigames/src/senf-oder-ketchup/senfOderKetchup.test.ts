import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SENF_RULES as R, SenfLogic, type Sauce } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new SenfLogic([1, 2], createMinigameRng(seed), 45_000);

/** Drückt so, dass die Soße um `off` Sekunden neben der Mitte des nächsten Würstchens landet. */
function squirt(logic: SenfLogic, sauce: Sauce, off = 0): string[] {
  const stand = logic.stand(1);
  if (!stand) throw new Error('Stand fehlt');
  const next = logic.sausages.find(({ at }) => at - stand.delay[sauce] + off > logic.clock.time);
  if (!next) throw new Error('kein Würstchen');
  const at = next.at - stand.delay[sauce] + off;
  while (logic.clock.time < at - STEP / 2) logic.step(STEP);
  logic.press(1, sauce);
  const types: string[] = [];
  while (stand.squirts.length > 0) types.push(...logic.step(STEP).map(({ type }) => type));
  return types;
}
const sauceOf = (logic: SenfLogic, index = 0): Sauce => logic.sausages[index]?.sauce ?? 0;

describe('Senf oder Ketchup', () => {
  it('die richtige Soße in der Mitte bringt am meisten, daneben weniger, dazwischen nichts', () => {
    const [mid, edge, floor] = [make(), make(), make()];
    expect(squirt(mid, sauceOf(mid))).toEqual(['perfect']);
    expect(mid.board.get(1)).toBe(R.perfect);
    expect(squirt(edge, sauceOf(edge), 0.18)).toEqual(['good']);
    expect(squirt(floor, sauceOf(floor), 0.5)).toEqual(['spill']);
    expect(floor.board.get(1)).toBe(0);
  });

  it('die falsche Soße kostet', () => {
    const logic = make();
    logic.board.add(1, 10);
    expect(squirt(logic, sauceOf(logic) === 0 ? 1 : 0)).toEqual(['wrong']);
    expect(logic.board.get(1)).toBe(10 - R.wrong);
  });

  it('jeder Druck verstopft die Tube weiter, bis sie rülpst', () => {
    const logic = make();
    const delays: number[] = [];
    let burped = false;
    while (!burped) {
      burped = logic.press(1, 0)?.type === 'burp';
      delays.push(logic.stand(1)?.delay[0] ?? 0);
      for (let n = 0; n < 20; n++) logic.step(STEP);
    }
    expect(delays.length).toBeGreaterThan(3);
    expect(delays[1]).toBeGreaterThan(delays[0] ?? 9);
    expect(delays.at(-1)).toBe(R.delay);
    // Die andere Tube merkt davon nichts.
    expect(logic.stand(1)?.delay[1]).toBe(R.delay);
  });

  it('Riesenwürste kommen vor und zählen fünffach', () => {
    const logic = make();
    const index = logic.sausages.findIndex(({ giant }) => giant);
    expect(index).toBeGreaterThan(1);
    const before = logic.sausages[index - 1]?.at ?? 0;
    while (logic.clock.time < before) logic.step(STEP);
    expect(squirt(logic, sauceOf(logic, index))).toEqual(['perfect']);
    expect(logic.board.get(1)).toBe(R.perfect * R.giantTimes);
  });
});
