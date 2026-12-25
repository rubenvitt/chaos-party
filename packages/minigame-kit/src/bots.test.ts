import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import {
  bestOf,
  actionInputs,
  BOT_PROFILES,
  BOT_STRENGTH_CORNERS,
  BotSenses,
  dauerDruecker,
  KitBot,
  kitBotAdapter,
  kitBotDriver,
  kitIntruder,
  PAWN_BOT_SKILLS,
  pawnBotDriver,
  pawnSkillForStrength,
  profileForStrength,
  lineup,
  lineupWithTroublemaker,
  matchMetrics,
  noisyStick,
  reactionSample,
  runBotMatch,
  stickTo,
  type BotAction,
  type BotMatchAdapter,
  type BotProfile,
  type MinigameBot,
  spotsAround,
} from './bots.ts';
import { shuffled } from './spawner.ts';

/**
 * Spielzeug-Spiel für die Schnittstelle: Ein Licht geht an, wer zuerst A drückt, bekommt den
 * Punkt. Bots drücken nach ihrer Reaktionszeit.
 */
interface ToyGame {
  time: number;
  readonly limit: number;
  lightAt: number;
  lightId: number;
  readonly scores: Map<Slot, number>;
  readonly slots: readonly Slot[];
}

class ToyBot implements MinigameBot<ToyGame> {
  decisions = 0;
  private readonly senses;
  constructor(
    readonly slot: Slot,
    readonly profile: (typeof BOT_PROFILES)[keyof typeof BOT_PROFILES],
    rng: ReturnType<typeof createMinigameRng>,
  ) {
    this.senses = new BotSenses<number>(profile, rng);
  }
  act(game: ToyGame) {
    if (game.lightAt < 0) return null;
    this.senses.see(game.lightId, game.lightAt);
    if (!this.senses.noticed(game.lightId, game.time)) return null;
    this.decisions++;
    return { press: ['a'] as const };
  }
}

const toyAdapter: BotMatchAdapter<ToyGame> = {
  create: (slots, _rng, durationMs) => ({
    time: 0,
    limit: durationMs / 1000,
    lightAt: -1,
    lightId: 0,
    scores: new Map(slots.map((slot) => [slot, 0])),
    slots,
  }),
  bot: (slot, profile, rng) => new ToyBot(slot, profile as typeof BOT_PROFILES.normal, rng),
  apply: (game, slot, action) => {
    if (!action.press?.includes('a') || game.lightAt < 0) return;
    game.scores.set(slot, (game.scores.get(slot) ?? 0) + 1);
    game.lightAt = -1;
  },
  step: (game, dt) => {
    game.time += dt;
    if (game.lightAt < 0 && Math.round(game.time * 60) % 90 === 0) {
      game.lightAt = game.time;
      game.lightId++;
    }
  },
  finished: (game) => game.time >= game.limit - 1e-6,
  scores: (game) => game.slots.map((slot) => game.scores.get(slot) ?? 0),
  elapsedMs: (game) => game.time * 1000,
};

describe('Bot-Profile', () => {
  it('Besetzung: Profi vorn, Neuling hinten; Störenfried ersetzt den Zweiten', () => {
    expect(lineup(2).map((p) => p.name)).toEqual(['Profi', 'Neuling']);
    expect(lineup(4).map((p) => p.name)).toEqual(['Profi', 'Gut', 'Normal', 'Neuling']);
    expect(lineupWithTroublemaker(4).map((p) => p.name)).toEqual([
      'Profi',
      'Störenfried',
      'Normal',
      'Neuling',
    ]);
    expect(lineupWithTroublemaker(2).map((p) => p.name)).toEqual(['Störenfried', 'Neuling']);
    expect(BOT_PROFILES.stoerenfried.mischief).toBeGreaterThan(0.5);
  });

  it('Reaktionszeiten streuen um den Mittelwert, Lenkung ist verrauscht', () => {
    const rng = createMinigameRng(3);
    const samples = Array.from({ length: 400 }, () => reactionSample(rng, 400));
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(mean).toBeGreaterThan(360);
    expect(mean).toBeLessThan(440);
    const stick = noisyStick(0, BOT_PROFILES.profi, rng);
    expect(Math.hypot(stick.x, stick.y)).toBeCloseTo(1);
    expect(stick.x).toBeGreaterThan(0.9);
  });

  it('Wahrnehmung: erst nach der Reaktionszeit, Gefahren nur mit Aufmerksamkeit', () => {
    const senses = new BotSenses<string>(
      { ...BOT_PROFILES.normal, reactionMs: 300, awareness: 0 },
      createMinigameRng(1),
    );
    senses.see('x', 0);
    expect(senses.noticed('x', 0)).toBe(false);
    expect(senses.noticed('x', 2)).toBe(true);
    expect(senses.noticed('x', 2, true)).toBe(false);
    expect(senses.noticed('y', 2)).toBe(false);
    senses.forget('x');
    expect(senses.noticed('x', 2)).toBe(false);
  });
});

