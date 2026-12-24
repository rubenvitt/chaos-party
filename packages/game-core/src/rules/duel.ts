/**
 * Münzklau-Duell (CHAOS-262, ADR-025): Statt des Reaktionsfensters drücken Dieb und Opfer um
 * die Wette. Ansage (`introMs`), Drückphase (`playMs`), Ergebnis (`spaceEventMs`), dann würfelt
 * der Dieb weiter. Alles läuft in der Phase `reaction-window` ohne Prompt; der Stand steht
 * öffentlich in `GameState.duel`.
 *
 * - Je größer der Vorsprung des Diebs, desto mehr Münzen wechseln ({@link duelLoss}).
 * - Schild: Das Opfer beendet das Duell sofort ohne Verlust, auch schon in der Ansage.
 * - Wer nicht drückt (getrennt, abgelenkt), hat null Drücker; die Zeit beendet das Duell immer.
 */
import type { Slot, StealDuelRules, StealDuelState } from '../types.ts';
import { sabotageAmount, transferCoins } from './economy.ts';
import { playerOf, schedule, type Ctx } from './internal.ts';

/**
 * Höchsttempo gezählter Drücker je Sekunde. Zwei Daumen im Wechsel schaffen etwa 12; schneller
 * zählt nicht, damit Trommeln mit der ganzen Hand oder ein Skript nicht gewinnt.
 */
export const DUEL_MAX_RATE = 14;
/** So viele Drücker dürfen auf einmal ankommen (Netz bündelt Nachrichten). */
export const DUEL_BURST = 5;

/** Tempo-Grenze einer Seite (Token-Bucket): Vorrat und Zeitpunkt der letzten Rechnung. */
export interface DuelBucket {
  tokens: number;
  at: number;
}

/** Interner Zwischenstand des Duells (nicht öffentlich). */
export interface DuelInternal {
  attacker: DuelBucket;
  target: DuelBucket;
}

/**
 * Verlust des Opfers: Gleichstand = halber Einsatz; der relative Vorsprung verschiebt den Anteil
 * (`leadFactor`), gerundet zugunsten des Opfers. Drückt der Dieb gar nicht, bekommt er nichts.
 */
export function duelLoss(
  stake: number,
  presses: StealDuelState['presses'],
  leadFactor: number,
): number {
  const { attacker, target } = presses;
  if (stake <= 0 || attacker <= 0) return 0;
  const lead = (attacker - target) / (attacker + target);
  const share = Math.min(1, Math.max(0, 0.5 + leadFactor * lead));
  // Kleine Toleranz gegen Rundungsrauschen (z. B. 2,5000000000000004).
  return Math.max(0, Math.ceil(stake * share - 0.5 - 1e-9));
}

/** Duell eröffnen; ohne Einsatz (leerer Beutel) gibt es gleich „nichts zu holen“. */
export function openDuel(
  ctx: Ctx,
  rule: StealDuelRules,
  attacker: Slot,
  target: Slot,
  t: number,
): void {
  const stake = Math.min(
    sabotageAmount(ctx.rules.items, 'coin-steal', ctx.d.round),
    playerOf(ctx, target).coins,
  );
  if (stake <= 0) {
    ctx.events.push({ type: 'coins-stolen', from: target, to: attacker, amount: 0 });
    schedule(ctx, 'reaction-window', t, ctx.rules.pacing.spaceEventMs);
    return;
  }
  const startsAt = t + rule.introMs;
  ctx.d.duel = {
    attacker,
    target,
    stake,
    presses: { attacker: 0, target: 0 },
    startsAt,
    endsAt: startsAt + rule.playMs,
  };
  ctx.d.internal.duel = {
    attacker: { tokens: DUEL_BURST, at: startsAt },
    target: { tokens: DUEL_BURST, at: startsAt },
  };
  ctx.events.push({
    type: 'duel-opened',
    attacker,
    target,
    stake,
    introMs: rule.introMs,
    playMs: rule.playMs,
  });
  schedule(ctx, 'reaction-window', t, rule.introMs + rule.playMs);
}

/** Läuft gerade ein Duell (Ansage oder Drückphase, noch ohne Ergebnis)? */
export function openDuelOf(ctx: Ctx): StealDuelState | null {
  const duel = ctx.d.duel;
  return duel && duel.result === undefined ? duel : null;
}

/** Ein Drücker von `slot`. Vor dem Start und über dem Höchsttempo zählt er nicht. */
export function duelMash(ctx: Ctx, duel: StealDuelState, slot: Slot, at: number): void {
  const side = slot === duel.attacker ? 'attacker' : 'target';
  const buckets = ctx.d.internal.duel;
  if (!buckets || at < duel.startsAt || at >= duel.endsAt) return;
  const bucket = buckets[side];
  bucket.tokens = Math.min(
    DUEL_BURST,
    bucket.tokens + (Math.max(0, at - bucket.at) * DUEL_MAX_RATE) / 1000,
  );
  bucket.at = Math.max(bucket.at, at);
  if (bucket.tokens < 1) return;
  bucket.tokens -= 1;
  ctx.d.duel = { ...duel, presses: { ...duel.presses, [side]: duel.presses[side] + 1 } };
}

/** Duell auflösen: per Schild sofort (`shield`) oder nach Zeit mit dem Stand der Drücker. */
export function resolveDuel(
  ctx: Ctx,
  duel: StealDuelState,
  by: 'mash' | 'shield',
  t: number,
): void {
  const { attacker, target, stake, presses } = duel;
  const rule = ctx.rules.items.stealDuel;
  const loss = by === 'shield' ? 0 : duelLoss(stake, presses, rule?.leadFactor ?? 0);
  const amount = Math.min(loss, playerOf(ctx, target).coins);
  ctx.d.duel = { ...duel, result: { by, amount } };
  delete ctx.d.internal.duel;
  ctx.events.push({ type: 'duel-resolved', attacker, target, stake, presses, by, amount });
  if (by === 'shield') {
    const items = playerOf(ctx, target).items;
    const index = items.indexOf('shield');
    if (index >= 0) items.splice(index, 1);
    ctx.events.push({ type: 'item-used', slot: target, item: 'shield' });
  } else {
    transferCoins(ctx, target, attacker, amount, 'steal');
    ctx.events.push({ type: 'coins-stolen', from: target, to: attacker, amount });
  }
  schedule(ctx, 'reaction-window', t, ctx.rules.pacing.spaceEventMs);
}

/** Pause vorbei: Zeiten des Duells rücken um `delta` nach hinten. */
export function shiftDuel(ctx: Ctx, delta: number): void {
  const { d } = ctx;
  if (!d.duel) return;
  d.duel = { ...d.duel, startsAt: d.duel.startsAt + delta, endsAt: d.duel.endsAt + delta };
  const buckets = d.internal.duel;
  if (!buckets) return;
  buckets.attacker.at += delta;
  buckets.target.at += delta;
}
