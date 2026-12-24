/**
 * Brett-Regie im JS-Kern (CHAOS-143): der Regisseur des Browser-Hosts (`apps/host/src/board/director.ts`)
 * läuft unverändert hier, Swift zeichnet nur das fertige Bild. So bleiben Warteschlange,
 * `eventSeq`, Aufholen, Windstoß/Platztausch, Popups, Ticker, HUD-Texte und Klänge eine
 * TypeScript-Wahrheit wie die Regeln.
 *
 * Aus `getFrame()`/`getHud()` werden die Felder von `renderState().board` (siehe `contract.ts`):
 * Figuren samt Hüpf- und Flugbahn (`layout.ts`, gleiche Rechnung wie `createBoardScene.ts`),
 * Popups mit der Reaktion der Figur, Ticker, HUD, Kamera-Pose, Trophäen, Fallen und Klänge.
 *
 * Die Kamera führt dieselbe Regie wie im Browser-Host (`camera.ts`, CHAOS-194): Einstellung je
 * Moment und Feder laufen hier im Takt von `advance`, Swift setzt nur die fertige Pose.
 *
 * Wie `BoardStage` im Browser-Host: Während ein Minispiel zu sehen ist, steht die Regie; beim
 * Zeigen des Bretts holt `settle()` auf, ohne Nachgeholtes zu animieren oder zu vertonen.
 */
import { DEFAULT_BOARD, getBoard, type BoardDefinition } from '@chaos-party/game-core';
import {
  aiTagline,
  PLAYER_SLOTS,
  type BoardMessage,
  type BoardView,
  type SlotNumber,
} from '@chaos-party/protocol';
import { CAMERA_ASPECT, cameraShot, createCameraRig } from '../../host/src/board/camera.ts';
import {
  createBoardDirector,
  type BoardFrame,
  type FramePawn,
  type FramePopup,
  type HudSnapshot,
} from '../../host/src/board/director.ts';
import { duelShare, duelText } from '../../host/src/board/duel.ts';
import { createEdgeMarkers, markersWanted } from '../../host/src/board/edgeMarkers.ts';
import {
  boardBounds,
  easeFlight,
  flightPoint,
  GUST_FLIGHT,
  hopPoint,
  spreadPawns,
  SWAP_FLIGHT,
  type BoardBounds,
  type Point2,
} from '../../host/src/board/layout.ts';
import {
  bannerText,
  countdownText,
  ITEM_NAMES,
  playerName,
  promptDetail,
  promptStatus,
  roundText,
  TAILWIND_LEAD,
  tailwindAmount,
  tailwindRows,
} from '../../host/src/board/texts.ts';
import { boardEventSound, rattleSound } from '../../host/src/fx/boardSounds.ts';
import {
  CAROUSEL_NODE,
  createRideMotion,
  WHEEL_NODE,
  type RideMotion,
  type RideState,
} from '../../host/src/board/rides.ts';
import type {
  BoardState,
  EdgeMarker,
  Hud,
  Light,
  Pawn,
  Popup,
  SoundCue,
  TickerEntry,
} from './contract.ts';
import { soundCue, toCue } from './soundCue.ts';
import { createBoardLight } from './lightMood.ts';

/** Größter Regie-Schritt je `tick` (wie `MAX_STEP_MS` in `createBoardScene.ts`). */
export const MAX_STEP_MS = 100;
/** So lange steht ein Klang in `renderState`; Swift spielt jede ID einmal. */
export const SOUND_WINDOW_MS = 1500;
/** Umdrehungen im Flug (wie `FLIGHT_TURNS` in `createBoardScene.ts`). */
const FLIGHT_TURNS = { gust: 2, swap: 1 } as const;

export interface BoardDirectionFields {
  readonly pawns: Pawn[];
  readonly popups: Popup[];
  readonly dice: BoardState['dice'];
  readonly ticker: TickerEntry[];
  readonly hud: Hud | null;
  /** Kamera-Pose aus der gemeinsamen Regie (Babylon-Koordinaten). */
  readonly camera: BoardCamera;
  /** Randmarker für Figuren außerhalb des Bilds (CHAOS-210), für 16:9 gerechnet. */
  readonly markers: EdgeMarker[];
  readonly trophySpaces: string[];
  readonly traps: { spaceId: string; owner: 1 | 2 | 3 | 4 }[];
  readonly sounds: SoundCue[];
  /** Lichtstimmung der gezeigten Runde (CHAOS-193, `./lightMood.ts`). */
  readonly light: Light;
  /** Fahrgeschäfte der Kulisse (CHAOS-199): Karussell und Riesenrad. */
  readonly rides: BoardState['rides'];
}

