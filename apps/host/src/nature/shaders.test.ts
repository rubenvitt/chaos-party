import { describe, expect, it } from 'vitest';
import { meadowColorAt } from './shaders.ts';

describe('meadowColorAt (Wiesenfarbe für den Brett-Export)', () => {
  const samples = Array.from({ length: 400 }, (_, i) =>
    meadowColorAt((i % 20) * 2.3 - 23, Math.floor(i / 20) * 1.7 - 17),
  );

  it('bleibt überall grün und im Farbbereich', () => {
    for (const c of samples) {
      expect(c.g).toBeGreaterThan(c.r);
      expect(c.g).toBeGreaterThan(c.b);
      expect(Math.max(c.r, c.g, c.b)).toBeLessThanOrEqual(1);
      expect(Math.min(c.r, c.g, c.b)).toBeGreaterThanOrEqual(0);
    }
  });

  it('hat helle und dunkle Flecken', () => {
    const greens = samples.map((c) => c.g);
    expect(Math.max(...greens) - Math.min(...greens)).toBeGreaterThan(0.1);
  });
});
