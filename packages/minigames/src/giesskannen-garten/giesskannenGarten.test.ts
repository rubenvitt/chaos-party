import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GARTEN_RULES as R, GartenLogic, spotAt, type GartenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new GartenLogic([1, 2], createMinigameRng(4), 45_000);
  const flower = logic.flowers.find(({ kind, owner }) => owner === 1 && kind === 0);
  if (!flower) throw new Error('Blume fehlt');
  return { logic, flower };
}
/** Hält den Strahl dieses Platzes auf ein Pflanzloch. */
function pour(logic: GartenLogic, slot: Slot, spot: number, seconds: number): GartenEvent[] {
  const events: GartenEvent[] = [];
  const who = logic.gardener(slot);
  const { x, y } = spotAt(spot);
  logic.hold(slot, true);
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    Object.assign(who ?? {}, { x, y, dropX: x, dropY: y });
    events.push(...logic.step(STEP));
  }
  logic.hold(slot, false);
  return events;
}

describe('Gießkannen-Garten', () => {
  it('Wasser lässt die eigene Blume in drei Stufen blühen, dann keimt anderswo eine neue', () => {
    const { flower, logic } = game();
    const { spot } = flower;
    const grow = R.kinds[0].growS;
    const events = pour(logic, 1, spot, grow + 0.1);
    const own = events.filter((event) => event.type === 'stage' || event.type === 'bloom');
    expect(own.map(({ type }) => type)).toEqual(['stage', 'stage', 'bloom']);
    expect(logic.board.get(1)).toBe(R.stages * R.stagePoints + R.kinds[0].bloom);
    expect(flower.spot).not.toBe(spot);
    expect(flower.growth).toBeLessThan(0.2);
  });

  it('fremdes Wasser zieht Unkraut, das erst weggespült werden muss', () => {
    const { flower, logic } = game();
    pour(logic, 2, flower.spot, R.weedS + 0.1);
    expect(flower.weed).toBe(1);
    expect(logic.board.get(2)).toBe(0);
    pour(logic, 1, flower.spot, R.washS * 0.8);
    expect(flower.growth).toBe(0);
    pour(logic, 1, flower.spot, R.washS * 0.5);
    expect(flower.weed).toBe(0);
    expect(flower.growth).toBeGreaterThan(0);
  });

  it('die leere Kanne muss erst wieder ein Stück voll sein', () => {
    const { logic } = game();
    const who = logic.gardener(1);
    expect(pour(logic, 1, 0, R.tankS + 0.1)).toContainEqual({ type: 'dry', who });
    pour(logic, 1, 0, R.refillS * R.primed * 0.5);
    expect(who?.pouring).toBe(false);
    pour(logic, 1, 0, R.refillS * R.primed * 0.7);
    expect(who?.pouring).toBe(true);
  });

  it('jeder bekommt gleich viele Blumen, jede an einem eigenen Platz', () => {
    const logic = new GartenLogic([1, 2, 3, 4], createMinigameRng(9), 45_000);
    expect(new Set(logic.flowers.map(({ spot }) => spot)).size).toBe(4 * R.flowersEach);
  });
});
