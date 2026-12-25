import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { visualOf } from '@chaos-party/minigame-sdk/babylon';
import {
  EMPTY_RESIDUE,
  createHeadlessScene,
  createRecordingFx,
  createTestCharacters,
  sceneResidue,
  testPlayers,
} from '@chaos-party/minigame-sdk/testing';
import type { Scene } from '@babylonjs/core/scene.js';
import { describe, expect, it } from 'vitest';
import { GoodsPools, OrderCards } from './orders.ts';
import type { PropPart } from './parts.ts';
import { MinigameStage } from './stage.ts';

const GOODS: readonly (readonly PropPart[])[] = [
  [['ball', [1], '#ff0000', [0, 0.5, 0], {}]],
  [['box', [1, 1, 1], '#00ff00', [0, 0.5, 0], {}]],
];

function setUp() {
  const headless = createHeadlessScene();
  const stage = new MinigameStage(
    {
      scene: headless.scene,
      players: testPlayers(2),
      seed: 1,
      rng: createMinigameRng(1),
      timeLimitMs: 1000,
      fx: createRecordingFx(),
      characters: createTestCharacters(),
      testMode: true,
      pace: () => Promise.resolve(),
    },
    'laden',
  );
  const shown = (role: string) => visible(headless.scene, role);
  return { headless, shown, stage };
}

function visible(scene: Scene, role: string): TransformNode[] {
  const all = [...scene.transformNodes, ...scene.meshes] as TransformNode[];
  // Nur die Wurzel jedes Dings zählen, nicht seine Teile.
  return all.filter(
    (node) =>
      visualOf(node)?.role === role &&
      node.isEnabled() &&
      !(node.parent && visualOf(node.parent)?.role === role),
  );
}

describe('Bestellkarten (CHAOS-109)', () => {
  it('zeigt Offenes als Bild und Erledigtes als Haken, nie beides', async () => {
    const { headless, shown, stage } = setUp();
    const look = { scale: 0.5, gap: 0.6, most: 3 };
    const frames = ['#0000ff', '#ff8800'];
    const cards = await OrderCards.create(stage, { pictures: GOODS, frames, ...look });
    const at = { x: 2, y: 3, z: 1 };
    const draw = (done: readonly boolean[]) => {
      cards.begin();
      cards.draw(0, at, [0, 1, 0], done);
      cards.hide(1);
      cards.end();
      return [shown('bestellbild').length, shown('bestellhaken').length];
    };
    expect(draw([false, false, false])).toEqual([3, 0]);
    expect(draw([true, false, false])).toEqual([2, 1]);
    expect(draw([true, true, true])).toEqual([0, 3]);
    expect(shown('bestellkarte')).toHaveLength(1);
    expect(shown('bestellkarte')[0]?.position.asArray()).toEqual([2, 3, 1]);
    // Kurze Bestellung, schmale Karte.
    const wide = shown('bestellkarte')[0]?.scaling.x ?? 0;
    cards.draw(0, at, [0], [false]);
    expect(shown('bestellkarte')[0]?.scaling.x).toBeLessThan(wide / 2);
    stage.dispose();
    expect(sceneResidue(headless.scene)).toEqual(EMPTY_RESIDUE);
    headless.dispose();
  });

  it('Ware verschwindet, sobald sie nicht mehr gelegt wird', async () => {
    const { headless, shown, stage } = setUp();
    const goods = await GoodsPools.create(stage, 'ware', GOODS, 1);
    goods.begin();
    const node = goods.put(1, 7, { x: 1, y: 0, z: 2 }, 0.5, 0.3);
    goods.put(1, 8, { x: 0, y: 0, z: 0 });
    goods.end();
    expect(node?.position.asArray()).toEqual([1, 0, 2]);
    expect(node?.rotation.y).toBeCloseTo(0.3);
    expect(shown('ware')).toHaveLength(2);
    goods.begin();
    goods.put(1, 7, { x: 0, y: 0, z: 0 });
    goods.end();
    expect(shown('ware')).toHaveLength(1);
    expect(goods.put(9, 1, { x: 0, y: 0, z: 0 })).toBeUndefined();
    stage.dispose();
    headless.dispose();
  });
});
