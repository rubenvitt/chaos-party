import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// App Store Connect verarbeitet keine tvOS-App, die neben dem Programm einen Ordner `payload` oder `Resources`
// (beliebige Schreibweise) enthält (Apple Developer Support, Fall 103025300073, 2026-11). Die Nutzlast heißt
// darum `web-assets`; dieser Test hält Ordner-Referenzen in project.yml frei von beiden Namen.
const FORBIDDEN = /^(payload|resources)$/i;

describe('Ordner im App-Bündel (App Store Connect)', () => {
  const projectYml = readFileSync(new URL('../project.yml', import.meta.url), 'utf8');
  const folderPaths = [...projectYml.matchAll(/- path: (\S+)\n\s+type: folder/g)].map(
    (m) => m[1] ?? '',
  );

  it('bündelt die Nutzlast als Ordner web-assets', () => {
    expect(folderPaths).toContain('web-assets');
  });

  it('kein Ordner heißt payload oder Resources', () => {
    expect(folderPaths.length).toBeGreaterThan(0);
    for (const path of folderPaths) expect(path.split('/').at(-1)).not.toMatch(FORBIDDEN);
  });

  it('prepare.sh legt die Nutzlast unter web-assets an', () => {
    const prepare = readFileSync(new URL('../prepare.sh', import.meta.url), 'utf8');
    expect(prepare).toContain('out="$here/web-assets"');
  });
});
