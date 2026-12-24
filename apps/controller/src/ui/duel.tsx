/** Anzeige des Münzklau-Duells (CHAOS-262), gemeinsam für iPhone und iPad-Zone. */
import type { CSSProperties } from 'react';
import { PLAYER_SLOTS } from '@chaos-party/protocol';
import { duelAlertId, type DuelView } from '../board/duel.ts';
import type { SlotContext } from '../state/reducer.ts';
import { CountdownBar, ReactionBuzz } from './board.tsx';

/** Titel, Tauziehen (eigene Farbe links, Gegenseite rechts) und Restzeit. */
export function DuelCard({
  view,
  context,
  compact = false,
}: {
  view: DuelView;
  context: SlotContext;
  compact?: boolean;
}) {
  const alert = duelAlertId(context);
  return (
    <div
      className="duel-card"
      data-testid="duel"
      data-role-in-duel={view.role}
      data-stage={view.stage}
      data-outcome={view.outcome ?? 'none'}
      data-compact={compact}
      style={
        {
          '--duel-share': view.share,
          '--duel-other': PLAYER_SLOTS[view.opponent].color,
        } as CSSProperties
      }
    >
      {alert !== null && <ReactionBuzz promptId={alert} />}
      <h2 className="duel-title ui-text" data-testid="duel-title" role="status">
        {view.title}
      </h2>
      <p className="duel-lead ui-text" data-testid="duel-lead">
        {view.lead}
      </p>
      {view.stage !== 'intro' && (
        <div
          className="duel-tug"
          data-testid="duel-tug"
          data-own={view.own}
          data-other={view.other}
          aria-label={`Du ${String(view.own)}, Gegenseite ${String(view.other)}`}
        >
          <span className="duel-tug-own" />
          <b className="duel-count ui-text">{view.own}</b>
          <b className="duel-count ui-text">{view.other}</b>
        </div>
      )}
      {view.timer && <CountdownBar key={view.stage} prompt={view.timer} big={!compact} />}
    </div>
  );
}
