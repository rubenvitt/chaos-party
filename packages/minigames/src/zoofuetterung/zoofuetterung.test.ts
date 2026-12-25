import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ZOO_RULES as R, ZooLogic, penX } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new ZooLogic([1, 2], createMinigameRng(seed), 50_000);

function keeper(logic: ZooLogic) {
  const found = logic.keeper(1);
  if (!found) throw new Error('Pfleger fehlt');
  return found;
}
/** Wirft Futter auf ein Gehege, mit dem Affen im Weg oder weit weg. */
function toss(logic: ZooLogic, pen: number, food: number, monkey: boolean): string[] {
  const me = keeper(logic);
  const cross = me.x + (penX(pen) - me.x) * R.monkeyShare;
  const ahead = R.flightS * R.monkeyShare;
  for (let n = 0; n < 2000; n++) {
    const off = Math.abs(logic.monkeyX(ahead) - cross);
    if (monkey ? off < 0.2 : off > R.monkeyReach + 0.6) break;
    logic.step(STEP);
  }
  me.food = food;
  me.aim.x = penX(pen);
  expect(logic.toss(1)?.type).toBe('throw');
  const types: string[] = [];
  while (logic.flights.list.length > 0) types.push(...logic.step(STEP).map(({ type }) => type));
  return types;
}
const wanted = (logic: ZooLogic, pen: number) => logic.pens[pen]?.want ?? 0;

describe('Zoofütterung', () => {
  it('das Richtige sättigt, das Falsche wird ausgespuckt', () => {
    const logic = make();
    expect(toss(logic, 1, wanted(logic, 1), false)).toEqual(['fed']);
    expect(toss(logic, 2, wanted(logic, 2) === 1 ? 2 : 1, false)).toEqual(['wrong']);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.fed - R.wrong);
  });

  it('der Affe schnappt, was ihm in die Quere kommt', () => {
    const logic = make();
    expect(toss(logic, 3, wanted(logic, 3), true)).toEqual(['steal']);
    expect(logic.board.get(1)).toBe(0);
  });

  it('eine Banane macht ihn satt, dann kommt alles durch', () => {
    const logic = make();
    expect(toss(logic, 3, R.banana, true)).toEqual(['treat']);
    expect(logic.board.get(1)).toBe(R.treat);
    expect(logic.full).toBe(true);
    const rest = logic.monkeyX();
    for (let n = 0; n < 40; n++) logic.step(STEP);
    expect(logic.monkeyX()).toBe(rest);
    keeper(logic).food = wanted(logic, 3);
    logic.toss(1);
    const types: string[] = [];
    while (logic.flights.list.length > 0) types.push(...logic.step(STEP).map(({ type }) => type));
    expect(types).toEqual(['fed']);
  });

  it('wer lange wartet, bringt mehr; Bananen bestellt keiner', () => {
    const logic = make();
    while (logic.clock.time < R.hungryS + 0.1) logic.step(STEP);
    toss(logic, 0, wanted(logic, 0), false);
    expect(logic.board.get(1)).toBe(R.fed + R.hungry);
    for (let seed = 1; seed <= 20; seed++) {
      for (const { want } of make(seed).pens) expect(want).not.toBe(R.banana);
    }
  });
});
