/**
 * Ansicht für Runden mit geheimer Wahl (CHAOS-105): Eingaben und private Auswahl an die Logik
 * (`VoteRules`), dazu zwei gemeinsame Zeichen. Eine Sprechblase über der Figur heißt „hat
 * gewählt“ (nie, was), der Balken zeigt die restliche Zeit. Alles andere baut das Spiel.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { MinigameInput, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';
import type { MinigameContext, MinigameFx } from '@chaos-party/minigame-sdk/babylon';
import type { VoteEvent, VoteRules } from '../vote.ts';
import { SlotFigure, type SlotFigureOptions } from './figures.ts';
import { KitMinigame } from './minigame.ts';
import type { PropPart } from './parts.ts';
import { buildProp, type PropOptions } from './props.ts';
import type { MinigameStage } from './stage.ts';

const BLOB = { finish: 'lack', emissive: 0.35, detail: 12 } as const;
const BUBBLE: readonly PropPart[] = [
  ['ball', [0.95, 0.62, 0.3], '#ffffff', [0, 0, 0], BLOB],
  ['ball', [0.2], '#ffffff', [-0.34, -0.4, 0], BLOB],
  ['box', [0.12, 0.24, 0.08], '#2f9e44', [-0.13, -0.05, -0.17], { ...BLOB, rot: [0, 0, 0.75] }],
  ['box', [0.12, 0.42, 0.08], '#2f9e44', [0.09, 0.02, -0.17], { ...BLOB, rot: [0, 0, -0.55] }],
];

export interface Spot {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
}
export interface Pose {
  /** Blickrichtung (Standard: zur Kamera). */
  readonly turn?: number;
  readonly stunned?: boolean;
}

/** Ein Sprung an einen neuen Platz dauert so lange (s). */
const HOP_S = 0.5;
/** Die Sprechblase schwebt so hoch über den Füßen, rechts neben dem Abzeichen. */
const BUBBLE_Y = 2.55;

export abstract class VoteMinigame<
  P extends string,
  E extends { readonly type: string },
  L extends VoteRules<P, string, E>,
> extends KitMinigame<L, VoteEvent<P> | E> {
  protected readonly homes = new Map<Slot, Spot>();
  private readonly hops = new Map<Slot, { from: Spot; to: Spot; at: number }>();
  private readonly bubbles = new Map<Slot, TransformNode>();
  private timer: TransformNode | null = null;

  /** Ton, Effekte und Ansicht zu einem Ereignis des Spiels oder einem neuen Abschnitt. */
  protected abstract show(
    event: Exclude<VoteEvent<P>, { type: 'chosen' }> | E,
    fx: MinigameFx,
    logic: L,
  ): void;

  protected input(slot: Slot, input: MinigameInput, logic: L): VoteEvent<P> | null {
    if (input.type === 'move') logic.aim(slot, input.x, input.y);
    if (input.type === 'pick') return logic.choose(slot, input.option);
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  /** Eigene Wahl nur am eigenen Controller. */
  getSecret(slot: Slot): MinigameSecret | null {
    return this.running ? (this.logic?.secretOf(slot) ?? null) : null;
  }

  protected override status(slot: Slot, logic: L): string | undefined {
    if (logic.asking && logic.mayVote(slot)) return logic.hasChosen(slot) ? 'gewählt ✓' : undefined;
    const gain = logic.gains.get(slot) ?? 0;
    return gain === 0 ? undefined : `${gain > 0 ? '+' : '−'}${String(Math.abs(gain))}`;
  }

  protected onEvent(event: VoteEvent<P> | E, fx: MinigameFx, logic: L): void {
    if (event.type === 'chosen') fx.sound('pop', { volume: 0.35 });
    else this.show(event as Exclude<VoteEvent<P>, { type: 'chosen' }> | E, fx, logic);
  }

  /** Figuren samt Sprechblase aufstellen; `at` nennt den festen Platz je Spieler. */
  protected async seat(
    stage: MinigameStage,
    { players }: MinigameContext,
    at: (index: number, count: number) => Spot,
    options: SlotFigureOptions = { ringRadius: 0.55 },
  ): Promise<void> {
    for (const [index, player] of players.entries()) {
      const { slot } = player;
      const home = at(index, players.length);
      await stage.pace();
      this.homes.set(slot, home);
      this.hops.set(slot, { from: home, to: home, at: -HOP_S });
      this.bubbles.set(slot, buildProp(stage, 'gewaehlt', BUBBLE, slot, { hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player, options));
    }
  }

  /** Lässt eine Figur an einen Platz hüpfen (ohne `to` nach Hause). */
  protected send(slot: Slot, logic: L, to: Spot | undefined = this.homes.get(slot)): void {
    if (!to) return;
    this.hops.set(slot, { from: this.spotOf(slot, logic), to, at: logic.clock.time });
  }

  /** Wo eine Figur gerade ist, auch mitten im Sprung. */
  protected spotOf(slot: Slot, logic: L): Required<Spot> {
    const hop = this.hops.get(slot);
    if (!hop) return { x: 0, y: 0, z: 0 };
    const t = Math.min(1, (logic.clock.time - hop.at) / HOP_S);
    const mix = (a = 0, b = 0) => a + (b - a) * t;
    const { from, to } = hop;
    const y = mix(from.y, to.y) + (t < 1 ? Math.sin(t * Math.PI) * 0.8 : 0);
    return { x: mix(from.x, to.x), y, z: mix(from.z, to.z) };
  }

  /** Figur, Abzeichen und Sprechblase an ihren Platz setzen (jeden Schritt). */
  protected stand(slot: Slot, logic: L, dt: number, pose: Pose = {}): void {
    const { x, y, z } = this.spotOf(slot, logic);
    const jumping = logic.clock.time - (this.hops.get(slot)?.at ?? 0) < HOP_S;
    const figure = this.figures.get(slot);
    figure?.place(x, z, pose.turn ?? Math.PI, y);
    const stunned = pose.stunned === true && !jumping;
    figure?.show({ stunned, dashing: jumping, moving: false }, dt, this.over);
    const bubble = this.bubbles.get(slot);
    bubble?.setEnabled(logic.asking && logic.mayVote(slot) && logic.hasChosen(slot));
    bubble?.position.set(x + 0.75, y + BUBBLE_Y, z);
  }

  protected buildTimer(stage: MinigameStage, width: number, at: PropOptions): void {
    const bar: readonly PropPart[] = [['box', [width, 0.18, 0.18], '#ff7a00', [0, 0, 0], BLOB]];
    this.timer = buildProp(stage, 'zeitbalken', bar, 0, at);
  }

  protected syncTimer(logic: L): void {
    this.timer?.setEnabled(logic.asking);
    if (this.timer) this.timer.scaling.x = Math.max(0.01, logic.leftShare);
  }
}
