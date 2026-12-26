/**
 * Laufzeit eines Minispiels (CHAOS-26, ADR-012): erzwingt den Lebenszyklus, den festen Takt,
 * die Eingaberegeln und die Ergebnisprüfung. Der Host benutzt sie mit echter Szene und
 * Render-Schleife, Tests mit NullEngine (`@chaos-party/minigame-sdk/testing`).
 *
 * Die Laufzeit rendert nicht; sie rechnet nur Logik und Physik. Wer rendert, ruft
 * `advance(seconds)` vor `scene.render()` auf. Die Physik läuft **nicht** im Render-Schritt
 * (`scene.physicsEnabled = false`), sondern hier im festen Takt nach jedem `update`.
 */
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type HavokPhysics from '@babylonjs/havok';
import {
  BOT_MOVE_STEPS,
  botSeed,
  clampBotStyle,
  clampStrength,
  type MinigameBotDriver,
  type MinigameBotSeat,
} from '../bot.ts';
import type { MinigameCue, MinigameInput, MinigameResult, MinigameSecret, Slot } from '../info.ts';
import { checkCue, checkResult, checkSecret, rankByScore } from '../result.ts';
import { createMinigameRng } from '../rng.ts';
import { teamPlacements, type MinigameTeams } from '../teams.ts';
import { markVisual } from './visual.ts';
import {
  FIXED_STEP_SECONDS,
  type CharacterAnimation,
  type CharacterFactory,
  type CharacterHandle,
  type PropFactory,
  type Minigame,
  type MinigameFx,
  type MinigameHud,
  type MinigameLook,
  type MinigameModule,
  type MinigamePlayer,
  type MinigameRunKind,
} from './contract.ts';

export type HavokInstance = Awaited<ReturnType<typeof HavokPhysics>>;

/**
 * Höchstens so viele feste Schritte je `advance` (250 ms Aufholen): Bis etwa 4 Bilder/s bleibt
 * das Minispiel in Echtzeit (die Server-Frist hängt daran), längere Hänger werden verworfen.
 */
export const MAX_STEPS_PER_ADVANCE = 15;
/** So lange über das Zeitlimit hinaus wartet die Laufzeit, dann wertet sie selbst (HUD). */
export const OVERTIME_GRACE_MS = 1_000;
/** Schwerkraft für Physik-Minispiele. */
export const GRAVITY = new Vector3(0, -9.81, 0);

/** Welche Animation welchen Laut auslöst (CHAOS-266). */
const VOICE_MOODS: Partial<Record<CharacterAnimation, 'cheer' | 'sad' | 'ouch'>> = {
  cheer: 'cheer',
  sad: 'sad',
  hit: 'ouch',
  fall: 'ouch',
};
/** Mindestabstand zwischen zwei Lauten derselben Figur. */
const VOICE_GAP_S = 0.9;
/** So lange stehen nach dem Probelauf alle wieder am Start, bevor es gilt (CHAOS-266). */
export const WARMUP_PAUSE_MS = 2_000;
/** Meldungen der Laufzeit rund um den Probelauf (≤ 32 Zeichen wie `MinigameHud.banner`). */
export const WARMUP_BANNER = 'Probelauf, zählt noch nicht!';
export const WARMUP_OVER_BANNER = 'Jetzt gilt es!';
/** Eine Vorführung läuft so lange, dann beginnt sie von vorn. */
export const DEMO_MS = 16_000;
/** Die Vorführung spielt gut, aber nicht unschlagbar. */
const DEMO_STRENGTH = 0.8;

export type RunnerState = 'created' | 'preparing' | 'ready' | 'running' | 'finished' | 'disposed';

