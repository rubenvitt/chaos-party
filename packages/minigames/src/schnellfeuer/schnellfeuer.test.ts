import { lineup, matchMetrics, runBotMatch, type PlayerCount } from '@chaos-party/minigame-kit';
import {
  checkCue,
  checkInfo,
  checkResult,
  createMinigameRng,
  type MinigameCue,
  type Slot,
} from '@chaos-party/minigame-sdk';
import { EMPTY_RESIDUE, runMinigameHeadless } from '@chaos-party/minigame-sdk/testing';
import { describe, expect, it } from 'vitest';
import { getMinigameInfo, getSteckbrief, RAPID_FIRE_ID, ROTATION } from '../catalog.ts';
import { getMinigameModule } from '../index.ts';
import { checkFairness, measureFairness } from '../checks/fairness.ts';
import { SCHNELLFEUER_BOT_ADAPTER, SCHNELLFEUER_FAIRNESS } from './bot.ts';
import { SCHNELLFEUER_INFO } from './info.ts';
import { BUTTERSEITE, BUTTERSEITE_RULES } from './butterseite.ts';
import {
  ANNOUNCE_S,
  CHAIN_LENGTH,
  CHAIN_MAX_MS,
  CHAIN_MIN_MS,
  chainMs,
  drawChain,
  SchnellfeuerChain,
} from './chain.ts';
import { CHEESE } from './cheese.ts';
import { checkMicroInfo, type MicroGame } from './micro.ts';
import { KUCHEN, MICRO_POOL, SPAGHETTI, WECKER, WeckerGame } from './micros.ts';
import { NIESEN, NIESEN_RULES } from './niesen.ts';
import { SCHLEIFE, SCHLEIFE_RULES } from './schleife.ts';
import { SCHLUESSEL } from './schluessel.ts';
import { MICRO_VIEWS } from './views.ts';

const STEP = 1 / 60;

function run(game: MicroGame, act?: (game: MicroGame) => void): void {
  for (let i = 0; i < 60 * 10 && !game.finished; i++) {
    act?.(game);
    game.step(STEP);
  }
}

describe('Mikro-Vorrat – Vertrag', () => {
  it.each(MICRO_POOL.map((micro) => [micro.info.id, micro] as const))(
    '%s hält den Mikro-Vertrag (5–8 s, Bildwort) und hat eine Ansicht',
    (_id, micro) => {
      expect(checkMicroInfo(micro.info)).toEqual({ ok: true });
      expect(MICRO_VIEWS[micro.info.id]).toBeDefined();
    },
  );

  it('je Mikro-Spiel ein anderes Bildwort und eine andere Skizze', () => {
    expect(new Set(MICRO_POOL.map((m) => m.info.word)).size).toBe(MICRO_POOL.length);
    expect(new Set(MICRO_POOL.map((m) => m.info.sketch)).size).toBe(MICRO_POOL.length);
  });

  it('lehnt zu lange Mikro-Spiele und Anleitungen statt Bildwort ab', () => {
    expect(checkMicroInfo({ ...WECKER.info, durationMs: 9_000 }).ok).toBe(false);
    expect(checkMicroInfo({ ...WECKER.info, word: 'Drück A, wenn es klingelt' }).ok).toBe(false);
  });

  it('jedes Mikro-Spiel endet ohne Eingaben nach seiner Zeit, ohne Punkte', () => {
    for (const micro of MICRO_POOL) {
      for (let seed = 1; seed <= 30; seed++) {
        const game = micro.create([1, 2, 3], createMinigameRng(seed));
        run(game);
        expect(game.finished).toBe(true);
        expect(game.time).toBeLessThanOrEqual(micro.info.durationMs / 1000 + STEP);
        expect(game.scores().every((entry) => entry.score === 0)).toBe(true);
      }
    }
  });

  it('kurze Zustände passen in den HUD (≤ 16 Zeichen), auch im Gewusel', () => {
    for (const micro of MICRO_POOL) {
      const rng = createMinigameRng(9);
      run(micro.create([1, 2], createMinigameRng(5)), (game) => {
        if (rng.next() < 0.1) game.press(1, 'a');
        if (rng.next() < 0.1) game.stick(2, rng.next() * 2 - 1, rng.next() * 2 - 1);
        for (const slot of [1, 2] as const) {
          expect(game.status(slot)?.length ?? 0).toBeLessThanOrEqual(16);
        }
      });
    }
  });
});

