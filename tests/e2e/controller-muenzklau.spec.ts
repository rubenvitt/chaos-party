import type { Page } from '@playwright/test';
import type { ControllerDuelInfo } from '../../packages/protocol/src/index.ts';
import { createMessage } from '../../packages/protocol/src/index.ts';
import { boardInfo, FakeSession, VALID_CODE } from './fixtures/fakeSession.ts';
import { expect, test } from './fixtures/test.ts';

/**
 * Münzklau-Duell am iPhone (CHAOS-262) mit nachgebautem Session-Server: Ansage, schnelles
 * Drücken (jeder Tipp ein `press`), Schild und Ergebnis.
 */
let fake: FakeSession;
let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  fake = await FakeSession.attach(page);
  await page.goto(`/?code=${VALID_CODE}`);
  await expect(page.getByTestId('slot-1')).toHaveAttribute('data-layout', 'lobby');
});

test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(fake.invalid).toEqual([]);
});

function sendDuel(duel: Partial<ControllerDuelInfo>, shield = true) {
  const info: ControllerDuelInfo = {
    role: 'target',
    opponent: { slot: 2, name: 'Mia' },
    presses: 0,
    opponentPresses: 0,
    stake: 6,
    amount: 0,
    startsInMs: 0,
    remainingMs: 4000,
    playMs: 4000,
    ...duel,
  };
  const running = info.result === undefined;
  fake.send(
    createMessage('context', {
      slot: 1,
      phase: 'board',
      layout: running ? 'joystick-buttons' : 'board',
      actions: running ? (shield ? ['button-a', 'button-b'] : ['button-a']) : [],
      board: boardInfo({
        gamePhase: 'reaction-window',
        activeSlot: 2,
        items: shield ? ['shield'] : [],
        duel: info,
      }),
    }),
  );
}

/** Ungemaskiertes Bild: `DUELL_BELEG=<ordner> pnpm test:e2e controller-muenzklau`. */
async function beleg(page: Page, name: string, project: string) {
  const dir = process.env.DUELL_BELEG;
  if (dir) {
    await page.screenshot({ path: `${dir}/${name}-${project}.png`, animations: 'disabled' });
  }
}

async function expectInView(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  const size = page.viewportSize();
  if (!box || !size) throw new Error(`${testId} unsichtbar`);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  expect(box.y + box.height).toBeLessThanOrEqual(size.height);
}

test('Opfer: Ansage, schnell drücken, Schild und Ergebnis', async ({ page }, testInfo) => {
  sendDuel({ startsInMs: 2000, remainingMs: 6000 });
  await expect(page.getByTestId('duel')).toHaveAttribute('data-stage', 'intro');
  await expect(page.getByTestId('duel-title')).toHaveText('Mia will klauen!');
  await beleg(page, 'opfer-ansage', testInfo.project.name);

  sendDuel({ presses: 11, opponentPresses: 14, amount: 4 });
  await expect(page.getByTestId('duel-title')).toHaveText('Halt fest!');
  await expect(page.getByTestId('button-a')).toContainText('Festhalten!');
  await expect(page.getByTestId('button-b')).toContainText('Schild!');
  for (const id of ['duel', 'button-a', 'button-b']) await expectInView(page, id);
  // Karte und Knöpfe überdecken sich nicht.
  const card = await page.getByTestId('duel').boundingBox();
  const shield = await page.getByTestId('button-b').boundingBox();
  if (!card || !shield) throw new Error('unsichtbar');
  expect(card.y + card.height).toBeLessThanOrEqual(shield.y + 1);
  await beleg(page, 'opfer', testInfo.project.name);

  for (let i = 0; i < 8; i++) await page.getByTestId('button-a').tap();
  await expect.poll(() => fake.ofType('press').filter((m) => m.button === 'a').length).toBe(8);
  // Neuer Zwischenstand während des Drückens lässt den Knopf stehen.
  sendDuel({ presses: 19, opponentPresses: 16, amount: 2 });
  await expect(page.getByTestId('duel-tug')).toHaveAttribute('data-own', '19');
  await page.getByTestId('button-b').tap();
  await expect.poll(() => fake.ofType('press').some((m) => m.button === 'b')).toBe(true);

  sendDuel({ presses: 19, opponentPresses: 16, amount: 2, remainingMs: 0, result: 'mash' });
  await expect(page.getByTestId('duel')).toHaveAttribute('data-stage', 'result');
  await expect(page.getByTestId('duel-title')).toHaveText('4 Münzen gerettet!');
  await expect(page.getByTestId('button-a')).toHaveCount(0);
  await expectInView(page, 'duel');
  await beleg(page, 'opfer-ergebnis', testInfo.project.name);
});

test('Dieb: ein großer Knopf, nach dem Duell wieder das Brett', async ({ page }, testInfo) => {
  sendDuel({ role: 'attacker', presses: 14, opponentPresses: 11, amount: 4 }, false);
  await expect(page.getByTestId('duel-title')).toHaveText('Schnell tippen!');
  await expect(page.getByTestId('button-a')).toContainText('Klauen!');
  await expect(page.getByTestId('button-b')).toHaveCount(0);
  await expectInView(page, 'button-a');
  await beleg(page, 'dieb', testInfo.project.name);
  fake.sendBoard(1, boardInfo({ gamePhase: 'turn-end', activeSlot: 2 }));
  await expect(page.getByTestId('duel')).toHaveCount(0);
  await expect(page.getByTestId('board-waiting')).toBeVisible();
});
