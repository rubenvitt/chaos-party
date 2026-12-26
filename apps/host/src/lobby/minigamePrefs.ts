/**
 * Sperrliste und Favoriten der Minispiel-Rotation lokal am Host merken (CHAOS-85). Der Server
 * hält sie nur je Session; der Host schickt den gespeicherten Stand beim ersten Lobby-Stand
 * einer Session per `configure` und speichert jede Änderung. Ohne Speicher (privates Fenster,
 * gesperrt) geht nichts kaputt, es wird nur nichts behalten.
 *
 * Seit CHAOS-266 gilt ohne eigene Wahl die voreingestellte Auswahl (`DEFAULT_SELECTION`). Ein
 * Stand von früher (ohne `selection`) stammt aus der Zeit, als alles freigegeben war: Seine
 * Sperren und Favoriten bleiben, die Auswahl kommt dazu.
 */
import { defaultBlocklist } from '@chaos-party/minigames/selection';
import { MAX_ROTATION_MINIGAMES, MinigameIdSchema } from '@chaos-party/protocol';
import type { MinigamePrefs } from './lobbyState.ts';

export const MINIGAME_PREFS_KEY = 'chaos-party:minigame-rotation';

/** Kennzeichen im Speicher: Der Stand kennt die voreingestellte Auswahl (CHAOS-266). */
const SELECTION_VERSION = 1;

/** Minimaler Ausschnitt von `Storage` (testbar ohne DOM). */
export interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): PrefsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Nur wohlgeformte Kennungen, ohne Doppelte, höchstens so viele, wie `configure` erlaubt. */
function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter(
    (id): id is string => typeof id === 'string' && MinigameIdSchema.safeParse(id).success,
  );
  return [...new Set(ids)].slice(0, MAX_ROTATION_MINIGAMES);
}

interface StoredPrefs extends MinigamePrefs {
  /** Selbst gewählt, seit es die voreingestellte Auswahl gibt. */
  readonly chosen: boolean;
}

/** Gespeicherter Stand oder `null` (nichts gespeichert, kaputt oder kein Speicher). */
export function loadMinigamePrefs(storage = defaultStorage()): StoredPrefs | null {
  try {
    const raw = storage?.getItem(MINIGAME_PREFS_KEY);
    if (raw === null || raw === undefined) return null;
    const parsed = JSON.parse(raw) as {
      blocklist?: unknown;
      favorites?: unknown;
      selection?: unknown;
    } | null;
    if (parsed === null || typeof parsed !== 'object') return null;
    return {
      blocklist: idList(parsed.blocklist),
      favorites: idList(parsed.favorites),
      chosen: parsed.selection === SELECTION_VERSION,
    };
  } catch {
    return null;
  }
}

/**
 * Stand für eine frische Session mit der Rotation `ids`: die eigene Wahl, sonst die
 * voreingestellte Auswahl samt früherer Sperren. Favoriten von früher bleiben im Topf. `null` =
 * nichts zu schicken (der Server beginnt ohne Sperren und Favoriten).
 */
export function initialMinigamePrefs(
  ids: readonly string[],
  storage = defaultStorage(),
): MinigamePrefs | null {
  const stored = loadMinigamePrefs(storage);
  const favorites = stored?.favorites ?? [];
  const blocked = new Set(stored?.blocklist ?? []);
  if (stored?.chosen !== true) {
    for (const id of defaultBlocklist(ids)) if (!favorites.includes(id)) blocked.add(id);
  }
  if (blocked.size === 0 && favorites.length === 0) return null;
  return { blocklist: [...blocked].slice(0, MAX_ROTATION_MINIGAMES), favorites };
}

export function saveMinigamePrefs(prefs: MinigamePrefs, storage = defaultStorage()): void {
  try {
    storage?.setItem(
      MINIGAME_PREFS_KEY,
      JSON.stringify({
        blocklist: prefs.blocklist,
        favorites: prefs.favorites,
        selection: SELECTION_VERSION,
      }),
    );
  } catch {
    // Speicher voll oder gesperrt: dann eben nur für diese Session.
  }
}
