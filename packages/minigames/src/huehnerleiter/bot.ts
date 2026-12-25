/**
 * Bot für die Hühnerleiter. Bauchgefühl: möglichst weit unten. Wer nachdenkt, setzt sich dorthin, wo
 * er die anderen nicht vermutet. Er klettert Ruck für Ruck wie ein Mensch mit dem Stick.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type BotAction,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { LEITER_RULES, LeiterLogic, RUNGS, type Rung, type RungPicks } from './logic.ts';

/** So lange kippt der Stick nach oben und wieder zurück (s). */
const TILT_S = 0.09;

export class LeiterBot extends VoteBot<LeiterLogic> {
  protected override readonly dreams = 24;
  protected override readonly effort = 2;
  protected override readonly respect = 0.3;
  protected override readonly sharpness = 5;
  /** Ein Ruck braucht Hin und Zurück, beides so lange, dass kein Gerät es verschluckt. */
  private climbed = { round: -1, steps: 0, up: false, next: 0 };

  protected hunch(game: LeiterLogic, slot: Slot, rng: MinigameRng): Rung {
    // Wer nicht hinschaut, übersieht die Henne.
    const free: readonly Rung[] = this.attentive(slot)
      ? RUNGS.filter((rung) => rung !== game.hen)
      : RUNGS;
    if (rng.next() < 0.1) return rng.pick(free);
    const temper = this.temperOf(game, slot);
    return free[temper < 0.5 ? 0 : temper < 0.8 ? 1 : 2] ?? '1';
  }

  protected gain(game: LeiterLogic, slot: Slot, picks: Picks): number {
    const place = game.loners(picks as RungPicks).indexOf(slot);
    if (place >= 0) return game.corn(place);
    return game.crowded(slot, picks as RungPicks) ? LEITER_RULES.crowd * game.factor : 0;
  }

  protected override commit(game: LeiterLogic, option: string): BotAction | null {
    if (this.climbed.round !== game.round) {
      this.climbed = { round: game.round, steps: 0, up: false, next: 0 };
    }
    const { climbed } = this;
    if (game.clock.time < climbed.next) return null;
    climbed.next = game.clock.time + TILT_S;
    if (climbed.up) {
      climbed.up = false;
      return { stick: { x: 0, y: 0 } };
    }
    if (climbed.steps >= Number(option)) return null;
    climbed.steps++;
    climbed.up = true;
    this.decisions++;
    return { stick: { x: 0, y: 1 } };
  }
}

export const LEITER_BOT_ADAPTER = kitBotAdapter(LeiterLogic, LeiterBot, { apply: applyVote });

export const LEITER_INTRUDERS = [
  kitIntruder<LeiterLogic>('immer-unten', 'Setzt sich immer ganz nach unten', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { stick: { x: 0, y: 1 } } : { stick: { x: 0, y: 0 } },
  ),
];
