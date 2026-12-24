/**
 * Stapel aus Kästen in der Seitenansicht (rein, CHAOS-101, ADR-021 Nachtrag 12): wo ein Kasten
 * aufkommt und ob der Stapel hält. Gerechnet wird mit dem Schwerpunkt von allem, was auf einem
 * Kasten lastet: Liegt er nicht mehr über der Auflage, kippt es dort. Punkte, Wind und wer schuld
 * ist, schreibt jedes Spiel selbst.
 */

export interface StackBlock {
  /** Mitte und Unterkante. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Zwei Kanten auf gleicher Höhe (Rundungsfehler). */
const TOUCH = 1e-3;
/** Weniger Überlappung trägt nicht. */
const GRIP = 0.02;

const overlap = (a: StackBlock, b: StackBlock) =>
  Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);

const over = (a: StackBlock, b: StackBlock) => overlap(a, b) > GRIP;

/** Höhe, auf der ein Kasten der Breite `w` bei `x` aufkommt; `null` = nichts darunter. */
export function landingY(blocks: readonly StackBlock[], x: number, w: number): number | null {
  const falling = { x, w, y: 0, h: 0 };
  const tops = blocks.filter((block) => over(block, falling)).map(({ h, y }) => y + h);
  return tops.length > 0 ? Math.max(...tops) : null;
}

/** Oberkante des Stapels. */
export function stackTop(blocks: readonly StackBlock[]): number {
  return Math.max(0, ...blocks.map(({ h, y }) => y + h));
}

/** Alles, was auf `base` liegt (auch über andere Kästen), samt `base`. */
export function restingOn<T extends StackBlock>(blocks: readonly T[], base: T): T[] {
  const load = new Set([base]);
  for (const block of [...blocks].sort((a, b) => a.y - b.y)) {
    const carried = [...load].some(
      (under) => Math.abs(under.y + under.h - block.y) < TOUCH && over(under, block),
    );
    if (carried) load.add(block);
  }
  return [...load];
}

export interface StackBalance<T> {
  /** Oberster Kasten, der kippt, samt Seite (fällt er, hält der Rest oft wieder); `null` = steht. */
  readonly topples: { readonly block: T; readonly side: 1 | -1 } | null;
  /** Kleinster Abstand des Schwerpunkts zur Kante seiner Auflage (negativ = kippt). */
  readonly slack: number;
  /** Zu welcher Seite es dort am ehesten kippt. */
  readonly side: 1 | -1;
}

/**
 * Prüft den ganzen Stapel. Kästen bei y = 0 stehen auf dem Boden. `sway` schiebt den Schwerpunkt je
 * Höheneinheit zur Seite (Wind).
 */
export function balanceStack<T extends StackBlock>(
  blocks: readonly T[],
  sway = 0,
): StackBalance<T> {
  const load = new Map<T, { weight: number; moment: number }>();
  let topples: StackBalance<T>['topples'] = null;
  let [slack, side]: [number, 1 | -1] = [Infinity, 1];
  // Von oben nach unten: Jeder Kasten gibt sein Gewicht an seine Auflagen weiter.
  for (const block of [...blocks].sort((a, b) => b.y - a.y)) {
    const carried = load.get(block) ?? { weight: 0, moment: 0 };
    const own = block.w * block.h;
    const weight = carried.weight + own;
    const centre = (carried.moment + own * (block.x + sway * (block.y + block.h / 2))) / weight;
    const under =
      block.y < TOUCH
        ? []
        : blocks.filter((o) => Math.abs(o.y + o.h - block.y) < TOUCH && over(o, block));
    const spans = under.map((o) => [
      Math.max(o.x - o.w / 2, block.x - block.w / 2),
      Math.min(o.x + o.w / 2, block.x + block.w / 2),
    ]);
    if (under.length === 0) spans.push([block.x - block.w / 2, block.x + block.w / 2]);
    const left = Math.min(...spans.map(([from = 0]) => from));
    const right = Math.max(...spans.map(([, to = 0]) => to));
    const room = Math.min(centre - left, right - centre);
    const leaning = centre - left < right - centre ? -1 : 1;
    if (room < slack) [slack, side] = [room, leaning];
    if (room < 0) topples ??= { block, side: leaning };
    share(under, block, weight, centre, load);
  }
  return { topples, slack, side };
}

/** Verteilt das Gewicht nach dem Hebel auf die äußeren zwei Auflagen. */
function share<T extends StackBlock>(
  under: readonly T[],
  block: T,
  weight: number,
  centre: number,
  load: Map<T, { weight: number; moment: number }>,
): void {
  const sorted = [...under].sort((a, b) => a.x - b.x);
  const [first] = sorted;
  const last = sorted.at(-1);
  if (!first || !last) return;
  const at = (o: T) =>
    (Math.max(o.x - o.w / 2, block.x - block.w / 2) +
      Math.min(o.x + o.w / 2, block.x + block.w / 2)) /
    2;
  const add = (o: T, part: number, x: number) => {
    const old = load.get(o) ?? { weight: 0, moment: 0 };
    load.set(o, { weight: old.weight + part, moment: old.moment + part * x });
  };
  if (first === last) {
    add(first, weight, centre);
    return;
  }
  const right = Math.max(0, Math.min(1, (centre - at(first)) / (at(last) - at(first))));
  add(first, weight * (1 - right), at(first));
  add(last, weight * right, at(last));
}
