/**
 * Der Würfel auf dem Brett (CHAOS-263): Lage und Drehung je Moment, ohne Babylon und ohne
 * Regeln. Beide Hosts zeichnen dieselbe Bewegung (PC: `createBoardScene.ts`, Apple:
 * `renderState().board.dice`).
 *
 * - `hover`: Der Würfel schwebt neben der Figur am Zug und wartet auf den Wurf.
 * - Schütteln: Der Controller meldet seine Kraft (0…1) mehrmals je Sekunde; der Würfel folgt ihr
 *   geglättet. Bleiben Meldungen aus, beruhigt er sich. Eine KI schüttelt von allein.
 * - `throw`: Mit `dice-rolled` fliegt er im Bogen aufs Feld, prellt zweimal und liegt nach
 *   `DICE_LAND_MS` mit der gewürfelten Seite oben. Die Kraft bestimmt Höhe und Umdrehungen,
 *   nie die Zahl: Die hat der Server ausgelost.
 * - `rest`: Er bleibt kurz liegen und verschwindet.
 *
 * Koordinaten wie das Brett: linkshändig, y oben, die Kamera schaut nach +z (rechts = +x).
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
/** Drehung als Einheitsquaternion. */
export interface Quat extends Vec3 {
  readonly w: number;
}

export interface FrameDie {
  /** 0 oder 1 (zweiter Würfel beim Doppelwürfel). */
  readonly id: number;
  /** Feld, neben dem der Würfel schwebt oder liegt. */
  readonly spaceId: string;
  /** Mitte des Würfels ab der Feldmitte; `y` über der Feldoberfläche. */
  readonly offset: Vec3;
  readonly rotation: Quat;
  readonly scale: number;
}

/** Kantenlänge (Welt-Einheiten). */
export const DIE_SIZE = 0.95;
/** So lange dauert der Wurf bis zum Liegen; erst dann erscheinen Zahl und Meldung. */
export const DICE_LAND_MS = 850;
/** So lange liegt der Würfel danach noch da. */
export const DICE_REST_MS = 1700;
/** Größer und kleiner werden beim Erscheinen und Verschwinden. */
const FADE_MS = 220;
/** Ohne neue Meldung gilt das Schütteln als beendet. */
export const SHAKE_STALE_MS = 500;
/** Halbwertszeit der Glättung: folgt der Hand, ohne zu zucken. */
const POWER_HALF_LIFE_MS = 70;
/** Darunter klappert nichts. */
const RATTLE_MIN_POWER = 0.12;
/** Eine KI schüttelt kurz an, bevor sie wirft. */
const AI_SHAKE_RAMP_MS = 700;
const AI_SHAKE_POWER = 0.65;

/** Seite → Richtung im Würfel; gegenüberliegende Seiten ergeben zusammen 7. */
export const FACE_NORMALS: Readonly<Record<number, Vec3>> = {
  1: { x: 0, y: 1, z: 0 },
  2: { x: 0, y: 0, z: -1 },
  3: { x: 1, y: 0, z: 0 },
  4: { x: -1, y: 0, z: 0 },
  5: { x: 0, y: 0, z: 1 },
  6: { x: 0, y: -1, z: 0 },
};

/** Augen je Seite im Raster −1…1 der beiden Achsen, die in der Seite liegen. */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [-1, 1],
    [0, 0],
    [1, -1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
};

/** Mitten aller 21 Augen auf der Oberfläche eines Würfels mit Kantenlänge 1. */
export function pipCenters(): (Vec3 & { readonly face: number })[] {
  const spread = 0.25;
  return Object.entries(FACE_NORMALS).flatMap(([key, n]) => {
    const face = Number(key);
    return (PIPS[face] ?? []).map(([u, v]) => ({
      face,
      x: n.x !== 0 ? n.x * 0.5 : u * spread,
      y: n.y !== 0 ? n.y * 0.5 : (n.x !== 0 ? u : v) * spread,
      z: n.z !== 0 ? n.z * 0.5 : v * spread,
    }));
  });
}

export function quatMul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function axisAngle(x: number, y: number, z: number, angle: number): Quat {
  const s = Math.sin(angle / 2) / (Math.hypot(x, y, z) || 1);
  return { x: x * s, y: y * s, z: z * s, w: Math.cos(angle / 2) };
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const r = quatMul(quatMul(q, { ...v, w: 0 }), { x: -q.x, y: -q.y, z: -q.z, w: q.w });
  return { x: r.x, y: r.y, z: r.z };
}

