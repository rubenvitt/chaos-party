/**
 * Bot für die Floß-Fracht. Bauchgefühl: Steine zählen mehr, also Steine. Wer nachdenkt, schaut auf
 * die Schieflage und die Welle und nimmt eine Feder, wenn die eigene Ecke sonst absäuft.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { FLOSS_RULES, FlossLogic, type Cargo, type Cargos } from './logic.ts';

export class FlossBot extends VoteBot<FlossLogic> {
  protected override readonly dreams = 24;
  protected override readonly respect = 0.6;
  protected override readonly effort = 2;
  protected override readonly sharpness = 5;

  protected hunch(_game: FlossLogic, _slot: Slot, rng: MinigameRng): Cargo {
    return rng.next() < 0.68 ? 'stein' : 'feder';
  }

  protected gain(game: FlossLogic, slot: Slot, picks: Picks): number {
    const cargos = picks as Cargos;
    const value = game.value(slot) + FLOSS_RULES.worth[cargos.get(slot) ?? 'feder'] * game.factor;
    return game.outcome(cargos).wet.includes(slot) ? 0 : value;
  }
}

export const FRACHT_BOT_ADAPTER = kitBotAdapter(FlossLogic, FlossBot, { apply: applyVote });

export const FRACHT_INTRUDERS = [
  kitIntruder<FlossLogic>('nur-federn', 'Lädt nur Federn', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { press: ['b'] } : null,
  ),
];
