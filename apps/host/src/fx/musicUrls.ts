/**
 * URLs der Musikstücke (CHAOS-260) für den Browser-Host, wie `sampleUrls.ts`. Nur im Browser
 * importieren – der Apple-Host bündelt `music.ts` ohne `import.meta`.
 */
const files = import.meta.glob<string>('../../../../packages/assets/music/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** Dateiname (`board-1.mp3`) → URL im Build. */
export const MUSIC_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);