export interface BoardCamera {
  readonly pos: [number, number, number];
  readonly target: [number, number, number];
}

export interface BoardDirection {
  receive(message: BoardMessage): void;
  /** Schüttel-Kraft vom Controller (CHAOS-263). */
  shake(slot: SlotNumber, power: number): void;
  /**
   * Lässt `ms` vergehen (je `tick`, auf `MAX_STEP_MS` begrenzt). `visible: false` (Minispiel) hält
   * die Regie an; beim nächsten sichtbaren Aufruf holt sie ohne Animation auf. `aspect`: Breite /
   * Höhe der 3D-Fläche für die Randmarker (CHAOS-213); fehlt es oder ist es unbrauchbar, 16:9.
   */
  advance(ms: number, visible: boolean, aspect?: number): void;
  fields(): BoardDirectionFields;
}

/** Reaktion der Figur auf ein neues Popup über ihr (wie `reactionFor` in `createBoardScene.ts`). */
export function reactionFor(popup: Pick<FramePopup, 'kind' | 'tone'>): Popup['reaction'] {
  switch (popup.kind) {
    case 'trophy':
      return popup.tone === 'gold' ? 'cheer' : null;
    case 'trap':
    case 'steal':
      return 'hit';
    case 'coins':
      return popup.tone === 'bad' ? 'hit' : popup.tone === 'good' ? 'jump' : null;
    default:
      return null;
  }
}

function boardOf(view: BoardView | null): BoardDefinition {
  return (view ? getBoard(view.boardId) : undefined) ?? DEFAULT_BOARD;
}

/** Lage einer Figur wie `syncPawns` in `createBoardScene.ts` (Babylon-Koordinaten). */
export function pawnPose(
  fp: FramePawn,
  spacePos: (id: string) => Point2,
  offset: Point2,
): Pick<Pawn, 'x' | 'y' | 'z' | 'heading'> {
  const hop = fp.hop;
  if (!hop) {
    const base = spacePos(fp.spaceId);
    return { x: base.x + offset.x, y: 0, z: base.z + offset.z, heading: null };
  }
  const from = spacePos(hop.from);
  const to = spacePos(hop.to);
  const moving = to.x !== from.x || to.z !== from.z;
  const heading = moving ? Math.atan2(to.x - from.x, to.z - from.z) : null;
  if (hop.style === 'walk') {
    const p = hopPoint(from, to, hop.t);
    return { x: p.x, y: p.y, z: p.z, heading };
  }
  const shape = hop.style === 'gust' ? GUST_FLIGHT : SWAP_FLIGHT;
  const p = flightPoint(from, to, hop.t, shape);
  const spin = FLIGHT_TURNS[hop.style] * 2 * Math.PI * easeFlight(hop.t, shape.ease);
  return { x: p.x, y: p.y, z: p.z, heading: ((heading ?? 0) + spin) % (2 * Math.PI) };
}

/** HUD-Daten aus dem Schnappschuss der Regie (Texte aus `texts.ts` wie `BoardHud.tsx`). */
export function hudOf(snapshot: HudSnapshot): Hud | null {
  const view = snapshot.view;
  if (!view) return null;
  const banner = bannerText(view);
  const status = promptStatus(view);
  const prompt = view.prompt;
  const rows = tailwindRows(view);
  const duel = snapshot.duel;
  return {
    boardName: boardOf(view).name,
    roundText: roundText(view),
    banner,
    bannerSlot: banner ? view.activeSlot : null,
    status:
      status && prompt
        ? {
            slot: prompt.slot,
            kind: prompt.kind,
            text: status,
            detail: promptDetail(view),
            countdown:
              prompt.kind === 'reaction' && snapshot.promptSeconds !== null
                ? countdownText(snapshot.promptSeconds)
                : null,
          }
        : null,
    players: [...view.players]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        slot: p.slot,
        name: p.name,
        color: PLAYER_SLOTS[p.slot].color,
        coins: p.coins,
        trophies: p.trophies,
        items: p.items.map((id) => ({ id, name: ITEM_NAMES[id] })),
        connected: p.connected,
        active: view.activeSlot === p.slot,
        // KI-Abzeichen (CHAOS-182), fehlt bei Menschen.
        ...(p.kind === 'ai' ? { ai: aiTagline(p) ?? 'KI' } : {}),
      })),
    tailwind: rows
      ? {
          lead: TAILWIND_LEAD,
          rows: rows.map((row) => ({
            slot: row.slot,
            name: row.name,
            amount: tailwindAmount(row.coins),
          })),
        }
      : null,
    duel: duel
      ? {
          stage: duel.stage,
          ...duelText(duel, view),
          attacker: {
            slot: duel.attacker,
            name: playerName(view, duel.attacker),
            presses: duel.presses.attacker,
          },
          target: {
            slot: duel.target,
            name: playerName(view, duel.target),
            presses: duel.presses.target,
          },
          share: round3(duelShare(duel)),
          seconds: duel.seconds,
        }
      : null,
  };
}

