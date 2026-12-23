/**
 * Geheime Wahl (rein, aus Drei Türen herausgelöst, CHAOS-245): Jeder zeigt mit dem Stick auf eine
 * Möglichkeit oder tippt sie an (CHAOS-244) und legt sie einmal fest. Öffentlich ist nur, **dass** jemand gewählt hat (`has`);
 * die Wahl selbst kommt erst mit `reveal` heraus oder geht mit `ofSlot` an den eigenen Controller
 * (CHAOS-242). Was eine Wahl bedeutet und wann gewählt werden darf, entscheidet das Spiel.
 */
import type { Slot } from '@chaos-party/minigame-sdk';

export class SecretPicks<T extends string | number> {
  readonly #aims = new Map<Slot, T | null>();
  readonly #picks = new Map<Slot, T>();

  constructor(private readonly slots: readonly Slot[]) {}

  /** Worauf der Stick zeigt (`null` = auf nichts); bleibt über Runden hinweg stehen. */
  aim(slot: Slot, option: T | null): void {
    this.#aims.set(slot, option);
  }

  /**
   * Legt eine Möglichkeit fest, einmal je Runde: die angetippte (`option`, CHAOS-244) oder ohne
   * Angabe die, auf die der Stick zeigt. Liefert, ob es gewirkt hat.
   */
  pick(slot: Slot, option: T | null = this.#aims.get(slot) ?? null): boolean {
    if (option === null || this.has(slot) || !this.slots.includes(slot)) return false;
    this.#picks.set(slot, option);
    return true;
  }

  /** Hat gewählt (darf jeder sehen). */
  has(slot: Slot): boolean {
    return this.#picks.has(slot);
  }

  /** Ziel und Wahl von `slot`, **nur** für den eigenen Controller. */
  ofSlot(slot: Slot): { readonly aim: T | null; readonly pick: T | null } {
    return { aim: this.#aims.get(slot) ?? null, pick: this.#picks.get(slot) ?? null };
  }

  /** Deckt auf (`null` = nicht gewählt) und leert die Wahl für die nächste Runde. */
  reveal(): Map<Slot, T | null> {
    const picks = new Map(this.slots.map((slot) => [slot, this.#picks.get(slot) ?? null]));
    this.#picks.clear();
    return picks;
  }
}
