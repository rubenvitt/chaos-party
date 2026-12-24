import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { CRATES, LADEN_RULES as R, LadenLogic, TILL } from './logic.ts';

function shop() {
  const logic = new LadenLogic([1, 2], createMinigameRng(3), 60_000);
  const wait = (seconds: number) => {
    for (let n = 0; n < Math.round(seconds * 60); n++) logic.step(1 / 60);
  };
  const who = (slot: Slot) => {
    const found = logic.shopper(slot);
    if (!found) throw new Error('fehlt');
    return found;
  };
  const press = (slot: Slot, at: { x: number; z: number }) => {
    // Knapp innerhalb der Lauffläche, wie eine echte Figur vor der Kiste.
    Object.assign(who(slot), { x: at.x, z: Math.max(-R.halfZ, Math.min(R.halfZ, at.z)) });
    const event = logic.grab(slot);
    wait(R.takeS + 0.02);
    return event;
  };
  const take = (slot: Slot, kind: number) => press(slot, CRATES[kind] ?? TILL);
  return { logic, press, take, wait, who };
}

describe('Einkaufsliste', () => {
  it('ein fehlerfreier Korb gibt Bonus, der nächste Zettel ist länger', () => {
    const { logic, press, take, who } = shop();
    const list = [...who(1).list];
    expect(list).toHaveLength(R.first);
    for (const kind of list) expect(take(1, kind)?.type).toBe('take');
    expect(press(1, TILL)?.type).toBe('pay');
    expect(logic.board.get(1)).toBe(R.first + R.bonus);
    expect(who(1).list).toHaveLength(R.first + 1);
    expect(who(1).basket).toEqual([]);
  });

  it('falsche und doppelte Teile ziehen ab', () => {
    const { logic, press, take, who } = shop();
    const [first = 0, second = 0] = who(1).list;
    logic.board.set(1, 5);
    for (const kind of [first, first, second]) take(1, kind);
    expect(logic.bill(who(1))).toEqual({ right: 2, wrong: 1, complete: false });
    press(1, TILL);
    expect(logic.board.get(1)).toBe(6);
  });

  it('B legt das letzte Teil in den Korb daneben, danach ist der eine Weile zu', () => {
    const { logic, take, wait, who } = shop();
    take(1, 0);
    take(1, 0);
    Object.assign(who(1), { x: 0, z: 2 });
    Object.assign(who(2), { x: 1, z: 2 });
    expect(logic.smuggle(1)?.type).toBe('smuggle');
    expect([who(1).basket, who(2).basket]).toEqual([[0], [0]]);
    wait(R.smuggleWaitS + 0.1);
    expect(logic.smuggle(1)?.type).toBe('drop');
    expect(who(2).basket).toEqual([0]);
  });

  it('der Zettel verschwindet, mit leerem Korb gibt es nichts zu bezahlen', () => {
    const { logic, press, wait, who } = shop();
    expect(logic.reading(who(1))).toBe(true);
    wait(0.5 + R.showS + R.first * R.showEachS);
    expect(logic.reading(who(1))).toBe(false);
    expect(press(1, TILL)?.type).toBe('miss');
  });
});
