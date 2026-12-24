import CoreGraphics
import Foundation
import RealityKit

/// Lobby in 3D (CHAOS-255) wie im Browser-Host (`view: 'lobby'` in `apps/host/src/scene/createGameScene.ts`): Die
/// gewählten Figuren stehen auf einem Festplatz am Meer, jede auf dem Sockel ihres Platzes. Wer dazukommt oder die
/// Figur wechselt, hüpft; wer bereit ist, jubelt.
///
/// Das Bild gehört zu `LobbyView`: Die vier Plätze stehen genau über den Namensschildern. `rowCenter`, `spacing` und
/// `feetY` sind Bildpunkte im Entwurf 1920×1080, die Kamera rechnet daraus ihre Lage.
@MainActor
final class LobbyScene {
    let root = Entity()
    let camera = PerspectiveCamera()
    let sceneLight: SceneLight
    private let models: [String: FigureModel]
    private let backdrop: MinigameBackdrop
    private var seats: [Int: Seat] = [:]
    private var time: Double = 0
    /// Einmal gebaute Figuren je Platz, Figur und Farbe. Sie werden nur ausgeblendet, nie freigegeben: Beim Aufwärmen
    /// kann ein Bild mehrere Sekunden dauern, und der Render-Thread stürzte ab, wenn eine Figur darin schon weg war.
    private var figures: [String: Entity] = [:]

    private struct Seat {
        let figure: Entity
        let character: String
        let color: String
        var ready: Bool
        /// Einmal-Clip läuft bis dahin, danach wieder `idle`.
        var oneShotUntil: Double
    }

    /// Mitte der Namensschilder, ihr Abstand und die Fußhöhe der Figuren in `LobbyView` (Entwurf 1920×1080).
    static let rowCenter: Float = 1290
    static let spacing: Float = 274
    static let feetY: Float = 520
    /// Abstand der Figuren in Metern; damit steht der Maßstab fest.
    private static let seatDistance: Float = 1.85
    private static let characterScale: Float = 1.5
    private static let distance: Float = 14
    private static let cameraHeight: Float = 2.6

    init(models: [String: FigureModel], grass: [GrassTemplate], environment: EnvironmentResource?, exponent: Float) {
        self.models = models
        sceneLight = SceneLight(direction: MinigameScene.sunDirection, intensity: 3.2 * SceneLight.luxPerUnit,
                                color: .init(red: 1, green: 0.98, blue: 0.94, alpha: 1), shadowDistance: 45,
                                ambientScale: SceneLight.minigameAmbient, keyScale: SceneLight.minigameKeyScale,
                                environment: environment, exponent: exponent, background: cgColor("#bfe3f6"))
        backdrop = MinigameBackdrop(area: RenderState.Backdrop(halfX: 5.6, halfZ: 3.6, groundY: 0, surface: "wiese"), grass: grass)
        root.name = "lobby"
        root.addChild(backdrop.root)
        root.addChild(sceneLight.sun)
        root.addChild(camera)
        sceneLight.apply(.fixedDay)
        backdrop.apply(.fixedDay)
        addPlaza()
        for slot in 1...4 {
            let base = PawnParts.base(color: Self.seatColors[slot - 1])
            base.scale = SIMD3(repeating: 1.25)
            base.position = position(slot)
            root.addChild(base)
        }
        placeCamera()
    }

    /// Farben der Plätze, solange niemand darauf sitzt (`SLOT_STYLES` im Protokoll, wie `PlayerCard`).
    private static let seatColors = ["#0072B2", "#D55E00", "#009E73", "#CC79A7"]

    private func position(_ slot: Int) -> SIMD3<Float> { [(Float(slot) - 2.5) * Self.seatDistance, 0.03, 0] }

    /// Ein Bild der Lobby.
    func apply(_ players: [RenderState.Player], dt: Double) {
        time += dt
        backdrop.update(dt: dt)
        // Wer noch wählt, steht schon mit einer freien Figur da (die der Server sonst zuweist).
        var free = FigureModel.characters.filter { id in !players.contains { $0.character == id } }
        for slot in 1...4 {
            guard let player = players.first(where: { $0.slot == slot }),
                  let character = player.character ?? (free.isEmpty ? nil : free.removeFirst()), let model = models[character] else {
                clear(slot)
                continue
            }
            let color = player.color ?? "", ready = player.ready == true
            if let seat = seats[slot], seat.character != character || seat.color != color { clear(slot) }
            if seats[slot] == nil {
                let figure = self.figure(slot, character, color, model)
                figure.isEnabled = true
                seats[slot] = Seat(figure: figure, character: character, color: color, ready: ready, oneShotUntil: 0)
                play("jump", slot, model)
            }
            guard let seat = seats[slot] else { continue }
            if seat.ready != ready {
                seats[slot]?.ready = ready
                if ready { play("cheer", slot, model) }
            } else if seat.oneShotUntil > 0, time >= seat.oneShotUntil {
                seats[slot]?.oneShotUntil = 0
                model.play("idle", on: seat.figure, transition: 0.25)
            }
        }
    }

    private func play(_ clip: String, _ slot: Int, _ model: FigureModel) {
        guard let seat = seats[slot] else { return }
        model.play(clip, on: seat.figure)
        seats[slot]?.oneShotUntil = time + max(0.3, model.durations[clip] ?? 1)
    }

    private func figure(_ slot: Int, _ character: String, _ color: String, _ model: FigureModel) -> Entity {
        let key = "\(slot)-\(character)-\(color)"
        if let known = figures[key] { return known }
        let figure = model.instance(color: color, character: character)
        figure.name = "figur-\(slot)"
        figure.scale = SIMD3(repeating: Self.characterScale)
        figure.position = position(slot) + [0, 0.19, 0]
        root.addChild(figure)
        figures[key] = figure
        return figure
    }

    private func clear(_ slot: Int) {
        seats.removeValue(forKey: slot)?.figure.isEnabled = false
    }

    /// Runder Festplatz aus Sand mit dunklerem Saum wie `plaza` in `apps/host/src/scene/party.ts`.
    private func addPlaza() {
        for (radius, y, color) in [(Float(5.2), Float(0.0), "#b98f5c"), (5.0, 0.012, "#ecd09a")] {
            let disc = ModelEntity(mesh: .generateCylinder(height: 0.02, radius: radius), materials: [MinigameBackdrop.plain(color, roughness: 0.95)])
            disc.name = "festplatz"
            disc.scale = [1, 1, 0.62]
            disc.position = [0, y, 0.2]
            disc.components.set(DynamicLightShadowComponent(castsShadow: false))
            root.addChild(disc)
        }
    }

    /// Waagerechter Bildwinkel, damit die Plätze auch bei 16:10 (MacBook) unter `LobbyView` passen: Die Oberfläche
    /// skaliert dort nach der Breite.
    private func placeCamera() {
        let metersPerPoint = Self.seatDistance / Self.spacing
        let halfWidth = 960 * metersPerPoint
        camera.camera.fieldOfViewOrientation = .horizontal
        camera.camera.fieldOfViewInDegrees = 2 * atan(halfWidth / Self.distance) * 180 / .pi
        camera.camera.near = 0.1
        camera.camera.far = 1000
        // Die Reihe steht rechts der Bildmitte, die Füße etwas über ihr.
        let x = (960 - Self.rowCenter) * metersPerPoint, y = (Self.feetY - 540) * metersPerPoint
        let back = (Self.distance * Self.distance - Self.cameraHeight * Self.cameraHeight).squareRoot()
        camera.look(at: [x, y, 0], from: [x, y + Self.cameraHeight, back], relativeTo: nil)
    }
}
