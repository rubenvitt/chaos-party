/**
 * Bot für Gartenzaun: sucht ein Rechteck, das viele fremde oder freie Felder bringt und schnell zu
 * umlaufen ist, und steckt es Ecke für Ecke ab. Schwache Bots nehmen oft irgendeins und stecken die
 * Pfosten ungenau.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { ZAUN_RULES, ZaunLogic, type Fencer } from './logic.ts';

const { cols, rows } = ZAUN_RULES;
/** Breite, Tiefe und Pfosten eines Rechtecks (Kanten über 3 brauchen einen Pfosten mehr). */
const SHAPES = [
  [2, 2],
  [3, 2],
  [2, 3],
  [3, 3],
  [6, 2],
  [6, 3],
  [3, 6],
] as const;

export class ZaunBot extends KitBot<ZaunLogic> {
  private plan: Point[] = [];
  /** Nächste Ecke des Plans und so viele Pfosten sollten stehen. */
  private next = 0;
  private standing = 0;

  act(game: ZaunLogic): BotAction | null {
    const me = game.fencer(this.slot);
    if (!me || !this.looks()) return null;
    // Zaun weg (gefressen, geschlossen) oder zu weit gegriffen: neu planen.
    if (this.plan.length === 0 || me.posts.length < this.standing) {
      this.plan = this.choose(game, me);
      this.next = 0;
      this.decisions++;
    }
    this.standing = me.posts.length;
    const target = this.plan[this.next] ?? me.posts[0];
    if (!target) {
      this.plan = [];
      return null;
    }
    const stick = stickOnto(me, target, this.profile, this.rng, ZAUN_RULES.speed);
    if (distance(me, target) > 0.4) {
      // Fehlstart: steckt unterwegs schon einen Pfosten.
      const rash = this.rng.next() < this.profile.falseStart * 0.04;
      return rash ? { stick, press: ['a'] } : { stick };
    }
    if (this.rng.next() < this.profile.lapse) return { stick };
    this.decisions++;
    this.next++;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private choose(game: ZaunLogic, me: Fencer): Point[] {
    const options: { corners: readonly Point[]; start: number; value: number }[] = [];
    const left = game.clock.remainingS * ZAUN_RULES.speed * 0.85;
    for (const { corners, cells, length } of FENCES) {
      const start = nearestIndex(corners, me);
      const way = distance(corners[start] ?? me, me) + length;
      if (way > left) continue;
      let gain = 0;
      for (const cell of cells) {
        const owner = game.garden.at(cell);
        gain += owner === this.slot ? 0 : owner === 0 ? 1 : 1.25;
      }
      options.push({ corners, start, value: gain / (way + 3) });
    }
    if (options.length === 0) return [{ x: 0, z: 0 }];
    const { corners, start } =
      this.rng.next() > this.profile.judgement
        ? this.rng.pick(options)
        : options.reduce((best, option) => (option.value > best.value ? option : best));
    return [...corners.slice(start), ...corners.slice(0, start)];
  }
}

function outline(x: number, z: number, w: number, h: number): Point[] {
  const midX = w > 3 ? [{ x: x + w / 2, z }] : [];
  const midZ = h > 3 ? [{ x: x + w, z: z + h / 2 }] : [];
  return [
    { x, z },
    ...midX,
    { x: x + w, z },
    ...midZ,
    { x: x + w, z: z + h },
    ...midX.map((p) => ({ x: p.x, z: z + h })),
    { x, z: z + h },
    ...midZ.map((p) => ({ x, z: p.z })),
  ];
}

/** Alle Zäune, die in den Garten passen, einmal ausgerechnet. */
const FENCES = SHAPES.flatMap(([w, h]) => {
  const fences: { corners: Point[]; cells: number[]; length: number }[] = [];
  for (let x = -cols / 2; x + w <= cols / 2; x++) {
    for (let z = -rows / 2; z + h <= rows / 2; z++) {
      const cells = Array.from(
        { length: w * h },
        (_, n) => (z + rows / 2 + Math.floor(n / w)) * cols + x + cols / 2 + (n % w),
      );
      fences.push({ corners: outline(x, z, w, h), cells, length: 2 * (w + h) });
    }
  }
  return fences;
});

function nearestIndex(corners: readonly Point[], me: Point): number {
  let best = 0;
  let bestGap = Infinity;
  for (const [index, { x, z }] of corners.entries()) {
    const gap = (x - me.x) ** 2 + (z - me.z) ** 2;
    if (gap < bestGap) [best, bestGap] = [index, gap];
  }
  return best;
}

export const ZAUN_BOT_ADAPTER = kitBotAdapter(ZaunLogic, ZaunBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.plant(slot);
  },
});

export const ZAUN_INTRUDERS = [
  // Läuft immer dasselbe kleine Quadrat ab.
  kitIntruder<ZaunLogic>('quadrat', 'Kleines Quadrat', (game, slot) => {
    const angle = Math.floor(game.clock.time * 2.1 + slot) * (Math.PI / 2);
    return {
      stick: { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)) },
      ...(Math.round(game.clock.time * 60) % 29 === 0 ? { press: ['a'] as const } : {}),
    };
  }),
];
