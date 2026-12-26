/**
 * Voreingestellte Auswahl der Rotation (CHAOS-266): Wenige gute Spiele statt aller. Die übrigen
 * bleiben im Katalog, lassen sich üben und in der Lobby einzeln oder alle zusammen freigeben.
 *
 * Reine Kennungen ohne Steckbriefe: Die Hosts laden die Datei im Start-Bündel (CHAOS-258).
 */
export const DEFAULT_SELECTION: readonly string[] = [
  'pudding-gerangel',
  'pinata-poker',
  'kuckucks-klatsche',
  'heisse-kartoffel',
  'kissen-fussball',
  'katz-und-maeuse',
  'schlangen-seilspringen',
  'kuchen-schnapper',
  'wackelfloss',
  'vogelscheuche',
  'tomaten-torwand',
  'fuchs-und-baue',
];

/**
 * Sperrliste zur Voreinstellung: alles aus der Rotation `ids`, was nicht zur Auswahl gehört.
 * Leer, wenn die Rotation die Auswahl nicht ganz kennt (alter Server, kleine Test-Rotation).
 */
export function defaultBlocklist(ids: readonly string[]): string[] {
  const pool = new Set(ids);
  if (!DEFAULT_SELECTION.every((id) => pool.has(id))) return [];
  return ids.filter((id) => !DEFAULT_SELECTION.includes(id));
}
