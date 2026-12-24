/** Gemeinsame Textbausteine der Brettphase: Spielername und Münzbetrag. */
import { PLAYER_SLOTS, type BoardView, type SlotNumber } from '@chaos-party/protocol';

/** Name eines Spielers: aus dem Spielstand, sonst Farbname des Slots. */
export function playerName(view: BoardView | null, slot: SlotNumber): string {
  return view?.players.find((p) => p.slot === slot)?.name ?? PLAYER_SLOTS[slot].label;
}

export function coins(amount: number): string {
  return amount === 1 ? '1 Münze' : `${amount} Münzen`;
}
