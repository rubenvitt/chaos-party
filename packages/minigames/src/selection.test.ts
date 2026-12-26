import { describe, expect, it } from 'vitest';
import { ROTATION } from './catalog.ts';
import { DEFAULT_SELECTION, defaultBlocklist } from './selection.ts';

describe('Voreingestellte Auswahl (CHAOS-266)', () => {
  it('nennt zwölf verschiedene Spiele aus der Rotation', () => {
    expect(new Set(DEFAULT_SELECTION).size).toBe(12);
    for (const id of DEFAULT_SELECTION) expect(ROTATION).toContain(id);
  });

  it('sperrt genau die übrigen Spiele', () => {
    const blocked = defaultBlocklist(ROTATION);
    expect(blocked).toHaveLength(ROTATION.length - 12);
    expect(blocked.some((id) => DEFAULT_SELECTION.includes(id))).toBe(false);
  });

  it('sperrt nichts, wenn die Rotation die Auswahl nicht ganz kennt', () => {
    expect(defaultBlocklist(['pudding-gerangel', 'sockenregen'])).toEqual([]);
  });
});
