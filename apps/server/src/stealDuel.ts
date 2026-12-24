import { STEAL_DUEL_RULE, type StealDuelRules } from '@chaos-party/game-core';

/**
 * Schalter `MUENZKLAU_DUELL` (CHAOS-262): leer, `an` oder `1` = Münzklau als Drück-Duell
 * (Standard), `aus` oder `0` = das frühere Reaktionsfenster mit „Festhalten!“. Unbekannte Werte
 * liefern `undefined` (Aufrufer warnt und nimmt den Standard).
 */
export function parseStealDuel(raw: string | undefined): StealDuelRules | null | undefined {
  switch (raw?.trim().toLowerCase() ?? '') {
    case '':
    case 'an':
    case '1':
      return STEAL_DUEL_RULE;
    case 'aus':
    case '0':
      return null;
    default:
      return undefined;
  }
}

export const STEAL_DUEL_CHOICES = ['an', 'aus'] as const;