export interface RunnerOptions {
  readonly scene: Scene;
  readonly players: readonly MinigamePlayer[];
  readonly seed: number;
  /** Fehlt = `info.durationMs`. */
  readonly timeLimitMs?: number;
  readonly fx: MinigameFx;
  readonly characters: CharacterFactory;
  /** Requisiten-Modelle (CHAOS-237); fehlt = Grundkörper (`MinigameContext.props`). */
  readonly props?: PropFactory;
  /** Pflicht, wenn `info.physics`. */
  readonly havok?: HavokInstance | null;
  readonly testMode?: boolean;
  /** Look des Hosts (CHAOS-62); fehlt in Tests. */
  readonly look?: MinigameLook;
  /**
   * Aufstellung vom Server bei Teams bzw. Koop (CHAOS-89); fehlt = jeder gegen jeden. Geht
   * unverändert an das Minispiel (`MinigameContext.teams`) und in die Prüfung des Ergebnisses.
   */
  readonly teams?: MinigameTeams | null;
  /**
   * Höchstzahl fester Schritte je `advance` (Standard `MAX_STEPS_PER_ADVANCE`). Der Host hebt
   * sie bei Software-Rendering an (Bilder dauern dort ≥ 0,25 s), damit die Spielzeit mit der
   * echten Zeit Schritt hält und das Ergebnis rechtzeitig beim Server ist.
   */
  readonly maxStepsPerAdvance?: number;
  /** Einmal, sobald ein gültiges Ergebnis feststeht. */
  readonly onResult?: (result: RunnerResult) => void;
  /**
   * Controller-Hinweis hat gewechselt (CHAOS-231): nur für Minispiele mit `getCue`, nur in
   * `running`, nur geprüfte Hinweise (`checkCue`), nur bei einer Änderung.
   */
  readonly onCue?: (cue: MinigameCue | null) => void;
  /**
   * Private Rückmeldung eines Slots hat gewechselt (CHAOS-242): nur für Minispiele mit
   * `getSecret`, nur in `running`, nur geprüft (`checkSecret`), nur bei einer Änderung.
   */
  readonly onSecret?: (slot: Slot, secret: MinigameSecret | null) => void;
  /**
   * Taktgeber für einen verteilten Aufbau (CHAOS-141). Fehlt er, rechnet `prepare` am Stück
   * (`ctx.pace()` löst sofort auf; Tests bleiben deterministisch und schnell).
   */
  readonly pacing?: PrepareThrottle;
  /**
   * KI-Plätze (CHAOS-180, ADR-020): Die Laufzeit erzeugt beim `start` je Platz einen Bot über
   * `Minigame.createBot` (Zufall aus `botSeed(seed, slot)`) und schickt seine Eingaben in jedem
   * festen Schritt vor `update` durch denselben Eingang wie Controller-Eingaben. Plätze, die
   * nicht mitspielen, werden ignoriert.
   */
  readonly bots?: readonly MinigameBotSeat[];
}

/** Aufbau über mehrere Bilder verteilen (`MinigameContext.pace`, CHAOS-141). */
export interface PrepareThrottle {
  /** Löst im nächsten Bild auf (Host: nächster `tick` bzw. nächstes Render-Bild). */
  readonly nextFrame: () => Promise<void>;
  /** Echte Uhr in ms (nicht die Spieluhr): misst, wie lange ein Bild schon rechnet. */
  readonly now: () => number;
  /** So viele ms darf der Aufbau je Bild rechnen, dann gibt `pace()` ab. */
  readonly budgetMs: number;
}

/** `prepare` wurde abgebrochen, weil die Laufzeit inzwischen entsorgt ist (kein Fehler). */
export class PrepareAborted extends Error {
  constructor() {
    super('Minispiel-Aufbau abgebrochen: Laufzeit entsorgt');
    this.name = 'PrepareAborted';
  }
}

export interface RunnerResult {
  readonly result: MinigameResult;
  /** `true`, wenn das Minispiel kein (gültiges) Ergebnis lieferte und die Laufzeit aus dem HUD werten musste. */
  readonly forced: boolean;
  /**
   * `true`, wenn der Host das Spiel mit `finishNow` vorzeitig beendet hat (Frist des Servers für
   * das Ergebnis naht, CHAOS-206); dann ist auch `forced` gesetzt, sofern das Minispiel selbst
   * noch kein Ergebnis hatte.
   */
  readonly cut: boolean;
  /** Gerechnete Spielzeit bis zum Ergebnis (ms). */
  readonly elapsedMs: number;
}

