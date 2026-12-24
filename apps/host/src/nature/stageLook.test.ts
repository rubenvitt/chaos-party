import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { markVisual } from '@chaos-party/minigame-sdk/babylon';
import { createHeadlessScene } from '@chaos-party/minigame-sdk/testing';
import { expect, it } from 'vitest';
import { isMarker } from './stageLook.ts';

it('Zielkreuze und Slot-Schilder werfen keinen Schatten, Dinge schon', () => {
  const headless = createHeadlessScene();
  const child = (role: string | null) => {
    const node = new TransformNode('knoten', headless.scene);
    if (role) markVisual(node, role, 1);
    const mesh = CreateBox('teil', {}, headless.scene);
    mesh.parent = node;
    return mesh;
  };
  expect(isMarker(child('zielkreuz'))).toBe(true);
  expect(isMarker(child('slotschild'))).toBe(true);
  expect(isMarker(child('blume'))).toBe(false);
  expect(isMarker(child(null))).toBe(false);
  headless.dispose();
});
