/**
 * MG-195 Schlüsselloch (CHAOS-113): Die Tür schwingt, das Schloss wandert mit. Nur mit dem Stick:
 * Schlüssel davor führen und im richtigen Moment hineinschieben. Zwei Türen. Rein.
 */
import {
  gaussian,
  reactionSample,
  type BotAction,
  type BotProfile,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { BaseMicro, clamp1 } from './base.ts';
import {
  perSlot,
  PHOTO_FINISH,
  type MicroDefinition,
  type MicroGame,
  type MicroInfo,
} from './micro.ts';

export const SCHLUESSEL_INFO: MicroInfo = {
  id: 'schluessel',
  sketch: 'MG-195',
  title: 'Schlüsselloch',
  word: 'ÖFFNEN!',
  icon: '🔑',
  durationMs: 7_000,
  photoFinish: PHOTO_FINISH,
  controls: { joystick: 'Schlüssel', a: null, b: null },
};

export const SCHLUESSEL_RULES = {
  doors: 2,
  keySpeed: 1.9,
  /** Start des Schlüssels und Ebene der Tür (v). */
  homeV: -0.75,
  doorV: 0.65,
  /** Halbe Breite des Schlosses (u). */
  tolerance: 0.13,
  /** Die Tür schwingt um ihre Mitte, die zweite schneller. */
  swing: 0.32,
  swingHz: [0.34, 0.46],
  /** Daneben: Der Schlüssel prallt ab und klemmt kurz. */
  bounceV: -0.45,
  stunS: 0.5,
} as const;

export interface KeyLane {
  x: number;
  y: number;
  opened: number;
  misses: number;
  stunUntil: number;
  /** Zuletzt geöffnet (für das Aufspringen im Bild). */
  openedAt: number;
  doneAt: number | null;
}

export class SchluesselGame extends BaseMicro {
  readonly lanes: Map<Slot, KeyLane>;
  /** Je Tür die Mitte des Schwingens (für alle gleich); die Phase hat jede Bahn für sich. */
  private readonly centers: readonly number[];
  private readonly phases: Map<Slot, number>;

  constructor(slots: readonly Slot[], rng: MinigameRng) {
    super(SCHLUESSEL_INFO, slots);
    // Immer neben der Startlage: Blind geradeaus schieben trifft nie.
    this.centers = Array.from(
      { length: SCHLUESSEL_RULES.doors },
      () => (rng.next() < 0.5 ? -1 : 1) * (0.46 + rng.next() * 0.1),
    );
    this.phases = perSlot(slots, () => rng.next() * Math.PI * 2);
    this.lanes = perSlot(slots, () => ({
      x: 0,
      y: SCHLUESSEL_RULES.homeV,
      opened: 0,
      misses: 0,
      stunUntil: 0,
      openedAt: -1,
      doneAt: null,
    }));
  }

  /** Wo das Schloss von `slot` zur Zeit `t` ist (u). */
  lockAt(slot: Slot, t: number): number {
    const { doors, swing, swingHz } = SCHLUESSEL_RULES;
    const index = Math.min(this.lanes.get(slot)?.opened ?? 0, doors - 1);
    const angle = (this.phases.get(slot) ?? 0) + t * (swingHz[index] ?? 0.4) * Math.PI * 2;
    return (this.centers[index] ?? 0) + swing * Math.sin(angle);
  }

  press(): void {
    // Kein Knopf: Hineingeschoben wird mit dem Stick.
  }

  protected override advance(dt: number): void {
    const rules = SCHLUESSEL_RULES;
    for (const [slot, lane] of this.lanes) {
      if (lane.doneAt !== null || this.time < lane.stunUntil) continue;
      const stick = this.sticks.get(slot) ?? { x: 0, y: 0 };
      const scale = Math.max(1, Math.hypot(stick.x, stick.y));
      lane.x = clamp1(lane.x + (stick.x / scale) * rules.keySpeed * dt);
      lane.y = Math.max(-1, lane.y + (stick.y / scale) * rules.keySpeed * dt);
      if (lane.y < rules.doorV) continue;
      if (Math.abs(lane.x - this.lockAt(slot, this.time)) <= rules.tolerance) {
        lane.opened++;
        lane.openedAt = this.time;
        lane.y = rules.homeV;
        lane.stunUntil = this.time + 0.25;
        if (lane.opened >= rules.doors) lane.doneAt = this.time;
      } else {
        lane.misses++;
        lane.y = rules.bounceV;
        lane.stunUntil = this.time + rules.stunS;
      }
    }
  }

  done(slot: Slot): boolean {
    return this.lanes.get(slot)?.doneAt != null;
  }

  scores() {
    return this.slots.map((slot) => {
      const lane = this.lanes.get(slot);
      const score =
        lane?.doneAt != null ? this.finishScore(lane.doneAt) : (lane?.opened ?? 0) * 100;
      return { slot, score };
    });
  }

  status(slot: Slot): string | undefined {
    const lane = this.lanes.get(slot);
    if (!lane) return undefined;
    if (lane.doneAt !== null) return 'offen!';
    if (lane.misses > 0 && this.time < lane.stunUntil && lane.y === SCHLUESSEL_RULES.bounceV) {
      return 'klemmt!';
    }
    return `Tür ${String(lane.opened + 1)}/${String(SCHLUESSEL_RULES.doors)}`;
  }
}

class SchluesselBot {
  private readonly seenAt: number;
  private error = 0;

  constructor(
    private readonly slot: Slot,
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {
    this.seenAt = reactionSample(rng, profile.reactionMs) / 1000;
  }

  act(game: MicroGame): BotAction | null {
    const schluessel = game as SchluesselGame;
    const lane = schluessel.lanes.get(this.slot);
    if (lane?.doneAt !== null || schluessel.time < this.seenAt) return null;
    // Schätzt je Anlauf neu, wo das Schloss beim Hineinschieben ist, und liegt etwas daneben.
    const fresh = lane.y < -0.4;
    if (fresh) this.error = gaussian(this.rng) * this.profile.aimNoise * 0.4;
    const lag = (this.profile.reactionMs / 1000) * 0.2;
    const aim = schluessel.lockAt(this.slot, schluessel.time - lag) + this.error;
    const diff = aim - lane.x;
    const near = Math.abs(diff) < 0.1 + this.profile.falseStart * 0.25;
    const waitV = SCHLUESSEL_RULES.doorV - 0.3;
    const push = near ? 1 : lane.y < waitV ? 0.8 : 0;
    return { stick: { x: clamp1(diff * 7), y: push } };
  }
}

export const SCHLUESSEL: MicroDefinition<SchluesselGame> = {
  info: SCHLUESSEL_INFO,
  create: (slots, rng) => new SchluesselGame(slots, rng),
  bot: (slot, profile, rng) => new SchluesselBot(slot, profile, rng),
};
