/**
 * Import der Hintergrundmusik (CHAOS-260) aus Rubens Icons8-Abo.
 *
 *   pnpm --filter @chaos-party/assets import:music
 *
 * Liest `packages/assets/music.json`; die Originale liegen lokal unter `.cache/music/` (nicht
 * eingecheckt, das Skript lädt nichts herunter). Je Stück: bis `end` schneiden, Stille an den
 * Enden weg, letzte 1,5 s ausblenden, auf −20 LUFS bringen (Spitze höchstens −1 dBTP), als
 * Stereo-MP3 ohne Metadaten schreiben.
 *
 * Schreibt `music/<name>-<n>.mp3`, `src/musicFiles.ts` und die Manifest-Einträge `musik-…`. Danach
 * `pnpm exec prettier --write packages/assets/manifest.json packages/assets/src/musicFiles.ts`
 * und `pnpm check:assets`.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICONS8_LICENSE, type AssetEntry, type AssetManifest } from '../manifest.ts';
import { budget, duration, ffmpeg, ffmpegStderr, round } from './audio.ts';

interface Track {
  readonly source: string;
  readonly title: string;
  readonly artist: string;
  readonly page: string;
  readonly end: number;
}

interface Selection {
  readonly music: Readonly<
    Record<
      string,
      { readonly use: string; readonly gain: number; readonly files: readonly Track[] }
    >
  >;
}

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cacheDir = join(packageDir, '.cache', 'music');
const outDir = join(packageDir, 'music');
const TARGET_LUFS = -20;
const MAX_TRUE_PEAK_DB = -1;
const FADE_SECONDS = 1.5;
const MAX_TOTAL_BYTES = 12_000_000;

const { music } = JSON.parse(await readFile(join(packageDir, 'music.json'), 'utf8')) as Selection;

// Erst alles prüfen, dann schreiben: Ein fehlendes Original darf die vorhandenen Dateien nicht löschen.
for (const track of Object.values(music).flatMap((set) => set.files)) {
  if (!existsSync(join(cacheDir, track.source))) {
    throw new Error(`${track.source}: Original fehlt in ${cacheDir}`);
  }
  if (!track.page.startsWith('https://icons8.com/music/')) {
    throw new Error(`${track.source}: „page“ ist keine Icons8-Musikseite`);
  }
}

/** Integrierte Lautheit (LUFS) und echte Spitze (dBTP). */
function loudness(path: string): { lufs: number; peak: number } {
  const out = ffmpegStderr(['-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = out.slice(out.lastIndexOf('Summary:'));
  const lufs = /I:\s*(-?[\d.]+) LUFS/.exec(summary)?.[1];
  const peak = /Peak:\s*(-?[\d.]+) dBFS/.exec(summary)?.[1];
  if (lufs === undefined || peak === undefined) throw new Error(`${path}: Lautheit nicht messbar`);
  return { lufs: Number(lufs), peak: Number(peak) };
}

async function render(track: Track, rel: string) {
  const work = join(cacheDir, 'work');
  await mkdir(work, { recursive: true });
  const cut = join(work, 'cut.wav');
  const faded = join(work, 'faded.wav');
  const trim = 'silenceremove=start_periods=1:start_threshold=-55dB:detection=peak';
  const wav = ['-ac', '2', '-ar', '44100', '-c:a', 'pcm_f32le'];
  ffmpeg([
    ...['-i', join(cacheDir, track.source)],
    ...['-af', `atrim=end=${String(track.end)},${trim},areverse,${trim},areverse`],
    ...[...wav, cut],
  ]);
  const start = duration(cut) - FADE_SECONDS;
  ffmpeg([
    ...['-i', cut, '-af', `afade=t=out:st=${start.toFixed(3)}:d=${String(FADE_SECONDS)}`],
    ...[...wav, faded],
  ]);
  const gainDb = TARGET_LUFS - loudness(faded).lufs;
  const target = join(packageDir, rel);
  ffmpeg([
    ...['-i', faded, '-map', '0:a'],
    // Begrenzer mit 1 dB Luft: Er misst Abtastwerte, das MP3 kann dazwischen höher liegen.
    ...['-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=-2dB:level=disabled`],
    ...['-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2'],
    ...['-map_metadata', '-1', '-id3v2_version', '0', target],
  ]);
  const after = loudness(target);
  if (Math.abs(after.lufs - TARGET_LUFS) > 0.5 || after.peak > MAX_TRUE_PEAK_DB) {
    throw new Error(`${rel}: ${String(after.lufs)} LUFS, Spitze ${String(after.peak)} dBTP`);
  }
  return { ...after, seconds: duration(target), bytes: (await stat(target)).size };
}

const manifestPath = join(packageDir, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as AssetManifest;
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const entries: AssetEntry[] = [];
const index: Record<
  string,
  { gain: number; files: { file: string; duration: number; peakDb: number }[] }
> = {};
let total = 0;

for (const [name, set] of Object.entries(music)) {
  const files: { file: string; duration: number; peakDb: number }[] = [];
  for (const [i, track] of set.files.entries()) {
    const file = `${name}-${String(i + 1)}.mp3`;
    const out = await render(track, `music/${file}`);
    total += out.bytes;
    files.push({ file, duration: round(out.seconds, 3), peakDb: round(out.peak, 1) });
    entries.push({
      id: `musik-${name}-${String(i + 1)}`,
      kind: 'music',
      source: 'imported',
      path: `packages/assets/music/${file}`,
      description: `Musik ${set.use}: „${track.title}“, ${out.seconds.toFixed(1)} s, Stereo-MP3, gekürzt und auf ${String(TARGET_LUFS)} LUFS gebracht.`,
      license: ICONS8_LICENSE,
      attribution: `„${track.title}“ von ${track.artist}, Icons8 (icons8.com/music)`,
      origin: track.page,
      budgetBytes: budget(out.bytes, manifest.budgets.music.maxBytes),
    });
    console.log(
      `  music/${file}: ${out.seconds.toFixed(1)} s, ${String(out.bytes)} Bytes, ${String(out.lufs)} LUFS, Spitze ${String(out.peak)} dBTP`,
    );
  }
  index[name] = { gain: set.gain, files };
}
if (total > MAX_TOTAL_BYTES)
  throw new Error(`Musik zusammen ${String(total)} Bytes, erlaubt 12 MB`);

manifest.assets = [...manifest.assets.filter((a) => !a.id.startsWith('musik-')), ...entries];
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const ts = `/**
 * Musik-Dateien (CHAOS-260), erzeugt von \`src/import/music.ts\` aus \`music.json\` – nicht von Hand
 * ändern. Je Anlass: Lautstärke im Mix und die Dateien unter \`music/\` mit Dauer (s) und
 * Spitzenpegel (dBTP). Lizenz: Icons8 (siehe Manifest), nicht CC0.
 */
export interface MusicFile {
  readonly file: string;
  readonly duration: number;
  readonly peakDb: number;
}

export interface MusicFileSet {
  readonly gain: number;
  readonly files: readonly MusicFile[];
}

export const MUSIC_FILES: Readonly<Record<string, MusicFileSet>> = ${JSON.stringify(index, null, 2)};
`;
await writeFile(join(packageDir, 'src', 'musicFiles.ts'), ts);
console.log(`${String(entries.length)} Stücke, zusammen ${String(total)} Bytes`);