describe('Bot-Partie über die gemeinsame Schnittstelle', () => {
  it('ist deterministisch und der Profi gewinnt das Reaktionsspiel meistens', () => {
    const first = runBotMatch(toyAdapter, 4, lineup(4), 20_000);
    expect(runBotMatch(toyAdapter, 4, lineup(4), 20_000)).toEqual(first);
    expect(first.scores.reduce((a, b) => a + b, 0)).toBeGreaterThan(5);
    const records = Array.from({ length: 20 }, (_, seed) =>
      runBotMatch(toyAdapter, seed + 1, lineup(3), 20_000),
    );
    const metrics = matchMetrics(records);
    expect(metrics.durationS).toBe(20);
    expect(metrics.strongestWins).toBeGreaterThan(metrics.weakestWins);
    expect(metrics.actionsPer10s).toBeGreaterThan(0);
    expect(matchMetrics([]).winnerScore).toBe(0);
  });
});

describe('KI-Stärke (CHAOS-180)', () => {
  it('Profil zur Stärke: Eckwerte leicht = Neuling, schwer = Profi, dazwischen linear', () => {
    const { leicht, schwer } = BOT_STRENGTH_CORNERS;
    const easy = profileForStrength(0);
    const hard = profileForStrength(1);
    expect(easy.reactionMs).toBe(leicht.reactionMs);
    expect(hard.reactionMs).toBe(schwer.reactionMs);
    expect(profileForStrength(0.5).reactionMs).toBeCloseTo(
      (leicht.reactionMs + schwer.reactionMs) / 2,
    );
    // Ungültiges zählt als mittel, außerhalb wird begrenzt.
    expect(profileForStrength(Number.NaN).aimNoise).toBeCloseTo(profileForStrength(0.5).aimNoise);
    expect(profileForStrength(7).judgement).toBe(schwer.judgement);
    // Nie unfehlbar: auch schwer hat Reaktionszeit, Zielrauschen und Aussetzer.
    expect(hard.reactionMs).toBeGreaterThan(200);
    expect(hard.aimNoise).toBeGreaterThan(0);
    expect(hard.lapse).toBeGreaterThan(0);
    expect(hard.mischief).toBe(0);
  });

  it('Spielstil (CHAOS-186): Risiko tauscht Tempo gegen Fehlstarts, Unfug kommt durch', () => {
    const plain = profileForStrength(0.5);
    expect(profileForStrength(0.5, { risk: 0, mischief: 0 })).toEqual(plain);
    const bold = profileForStrength(0.5, { risk: 1, mischief: 0 });
    const careful = profileForStrength(0.5, { risk: -1, mischief: 0 });
    expect(bold.reactionMs).toBeLessThan(plain.reactionMs);
    expect(bold.falseStart).toBeGreaterThan(plain.falseStart);
    expect(careful.reactionMs).toBeGreaterThan(plain.reactionMs);
    expect(careful.falseStart).toBeLessThan(plain.falseStart);
    // Treffsicherheit, Urteil und Aussetzer bleiben Sache der Stärke.
    for (const key of ['aimNoise', 'judgement', 'lapse', 'awareness', 'timingSdMs'] as const) {
      expect(bold[key]).toBe(plain[key]);
    }
    expect(profileForStrength(0.5, { risk: 0, mischief: 0.5 }).mischief).toBe(0.5);
    const pawn = pawnSkillForStrength(0.5);
    const rough = pawnSkillForStrength(0.5, { risk: 0.6, mischief: 0.5 });
    expect(rough.dashChance).toBeGreaterThan(pawn.dashChance);
    expect(rough.noise).toBe(pawn.noise);
    expect(pawnSkillForStrength(1, { risk: 1, mischief: 1 }).dashChance).toBeLessThanOrEqual(1);
    expect(pawnSkillForStrength(0, { risk: -1, mischief: 0 }).dashChance).toBeGreaterThanOrEqual(0);
  });

  it('Figuren-Können zur Stärke: Neuling bis Profi, Gefahrenblick ab etwa einem Drittel', () => {
    expect(pawnSkillForStrength(0)).toMatchObject({
      replanSteps: PAWN_BOT_SKILLS.neuling.replanSteps,
      aware: false,
    });
    expect(pawnSkillForStrength(1)).toMatchObject({
      replanSteps: PAWN_BOT_SKILLS.profi.replanSteps,
      noise: PAWN_BOT_SKILLS.profi.noise,
      aware: true,
    });
    expect(pawnSkillForStrength(0.5).aware).toBe(true);
  });

  it('Aktionen werden Eingaben: Stick, drücken, loslassen', () => {
    expect(actionInputs({ stick: { x: 1, y: 0 }, press: ['a'] })).toEqual([
      { type: 'move', x: 1, y: 0 },
      { type: 'press', button: 'a' },
      { type: 'release', button: 'a' },
    ]);
    expect(actionInputs({ release: ['b'] })).toEqual([{ type: 'release', button: 'b' }]);
  });

  it('kitBotDriver fragt den Bot nur, wenn das Spiel bereit ist', () => {
    let ready = false;
    let calls = 0;
    const driver = kitBotDriver<number>(
      {
        slot: 2,
        profile: BOT_PROFILES.normal,
        act: () => {
          calls++;
          return { press: ['a'] };
        },
      },
      () => (ready ? 1 : null),
    );
    expect(driver.tick()).toEqual([]);
    ready = true;
    expect(driver.tick()).toHaveLength(2);
    expect(calls).toBe(1);
  });

  it('pawnBotDriver entscheidet im Takt des Könnens und rempelt mit A', () => {
    const skill = pawnSkillForStrength(1);
    let decisions = 0;
    const driver = pawnBotDriver(1, skill, () => {
      decisions++;
      return { x: 0, y: 1, dash: decisions === 2 };
    });
    const ticks = Array.from({ length: skill.replanSteps * 4 }, () => driver.tick());
    // Sofort einmal, dann alle `replanSteps` Schritte (versetzt je Platz).
    expect(decisions).toBe(5);
    expect(ticks.flat().filter((input) => input.type === 'press')).toHaveLength(1);
    expect(ticks[0]).toEqual([{ type: 'move', x: 0, y: 1 }]);
  });
});

