/**
 * Kamerafahrt zu den Siegern (CHAOS-266): Nach dem Schluss rückt die Kamera in ihrer Blickrichtung
 * an die jubelnde Figur heran, bevor die Tabelle kommt. Stehen mehrere Sieger weit auseinander,
 * bleibt sie so weit weg, dass alle im Bild sind. Die Sieger drehen sich dabei zur Kamera, sonst
 * sähe man bei Laufspielen oft nur einen Rücken.
 */
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

/** So lange gehört das Bild den Siegern, bevor die Tabelle kommt. */
export const CHEER_MS = 3_000;

export interface WinnerCamera {
  update(dtSeconds: number): void;
}

/** Dauer der Fahrt (s). */
const TRAVEL_S = 1.1;
/** So hoch über den Füßen liegt das Gesicht einer Figur in Originalgröße. */
const FACE = 1.05;
/** Kleinster Abstand (Einheiten) und Zuschlag je Abstand zwischen Siegern. */
const NEAR = 5;
const SPREAD = 1.5;

export function createWinnerCamera(
  camera: Camera | null,
  winners: readonly TransformNode[],
): WinnerCamera | null {
  if (winners.length === 0) return null;
  if (!(camera instanceof ArcRotateCamera || camera instanceof FreeCamera)) return null;
  const fromTarget = camera.getTarget().clone();
  const fromPosition = camera.position.clone();
  const back = fromPosition.subtract(fromTarget);
  const distance = back.length();
  if (distance < 1e-3) return null;
  back.scaleInPlace(1 / distance);
  // Von steil oben sähe man nur Köpfe: flacher heranfahren.
  if (back.y > 0.45) {
    const flat = Math.hypot(back.x, back.z);
    const level = Math.sqrt(1 - 0.45 ** 2);
    if (flat > 1e-3) back.set((back.x / flat) * level, 0.45, (back.z / flat) * level);
    else back.set(0, 0.45, -level);
  }
  const facing = Math.atan2(back.x, back.z);
  // Wer irgendwo drinsitzt (Fahrzeug, Boot), dreht sich nicht allein.
  const turning = winners
    .filter((root) => root.parent === null && root.rotationQuaternion === null)
    .map((root) => {
      const from = root.rotation.y;
      const turn = facing - from;
      return { root, from, turn: Math.atan2(Math.sin(turn), Math.cos(turn)) };
    });
  let elapsed = 0;
  return {
    update(dt) {
      elapsed += dt;
      const spots = winners.map((root) => {
        const at = root.getAbsolutePosition().clone();
        at.y += FACE * root.absoluteScaling.y;
        return at;
      });
      const middle = spots.reduce((sum, at) => sum.addInPlace(at), Vector3.Zero());
      middle.scaleInPlace(1 / spots.length);
      const spread = Math.max(...spots.map((at) => Vector3.Distance(at, middle)));
      const size = Math.max(...winners.map((root) => root.absoluteScaling.y));
      const reach = Math.min(distance, NEAR * size + spread * 2 * SPREAD);
      const share = Math.min(1, elapsed / TRAVEL_S);
      const ease = share * share * (3 - 2 * share);
      // Jedes Bild neu: Das Minispiel setzt die Blickrichtung davor selbst.
      for (const { root, from, turn } of turning) root.rotation.y = from + turn * ease;
      const target = Vector3.Lerp(fromTarget, middle, ease);
      const position = Vector3.Lerp(fromPosition, middle.add(back.scale(reach)), ease);
      if (camera instanceof ArcRotateCamera) {
        camera.lowerRadiusLimit = null;
        camera.setTarget(target);
        camera.setPosition(position);
      } else {
        camera.position.copyFrom(position);
        camera.setTarget(target);
      }
    },
  };
}
