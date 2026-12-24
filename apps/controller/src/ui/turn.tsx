import { PLAYER_SLOTS, type SlotNumber } from '@chaos-party/protocol';

/**
 * Kurze, große Einblendung zum Zugbeginn: Symbol und „Du bist dran!“ in Spielerfarbe. Fängt
 * keine Berührungen ab (darunter kann schon getippt werden) und blendet sich selbst aus.
 */
export function TurnFlare({ turnKey, slot }: { turnKey: string | null; slot: SlotNumber }) {
  if (turnKey === null) return null;
  return (
    <div key={turnKey} className="turn-flare" data-testid="turn-flare" aria-hidden="true">
      <span className="turn-flare-symbol">{PLAYER_SLOTS[slot].symbol}</span>
      <span className="turn-flare-text ui-text">Du bist dran!</span>
    </div>
  );
}
