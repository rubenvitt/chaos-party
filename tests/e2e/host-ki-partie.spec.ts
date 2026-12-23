/**
 * Ganze Partie 1 Mensch + 3 KI am PC-Host (CHAOS-184) am echten Node-Server: KI-Plätze in der
 * Lobby setzen, zwei Runden mit Brett und echten Minispielen, Endstand mit KI-Abzeichen
 * (Screenshot), „Nochmal spielen“ mit denselben KI-Plätzen. Mitten in einem KI-Zug lädt der
 * PC-Tab neu; derselbe Zug geht danach weiter.
 *
 * - Der Mensch ist ein synthetischer Controller (`LobbyBot`): Er würfelt und bestätigt, im
 *   Minispiel gibt er nichts ein. Punkte dort kommen also nur von den Bots der Laufzeit.
 * - **Tempo (nur im Test):** schnelles Pacing und 6 s je Minispiel über die Server-Optionen; der
 *   Host rechnet mit `?test=1` nur auf Zuruf (Brett-Regie, Minispiel-Schritte).
 *
 * Was das **nicht** beweist: ob die KI Spaß macht (Rubens Playtest, CHAOS-185).
 */
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { withRules } from '../../packages/game-core/src/index.ts';
import { rotationInfos } from '../../packages/minigames/src/catalog.ts';
import type {} from '../../apps/host/src/minigame/testHook.ts';
import type {} from '../../apps/host/src/testHook.ts';
import { LobbyBot } from './fixtures/lobbyBot.ts';
import { collectProblems, expectNoProblems, openHost } from './fixtures/pages.ts';
import { startChaosServer, type RunningServer } from './fixtures/server.ts';
import { expect, test as base } from './fixtures/test.ts';

const TEST_PLAY_MS = 6000;
const ROUNDS = 2;

const test = base.extend<{ chaosServer: RunningServer }>({
  chaosServer: async ({ chaosJoinCode }, use) => {
    const running = await startChaosServer({
      joinCode: chaosJoinCode,
      game: {
        rules: withRules({
          pacing: {
            turnStartMs: 300,
            rollMs: 300,
            stepMs: 100,
            spaceEventMs: 400,
            turnEndMs: 200,
            minigameIntroMs: 3000,
            minigameResultsMs: 5000,
            roundEndMs: 300,
            reactionWindowMs: 5000,
            // Der Host rechnet nur auf Zuruf; der Server wartet so lange auf das Ergebnis.
            minigameResultGraceMs: 120_000,
          },
        }),
        minigames: rotationInfos().map((info) => ({
          id: info.id,
          playMs: TEST_PLAY_MS,
          scoring: info.scoring,
        })),
        rounds: ROUNDS,
      },
    });
    try {
      await use(running);
    } finally {
      await running.close();
    }
  },
});

const AI_SLOTS = [2, 3, 4] as const;
/** Klicks auf den Stärke-Knopf ab „mittel“ und die Stärke danach. */
const STRENGTHS = { 2: [0, 'mittel'], 3: [1, 'schwer'], 4: [2, 'dynamisch'] } as const;
const HOST_URL = '/host/?test=1';

/**
 * Im Bild nur Farbe und Form der Abzeichen: Die Partie läuft in Echtzeit, Reihenfolge und
 * Gleichstände hängen vom Tempo des Rechners ab, die Schrift von seiner Rasterung. Den Text prüft
 * `toHaveText` (`AI_BADGE`).
 */
const AI_BADGE = /^KI · (Saboteur|Sammler|Draufgänger|Fuchs)$/;
const BADGE_STYLE = fileURLToPath(new URL('./host-ki-partie.css', import.meta.url));

/** Lässt Brett-Regie und Minispiele laufen, bis `done` gilt; liefert die gespielten Minispiele. */
async function playUntil(host: Page, done: () => boolean, what: string): Promise<Set<string>> {
  const played = new Set<string>();
  const deadline = Date.now() + 120_000;
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`Zeitüberschreitung: ${what}`);
    const finished = await host.evaluate((frames) => {
      window.__chaos?.board?.advance(400);
      const minigame = window.__chaosMinigame;
      if (minigame?.stage !== 'play' || minigame.state !== 'running') return null;
      // In einem großen Schritt wie im M4-Gesamtablauf (CHAOS-211).
      minigame.step(frames);
      const best = minigame.result?.placements.filter((entry) => entry.place === 1) ?? [];
      return { id: minigame.id, winners: best.map((entry) => entry.slot) };
    }, TEST_PLAY_MS / 10);
    if (finished && finished.winners.length > 0) played.add(finished.id);
    await host.waitForTimeout(100);
  }
  return played;
}