/** Kürzester Weg von `a` nach `b` (normalisiertes Mischen genügt für kurze Übergänge). */
function mix(a: Quat, b: Quat, t: number): Quat {
  const sign = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  const x = a.x + (b.x * sign - a.x) * t;
  const y = a.y + (b.y * sign - a.y) * t;
  const z = a.z + (b.z * sign - a.z) * t;
  const w = a.w + (b.w * sign - a.w) * t;
  const n = Math.hypot(x, y, z, w) || 1;
  return { x: x / n, y: y / n, z: z / n, w: w / n };
}

/** Drehung, bei der `face` oben liegt. */
export function faceUp(face: number): Quat {
  switch (face) {
    case 2:
      return axisAngle(1, 0, 0, Math.PI / 2);
    case 3:
      return axisAngle(0, 0, 1, Math.PI / 2);
    case 4:
      return axisAngle(0, 0, 1, -Math.PI / 2);
    case 5:
      return axisAngle(1, 0, 0, -Math.PI / 2);
    case 6:
      return axisAngle(1, 0, 0, Math.PI);
    default:
      return { x: 0, y: 0, z: 0, w: 1 };
  }
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Höhe über der Ruhelage (Anteil der Wurfhöhe) bei 0…1: großer Bogen, dann zwei Hüpfer. */
export function throwHeight(t: number): number {
  const arc = (from: number, to: number) => {
    const s = (t - from) / (to - from);
    return 4 * s * (1 - s);
  };
  if (t < 0.6) return arc(0, 0.6);
  if (t < 0.85) return 0.3 * arc(0.6, 0.85);
  return t < 1 ? 0.08 * arc(0.85, 1) : 0;
}

interface Pose {
  readonly offset: Vec3;
  readonly rotation: Quat;
}

/** Schwebeplatz und Liegeplatz neben der Figur; zwei Würfel stehen nebeneinander. */
function home(id: number, count: number): { hover: Vec3; rest: Vec3 } {
  const x = count > 1 ? 1.35 + id * 1.2 : 1.55;
  return {
    hover: { x, y: 2.1, z: 0 },
    rest: { x: x + 0.15, y: DIE_SIZE / 2, z: count > 1 && id === 1 ? -0.35 : -0.7 },
  };
}

type Phase =
  | { readonly kind: 'hover'; readonly ai: boolean; ageMs: number }
  | {
      readonly kind: 'roll';
      readonly faces: readonly number[];
      readonly power: number;
      readonly from: readonly Pose[];
      ageMs: number;
    };

export interface HoverTarget {
  readonly slot: number;
  readonly spaceId: string;
  readonly ai: boolean;
}

export interface DiceMotion {
  /** Kraft vom Controller; zählt nur, solange der Würfel für diesen Slot schwebt. */
  shake(slot: number, power: number): void;
  /** `target`: wer gerade würfeln darf, sonst `null`. */
  advance(ms: number, target: HoverTarget | null, count: number): void;
  roll(slot: number, spaceId: string, faces: readonly number[]): void;
  clear(): void;
  frame(): readonly FrameDie[];
}

/** `onRattle` meldet jeden Schlag beim Schütteln (Klang), mit der Kraft dieses Moments. */
export function createDiceMotion(onRattle: (power: number) => void = () => undefined): DiceMotion {
  let phase: Phase | null = null;
  let slot = 0;
  let spaceId = '';
  let count = 1;
  let wanted = 0;
  let sinceShakeMs = Infinity;
  let power = 0;
  /** Schüttel-Takt in Umdrehungen; läuft schneller, je kräftiger geschüttelt wird. */
  let beat = 0;
  let turn = 0;

  function hoverPose(id: number): Pose {
    const { hover } = home(id, count);
    const a = beat * 2 * Math.PI + id * 1.9;
    const spin = axisAngle(0.35, 1, 0.2, turn + id * 1.3);
    const wobble = axisAngle(Math.sin(a * 0.5 + 1), 0.3, Math.cos(a), power * 1.1 * Math.sin(a));
    return {
      offset: {
        x: hover.x + power * 0.22 * Math.sin(a),
        y: hover.y + 0.08 * Math.sin(turn * 2.2 + id) + power * 0.42 * Math.cos(a),
        z: hover.z + power * 0.14 * Math.sin(a * 0.5),
      },
      rotation: quatMul(wobble, spin),
    };
  }

  function rollPose(roll: Extract<Phase, { kind: 'roll' }>, id: number): Pose {
    const start = roll.from[id] ?? hoverPose(id);
    const { rest } = home(id, roll.faces.length);
    const t = clamp01(roll.ageMs / DICE_LAND_MS);
    const face = Math.min(6, Math.max(1, roll.faces[id] ?? 1));
    const target = quatMul(axisAngle(0, 1, 0, id === 0 ? 0.28 : -0.34), faceUp(face));
    if (t >= 1) return { offset: rest, rotation: target };
    const go = 1 - (1 - t) ** 2;
    // Der Bogen beginnt in der Hand und endet am Boden; die Wurfkraft hebt ihn an.
    const fall = clamp01(t / 0.6);
    const turns = 1.5 + 2.5 * roll.power;
    const left = turns * 2 * Math.PI * (1 - t) ** 2;
    const tumble = quatMul(axisAngle(-1, 0.25, id === 0 ? -0.5 : 0.6, left), target);
    return {
      offset: {
        x: start.offset.x + (rest.x - start.offset.x) * go,
        y:
          start.offset.y +
          (rest.y - start.offset.y) * fall ** 2 +
          (0.7 + 1.3 * roll.power) * throwHeight(t),
        z: start.offset.z + (rest.z - start.offset.z) * go,
      },
      rotation: mix(start.rotation, tumble, clamp01(roll.ageMs / 140)),
    };
  }

  return {
    shake(from, next) {
      if (phase?.kind !== 'hover' || from !== slot) return;
      wanted = clamp01(next);
      sinceShakeMs = 0;
    },
    advance(ms, target, nextCount) {
      if (phase) phase.ageMs += ms;
      sinceShakeMs += ms;
      if (phase?.kind === 'roll' && phase.ageMs >= DICE_LAND_MS + DICE_REST_MS + FADE_MS) {
        phase = null;
      }
      if (target) {
        if (phase?.kind !== 'hover' || slot !== target.slot || spaceId !== target.spaceId) {
          phase = { kind: 'hover', ai: target.ai, ageMs: 0 };
          slot = target.slot;
          spaceId = target.spaceId;
          power = 0;
          wanted = 0;
          sinceShakeMs = Infinity;
        }
        count = nextCount;
      } else if (phase?.kind === 'hover') {
        phase = null;
      }
      if (phase?.kind !== 'hover') return;
      const goal = phase.ai
        ? AI_SHAKE_POWER * clamp01(phase.ageMs / AI_SHAKE_RAMP_MS)
        : sinceShakeMs < SHAKE_STALE_MS
          ? wanted
          : 0;
      power += (goal - power) * (1 - 0.5 ** (ms / POWER_HALF_LIFE_MS));
      turn += (ms / 1000) * 0.9;
      const before = Math.floor(beat);
      beat += (ms / 1000) * (3 + 4 * power);
      if (Math.floor(beat) !== before && power >= RATTLE_MIN_POWER) onRattle(power);
    },
    roll(from, at, faces) {
      const hovering = phase?.kind === 'hover' && slot === from;
      if (!hovering) power = 0;
      count = faces.length;
      const poses = faces.map((_, id) => hoverPose(id));
      slot = from;
      spaceId = at;
      phase = { kind: 'roll', faces, power, from: poses, ageMs: 0 };
    },
    clear() {
      phase = null;
    },
    frame() {
      const current = phase;
      if (!current) return [];
      const rolling = current.kind === 'roll';
      const n = rolling ? current.faces.length : count;
      const scale = rolling
        ? 1 - clamp01((current.ageMs - DICE_LAND_MS - DICE_REST_MS) / FADE_MS)
        : clamp01(current.ageMs / FADE_MS);
      return Array.from({ length: n }, (_, id) => ({
        id,
        spaceId,
        ...(rolling ? rollPose(current, id) : hoverPose(id)),
        scale,
      }));
    },
  };
}
