/**
 * Ablauf-Rahmen für „Gemeinsam gegen das Chaos“ (CHAOS-112): `KitMinigame`, das den gemeinsamen
 * Stand im HUD zeigt und die erreichte Stufe als Ausgang meldet. Die Plätze gehen nach den eigenen
 * Punkten. Ohne Aufstellung (Vorschau, Vertragstests) gibt es keinen Ausgang.
 */
import type { MinigameOutcome, Slot } from '@chaos-party/minigame-sdk';
import type { CoopRules } from '../coop.ts';
import { SlotFigure, type FigureState, type SlotFigureOptions } from './figures.ts';
import { KitMinigame, type KitLogic } from './minigame.ts';
import type { MinigameStage } from './stage.ts';

export abstract class CoopMinigame<L extends CoopRules & KitLogic<E>, E> extends KitMinigame<L, E> {
  /** Figuren aller Personen anlegen; `pose` stellt sie auf. */
  protected async addFigures(stage: MinigameStage, options: SlotFigureOptions = {}): Promise<void> {
    for (const player of this.ctx?.players ?? []) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, options));
    }
  }

  /** Figur aufstellen und animieren; am Ende schauen alle zur Kamera. */
  protected pose(
    slot: Slot,
    at: { readonly x: number; readonly z: number; readonly heading: number; readonly y?: number },
    state: FigureState,
    dt: number,
  ): void {
    const figure = this.figures.get(slot);
    figure?.place(at.x, at.z, this.over ? Math.PI : at.heading, at.y);
    figure?.show(state, dt, this.over);
  }

  protected override outcome(logic: L): MinigameOutcome | null {
    return this.ctx?.teams ? { kind: 'koop', tier: logic.tier } : null;
  }

  protected override banner(logic: L): string {
    return logic.sharedText;
  }
}
