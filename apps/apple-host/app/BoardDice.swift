import Foundation
import RealityKit

/// Würfel am Brett (CHAOS-263), wie `createDie` in `apps/host/src/board/createBoardScene.ts`: heller Körper mit runden
/// Kanten und 21 Augen. Lage, Drehung und Größe rechnet die Regie im JS-Kern (`apps/host/src/board/dice.ts`); hier wird
/// nur gesetzt. Das Brett ist an x gespiegelt, darum x der Lage und y/z der Drehung mit umgekehrtem Vorzeichen.
@MainActor
final class BoardDice {
    let root = Entity()

    /// Kantenlänge (`DIE_SIZE`).
    private static let size: Float = 0.95
    /// Augen einer Seite im Raster −1…1 (`PIPS`).
    private static let pips: [Int: [SIMD2<Float>]] = [
        1: [[0, 0]],
        2: [[-1, -1], [1, 1]],
        3: [[-1, -1], [0, 0], [1, 1]],
        4: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
        5: [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]],
        6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
    ]
    /// Seite → Richtung in Babylon-Koordinaten (`FACE_NORMALS`).
    private static let normals: [Int: SIMD3<Float>] = [
        1: [0, 1, 0], 2: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 0, 1], 6: [0, -1, 0],
    ]

    private var live: [Int: Entity] = [:]

    /// Ein Bild: `anchors` sind die Feld-Anker (Oberfläche der Felder, RealityKit-Koordinaten).
    func update(_ dice: [RenderState.Die], anchors: [String: SIMD3<Float>]) {
        var seen = Set<Int>()
        for die in dice {
            guard die.offset.count == 3, die.rot.count == 4, die.scale > 0.01, let anchor = anchors[die.spaceId] else { continue }
            seen.insert(die.id)
            let entity = live[die.id] ?? make(id: die.id)
            entity.isEnabled = true
            entity.position = anchor + SIMD3<Float>(-die.offset[0], die.offset[1], die.offset[2])
            entity.orientation = simd_normalize(simd_quatf(ix: die.rot[0], iy: -die.rot[1], iz: -die.rot[2], r: die.rot[3]))
            entity.scale = SIMD3<Float>(repeating: die.scale)
        }
        for (id, entity) in live where !seen.contains(id) { entity.isEnabled = false }
    }

    private func make(id: Int) -> Entity {
        let size = Self.size
        let entity = Entity()
        entity.name = "wuerfel-\(id)"
        let body = ModelEntity(mesh: .generateBox(size: size, cornerRadius: size * 0.14), materials: [Self.material("#fffaf0")])
        entity.addChild(body)
        let pipMesh = MeshResource.generateSphere(radius: size * 0.1)
        let ink = Self.material(BoardLook.ink)
        for (face, points) in Self.pips {
            guard let n = Self.normals[face] else { continue }
            for point in points {
                let u = point.x * 0.25, v = point.y * 0.25
                // Wie `pipCenters()`, danach x gespiegelt.
                let x = n.x != 0 ? n.x * 0.5 : u
                let y = n.y != 0 ? n.y * 0.5 : (n.x != 0 ? u : v)
                let z = n.z != 0 ? n.z * 0.5 : v
                let pip = ModelEntity(mesh: pipMesh, materials: [ink])
                pip.position = SIMD3<Float>(-x, y, z) * size
                // Flach auf der Seite.
                pip.scale = SIMD3<Float>(n.x != 0 ? 0.15 : 1, n.y != 0 ? 0.15 : 1, n.z != 0 ? 0.15 : 1)
                pip.components.set(DynamicLightShadowComponent(castsShadow: false))
                entity.addChild(pip)
            }
        }
        root.addChild(entity)
        live[id] = entity
        return entity
    }

    private static func material(_ hex: String) -> PhysicallyBasedMaterial {
        var material = PhysicallyBasedMaterial()
        material.baseColor = .init(tint: platformColor(hex))
        material.roughness = 0.4
        material.metallic = 0.0
        return material
    }
}
