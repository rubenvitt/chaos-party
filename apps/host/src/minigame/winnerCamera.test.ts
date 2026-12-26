import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createWinnerCamera } from './winnerCamera.ts';

const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

function setup() {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera('kamera', 0, 1, 10, Vector3.Zero(), scene);
  camera.setPosition(new Vector3(0, 8, -14));
  const winner = new TransformNode('sieger', scene);
  winner.position.set(3, 0, 2);
  return { camera, winner };
}

describe('Kamerafahrt zu den Siegern (CHAOS-266)', () => {
  it('rückt heran, und die Figur dreht sich zur Kamera', () => {
    const { camera, winner } = setup();
    const travel = createWinnerCamera(camera, [winner]);
    for (let step = 0; step < 90; step++) {
      // Wie im Spiel: Die Figur schaut nach ihrer letzten Laufrichtung (weg von der Kamera).
      winner.rotation.y = 0.4;
      travel?.update(1 / 30);
    }
    const toCamera = camera.position.subtract(winner.position);
    expect(toCamera.length()).toBeLessThan(7);
    // Blick der Figur ist lokal +Z.
    const facing = new Vector3(Math.sin(winner.rotation.y), 0, Math.cos(winner.rotation.y));
    toCamera.y = 0;
    expect(Vector3.Dot(facing, toCamera.normalize())).toBeGreaterThan(0.99);
  });

  it('dreht niemanden, der in etwas drinsitzt, und bleibt ohne Sieger stehen', () => {
    const { camera, winner } = setup();
    winner.parent = new TransformNode('boot', camera.getScene());
    winner.rotation.y = 0.4;
    createWinnerCamera(camera, [winner])?.update(2);
    expect(winner.rotation.y).toBe(0.4);
    expect(createWinnerCamera(camera, [])).toBeNull();
  });
});
