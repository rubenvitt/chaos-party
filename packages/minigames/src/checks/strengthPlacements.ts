/**
 * EXP-045 (CHAOS-183), Teil 1: Wie stark wirkt das Können je Minispiel auf die Platzierung?
 *
 * Gemessen wird auf dem echten Minispiel-Modul headless mit vier Bots. Können ist die Skala der
 * Fairness-Messung (EXP-005): 0 = Neuling, 0,5 = Normal, 1 = Profi. Sie gilt für KI **und**
 * Mensch-Näherung, weil es keine gemessenen Menschen gibt.
 *
 * - `placementRun`: ein Platz mit Können `skill` gegen drei normale → mittlerer Platz, Siegquote.
 * - `fitSkill`: Partien mit zufälligem Können je Platz; daraus je Spiel zwei Zahlen
 *   (`low`, `high`), so dass P(a vor b) = 1 / (1 + e^(θb − θa)) mit θ(0) = −low, θ(0,5) = 0,
 *   θ(1) = high. Damit rechnet die Partie-Simulation in game-core (`MINIGAME_SKILL`).
 */
import type { Slot } from '@chaos-party/minigame-sdk';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { runMinigameHeadless } from '@chaos-party/minigame-sdk/testing';
import { getMinigameModule } from '../index.ts';

const SLOTS: readonly Slot[] = [1, 2, 3, 4];

/** Eine Partie mit Können je Platz (Index 0 = Platz 1) → Plätze in derselben Reihenfolge. */
export async function playSkills(
  id: string,
  seed: number,
  skills: readonly number[],
): Promise<readonly number[]> {
  const module = getMinigameModule(id);
  if (!module) throw new Error(`Minispiel ${id} fehlt`);
  const run = await runMinigameHeadless(module, {
    players: 4,
    seed,
    bots: SLOTS.map((slot, index) => ({ slot, strength: skills[index] ?? 0.5 })),
  });
  const placements = run.outcome?.result.placements;
  if (!placements) throw new Error(`${id}: kein Ergebnis (Seed ${String(seed)})`);
  return SLOTS.map((slot) => {
    const place = placements.find((entry) => entry.slot === slot)?.place;
    if (place === undefined) throw new Error(`${id}: Platz ${String(slot)} fehlt`);
    return place;
  });
}

export interface PlacementRun {
  readonly skill: number;
  readonly seeds: number;
  /** Mittlerer Platz, geteilte Plätze gemittelt (vier gleich gute = 2,5). */
  readonly meanPlace: number;
  /** Siegquote, geteilte Siege anteilig (vier gleich gute = 0,25). */
  readonly wins: number;
}

/** Ein Platz mit Können `skill` gegen drei normale; der Sitz wechselt je Seed. */
export async function placementRun(
  id: string,
  skill: number,
  seeds: number,
): Promise<PlacementRun> {
  let placeSum = 0;
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const seat = seed % 4;
    const places = await playSkills(
      id,
      seed,
      SLOTS.map((_, index) => (index === seat ? skill : 0.5)),
    );
    const own = places[seat] ?? 4;
    const ties = places.filter((place) => place === own).length;
    placeSum += own + (ties - 1) / 2;
    if (own === 1) wins += 1 / ties;
  }
  return { skill, seeds, meanPlace: placeSum / seeds, wins: wins / seeds };
}

export interface SkillFit {
  /** Abstand Neuling → Normal bzw. Normal → Profi in Logit-Einheiten. */
  readonly low: number;
  readonly high: number;
  /** Ausgewertete Paarvergleiche. */
  readonly pairs: number;
}

const LEVELS = [0, 0.5, 1] as const;

/** Können-Wirkung eines Spiels schätzen (Paarvergleiche, Gradientenaufstieg). */
export async function fitSkill(id: string, seeds: number): Promise<SkillFit> {
  // wins[a][b]: Können-Stufe a vor Stufe b (Gleichstand halb)
  const wins = LEVELS.map(() => LEVELS.map(() => 0));
  let pairs = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const rng = createMinigameRng((seed * 7919 + 17) >>> 0);
    const levels = SLOTS.map(() => Math.min(2, Math.floor(rng.next() * 3)));
    const places = await playSkills(
      id,
      10_000 + seed,
      levels.map((level) => LEVELS[level] ?? 0.5),
    );
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 4; b++) {
        const [la = 0, lb = 0, pa = 0, pb = 0] = [levels[a], levels[b], places[a], places[b]];
        if (la === lb) continue;
        pairs += 1;
        const score = pa === pb ? 0.5 : pa < pb ? 1 : 0;
        const [rowA, rowB] = [wins[la], wins[lb]];
        if (!rowA || !rowB) continue;
        rowA[lb] = (rowA[lb] ?? 0) + score;
        rowB[la] = (rowB[la] ?? 0) + 1 - score;
      }
    }
  }
  const theta = [0, 0, 0];
  for (let step = 0; step < 4000; step++) {
    const gradient = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        if (a === b) continue;
        const won = wins[a]?.[b] ?? 0;
        const total = won + (wins[b]?.[a] ?? 0);
        const expected = total / (1 + Math.exp((theta[b] ?? 0) - (theta[a] ?? 0)));
        gradient[a] = (gradient[a] ?? 0) + won - expected;
      }
    }
    // Schwache Bremse (eine gedachte halbe Partie), damit 100-%-Spiele endlich bleiben.
    for (const i of [0, 2]) {
      const value = theta[i] ?? 0;
      theta[i] = value + ((gradient[i] ?? 0) - 0.05 * value) * (2 / Math.max(1, pairs));
    }
  }
  return { low: -(theta[0] ?? 0), high: theta[2] ?? 0, pairs };
}
