import type { Page } from '@playwright/test';
import { createMessage, type SlotNumber } from '../../packages/protocol/src/index.ts';
import { boardInfo, FakeSession, VALID_CODE } from './fixtures/fakeSession.ts';
import { expect, test } from './fixtures/test.ts';
import { centerOf, TouchScreen } from './fixtures/touch.ts';

/**
 * Münzklau-Duell am geteilten iPad (CHAOS-262): Dieb und Opfer sitzen am selben Gerät und
 * drücken gleichzeitig in ihrer Zone. Mehrfinger per CDP beweist kein iPadOS-Multitouch.
 */
const zone = (page: Page, slot: number) => page.getByTestId(`zone-${String(slot)}`);

function sendDuel(fake: FakeSession, slot: SlotNumber, role: 'attacker' | 'target') {
  const thief = role === 'attacker';
  fake.send(
    createMessage('context', {
      slot,
      phase: 'board',
      layout: 'joystick-buttons',
      actions: thief ? ['button-a'] : ['button-a', 'button-b'],
      board: boardInfo({
        gamePhase: 'reaction-window',
        activeSlot: 1,
        items: thief ? [] : ['shield'],
        duel: {
          role,
          opponent: thief ? { slot: 2, name: 'Mia' } : { slot: 1, name: 'Ben' },
          presses: thief ? 14 : 11,
          opponentPresses: thief ? 11 : 14,
          stake: 6,
          amount: 4,
          startsInMs: 0,
          remainingMs: 4000,
          playMs: 4000,
        },
      }),
    }),
  );
}

for (const seats of [2, 4] as const) {
  test(`${String(seats)} Zonen: Dieb und Opfer drücken gleichzeitig`, async ({
    page,
  }, testInfo) => {
    const fake = await FakeSession.attach(page);
    await page.goto(`/?code=${VALID_CODE}&seats=${String(seats)}`);
    await expect(zone(page, 1)).toHaveAttribute('data-layout', 'lobby');
    for (const slot of fake.slots()) {
      if (slot > 2) {
        fake.sendBoard(slot, boardInfo({ gamePhase: 'reaction-window', activeSlot: 1 }));
      }
    }
    sendDuel(fake, 1, 'attacker');
    sendDuel(fake, 2, 'target');
    await expect(zone(page, 1).getByTestId('duel-title')).toHaveText('Schnell tippen!');
    await expect(zone(page, 2).getByTestId('duel-title')).toHaveText('Halt fest!');
    await expect(zone(page, 2)).toHaveAttribute('data-alert', 'reaction');
    await expect(zone(page, 1)).toHaveAttribute('data-alert', 'none');
    const dir = process.env.DUELL_BELEG;
    if (dir) {
      await page.screenshot({
        path: `${dir}/ipad-${String(seats)}-${testInfo.project.name}.png`,
        animations: 'disabled',
      });
    }

    const touch = await TouchScreen.create(page);
    const thief = await centerOf(zone(page, 1).getByTestId('button-a'));
    const victim = await centerOf(zone(page, 2).getByTestId('button-a'));
    for (let i = 0; i < 5; i++) {
      await touch.down(1, thief);
      await touch.down(2, victim);
      await touch.upAll();
    }
    const presses = (slot: number) => fake.ofType('press').filter((m) => m.slot === slot).length;
    await expect.poll(() => [presses(1), presses(2)]).toEqual([5, 5]);
    expect(fake.invalid).toEqual([]);
  });
}
