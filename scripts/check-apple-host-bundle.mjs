// Budget und Sauberkeit des JS-Kerns für JavaScriptCore (CHAOS-139, ADR-019 §2): Swift lädt
// `apps/apple-host/dist/chaos-host.js` beim Start in ein JSContext; auf der Apple TV zählt jedes
// MB beim Parsen (EXP-024: Laden ≈ 0,5 s). Läuft nach `pnpm build`, wie `check-host-bundle.mjs`.
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/**
 * Größenplan bis 200 Minispiele (CHAOS-252, ADR-019 Nachtrag): Kern 3584 KiB + 200 × 11,5 KiB
 * = 5888 KiB. Alle Spiele bleiben in einem Bündel; geladen wird es einmal beim Start.
 */
const BUDGET_BYTES = 5.75 * 1024 * 1024;
/** Alles außer den Minispiel-Ordnern: Babylon-Kern, zod, Server, Regeln, Baukasten, Host-Logik. */
const CORE_BUDGET_BYTES = 3.5 * 1024 * 1024;
/** Je Minispiel-Ordner; Wellen-Spiele brauchen rund 10 KiB. Mehr gehört in den Baukasten. */
const MINIGAME_BUDGET_BYTES = 16 * 1024;
/** Spiele aus der Zeit vor dem Baukasten (CHAOS-87). */
const LARGE_MINIGAME_BUDGET_BYTES = 40 * 1024;
/** Schnellfeuer sind zehn Mikro-Spiele in einem Ordner (CHAOS-113): rund 5 KiB je Spiel. */
const COLLECTION_BUDGET_BYTES = 56 * 1024;
const COLLECTION = 'schnellfeuer';
const LARGE_MINIGAMES = new Set([
  'kruemel-kehraus',
  'kuckucks-klatsche',
  'pudding-gerangel',
  'sockenregen',
  'wackelturm',
]);
const PLANNED_MINIGAMES = 200;
/** Havok kommt als eigene Datei; Wachstum hier hieße ein Versionssprung. */
const WASM_BUDGET_BYTES = 2.5 * 1024 * 1024;
/**
 * Was in JavaScriptCore nicht existiert und im Bündel nicht vorkommen darf: Node-Module, `ws`
 * (Socket-Adapter des PC-Servers) und ESM-Reste (`import.meta`, das IIFE lädt kein Modul).
 */
const FORBIDDEN = [
  { marker: 'node:crypto', why: 'node:crypto muss per Alias auf src/nodeCrypto.ts zeigen' },
  { marker: 'require("node:', why: 'Node-Modul im Bündel' },
  { marker: 'WebSocketServer', why: '`ws` aus apps/server/src/socket.ts mitgebündelt' },
  { marker: 'import.meta', why: 'ESM-Rest im IIFE' },
];

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'apple-host', 'dist');
let code;
try {
  code = readFileSync(join(dist, 'chaos-host.js'));
} catch {
  console.error('apps/apple-host/dist/chaos-host.js fehlt – vorher `pnpm build` ausführen.');
  process.exit(1);
}
/** @type {{ outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }> }} */
let meta;
try {
  meta = JSON.parse(readFileSync(join(dist, 'chaos-host.meta.json'), 'utf8'));
} catch {
  console.error('apps/apple-host/dist/chaos-host.meta.json fehlt – vorher `pnpm build` ausführen.');
  process.exit(1);
}
let wasm = 0;
try {
  wasm = statSync(join(dist, 'HavokPhysics.wasm')).size;
} catch {
  console.error('apps/apple-host/dist/HavokPhysics.wasm fehlt – vorher `pnpm build` ausführen.');
  process.exit(1);
}

/** @param {number} bytes */
const kib = (bytes) => `${(bytes / 1024).toFixed(0)} KiB`;
console.log(
  `Apple-Host-Bündel: ${kib(code.length)} (gzip ${kib(gzipSync(code).length)}), Budget ${kib(BUDGET_BYTES)}; ` +
    `Havok ${kib(wasm)}, Budget ${kib(WASM_BUDGET_BYTES)}`,
);

/** Bytes je Minispiel-Ordner @type {Map<string, number>} */
const minigames = new Map();
for (const output of Object.values(meta.outputs)) {
  for (const [file, { bytesInOutput }] of Object.entries(output.inputs)) {
    const id = /packages\/minigames\/src\/([^/]+)\//.exec(file)?.[1];
    if (id) minigames.set(id, (minigames.get(id) ?? 0) + bytesInOutput);
  }
}
const minigameBytes = [...minigames.values()].reduce((sum, bytes) => sum + bytes, 0);
const coreBytes = code.length - minigameBytes;
// Prognose mit dem Median der Baukasten-Spiele: Die großen alten kommen nicht mehr dazu, und die
// winzigen Testspiele (pump-*) sollen sie nicht schönrechnen.
const kitSizes = [...minigames]
  .filter(([id]) => !LARGE_MINIGAMES.has(id) && id !== COLLECTION)
  .map(([, bytes]) => bytes)
  .sort((a, b) => a - b);
const kitMedian = kitSizes[Math.floor(kitSizes.length / 2)] ?? 0;
const forecast = code.length + Math.max(0, PLANNED_MINIGAMES - minigames.size) * kitMedian;
console.log(
  `  Kern ${kib(coreBytes)}, Budget ${kib(CORE_BUDGET_BYTES)}; ${minigames.size} Minispiel-Ordner ` +
    `${kib(minigameBytes)}; Prognose bei ${PLANNED_MINIGAMES} Spielen ${kib(forecast)}`,
);

let failed = false;
if (minigames.size === 0) {
  console.error('Kein Minispiel im Metafile gefunden – Pfad in diesem Skript prüfen.');
  failed = true;
}
if (coreBytes > CORE_BUDGET_BYTES) {
  console.error(`Kern über Budget: ${kib(coreBytes)} > ${kib(CORE_BUDGET_BYTES)}.`);
  failed = true;
}
for (const [id, bytes] of minigames) {
  const budget =
    id === COLLECTION
      ? COLLECTION_BUDGET_BYTES
      : LARGE_MINIGAMES.has(id)
        ? LARGE_MINIGAME_BUDGET_BYTES
        : MINIGAME_BUDGET_BYTES;
  if (bytes > budget) {
    console.error(`Minispiel ${id} über Budget: ${kib(bytes)} > ${kib(budget)}.`);
    failed = true;
  }
}
if (code.length > BUDGET_BYTES) {
  console.error(`Apple-Host-Bündel über Budget: ${kib(code.length)} > ${kib(BUDGET_BYTES)}.`);
  failed = true;
}
if (wasm > WASM_BUDGET_BYTES) {
  console.error(`HavokPhysics.wasm über Budget: ${kib(wasm)} > ${kib(WASM_BUDGET_BYTES)}.`);
  failed = true;
}
const text = code.toString('utf8');
for (const { marker, why } of FORBIDDEN) {
  if (text.includes(marker)) {
    console.error(`Verbotenes im Apple-Host-Bündel (${marker}): ${why}.`);
    failed = true;
  }
}
if (failed) process.exit(1);