describe('Halten, Eindringlinge und KitBot (CHAOS-245)', () => {
  const PROFILE = profileForStrength(0.5);

  class HoldBot extends KitBot<{ now: number }> {
    act(game: { now: number }): BotAction | null {
      this.decisions++;
      if (game.now === 0) return { hold: ['a'] };
      return game.now === 5 ? { release: ['a'] } : null;
    }
  }

  it('hold drückt ohne loszulassen, press bleibt ein kurzer Tipp', () => {
    expect(actionInputs({ hold: ['a'], press: ['b'] })).toEqual([
      { type: 'press', button: 'b' },
      { type: 'press', button: 'a' },
      { type: 'release', button: 'b' },
    ]);
    expect(actionInputs({ release: ['a'] })).toEqual([{ type: 'release', button: 'a' }]);
  });

  it('KitBot bringt Platz, Profil, Zufall und Wahrnehmung mit', () => {
    const bot = new HoldBot(2, PROFILE, createMinigameRng(1));
    expect(bot.slot).toBe(2);
    expect(bot.profile).toBe(PROFILE);
    const inputs = [0, 1, 5].flatMap((now) => actionInputs(bot.act({ now }) ?? {}));
    expect(inputs.map((input) => input.type)).toEqual(['press', 'release']);
    expect(bot.decisions).toBe(3);
  });

  it('settle rückt zur Mitte, schwächere Werte auf Wunsch stärker (CHAOS-265)', () => {
    class Settled extends HoldBot {
      constructor(profile: BotProfile, keep: number, keepWeak?: number) {
        super(1, profile, createMinigameRng(1));
        this.settle(keep, keepWeak);
      }
    }
    const { neuling, normal, profi } = BOT_PROFILES;
    const part = (from: number, to: number, keep: number) => to + (from - to) * keep;
    for (const key of ['reactionMs', 'judgement'] as const) {
      const at = (...args: ConstructorParameters<typeof Settled>) =>
        new Settled(...args).profile[key];
      expect(at(neuling, 0.6)).toBeCloseTo(part(neuling[key], normal[key], 0.6));
      expect(at(neuling, 0.6, 0.2)).toBeCloseTo(part(neuling[key], normal[key], 0.2));
      expect(at(profi, 0.6, 0.2)).toBeCloseTo(part(profi[key], normal[key], 0.6));
      expect(at(normal, 0.6, 0.2)).toBeCloseTo(normal[key]);
    }
  });

  it('kitIntruder ersetzt den Zug, dauerDruecker ergänzt ihn', () => {
    const rng = createMinigameRng(1);
    const normal: MinigameBot<null> = {
      slot: 3,
      profile: PROFILE,
      act: () => ({ stick: { x: 1, y: 0 }, press: ['a'] }),
    };
    const still = kitIntruder<null>('still', 'Stillsteher', (_game, slot) => ({
      stick: { x: slot, y: 0 },
    }));
    expect(still).toMatchObject({ id: 'still', label: 'Stillsteher' });
    const bot = still.bot(3, rng, normal);
    expect(bot).toMatchObject({ slot: 3, profile: PROFILE });
    expect(bot.act(null)).toEqual({ stick: { x: 3, y: 0 } });
    const both = dauerDruecker<null>(['a', 'b']).bot(3, rng, normal);
    expect(both.act(null)).toEqual({ stick: { x: 1, y: 0 }, press: ['a', 'b'] });
    const idle: MinigameBot<null> = { ...normal, act: () => null };
    expect(dauerDruecker<null>().bot(3, rng, idle).act(null)).toEqual({ press: ['a'] });
  });

  it('kitBotAdapter zählt aus `board`, ohne board verlangt er scores', () => {
    class Bare {
      readonly clock = { time: 0 };
      readonly finished = true;
      step(): void {
        this.clock.time++;
      }
    }
    class WithBoard extends Bare {
      readonly board = { entries: () => [{ score: 4 }, { score: 7 }] };
    }
    class Idle<G> extends KitBot<G> {
      act(): null {
        return null;
      }
    }
    const apply = () => undefined;
    const adapter = kitBotAdapter(WithBoard, Idle<WithBoard>, { apply });
    expect(adapter.scores(new WithBoard())).toEqual([4, 7]);
    const bare = kitBotAdapter(Bare, Idle<Bare>, { apply });
    expect(() => bare.scores(new Bare())).toThrow('scores');
  });
});

