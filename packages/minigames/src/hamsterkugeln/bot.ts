/**
 * Bot für Hamsterkugeln (Figuren-Bot wie Eiswürfel-Sumo): rollt zum günstigsten Korn, um das Podest
 * herum und mit Gegenlenken gegen den eigenen Schwung. Wer aufpasst, nimmt Anlauf zur Nuss und
 * weicht schnelleren Kugeln aus.
 */
import {
  aim,
  distance,
  pawnBotDriver,
  pawnSkillForStrength,
  wayAround,
  type PawnBotSkill,
  type PawnBotView,
  type PawnDecision,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameBotDriver, MinigameBotOptions, MinigameRng } from '@chaos-party/minigame-sdk';
import type { HamsterLogic } from './logic.ts';
import { HAMSTER_RULES, RAMPS } from './logic.ts';

const R = HAMSTER_RULES;

export interface HamsterPawn extends PawnBotView {
  readonly y: number;
}

export interface HamsterView {
  readonly pawns: readonly HamsterPawn[];
  readonly grains: readonly Point[];
  readonly nut: boolean;
}

export type HamsterStrategy = 'normal' | 'rammer' | 'nuss';

/** Was am Bildschirm zu sehen ist. */
export function hamsterView(logic: HamsterLogic): HamsterView {
  const now = logic.clock.time;
  return {
    pawns: logic.balls.map(({ slot, x, y, z, vx, vz }) => {
      return { slot, x, y, z, vx, vz, out: false, canDash: false };
    }),
    grains: logic.grains.filter(({ from }) => now >= from).map(({ x, z }) => ({ x, z })),
    nut: logic.nut,
  };
}

export function hamsterDecision(
  me: HamsterPawn,
  view: HamsterView,
  skill: PawnBotSkill,
  rng: MinigameRng,
  strategy: HamsterStrategy = 'normal',
): PawnDecision {
  const others = view.pawns.filter(({ slot }) => slot !== me.slot);
  // Könner lenken gegen den eigenen Schwung, Neulinge zielen auf das Korn und rutschen vorbei.
  const brake = skill.aware ? 0.55 - skill.noise * 0.8 : 0.1;
  const to = (goal: Point) =>
    aim(goal.x - me.x - me.vx * brake, goal.z - me.z - me.vz * brake, skill.noise, rng);
  if (strategy === 'rammer') {
    const prey = [...others].sort((a, b) => distance(me, a) - distance(me, b))[0];
    return prey ? to(prey) : { x: 0, y: 0, dash: false };
  }
  const nut = view.nut && (strategy === 'nuss' || skill.aware) ? nutWay(me) : null;
  if (nut && (strategy === 'nuss' || nut.cost < 4.5)) return to(nut.goal);
  let [best, bestCost]: [Point | null, number] = [null, Infinity];
  for (const grain of view.grains) {
    const way = wayAround(me, grain, [RAMPS], R.radius);
    const drift = { x: me.x + me.vx * brake, z: me.z + me.vz * brake };
    const rival = others.some((other) => distance(other, grain) < distance(me, grain) - 0.4);
    const cost =
      distance(drift, way) +
      distance(way, grain) +
      (rival && skill.aware ? 2.5 : 0) +
      rng.next() * skill.noise * 4;
    if (cost < bestCost) [best, bestCost] = [way, cost];
  }
  return best ? to(best) : aim(-me.x, -me.z, skill.noise, rng, 0.4);
}

/** Weg zur Nuss: erst vor eine Rampe, dann mit vollem Schwung hinauf. */
function nutWay(me: HamsterPawn): { goal: Point; cost: number } {
  const side = me.x < 0 ? -1 : 1;
  const up = me.y > R.radius + 0.15;
  const lined = Math.abs(me.z) < 0.55 && Math.abs(me.x) > R.podium.half - 0.2;
  if (up || lined) return { goal: { x: -side * 0.6, z: 0 }, cost: 1 };
  const foot = { x: side * (RAMPS.halfX + 1.1), z: 0 };
  return { goal: foot, cost: distance(me, foot) + 2 };
}

/** Laufzeit-Bot für einen KI-Platz. */
export function createHamsterBot(
  options: MinigameBotOptions,
  observe: () => HamsterLogic | null,
): MinigameBotDriver {
  const skill = pawnSkillForStrength(options.strength, options.style);
  return pawnBotDriver(options.slot, skill, () => {
    const logic = observe();
    const view = logic && hamsterView(logic);
    const me = view?.pawns.find((pawn) => pawn.slot === options.slot);
    return view && me ? hamsterDecision(me, view, skill, options.rng) : null;
  });
}

/** Eindringlinge der Fairness-Prüfung (`havokHarness`). */
export const HAMSTER_INTRUDERS = [
  { id: 'rammer', label: 'Rammt immer die nächste Kugel' },
  { id: 'nuss', label: 'Will nur die goldene Nuss' },
] satisfies { id: HamsterStrategy; label: string }[];
