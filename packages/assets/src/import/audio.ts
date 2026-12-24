/** Gemeinsame Helfer der Audio-Importe (`sounds.ts`, `music.ts`); braucht ffmpeg mit libmp3lame. */
import { execFileSync, spawnSync } from 'node:child_process';

export function ffmpeg(args: readonly string[]): string {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** ffmpeg schreibt Messwerte nach stderr. */
export function ffmpegStderr(args: readonly string[]): string {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg: ${result.stderr}`);
  return result.stderr;
}

export function duration(path: string): number {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
    { encoding: 'utf8' },
  );
  return Number(out.trim());
}

/** Budget: Dateigröße + 25 %, auf 4 KiB aufgerundet, höchstens das Budget der Art. */
export function budget(bytes: number, kindMax: number): number {
  return Math.min(kindMax, Math.ceil((bytes * 1.25) / 4096) * 4096);
}

export function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
