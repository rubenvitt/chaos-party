import { describe, expect, it } from 'vitest';
import { ROTATION } from '@chaos-party/minigames/catalog';
import { DEFAULT_SELECTION } from '@chaos-party/minigames/selection';
import {
  initialMinigamePrefs,
  loadMinigamePrefs,
  MINIGAME_PREFS_KEY,
  saveMinigamePrefs,
  type PrefsStorage,
} from './minigamePrefs.ts';

function memory(initial?: string): PrefsStorage & { value: string | null } {
  const store = {
    value: initial ?? null,
    getItem: (key: string) => (key === MINIGAME_PREFS_KEY ? store.value : null),
    setItem: (_key: string, value: string) => {
      store.value = value;
    },
  };
  return store;
}

describe('Sperrliste und Favoriten lokal merken (CHAOS-85)', () => {
  it('speichert und lädt den Stand', () => {
    const storage = memory();
    expect(loadMinigamePrefs(storage)).toBeNull();
    saveMinigamePrefs({ blocklist: ['sockenregen'], favorites: ['wackelturm'] }, storage);
    expect(loadMinigamePrefs(storage)).toEqual({
      blocklist: ['sockenregen'],
      favorites: ['wackelturm'],
      chosen: true,
    });
  });

  it('übersteht kaputte Daten und fehlenden Speicher', () => {
    expect(loadMinigamePrefs(memory('{kaputt'))).toBeNull();
    expect(loadMinigamePrefs(memory('null'))).toBeNull();
    expect(loadMinigamePrefs(memory('{"blocklist":"x"}'))).toEqual({
      blocklist: [],
      favorites: [],
      chosen: false,
    });
    // Nur wohlgeformte Kennungen ohne Doppelte (sonst lehnt der Server `configure` ab).
    expect(
      loadMinigamePrefs(
        memory('{"blocklist":["sockenregen","sockenregen","Böse",7],"favorites":["ab"]}'),
      ),
    ).toEqual({ blocklist: ['sockenregen'], favorites: [], chosen: false });
    expect(loadMinigamePrefs(null)).toBeNull();
    const throwing: PrefsStorage = {
      getItem: () => {
        throw new Error('gesperrt');
      },
      setItem: () => {
        throw new Error('voll');
      },
    };
    expect(loadMinigamePrefs(throwing)).toBeNull();
    expect(() => {
      saveMinigamePrefs({ blocklist: [], favorites: [] }, throwing);
    }).not.toThrow();
  });
});

describe('Voreingestellte Auswahl (CHAOS-266)', () => {
  const open = (storage: PrefsStorage | null) => {
    const blocked = initialMinigamePrefs(ROTATION, storage)?.blocklist ?? [];
    return ROTATION.filter((id) => !blocked.includes(id));
  };

  it('gilt ohne eigene Wahl, auch über einen alten leeren Stand hinweg', () => {
    expect(new Set(open(memory()))).toEqual(new Set(DEFAULT_SELECTION));
    expect(new Set(open(null))).toEqual(new Set(DEFAULT_SELECTION));
    expect(open(memory('{"blocklist":[],"favorites":[]}'))).toHaveLength(12);
  });

  it('behält Sperren und Favoriten von früher', () => {
    const old = memory('{"blocklist":["wackelfloss"],"favorites":["wackelturm"]}');
    expect(open(old)).toHaveLength(12);
    expect(open(old)).toContain('wackelturm');
    expect(open(old)).not.toContain('wackelfloss');
  });

  it('mischt sich nicht mehr ein, sobald selbst gewählt wurde', () => {
    const storage = memory();
    saveMinigamePrefs({ blocklist: [], favorites: [] }, storage);
    expect(initialMinigamePrefs(ROTATION, storage)).toBeNull();
  });

  it('schickt nichts, wenn die Rotation die Auswahl nicht kennt', () => {
    expect(initialMinigamePrefs(['flink-flitzer'], memory())).toBeNull();
  });
});