describe('Mikro-Spiele – Regeln', () => {
  it('Wecker: zu früh drücken verliert, nach dem Klingeln zählt die Reaktion', () => {
    const game = new WeckerGame([1, 2, 3], createMinigameRng(2));
    game.press(1, 'a');
    run(game, (g) => {
      const wecker = g as WeckerGame;
      if (wecker.ringing && wecker.time > wecker.ringAt + 0.2) g.press(2, 'a');
      if (wecker.ringing && wecker.time > wecker.ringAt + 0.5) g.press(3, 'a');
    });
    const scores = new Map(game.scores().map((entry) => [entry.slot, entry.score]));
    expect(scores.get(1)).toBe(0);
    expect(game.status(1)).toBe('zu früh!');
    expect(scores.get(2)).toBeGreaterThan(scores.get(3) ?? 0);
    expect(game.finished).toBe(true);
  });

  it('Spaghetti: Hämmern spritzt Soße, gleichmäßiger Takt leert den Teller', () => {
    const game = SPAGHETTI.create([1, 2], createMinigameRng(1));
    run(game, (g) => {
      const frame = Math.round(g.time * 60);
      if (frame % 8 === 0) g.press(1, 'a');
      if (frame % 2 === 0) g.press(2, 'a');
    });
    const [one, two] = game.scores();
    expect(game.status(1)).toBe('leer!');
    expect(one?.score).toBeGreaterThan(two?.score ?? 0);
  });

  it('Kuchen: ein Schnitt, Punkte nach Gleichheit der Hälften', () => {
    const game = KUCHEN.create([1, 2], createMinigameRng(3));
    game.press(2, 'a');
    game.press(2, 'a');
    run(game, (g) => {
      const kuchen = g as typeof game;
      const knife = kuchen.cutters.get(1)?.knife ?? 0;
      kuchen.stick(1, (kuchen.cakeAt(kuchen.time) - knife) * 8, 0);
      if (kuchen.time > 2 && Math.abs(kuchen.cakeAt(kuchen.time) - knife) < 0.03) {
        kuchen.press(1, 'a');
      }
    });
    expect(game.accuracy(1)).toBeGreaterThan(85);
    expect(game.accuracy(2)).not.toBeNull();
    expect(game.finished).toBe(true);
  });

  it('Nicht niesen: nur das Taschentuch zählt, ein Nieser trifft alle anderen kurz', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { things } = NIESEN.create([1], createMinigameRng(seed));
      const spots = things.flatMap((thing, index) => (thing === 'taschentuch' ? [index] : []));
      expect(spots).toHaveLength(NIESEN_RULES.tissues);
      expect(spots[0]).toBeGreaterThan(0);
      expect(spots.every((spot, n) => n === 0 || spot - (spots[n - 1] ?? 0) >= 2)).toBe(true);
    }
    const game = NIESEN.create([1, 2, 3], createMinigameRng(2));
    let splashed = false;
    run(game, () => {
      const thing = game.things[game.shown()];
      if (thing === 'taschentuch') game.press(1, 'a');
      if (thing === undefined || splashed) return;
      if (thing !== 'taschentuch') {
        game.press(2, 'a');
        splashed = true;
        expect(game.sneezing(2)).toBe(true);
        expect([game.wet(1), game.wet(3)]).toEqual([true, true]);
      }
    });
    expect(game.noses.get(1)?.hits).toBe(NIESEN_RULES.tissues);
    expect(game.scores().map(({ score }) => score > 0)).toEqual([true, false, false]);
  });

  it('Schlüsselloch: treffen öffnet, daneben klemmt, blind geradeaus öffnet nie', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = SCHLUESSEL.create([1, 2], createMinigameRng(seed));
      run(game, () => {
        const lane = game.lanes.get(1);
        if (!lane) return;
        const diff = game.lockAt(1, game.time) - lane.x;
        game.stick(1, diff * 12, Math.abs(diff) < 0.08 || lane.y < 0.4 ? 1 : 0);
        game.stick(2, 0, 1);
      });
      expect(game.status(1)).toBe('offen!');
      expect(game.lanes.get(2)).toMatchObject({ opened: 0 });
      expect(game.lanes.get(2)?.misses).toBeGreaterThan(2);
    }
  });

  it('Butterseite: Gegenhalten landet oben, die Katze schlägt nur nach Butter', () => {
    let hits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = BUTTERSEITE.create([1, 2], createMinigameRng(seed));
      run(game, () => {
        const bread = game.breads.get(1);
        if (!bread) return;
        game.stick(1, -(bread.angle * 2 + bread.spin * 0.5), 0);
        if (bread.catHit) hits++;
        expect(game.breads.get(2)?.catHit).toBe(false);
      });
      const [one, two] = game.scores();
      expect(one?.score).toBeGreaterThan(BUTTERSEITE_RULES.slices * 85);
      expect(two?.score).toBe(0);
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('Schleife: Richtung wählt den Schnürsenkel, stures Weiterkurbeln macht Knoten', () => {
    const game = SCHLEIFE.create([1, 2], createMinigameRng(6));
    expect(game.need.left + game.need.right).toBeCloseTo(SCHLEIFE_RULES.turns);
    let angle = 0;
    run(game, () => {
      angle += (game.progress(1, 'right') < 1 ? 1 : -1) * 0.2;
      game.stick(1, Math.sin(angle), Math.cos(angle));
      const same = game.time * 12;
      game.stick(2, Math.sin(same), Math.cos(same));
    });
    expect(game.status(1)).toBe('gebunden!');
    expect(game.shoes.get(1)?.knots).toBe(0);
    expect(game.shoes.get(2)?.knots).toBeGreaterThan(0);
    expect(game.progress(2, 'left')).toBe(0);
  });

  it('Cheese: zwei Finten, zum Schluss ein Blitz; frisches Lächeln schlägt müdes', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { raises, info } = CHEESE.create([1], createMinigameRng(seed));
      expect(raises.filter(({ flash }) => flash)).toHaveLength(2);
      expect(raises).toHaveLength(4);
      expect(raises.at(-1)?.flash).toBe(true);
      expect((raises.at(-1)?.endAt ?? 99) + 0.3).toBeCloseTo(info.durationMs / 1000);
    }
    const game = CHEESE.create([1, 2, 3], createMinigameRng(3));
    run(game, () => {
      const left = game.raise?.flash ? game.raise.endAt - game.time : Infinity;
      if (left < 0.1 && !game.smiling(1)) game.press(1, 'a');
      if (left < 0.6 && !game.smiling(2)) game.press(2, 'a');
      // Dauerdrücken ermüdet: nach dem ersten Lächeln kommt keins mehr.
      game.press(3, 'a');
    });
    const [fresh, tired, masher] = game.scores();
    expect(fresh?.score).toBeGreaterThan(tired?.score ?? 0);
    expect(tired?.score).toBeGreaterThan(0);
    expect(masher?.score).toBe(0);
  });
});