export interface MinigameRunner {
  readonly state: RunnerState;
  readonly elapsedMs: number;
  readonly result: RunnerResult | null;
  readonly paused: boolean;
  /** Plätze, die gerade ein Bot spielt (nach `start`). */
  readonly botSlots: readonly Slot[];
  /** Zuletzt gemeldeter Controller-Hinweis (CHAOS-231), `null` = keiner. */
  readonly cue: MinigameCue | null;
  prepare(): Promise<void>;
  start(): void;
  /**
   * Spiel sofort beenden (CHAOS-206): Hat das Minispiel schon ein gültiges Ergebnis, gilt es;
   * sonst wertet die Laufzeit den Stand aus dem HUD wie bei Zeitüberschreitung. Nur in
   * `running`, sonst wirkungslos.
   */
  finishNow(): void;
  /** Eingabe eines Slots; außerhalb von `running` oder für Fremde still ignoriert. */
  input(slot: Slot, input: MinigameInput): void;
  /** Verbindungsstatus; bei Trennung neutrale Eingaben (Stick 0/0, Knöpfe los). */
  setConnected(slot: Slot, connected: boolean): void;
  /** Echte Zeit vergeht (Sekunden); rechnet 0…`MAX_STEPS_PER_ADVANCE` feste Schritte. */
  advance(seconds: number): number;
  /** Genau `steps` feste Schritte (Tests, deterministisch). */
  step(steps?: number): void;
  /**
   * Hält das Minispiel an (Partie-Pause, ADR-015): `advance` rechnet keine Schritte, `input`
   * wird ignoriert, gehaltene Eingaben werden neutralisiert. `elapsedMs` bleibt stehen.
   */
  pause(): void;
  /** Setzt fort, ohne die Pausenzeit nachzuholen. */
  resume(): void;
  hud(): MinigameHud;
  dispose(): void;
}

