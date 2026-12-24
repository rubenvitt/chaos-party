/**
 * Minispiel-Galerie als eigener Chunk (CHAOS-258): Sie bringt Titel, Kurztexte und Bedienung
 * aller Minispiele mit und wüchse sonst mit jedem Spiel im Start-Bundle. Geladen wird sie gleich
 * nach dem ersten Bild der Lobby, beim Klick ist sie also in der Regel schon da. Ohne
 * `React.lazy`, damit kein Suspense-Fallback die Lobby ersetzt (wie `useMinigameStage`).
 *
 * Fehlschlag: `vite:preloadError` lädt die Seite neu (`reloadOnChunkError`); hier nur Konsole.
 */
import { useEffect, useState } from 'react';
import { loadMinigameGallery } from '../lazyScenes.ts';
import type { MinigameGallery } from './MinigameGallery.tsx';

export type MinigameGalleryComponent = typeof MinigameGallery;

export function useMinigameGallery(): MinigameGalleryComponent | null {
  const [gallery, setGallery] = useState<{ readonly component: MinigameGalleryComponent } | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    loadMinigameGallery().then(
      (module) => {
        if (active) setGallery({ component: module.MinigameGallery });
      },
      (error: unknown) => {
        if (active) console.error('Minispiel-Galerie konnte nicht geladen werden', error);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  return gallery?.component ?? null;
}
