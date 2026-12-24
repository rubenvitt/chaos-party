/**
 * Bot für Vogel-Melodie: merkt sich die Töne, fällt manchmal auf den Kuckuck herein und singt mit
 * seinem Tempo nach. Vergisst er einen Ton, rät er.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TONES, VogelLogic, type Tone } from './logic.ts';

const PUSH: Record<Tone, { x: number; y: number }> = {
  hoch: { x: 0, y: 1 },
  rechts: { x: 1, y: 0 },
  tief: { x: 0, y: -1 },
  links: { x: -1, y: 0 },
};

export class VogelBot extends KitBot<VogelLogic> {
  private round = -1;
  private known: (Tone | null)[] = [];
  private pushAt = 0;
  private held = false;

  act(game: VogelLogic): BotAction | null {
    const { profile, rng } = this;
    const { phase, round } = game.rounds;
    const now = game.clock.time;
    const me = game.singer(this.slot);
    if (!me) return null;
    if (this.held && now >= this.pushAt - 0.08) {
      this.held = false;
      return { stick: { x: 0, y: 0 } };
    }
    if (phase !== 'fragen' || me.sung.length >= game.melody.length) return null;
    if (this.round !== round) {
      this.round = round;
      this.listen(game);
      this.pushAt = now + profile.reactionMs / 1000 + rng.next() * 0.2;
    }
    if (this.held || now < this.pushAt) return null;
    this.pushAt = now + Math.max(0.2, 0.2 + profile.reactionMs / 2500 + gaussian(rng) * 0.04);
    this.held = true;
    this.decisions++;
    return { stick: PUSH[this.known[me.sung.length] ?? rng.pick(TONES)] };
  }

  private listen(game: VogelLogic): void {
    const { profile, rng } = this;
    const heard = game.notes.filter(
      ({ cuckoo }) => !cuckoo || rng.next() > profile.awareness + 0.1,
    );
    // Eine Folge merkt man sich in kleinen Gruppen, deshalb zählt nicht jeder Ton voll.
    const chance = recallChance(profile, game.notes.length * 0.92);
    // Der Anfang einer Melodie bleibt am besten hängen.
    this.known = heard.map(({ tone }, n) => {
      return rng.next() < (n < 2 ? 0.3 + chance * 0.7 : chance) ? tone : null;
    });
  }
}

/** Vogel-Melodie für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const VOGEL_BOT_ADAPTER = kitBotAdapter(VogelLogic, VogelBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const VOGEL_INTRUDERS = [
  kitIntruder<VogelLogic>('zappler', 'Rührt den Stick wild im Kreis', (game) => {
    const n = Math.floor(game.clock.time * 8);
    return { stick: n % 2 ? { x: 0, y: 0 } : PUSH[TONES[(n >> 1) % 4] ?? 'hoch'] };
  }),
];
