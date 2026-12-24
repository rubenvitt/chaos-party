import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RAUPEN_RULES as R, RaupenLogic, type RaupenEvent } from './logic.ts';

const STEP = 1 / 60;

function wait(logic: RaupenLogic, seconds: number): RaupenEvent[] {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Wiese mit bekannter Folge, alle sitzen unten am Rand. */
function meadow() {
  const logic = new RaupenLogic([1, 2], createMinigameRng(6), 60_000);
  while (logic.round < 0 || logic.showing) logic.step(STEP);
  logic.sequence = [0, 1, 2, 3, 4];
  return logic;
}

/** Setzt die Raupe auf ein Blatt dieser Farbe und lässt sie fressen. */
function feed(logic: RaupenLogic, slot: Slot, kind: number) {
  const who = logic.crawler(slot);
  const leaf = logic.leaves.find((entry) => logic.grown(entry)) ?? logic.leaves[0];
  if (!who || !leaf) throw new Error('fehlt');
  Object.assign(leaf, { kind, turnAt: logic.clock.time + 9 });
  Object.assign(who, { x: leaf.x, z: leaf.z });
  const event = logic.eat(slot);
  wait(logic, R.chewS + 0.05);
  return event;
}

describe('Farbraupe', () => {
  it('die Folge steht nie zweimal hintereinander auf derselben Farbe', () => {
    const { sequence } = new RaupenLogic([1], createMinigameRng(1), 60_000);
    expect(sequence).toEqual([]);
    const logic = new RaupenLogic([1], createMinigameRng(1), 60_000);
    wait(logic, 0.5);
    expect(logic.showing).toBe(true);
    expect(logic.sequence).toHaveLength(R.length);
    for (const [n, kind] of logic.sequence.entries()) expect(kind).not.toBe(logic.sequence[n + 1]);
  });

  it('richtig lässt wachsen, falsch schrumpfen, nie unter null', () => {
    const logic = meadow();
    const who = logic.crawler(1);
    expect(feed(logic, 1, 0)?.type).toBe('right');
    expect(who?.tail).toHaveLength(3);
    expect(feed(logic, 1, 4)?.type).toBe('wrong');
    expect(feed(logic, 1, 4)?.type).toBe('wrong');
    expect(logic.board.get(1)).toBe(0);
    expect(who?.tail).toHaveLength(2);
    expect(feed(logic, 1, 1)?.type).toBe('right');
  });

  it('eine ganze Folge gibt ein Glied dazu, dann kommt bald die nächste', () => {
    const logic = meadow();
    for (const kind of [0, 1, 2, 3, 4]) feed(logic, 1, kind);
    expect(logic.board.get(1)).toBe(6);
    wait(logic, R.restS);
    expect([logic.showing, logic.round]).toEqual([true, 1]);
  });

  it('Blätter wechseln die Farbe und kündigen es an', () => {
    const logic = meadow();
    const [leaf] = logic.leaves;
    if (!leaf) throw new Error('fehlt');
    leaf.turnAt = logic.clock.time + 1;
    const { next } = leaf;
    expect(logic.turning(leaf)).toBeGreaterThan(0);
    wait(logic, 1.05);
    expect(leaf.kind).toBe(next);
    expect(logic.turning(leaf)).toBe(0);
  });

  it('wer ein fremdes Ende erwischt, macht die andere kürzer, danach ist sie geschützt', () => {
    const logic = meadow();
    feed(logic, 2, 0);
    const [who, victim] = logic.crawlers;
    if (!who || !victim) throw new Error('fehlt');
    logic.leaves.length = 0;
    Object.assign(victim, { x: 3, z: 0 });
    wait(logic, 0.1);
    const end = victim.tail.at(-1);
    Object.assign(who, { x: (end?.x ?? 0) - 0.6, z: end?.z ?? 0 });
    expect(logic.eat(1)?.type).toBe('bite');
    expect(logic.board.get(2)).toBe(0);
    logic.board.add(2, 2);
    wait(logic, 1);
    expect(logic.eat(1)?.type).toBe('miss');
  });

  it('wer zuerst ausgewachsen ist, gewinnt', () => {
    const logic = meadow();
    logic.board.set(1, R.goal - 1);
    feed(logic, 1, 0);
    expect(logic.winner).toBe(1);
  });
});