/** Figuren eines Regie-Bilds samt Lage (wie `syncPawns` in `createBoardScene.ts`). */
export function framePawns(frame: BoardFrame, board: BoardDefinition, bounds: BoardBounds): Pawn[] {
  const spacePos = (id: string): Point2 =>
    board.spaces.find((space) => space.id === id)?.position ?? bounds.center;
  const offsets = spreadPawns(frame.pawns.filter((p) => p.hop === null));
  return frame.pawns.map((fp) => ({
    slot: fp.slot,
    spaceId: fp.spaceId,
    character: fp.character,
    ...pawnPose(fp, spacePos, offsets.get(fp.slot) ?? { x: 0, z: 0 }),
    hop: fp.hop ? { from: fp.hop.from, to: fp.hop.to, t: fp.hop.t, style: fp.hop.style } : null,
    connected: fp.connected,
  }));
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** USD-Name eines Babylon-Knotens (`-` → `_`, wie der Export). */
const usdName = (name: string): string => name.replace(/-/g, '_');

/** Fahrgeschäfte für `renderState().board.rides` (CHAOS-199); ohne Karussell leer. */
export function rideList(state: RideState): BoardState['rides'] {
  if (state.carousel === null) return [];
  return [
    { node: usdName(CAROUSEL_NODE), axis: 'y', angle: round3(state.carousel) },
    { node: usdName(WHEEL_NODE), axis: 'z', angle: round3(state.wheel % (Math.PI * 2)) },
  ];
}

/** Seitenverhältnis von Swift; vor dem ersten Layout (0 × 0) oder ohne Angabe 16:9. */
const usableAspect = (aspect: number | undefined): number =>
  aspect !== undefined && Number.isFinite(aspect) && aspect > 0 ? aspect : CAMERA_ASPECT;

export function createBoardDirection(): BoardDirection {
  const director = createBoardDirector();
  let now = 0;
  let hidden = false;
  let nextSoundId = 1;
  let sounds: (SoundCue & { readonly at: number })[] = [];
  /** `getHud()` liefert dasselbe Objekt, bis sich Sichtbares ändert: HUD und Ticker nur dann neu. */
  let hudCache: { snapshot: HudSnapshot; hud: Hud | null; ticker: TickerEntry[] } | null = null;
  let boundsCache: { board: BoardDefinition; bounds: BoardBounds } | null = null;
  const light = createBoardLight();
  /** Fahrgeschäfte des gezeigten Bretts (CHAOS-199), neu bei einem anderen Brett. */
  let rides: { board: BoardDefinition; motion: RideMotion } | null = null;
  const ridesOf = (view: BoardView | null): RideMotion => {
    const board = boardOf(view);
    if (rides?.board !== board) rides = { board, motion: createRideMotion(board) };
    return rides.motion;
  };
  const cameraRig = createCameraRig();
  const edgeMarkers = createEdgeMarkers();

  const boardAndBounds = (view: BoardView | null) => {
    const board = boardOf(view);
    if (boundsCache?.board !== board) boundsCache = { board, bounds: boardBounds(board) };
    return boundsCache;
  };

  /** Kamera einen Schritt nach der gemeinsamen Regie weiterführen. */
  const advanceCamera = (dtMs: number, aspect: number) => {
    const frame = director.getFrame();
    const { board, bounds } = boardAndBounds(frame.view);
    const pawns = framePawns(frame, board, bounds);
    const { pose, shot } = cameraRig.advance(
      dtMs,
      cameraShot({ board, view: frame.view, cues: frame.cues, pawns }),
    );
    // Die Einstellung bleibt für 16:9 gerechnet (wie am PC), die Marker folgen der echten Fläche.
    edgeMarkers.advance(dtMs, {
      pose,
      aspect,
      pawns: frame.pawns.map((fp, i) => ({
        slot: fp.slot,
        x: pawns[i]?.x ?? 0,
        z: pawns[i]?.z ?? 0,
        flying: fp.hop !== null && fp.hop.style !== 'walk',
      })),
      show: markersWanted(frame.view, shot.kind),
      activeSlot: frame.view?.activeSlot ?? null,
    });
  };

  director.onEvent((event) => {
    const cue = boardEventSound(event);
    if (!cue) return;
    sounds.push({ ...soundCue(nextSoundId++, cue.name, cue.options), at: now });
  });

  director.onRattle((power) => {
    const cue = rattleSound(power);
    sounds.push({ ...soundCue(nextSoundId++, cue.name, cue.options), at: now });
  });

  const hudParts = () => {
    const snapshot = director.getHud();
    if (hudCache?.snapshot !== snapshot) {
      hudCache = {
        snapshot,
        hud: hudOf(snapshot),
        ticker: snapshot.messages.map((m) => ({
          id: m.id,
          text: m.text,
          slot: m.slot,
          tone: m.tone,
        })),
      };
    }
    return hudCache;
  };

  return {
    receive(message) {
      director.receive(message);
    },
    shake(slot, power) {
      director.shake(slot, power);
    },
    advance(ms, visible, aspect) {
      const step = Math.min(MAX_STEP_MS, Math.max(0, ms));
      now += Math.max(0, ms);
      if (!visible) {
        hidden = true;
      } else {
        if (hidden) {
          hidden = false;
          director.settle();
          // Fahrgeschäfte nicht mitspringen lassen: Hat das Minispiel die Runde beendet, soll man
          // das Karussell danach weiterfahren sehen (wie im PC-Host).
        }
        director.advance(step);
        advanceCamera(step, usableAspect(aspect));
        const view = director.getFrame().view;
        ridesOf(view).advance(step, view ? view.round : null);
      }
      const shown = director.getFrame().view;
      light.advance(
        step,
        shown ? { round: shown.round, rounds: shown.rounds, boardId: shown.boardId } : null,
        visible,
      );
      if (sounds.length > 0 && now - (sounds[0]?.at ?? now) >= SOUND_WINDOW_MS) {
        sounds = sounds.filter((cue) => now - cue.at < SOUND_WINDOW_MS);
      }
    },
    fields() {
      const frame = director.getFrame();
      const view = frame.view;
      const { board, bounds } = boardAndBounds(view);
      const pawns = framePawns(frame, board, bounds);
      if (!cameraRig.current()) advanceCamera(0, CAMERA_ASPECT);
      const pose = cameraRig.current()?.pose;
      const { hud, ticker } = hudParts();
      return {
        pawns,
        popups: frame.popups.map((p) => ({
          id: p.id,
          kind: p.kind,
          slot: p.slot,
          spaceId: p.spaceId,
          text: p.text,
          tone: p.tone,
          progress: p.progress,
          stack: p.stack,
          reaction: p.slot === null ? null : reactionFor(p),
        })),
        dice: frame.dice.map(({ id, spaceId, offset: o, rotation: r, scale }) => ({
          id,
          spaceId,
          offset: [round3(o.x), round3(o.y), round3(o.z)],
          rot: [round3(r.x), round3(r.y), round3(r.z), round3(r.w)],
          scale: round3(scale),
        })),
        ticker,
        hud,
        camera: pose
          ? {
              pos: [round3(pose.position.x), round3(pose.position.y), round3(pose.position.z)],
              target: [round3(pose.target.x), round3(pose.target.y), round3(pose.target.z)],
            }
          : { pos: [0, 28, -17.5], target: [0, 0, 0] },
        markers: edgeMarkers.current().map((m) => ({ ...m })),
        trophySpaces: [...(view?.trophySpaces ?? [])],
        traps: (view?.traps ?? []).map((t) => ({ spaceId: t.spaceId, owner: t.owner })),
        sounds: sounds.map(toCue),
        rides: rideList(ridesOf(view).state),
        light: light.current(
          view
            ? { round: view.round, rounds: view.rounds, boardId: view.boardId }
            : { round: 1, rounds: 1 },
        ),
      };
    },
  };
}
