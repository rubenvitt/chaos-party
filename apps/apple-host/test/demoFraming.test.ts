import { describe, expect, it } from 'vitest';
import { demoFraming } from '../src/demoFraming.ts';

describe('Vorführung neben der Anleitung (CHAOS-266)', () => {
  it('rückt die Spielfläche in die rechte Bildhälfte und zeigt etwas mehr', () => {
    const before = {
      pos: [0, 5, -13] as [number, number, number],
      target: [0, 3, 0] as [number, number, number],
      fov: 0.74,
      fovAxis: 'vertical' as const,
    };
    const after = demoFraming(before);
    expect(after.fov).toBeGreaterThan(before.fov);
    // Die Kamera rückt nach links (−X) und blickt weiter geradeaus: Das alte Ziel steht rechts.
    expect(after.pos[0]).toBeLessThan(0);
    expect(after.target[0]).toBe(after.pos[0]);
    expect(after.target[2]).toBe(before.target[2]);
    const distance = Math.hypot(2, 13);
    const share = -after.pos[0] / (distance * Math.tan(after.fov / 2) * (16 / 9));
    expect(share).toBeCloseTo(0.41, 2);
  });
});