describe('Schnellfeuer-Kette', () => {
  it('zieht fünf verschiedene Mikro-Spiele per Seed', () => {
    const order = drawChain(createMinigameRng(7));
    expect(order).toHaveLength(CHAIN_LENGTH);
    expect(new Set(order.map((m) => m.info.id)).size).toBe(CHAIN_LENGTH);
    expect(drawChain(createMinigameRng(7))).toEqual(order);
  });

  it('Bildwort vor jedem Spiel sperrt Knöpfe; Punkte je Platz über alle fünf', () => {
    const slots: Slot[] = [1, 2, 3, 4];
    const chain = new SchnellfeuerChain(slots, createMinigameRng(11), CHAIN_MAX_MS);
    const names = new Map(slots.map((slot) => [slot, `Spieler ${String(slot)}`]));
    expect(chain.banner(names)).toMatch(/^1\/5 .+ [A-ZÄÖÜ]+!$/);
    let starts = 0;
    let ends = 0;
    while (!chain.finished && chain.time < 60) {
      if (chain.phase === 'announce') chain.press(1, 'a');
      for (const event of chain.step(STEP)) {
        if (event.type === 'start') {
          starts++;
          expect(chain.time).toBeGreaterThanOrEqual(ANNOUNCE_S - 1e-6);
        }
        if (event.type === 'end') ends++;
      }
      expect(chain.banner(names)?.length ?? 0).toBeLessThanOrEqual(32);
    }
    expect(chain.finished).toBe(true);
    expect([starts, ends]).toEqual([5, 5]);
    // Ohne Eingaben hat niemand etwas: alle gleichauf mit 0 Punkten, niemand gewinnt.
    expect(chain.totals.placements().every((entry) => entry.place === 1)).toBe(true);
    expect(chain.time * 1000).toBeLessThanOrEqual(CHAIN_MAX_MS);
    // Der Steckbrief nennt die Länge als Zahl (CHAOS-258).
    expect(SCHNELLFEUER_INFO.durationMs).toBe(CHAIN_MAX_MS);
  });

  it('Leerlauf dauert genau so lang wie die gezogene Kette, nie länger als der Steckbrief', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const chain = new SchnellfeuerChain([1, 2], createMinigameRng(seed), CHAIN_MAX_MS);
      const planned = chainMs(chain.order);
      while (!chain.finished) chain.step(STEP);
      expect(chain.time * 1000).toBeLessThanOrEqual(planned + 100);
      expect(chain.time * 1000).toBeGreaterThan(planned - 100);
      expect(planned).toBeGreaterThanOrEqual(CHAIN_MIN_MS);
      expect(planned).toBeLessThanOrEqual(CHAIN_MAX_MS);
    }
  });

  it('jedes Mikro-Spiel des Vorrats kommt in der Ziehung vor', () => {
    const drawn = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      for (const micro of drawChain(createMinigameRng(seed))) drawn.add(micro.info.id);
    }
    expect(drawn.size).toBe(MICRO_POOL.length);
  });

  it('Controller-Hinweis wechselt mit dem Bildwort und bleibt bis zum nächsten (CHAOS-231)', () => {
    const chain = new SchnellfeuerChain([1, 2], createMinigameRng(11), CHAIN_MAX_MS);
    const seen: { step: number; phase: string }[] = [];
    let last = -1;
    while (!chain.finished) {
      const cue = chain.cue();
      expect(cue).not.toBeNull();
      if (!cue) break;
      expect(checkCue(cue, SCHNELLFEUER_INFO)).toEqual({ ok: true });
      const micro = chain.order[cue.step];
      expect(cue).toMatchObject({ word: micro?.info.word, controls: micro?.info.controls });
      expect(cue.double).toBe(cue.step === CHAIN_LENGTH - 1);
      if (cue.step !== last) seen.push({ step: cue.step, phase: chain.phase });
      last = cue.step;
      chain.step(STEP);
    }
    // Jeder Wechsel fällt auf das Bildwort, nie mitten ins Spiel.
    expect(seen).toEqual([0, 1, 2, 3, 4].map((step) => ({ step, phase: 'announce' })));
    expect(chain.cue()).toBeNull();
  });

  it('endet mit der Restzeit des Minispiels und wertet das laufende Mikro-Spiel', () => {
    const chain = new SchnellfeuerChain([1, 2], createMinigameRng(1), 5_000);
    while (!chain.finished) chain.step(STEP);
    expect(chain.time).toBeCloseTo(5, 1);
  });

  it('Bots: deterministisch, der Profi gewinnt öfter als der Neuling (2/3/4)', () => {
    const first = runBotMatch(SCHNELLFEUER_BOT_ADAPTER, 5, lineup(4), CHAIN_MAX_MS);
    expect(runBotMatch(SCHNELLFEUER_BOT_ADAPTER, 5, lineup(4), CHAIN_MAX_MS)).toEqual(first);
    for (const players of [2, 3, 4] as PlayerCount[]) {
      const records = Array.from({ length: 40 }, (_, seed) =>
        runBotMatch(SCHNELLFEUER_BOT_ADAPTER, seed + 1, lineup(players), CHAIN_MAX_MS),
      );
      const metrics = matchMetrics(records);
      expect(metrics.strongestWins).toBeGreaterThan(metrics.weakestWins);
    }
  });

  it(
    'hält die festen Fairness-Schwellen aller Minispiele ein (CHAOS-84)',
    { timeout: 60_000 },
    async () => {
      const report = await measureFairness(SCHNELLFEUER_FAIRNESS);
      expect(checkFairness(report).map((v) => `${v.text}: ${v.value.toFixed(2)}`)).toEqual([]);
      const seats = [{ skill: 'normal' as const }, { skill: 'neuling' as const }];
      expect(SCHNELLFEUER_FAIRNESS.play(seats, 3)).toEqual(SCHNELLFEUER_FAIRNESS.play(seats, 3));
    },
  );
});

