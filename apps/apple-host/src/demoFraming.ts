/**
 * Bildausschnitt der Vorführung (CHAOS-266): Neben der Anleitungskarte links läuft das Spiel vor.
 * Der Browser-Host verkleinert dafür die ganze Fläche; Swift zeichnet bildfüllend, deshalb rückt
 * hier die Kamera die Spielfläche nach rechts und zeigt etwas mehr davon.
 */
import type { MinigameCamera } from './contract.ts';

/** So viel mehr als sonst ist zu sehen (Faktor auf die Bildhöhe). */
const WIDER = 1.6;
/** Dort liegt die Bildmitte des Spiels: 0 = Mitte, 1 = rechter Rand. */
const SHIFT = 0.41;
const ASPECT = 16 / 9;

export function demoFraming(camera: MinigameCamera): MinigameCamera {
  const half = Math.tan(camera.fov / 2) * WIDER;
  const halfWidth = camera.fovAxis === 'horizontal' ? half : half * ASPECT;
  const [px, py, pz] = camera.pos;
  const [tx, ty, tz] = camera.target;
  const flat = Math.hypot(tx - px, tz - pz);
  if (flat < 1e-6) return camera;
  // Kamera seitlich nach links schieben statt drehen: So bleibt der Blick gerade und keine Figur
  // wird am Rand verzerrt. Babylon ist linkshändig (Y oben), rechts vom Blick (x, z) ist (z, −x).
  const shift = (SHIFT * halfWidth * Math.hypot(tx - px, ty - py, tz - pz)) / flat;
  const dx = -(tz - pz) * shift;
  const dz = (tx - px) * shift;
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return {
    ...camera,
    pos: [round(px + dx), py, round(pz + dz)],
    target: [round(tx + dx), ty, round(tz + dz)],
    fov: round(2 * Math.atan(half)),
  };
}
