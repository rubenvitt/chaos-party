// Kurzfassung eines macOS-Absturzberichts (`.ips`) für das CI-Protokoll (CHAOS-255): Grund und die obersten
// Aufrufe des abgestürzten Threads.
//   node apps/apple-host/scripts/absturzbericht.mjs <bericht.ips>
import { readFileSync } from 'node:fs';

const text = readFileSync(process.argv[2] ?? '', 'utf8');
// Erste Zeile: Kopf als JSON, danach der Bericht als zweites JSON-Dokument.
const report = JSON.parse(text.slice(text.indexOf('\n') + 1));
console.log('Grund:', JSON.stringify(report.exception), JSON.stringify(report.termination ?? null));
if (report.asi) console.log('Hinweis:', JSON.stringify(report.asi));
const thread = report.threads?.[report.faultingThread ?? 0];
for (const frame of (thread?.frames ?? []).slice(0, 40)) {
  const image = report.usedImages?.[frame.imageIndex]?.name ?? '?';
  console.log(
    `  ${image}  ${frame.symbol ?? '?'}  ${frame.sourceFile ?? ''}:${frame.sourceLine ?? ''}`,
  );
}