describe('Schnellfeuer – Modul', () => {
  it('ist ein eigenes Minispiel im Katalog, aber nicht in der Rotation', () => {
    const info = getMinigameInfo(RAPID_FIRE_ID);
    expect(info).toBeDefined();
    if (!info) return;
    expect(checkInfo(info)).toEqual({ ok: true });
    expect(info.family).toBe('mikro');
    expect(getSteckbrief(RAPID_FIRE_ID)?.spielform).toBe('Mikro');
    expect(ROTATION).not.toContain(RAPID_FIRE_ID);
    expect(getMinigameModule(RAPID_FIRE_ID)?.info).toBe(info);
  });

  it.each([2, 3, 4])(
    'läuft headless mit %i Personen durch, liefert ein gültiges Ergebnis und räumt auf',
    async (players) => {
      const module = getMinigameModule(RAPID_FIRE_ID);
      if (!module) throw new Error('Schnellfeuer fehlt');
      const cues: (MinigameCue | null)[] = [];
      const run = await runMinigameHeadless(module, {
        players,
        seed: 21 + players,
        onCue: (cue) => cues.push(cue),
        script: (elapsedMs, send) => {
          const frame = Math.round(elapsedMs / (1000 / 60));
          if (frame % 9 !== 0) return;
          for (const slot of [1, 2, 3, 4].slice(0, players) as Slot[]) {
            send(slot, { type: 'move', x: Math.sin(frame / 18 + slot), y: Math.cos(frame / 30) });
            if ((frame / 9 + slot) % 2 === 0) {
              send(slot, { type: 'press', button: 'a' });
              send(slot, { type: 'release', button: 'a' });
            }
          }
        },
      });
      const outcome = run.outcome;
      expect(outcome?.forced).toBe(false);
      if (!outcome) return;
      const slots = ([1, 2, 3, 4] as Slot[]).slice(0, players);
      expect(
        checkResult(outcome.result, { minigameId: RAPID_FIRE_ID, slots, scoring: 'higher' }),
      ).toEqual({ ok: true });
      expect(outcome.result.placements.some((entry) => entry.score > 0)).toBe(true);
      // Ein Hinweis je Mikro-Spiel, zum Schluss keiner mehr (CHAOS-231).
      expect(cues.map((cue) => cue?.step ?? null)).toEqual([0, 1, 2, 3, 4, null]);
      expect(run.residue).toEqual(EMPTY_RESIDUE);
    },
  );
});
