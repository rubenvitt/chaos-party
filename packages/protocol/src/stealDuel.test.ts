import { describe, expect, it } from 'vitest';
import {
  BoardDuelSchema,
  BoardEventSchema,
  ControllerBoardInfoSchema,
  ControllerDuelInfoSchema,
} from './schemas.ts';

const times = { stake: 4, amount: 2, startsInMs: 0, remainingMs: 2500, playMs: 4000 };
const hostDuel = { attacker: 1, target: 3, presses: { attacker: 14, target: 11 }, ...times };
const controllerDuel = {
  role: 'target',
  opponent: { slot: 1, name: 'Mia' },
  presses: 11,
  opponentPresses: 14,
  ...times,
};
const board = {
  gamePhase: 'reaction-window',
  round: 2,
  rounds: 5,
  coins: 6,
  trophies: 0,
  items: [],
  activeSlot: 1,
  paused: false,
  character: 'robot',
  minigameWins: 0,
};

describe('Münzklau-Duell (v4-Nachtrag CHAOS-262)', () => {
  it('Host-Stand: laufend und mit Ausgang', () => {
    expect(BoardDuelSchema.safeParse(hostDuel).success).toBe(true);
    expect(BoardDuelSchema.safeParse({ ...hostDuel, result: 'shield' }).success).toBe(true);
  });

  it('Controller-Stand ist optional', () => {
    expect(ControllerBoardInfoSchema.safeParse(board).success).toBe(true);
    expect(ControllerBoardInfoSchema.safeParse({ ...board, duel: controllerDuel }).success).toBe(
      true,
    );
  });

  it.each([
    ['ohne Einsatz', { ...hostDuel, stake: 0 }],
    ['negative Restzeit', { ...hostDuel, remainingMs: -1 }],
    ['unbekannter Ausgang', { ...hostDuel, result: 'timeout' }],
    ['fremdes Feld', { ...hostDuel, winner: 1 }],
  ])('Host-Stand lehnt ab: %s', (_name, duel) => {
    expect(BoardDuelSchema.safeParse(duel).success).toBe(false);
  });

  it.each([
    ['unbekannte Rolle', { ...controllerDuel, role: 'watcher' }],
    ['leerer Name', { ...controllerDuel, opponent: { slot: 1, name: '' } }],
    ['halbe Drücker', { ...controllerDuel, presses: 1.5 }],
  ])('Controller-Stand lehnt ab: %s', (_name, duel) => {
    expect(ControllerDuelInfoSchema.safeParse(duel).success).toBe(false);
  });

  it('Ereignisse', () => {
    const opened = { type: 'duel-opened', attacker: 1, target: 3, stake: 4 };
    expect(BoardEventSchema.safeParse({ ...opened, introMs: 2000, playMs: 4000 }).success).toBe(
      true,
    );
    expect(BoardEventSchema.safeParse(opened).success).toBe(false);
    const resolved = { ...opened, type: 'duel-resolved', presses: hostDuel.presses, amount: 2 };
    expect(BoardEventSchema.safeParse({ ...resolved, by: 'mash' }).success).toBe(true);
    expect(BoardEventSchema.safeParse({ ...resolved, by: 'timeout' }).success).toBe(false);
  });
});