export function createMinigameRunner(
  module: MinigameModule,
  options: RunnerOptions,
): MinigameRunner {
  const { info } = module;
  const { scene, players } = options;
  const slots = players.map((player) => player.slot);
  const timeLimitMs = Math.max(1_000, Math.round(options.timeLimitMs ?? info.durationMs));
  const game: Minigame = module.create();
  // Probelauf nur, wenn dafür Zeit eingeplant ist (nicht nach einem Host-Neuladen mit Restzeit).
  const rehearses = game.restart !== undefined && info.warmupMs !== undefined;
  const planned = rehearses ? (info.warmupMs ?? 0) : 0;
  const warmupMs = planned > 0 && timeLimitMs - planned >= info.durationMs ? planned : 0;
  /** Spielzeit, die zählt. */
  const scoredMs = timeLimitMs - warmupMs;
  const held = new Map<Slot, Set<'a' | 'b'>>();
  const stickActive = new Set<Slot>();
  const disconnected = new Set<Slot>();

  let state: RunnerState = 'created';
  let paused = false;
  let cue: MinigameCue | null = null;
  /** Vergleichsschlüssel des gemeldeten Hinweises (Objekte dürfen je Aufruf neu sein). */
  let cueKey = 'null';
  /** Vergleichsschlüssel der gemeldeten privaten Rückmeldung je Slot (CHAOS-242). */
  const secretKeys = new Map<Slot, string>();
  let accumulator = 0;
  const maxSteps = Math.max(1, Math.floor(options.maxStepsPerAdvance ?? MAX_STEPS_PER_ADVANCE));
  let steps = 0;
  let result: RunnerResult | null = null;
  /**
   * Durchgang (CHAOS-266): Vorführung (nur in `ready`), Probelauf, Pause am Start oder Wertung.
   */
  let phase: 'vorfuehrung' | 'probelauf' | 'pause' | 'wertung' = 'wertung';
  /** Schritte im laufenden Durchgang. */
  let phaseSteps = 0;
  let demos = 0;
  /** Letzter Stick je Slot: gilt nach einem Neustart weiter, wer ihn hält, läuft los. */
  const sticks = new Map<Slot, { readonly x: number; readonly y: number }>();
  let physicsStep: ((seconds: number) => void) | null = null;
  const pacing = options.pacing;
  let sliceStartedAt = pacing ? pacing.now() : 0;

  /** `MinigameContext.pace`: abgeben, wenn das Budget des Bildes verbraucht ist. */
  const abortIfDisposed = () => {
    if (state === 'disposed') throw new PrepareAborted();
  };
  const pace = async (): Promise<void> => {
    abortIfDisposed();
    if (!pacing || pacing.now() - sliceStartedAt < pacing.budgetMs) return;
    await pacing.nextFrame();
    sliceStartedAt = pacing.now();
    abortIfDisposed();
  };

  const elapsedMs = () => Math.round(steps * FIXED_STEP_SECONDS * 1000);

  /** Laufende Bots mit ihrer Eingabe-Warteschlange (Stick gedrosselt, Reihenfolge bleibt). */
  const bots: BotSeatState[] = [];

  /** Durchgang neu aufsetzen; Knöpfe gelten danach als losgelassen. */
  const restart = (kind: MinigameRunKind, seed: number, limitMs: number): void => {
    for (const slot of slots) neutralize(slot);
    phaseSteps = 0;
    bots.length = 0;
    game.restart?.({ kind, rng: createMinigameRng(seed), timeLimitMs: limitMs });
  };

  /** Spielzeit des Durchgangs beginnt: Start, Bots, gehaltene Sticks. */
  const begin = (seats: readonly MinigameBotSeat[], seed: number): void => {
    phaseSteps = 0;
    game.start();
    addBots(seats, seed);
    for (const [slot, stick] of sticks) {
      stickActive.add(slot);
      game.handleInput(slot, { type: 'move', ...stick });
    }
  };

  const startDemo = (): void => {
    phase = 'vorfuehrung';
    const seed = (options.seed ^ (0x5eed_0000 + ++demos)) >>> 0;
    restart('vorfuehrung', seed, info.durationMs);
    begin(
      slots.map((slot) => ({ slot, strength: DEMO_STRENGTH })),
      seed,
    );
  };

  /** Ein Schritt der Vorführung hinter der Anleitung: alle Plätze spielt die KI, ohne Ton. */
  const demoStep = (): void => {
    const over = phaseSteps * FIXED_STEP_SECONDS * 1000 >= DEMO_MS || game.getResult() !== null;
    if (phase !== 'vorfuehrung' || over) startDemo();
    tickBots();
    game.update(FIXED_STEP_SECONDS);
    physicsStep?.(FIXED_STEP_SECONDS);
    phaseSteps++;
  };

  /** Probelauf → Aufstellung → Wertung. */
  const nextPhase = (): void => {
    const ms = phaseSteps * FIXED_STEP_SECONDS * 1000;
    if (phase === 'probelauf' && (ms >= warmupMs - WARMUP_PAUSE_MS || game.getResult())) {
      phase = 'pause';
      restart('wertung', options.seed, scoredMs);
    } else if (phase === 'pause' && ms >= WARMUP_PAUSE_MS) {
      phase = 'wertung';
      begin(options.bots ?? [], options.seed);
    }
  };

  /** `cut`: von außen beendet (`finishNow`), dann wertet die Laufzeit auch ohne Überzeit. */
  const settle = (candidate: MinigameResult | null, cut = false): void => {
    if (result) return;
    const overtime = elapsedMs() > timeLimitMs + OVERTIME_GRACE_MS;
    if (candidate) {
      const check = checkResult(candidate, {
        minigameId: info.id,
        slots,
        scoring: info.scoring,
        teams: options.teams ?? null,
      });
      if (check.ok) {
        finish({ result: candidate, forced: false, cut, elapsedMs: elapsedMs() });
        return;
      }
      console.error(`Minispiel ${info.id}: ungültiges Ergebnis (${check.reason}), werte selbst`);
    } else if (!overtime && !cut) {
      return;
    }
    finish({ result: fallbackResult(), forced: true, cut, elapsedMs: elapsedMs() });
  };

  const fallbackResult = (): MinigameResult => {
    let scores: readonly { slot: Slot; score: number }[] = [];
    try {
      // Vor der Wertung hat niemand Punkte.
      if (phase === 'wertung') scores = game.getHud().scores;
    } catch (error) {
      console.error(error);
    }
    const bySlot = new Map(scores.map((entry) => [entry.slot, entry.score]));
    const own = slots.map((slot) => ({ slot, score: bySlot.get(slot) ?? 0 }));
    const teams = options.teams ?? null;
    // CHAOS-89: Ohne gültiges Ergebnis gibt es bei Teams ein Unentschieden, bei Koop Stufe 0.
    if (teams && teams.layout !== 'koop') {
      return {
        minigameId: info.id,
        placements: teamPlacements(teams, null, own, info.scoring),
        outcome: { kind: 'teams', winner: null },
      };
    }
    return {
      minigameId: info.id,
      placements: rankByScore(own, info.scoring),
      ...(teams ? { outcome: { kind: 'koop', tier: 0 } as const } : {}),
    };
  };

  const finish = (value: RunnerResult) => {
    result = value;
    state = 'finished';
    options.onResult?.(value);
  };

  /** Hinweis fragen und Wechsel melden (CHAOS-231); Fehler im Minispiel bleiben folgenlos. */
  const pollCue = () => {
    if (!game.getCue || !options.onCue || state !== 'running') return;
    let next: MinigameCue | null;
    try {
      next = game.getCue();
    } catch (error) {
      console.error(error);
      return;
    }
    const key = JSON.stringify(next);
    if (key === cueKey) return;
    if (next) {
      const check = checkCue(next, info);
      if (!check.ok) {
        console.error(`Minispiel ${info.id}: ungültiger Hinweis (${check.reason})`);
        return;
      }
    }
    cueKey = key;
    cue = next;
    options.onCue(next);
  };

  /** Private Rückmeldungen fragen und Wechsel je Slot melden (CHAOS-242). */
  const pollSecrets = () => {
    if (!game.getSecret || !options.onSecret || state !== 'running') return;
    for (const slot of slots) {
      let next: MinigameSecret | null;
      try {
        next = game.getSecret(slot);
      } catch (error) {
        console.error(error);
        continue;
      }
      const key = JSON.stringify(next);
      if (key === (secretKeys.get(slot) ?? 'null')) continue;
      if (next) {
        const check = checkSecret(next);
        if (!check.ok) {
          console.error(`Minispiel ${info.id}: ungültige Rückmeldung (${check.reason})`);
          continue;
        }
      }
      secretKeys.set(slot, key);
      options.onSecret(slot, next);
    }
  };

  const tickBots = () => {
    for (const bot of bots) {
      if (bot.failed) continue;
      try {
        for (const input of bot.driver.tick()) enqueueBotInput(bot, input);
      } catch (error) {
        // Ein Fehler im Bot darf das Minispiel nicht anhalten: Platz steht still.
        console.error(`Minispiel ${info.id}: KI-Bot für Platz ${bot.driver.slot} gestoppt`, error);
        bot.failed = true;
        bot.queue.length = 0;
        neutralize(bot.driver.slot);
        continue;
      }
      for (let next = bot.queue[0]; next !== undefined; next = bot.queue[0]) {
        if (next.type === 'move') {
          if (phaseSteps - bot.lastMoveStep < BOT_MOVE_STEPS) break;
          bot.lastMoveStep = phaseSteps;
        }
        bot.queue.shift();
        applyInput(bot.driver.slot, next);
      }
    }
  };

  const fixedStep = () => {
    if (state === 'running' && phase !== 'wertung') nextPhase();
    if (state === 'running' && bots.length > 0) tickBots();
    game.update(FIXED_STEP_SECONDS);
    physicsStep?.(FIXED_STEP_SECONDS);
    steps++;
    phaseSteps++;
    pollCue();
    pollSecrets();
    if (state === 'running') settle(phase === 'wertung' ? game.getResult() : null);
  };

  /** Ist die geheime Wahl des Slots offen und kennt sie diese Option (CHAOS-244)? */
  const secretAccepts = (slot: Slot, option: string): boolean => {
    try {
      const secret = game.getSecret?.(slot);
      if (!secret || secret.locked || secret.pick !== null) return false;
      return secret.options.some((entry) => entry.id === option);
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  /** Eingang für Controller und Bots: nur laufend, nur Teilnehmer, Achsen begrenzt. */
  const acceptInput = (slot: Slot, input: MinigameInput) => {
    if (state !== 'running' || paused || !slots.includes(slot) || disconnected.has(slot)) return;
    applyInput(slot, input);
  };

  /** Geprüfte Eingabe ans Spiel (Controller nur im Lauf, Bots auch in der Vorführung). */
  const applyInput = (slot: Slot, input: MinigameInput) => {
    if (disconnected.has(slot) && state === 'running') return;
    if (input.type === 'move') {
      const x = clampAxis(input.x);
      const y = clampAxis(input.y);
      const human = !bots.some((bot) => bot.driver.slot === slot);
      if (x === 0 && y === 0) {
        stickActive.delete(slot);
        sticks.delete(slot);
      } else {
        stickActive.add(slot);
        if (human) sticks.set(slot, { x, y });
      }
      game.handleInput(slot, { type: 'move', x, y });
      return;
    }
    if (input.type === 'pick') {
      if (secretAccepts(slot, input.option)) game.handleInput(slot, input);
      return;
    }
    const buttons = held.get(slot) ?? new Set();
    if (input.type === 'press') {
      if (buttons.has(input.button)) return; // doppeltes press ohne release
      buttons.add(input.button);
    } else {
      if (!buttons.has(input.button)) return;
      buttons.delete(input.button);
    }
    held.set(slot, buttons);
    game.handleInput(slot, input);
  };

  const neutralize = (slot: Slot) => {
    if (stickActive.has(slot)) {
      game.handleInput(slot, { type: 'move', x: 0, y: 0 });
      stickActive.delete(slot);
    }
    for (const button of held.get(slot) ?? []) game.handleInput(slot, { type: 'release', button });
    held.delete(slot);
  };

  const addBots = (seats: readonly MinigameBotSeat[], seed: number) => {
    for (const seat of seats) {
      if (!slots.includes(seat.slot) || bots.some((bot) => bot.driver.slot === seat.slot)) {
        continue;
      }
      if (!game.createBot) {
        console.error(`Minispiel ${info.id} hat keinen KI-Bot; Platz ${seat.slot} steht still`);
        continue;
      }
      try {
        const driver = game.createBot({
          slot: seat.slot,
          strength: clampStrength(seat.strength),
          style: clampBotStyle(seat.style),
          rng: createMinigameRng(botSeed(seed, seat.slot)),
        });
        bots.push({ driver, queue: [], lastMoveStep: Number.NEGATIVE_INFINITY, failed: false });
      } catch (error) {
        console.error(`Minispiel ${info.id}: KI-Bot für Platz ${seat.slot} fehlt`, error);
      }
    }
  };

  /** Effekte fürs Spiel: Die Vorführung bleibt stumm. */
  const fx: MinigameFx = {
    sound: (id, sound) => {
      if (phase !== 'vorfuehrung') options.fx.sound(id, sound);
    },
    burst: (id, at, color) => {
      options.fx.burst(id, at, color);
    },
    shake: (strength) => {
      if (phase !== 'vorfuehrung') options.fx.shake(strength);
    },
  };

  /** Letzte Stimme je Platz und insgesamt (Schritt): nicht plappern, nicht im Chor. */
  const lastVoice = new Map<Slot, number>();
  let lastAnyVoice = Number.NEGATIVE_INFINITY;
  /**
   * Figuren mit Stimme (CHAOS-266, vorerst nur Spiele mit Vorführung): Wer jubelt, schmollt oder
   * getroffen wird, ist auch zu hören. Rein für die Ohren, das Spiel merkt davon nichts.
   */
  const voiced = (handle: CharacterHandle, slot: Slot): CharacterHandle => ({
    root: handle.root,
    id: handle.id,
    dispose: () => {
      handle.dispose();
    },
    play: (animation) => {
      handle.play(animation);
      const mood = VOICE_MOODS[animation];
      if (!mood || phase === 'vorfuehrung') return;
      const since = (step: number) => (steps - step) * FIXED_STEP_SECONDS;
      if (since(lastVoice.get(slot) ?? Number.NEGATIVE_INFINITY) < VOICE_GAP_S) return;
      if (mood === 'sad' && since(lastAnyVoice) < VOICE_GAP_S / 2) return;
      lastVoice.set(slot, steps);
      lastAnyVoice = steps;
      fx.sound(`voice-${handle.id}-${mood}`);
    },
  });

  return {
    get state() {
      return state;
    },
    get elapsedMs() {
      return elapsedMs();
    },
    get result() {
      return result;
    },
    get paused() {
      return paused;
    },
    get botSlots() {
      return bots.map((bot) => bot.driver.slot);
    },
    get cue() {
      return cue;
    },
    async prepare() {
      if (state !== 'created') throw new Error(`prepare in Zustand ${state}`);
      state = 'preparing';
      if (pacing) sliceStartedAt = pacing.now();
      if (info.physics) {
        if (!options.havok) throw new Error(`Minispiel ${info.id} braucht Havok`);
        const plugin = new HavokPlugin(false, options.havok);
        scene.enablePhysics(GRAVITY, plugin);
        // Physik nur im festen Takt der Laufzeit, nicht im Render-Schritt.
        scene.physicsEnabled = false;
        const engine = scene.getPhysicsEngine();
        if (!engine) throw new Error('Physik konnte nicht aktiviert werden');
        engine.setTimeStep(FIXED_STEP_SECONDS);
        physicsStep = (seconds) => {
          engine._step(seconds);
        };
      }
      await game.prepare({
        scene,
        players,
        seed: options.seed,
        rng: createMinigameRng(options.seed),
        timeLimitMs: scoredMs,
        fx,
        characters: {
          // Figuren für native Hosts kennzeichnen (visual.ts), egal welche Fabrik sie baut.
          create: (figureScene, player) => {
            const handle = options.characters.create(figureScene, player);
            markVisual(handle.root, 'figur', player.slot);
            return rehearses ? voiced(handle, player.slot) : handle;
          },
        },
        ...(options.props ? { props: options.props } : {}),
        testMode: options.testMode ?? false,
        ...(options.look ? { look: options.look } : {}),
        ...(options.teams ? { teams: options.teams } : {}),
        pace,
      });
      // Während `prepare` entsorgt? Dann nicht wiederbeleben.
      if ((state as RunnerState) === 'preparing') state = 'ready';
    },
    start() {
      if (state !== 'ready') throw new Error(`start in Zustand ${state}`);
      state = 'running';
      const rehearsed = phase === 'vorfuehrung';
      if (warmupMs > 0) {
        phase = 'probelauf';
        const seed = (options.seed ^ 0x9e37_79b9) >>> 0;
        restart('probelauf', seed, info.durationMs);
        begin(options.bots ?? [], seed);
      } else {
        phase = 'wertung';
        if (rehearsed) restart('wertung', options.seed, scoredMs);
        begin(options.bots ?? [], options.seed);
      }
      for (const slot of disconnected) neutralize(slot);
      pollCue();
      pollSecrets();
    },
    finishNow() {
      if (state !== 'running') return;
      settle(game.getResult(), true);
    },
    input(slot, input) {
      acceptInput(slot, input);
    },
    setConnected(slot, connected) {
      if (!slots.includes(slot)) return;
      if (connected) {
        disconnected.delete(slot);
        return;
      }
      disconnected.add(slot);
      sticks.delete(slot);
      if (state === 'running') neutralize(slot);
    },
    advance(seconds) {
      if (paused) return 0;
      const demo = state === 'ready' && rehearses;
      if (state !== 'running' && state !== 'finished' && !demo) return 0;
      accumulator += Math.max(0, seconds);
      let done = 0;
      while (accumulator >= FIXED_STEP_SECONDS && done < maxSteps) {
        accumulator -= FIXED_STEP_SECONDS;
        if (demo) demoStep();
        else fixedStep();
        done++;
      }
      // Rückstand nach einem Hänger verwerfen statt nachzuholen.
      if (done === maxSteps) accumulator = Math.min(accumulator, FIXED_STEP_SECONDS);
      return done;
    },
    step(count = 1) {
      if (state !== 'running' && state !== 'finished') throw new Error(`step in Zustand ${state}`);
      for (let index = 0; index < count; index++) fixedStep();
    },
    pause() {
      // Bot-Warteschlangen leeren: Nach `resume` entscheiden die Bots neu.
      for (const bot of bots) bot.queue.length = 0;
      // Server-Pause (ADR-015): Takt steht, Eingaben werden ignoriert. Gehaltene Sticks und
      // Knöpfe lassen los, damit nach `resume` nichts „klemmt“ (Loslassen kommt in der Pause
      // nicht mehr an, der Server leitet dann keine Eingaben weiter).
      if (paused) return;
      paused = true;
      sticks.clear();
      if (state === 'running') for (const slot of slots) neutralize(slot);
    },
    resume() {
      // Rückstand aus der Pause wird nicht nachgeholt: Spielzeit läuft genau dort weiter.
      paused = false;
      accumulator = 0;
    },
    hud() {
      const hud = game.getHud();
      if (state !== 'running' || phase === 'wertung' || phase === 'vorfuehrung') return hud;
      const pause = phase === 'pause';
      const left = pause ? 0 : warmupMs - WARMUP_PAUSE_MS - phaseSteps * FIXED_STEP_SECONDS * 1000;
      return {
        remainingMs: pause ? scoredMs : Math.max(0, Math.round(left)),
        scores: hud.scores,
        banner: pause ? WARMUP_OVER_BANNER : WARMUP_BANNER,
      };
    },
    dispose() {
      if (state === 'disposed') return;
      state = 'disposed';
      try {
        game.dispose();
      } finally {
        physicsStep = null;
        if (scene.isPhysicsEnabled()) scene.disablePhysicsEngine();
      }
    },
  };
}

interface BotSeatState {
  readonly driver: MinigameBotDriver;
  /** Noch nicht weitergegebene Eingaben in Reihenfolge; ein Stick wartet auf seine Rate. */
  readonly queue: MinigameInput[];
  lastMoveStep: number;
  failed: boolean;
}

/** Eingabe einreihen; aufeinanderfolgende Stick-Eingaben verschmelzen zur neuesten. */
function enqueueBotInput(bot: BotSeatState, input: MinigameInput): void {
  const last = bot.queue[bot.queue.length - 1];
  if (input.type === 'move' && last?.type === 'move') {
    bot.queue[bot.queue.length - 1] = input;
    return;
  }
  bot.queue.push(input);
}

function clampAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}