describe('Lenken und Hinschauen (CHAOS-94)', () => {
  const calm = { ...BOT_PROFILES.profi, aimNoise: 0 };

  it('stickTo zeigt zum Ziel und bleibt nah dran stehen', () => {
    const rng = createMinigameRng(1);
    const stick = stickTo({ x: 0, z: 0 }, { x: 0, z: 3 }, calm, rng);
    expect(stick.x).toBeCloseTo(0);
    expect(stick.y).toBeCloseTo(1);
    expect(stickTo({ x: 0, z: 0 }, { x: 0.1, z: 0 }, calm, rng)).toEqual({ x: 0, y: 0 });
    expect(stickTo({ x: 0, z: 0 }, { x: 0.1, z: 0 }, calm, rng, 0).x).toBeCloseTo(1);
  });

  it('looks: der erste Schritt zählt, danach je träger, desto seltener', () => {
    class LookBot extends KitBot<null> {
      seen = 0;
      act(): BotAction | null {
        if (this.looks()) this.seen++;
        return null;
      }
    }
    const count = (profile: (typeof BOT_PROFILES)[keyof typeof BOT_PROFILES]) => {
      const bot = new LookBot(1, profile, createMinigameRng(1));
      bot.act();
      expect(bot.seen).toBe(1);
      for (let step = 1; step < 600; step++) bot.act();
      return bot.seen;
    };
    expect(count(BOT_PROFILES.profi)).toBeGreaterThan(count(BOT_PROFILES.neuling) * 2);
  });
});

describe('Ausweichpunkte (CHAOS-95)', () => {
  it('liefert den eigenen Platz zuerst und nur Punkte in der Arena', () => {
    const bounds = { kind: 'rect', halfX: 2, halfZ: 2 } as const;
    const free = spotsAround({ x: 0, z: 0 }, 1, bounds, 8);
    expect(free).toHaveLength(9);
    expect(free[0]).toEqual({ x: 0, z: 0 });
    for (const { x, z } of free.slice(1)) expect(Math.hypot(x, z)).toBeCloseTo(1);
    const corner = spotsAround({ x: 1.9, z: 1.9 }, 1, bounds, 8);
    expect(corner.length).toBeLessThan(free.length);
    for (const { x, z } of corner)
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(2);
  });
});

describe('Auswählen und Mischen (CHAOS-112)', () => {
  it('bestOf nimmt das Beste, bei Gleichstand das erste', () => {
    const items = [{ v: 1 }, { v: 3 }, { v: 3 }];
    expect(bestOf(items, ({ v }) => v)).toBe(items[1]);
    const none: readonly number[] = [];
    expect(bestOf(none, (value) => value)).toBeUndefined();
  });

  it('shuffled mischt eine Kopie, je Seed gleich', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const mixed = shuffled(items, createMinigameRng(4));
    expect(mixed).not.toEqual(items);
    expect([...mixed].sort((a, b) => a - b)).toEqual(items);
    expect(shuffled(items, createMinigameRng(4))).toEqual(mixed);
  });
});