test.describe('Ganze Partie mit KI am PC-Host (Node-Server, Production-Build)', () => {
  test('1 Mensch + 3 KI: Neuladen im KI-Zug, Endstand mit Abzeichen, „Nochmal spielen“', async ({
    page,
    chaosServer,
  }) => {
    test.setTimeout(240_000);
    const problems = collectProblems(page);
    const session = chaosServer.server.session;
    const state = () => session.snapshot().game?.state;
    await openHost(page, HOST_URL);
    const bot = await LobbyBot.join(chaosServer, { character: 'raccoon' });
    try {
      await expect(page.getByTestId('lobby-player-1')).toHaveAttribute('data-ready', 'true');
      for (const slot of AI_SLOTS) {
        const [clicks, strength] = STRENGTHS[slot];
        await page.getByTestId(`lobby-ai-add-${String(slot)}`).click();
        const button = page.getByTestId(`lobby-ai-strength-${String(slot)}`);
        await expect(button).toHaveAttribute('data-strength', 'mittel');
        if (clicks >= 1) {
          await button.click();
          await expect(button).toHaveAttribute('data-strength', 'schwer');
        }
        if (clicks >= 2) await button.click();
        await expect(button).toHaveAttribute('data-strength', strength);
      }
      await page.getByTestId('start-button').click();
      const main = page.locator('main.host');
      await expect(main).toHaveAttribute('data-phase', 'board');
      await page.waitForFunction(() => window.__chaos?.board?.ready === true);

      // PC-Tab lädt neu, während eine KI am Zug ist: Der neue Host zeigt sie wieder mit Abzeichen.
      await playUntil(page, () => (state()?.prompt?.slot ?? 1) > 1, 'KI am Zug');
      await page.reload();
      await expect(main).toHaveAttribute('data-phase', 'board');
      await page.waitForFunction(() => window.__chaos?.board?.ready === true);
      for (const slot of AI_SLOTS) {
        await expect(page.getByTestId(`board-ai-${String(slot)}`)).toHaveText(AI_BADGE);
      }
      await expect(page.getByTestId('board-ai-1')).toHaveCount(0);
      await expect.poll(() => session.snapshot().pausedBy).toBeNull();

      const over = () => state()?.phase === 'game-results';
      const played = await playUntil(page, over, 'Endstand');
      expect(played.size, 'Minispiele mit Ergebnis der Laufzeit').toBe(ROUNDS);
      expect(session.snapshot().aiRejected).toBe(0);

      // Podest und Rangliste: vier Plätze, genau die KI-Plätze mit Abzeichen samt Stil.
      const results = page.getByTestId('board-results');
      await expect(results).toHaveAttribute('data-beat', 'winner', { timeout: 60_000 });
      for (const slot of AI_SLOTS) {
        await expect(page.getByTestId(`board-rank-ai-${String(slot)}`)).toHaveText(AI_BADGE);
      }
      await expect(page.getByTestId('board-rank-1')).toBeVisible();
      await expect(page.getByTestId('board-rank-ai-1')).toHaveCount(0);
      for (const slot of AI_SLOTS) {
        await expect(page.getByTestId(`board-rank-ai-${String(slot)}`)).toHaveScreenshot(
          'endstand-ki-abzeichen.png',
          { stylePath: BADGE_STYLE, timeout: 45_000 },
        );
      }

      // Revanche: dieselben KI-Plätze mit ihrer Stärke; die zweite Partie läuft wieder durch.
      await page.getByTestId('rematch-button').click();
      await expect(main).toHaveAttribute('data-phase', 'lobby');
      for (const slot of AI_SLOTS) {
        await expect(page.getByTestId(`lobby-ai-strength-${String(slot)}`)).toHaveAttribute(
          'data-strength',
          STRENGTHS[slot][1],
        );
      }
      await expect(page.getByTestId('lobby-player-1')).toHaveAttribute('data-ready', 'true');
      await page.getByTestId('start-button').click();
      await expect(main).toHaveAttribute('data-phase', 'board');
      // Auch in der zweiten Partie muss die Bühne die Minispiele zeigen und werten (CHAOS-184).
      const replayed = await playUntil(page, over, 'Endstand der Revanche');
      expect(replayed.size, 'Minispiele der Revanche mit Ergebnis der Laufzeit').toBe(ROUNDS);
      await expect(page.getByTestId('board-rank-ai-2')).toHaveText(AI_BADGE, { timeout: 60_000 });
      expect(session.snapshot().aiRejected).toBe(0);
    } finally {
      bot.close();
    }
    expectNoProblems(problems, 'Host');
  });
});
