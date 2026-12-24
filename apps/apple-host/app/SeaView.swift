import CoreGraphics
import Foundation
import RealityKit

/// Umriss der Insel und Farben des Meers: am Brett aus `brett.szene.json` (`sea`, `boardExport.ts`), bei Minispiel und
/// Podest aus der Spielfläche. Babylon-Koordinaten, weil der Wellenrand am Winkel hängt; gespiegelt wird erst beim Bauen.
struct SeaShape: Decodable {
    let centerX: Float
    let centerZ: Float
    let halfX: Float
    let halfZ: Float
    /// Exponent der Superellipse (2 = Ellipse, größer = eckiger).
    let squareness: Float
    /// Höhe des Wasserspiegels.
    let level: Float
    /// Breite des Strands (Wasserlinie = Inselrand + Strand).
    let beach: Float
    let shallow: String
    let deep: String
    let foam: String

    /// Abstand vom Mittelpunkt zum Inselrand, dieselbe Formel wie `rimRadius` in `apps/host/src/nature/terrain.ts`.
    func rim(_ angle: Float) -> Float {
        let c = pow(abs(cos(angle)) / halfX, squareness), s = pow(abs(sin(angle)) / halfZ, squareness)
        let wobble = 1 + 0.045 * sin(3 * angle + 0.5) + 0.03 * sin(5 * angle + 2.1) + 0.02 * sin(9 * angle + 1)
        return pow(c + s, -1 / squareness) * wobble
    }
}

/// Babylon (linkshändig) → Szene: Das Brett ist über x gespiegelt (Export), Minispiel und Podest über z.
enum SeaMirror {
    case x, z

    func callAsFunction(_ x: Float, _ y: Float, _ z: Float) -> SIMD3<Float> {
        self == .x ? [-x, y, z] : [x, y, -z]
    }
}

/// Das Meer um die Insel (CHAOS-255), angelehnt an `buildSea` und `WaterPlugin` im Browser-Host. RealityKit bekommt
/// keinen eigenen Shader, sondern drei Lagen, die nur ihre Lage ändern (je Bild kein neues Mesh und kein neues Material):
/// - Wasser: Scheibe mit Farbverlauf nach Uferabstand (flach türkis, draußen tiefblau);
/// - Wellen: helles, kachelndes Netz, das um höchstens eine Kachel wandert (darum ohne sichtbaren Sprung);
/// - Brandung: fester Schaumsaum und zwei Schaumstreifen, die abwechselnd auf den Strand zulaufen.
///
/// Nichts davon wirft Schatten: Das Meer reicht bis zum Horizont und zöge die Schattenkarte zu weit auf.
@MainActor
final class SeaView {
    let root = Entity()
    private let shape: SeaShape
    private let mirror: SeaMirror
    private var waves: Entity?
    private var surf: [Entity] = []
    private var time: Float = 0

    /// Kantenlänge einer Wellen-Kachel in Metern.
    private static let tile: Float = 9
    /// Uferabstand, ab dem die Farbe ganz tief ist.
    private static let deepAt: Float = 18
    /// So weit draußen beginnt ein Schaumstreifen, und so lange (s) braucht er bis zum Strand.
    private static let surfReach: Float = 4.2
    private static let surfPeriod: Float = 9

    /// `horizon`: ferne Inseln und Wolken (Minispiele blicken bis zum Horizont, die Brett-Kamera nie).
    init(shape: SeaShape, mirror: SeaMirror, horizon: Bool) {
        self.shape = shape
        self.mirror = mirror
        root.name = "meer"
        var water = PhysicallyBasedMaterial()
        // Kaum Glanz: Aus der flachen Kamera der Lobby spiegelte das Wasser sonst nur den hellen Himmel und wirkte grau.
        water.roughness = 1.0
        water.specular = 0.0
        if let gradient = Self.gradient(shape) {
            water.baseColor = .init(tint: .white, texture: .init(gradient))
        } else {
            water.baseColor = .init(tint: platformColor(shape.deep))
        }
        add(ring([-2.5, 0, 1.5, 3, 5, 8, 12, 18, 40, 120, 450], y: 0) { d, _, _ in [0.01 + 0.98 * min(1, max(0, d / Self.deepAt)), 0.5] },
            water, name: "meer-wasser")
        if let mask = Self.waveMask {
            waves = add(ring([-2.5 - 1.5 * Self.tile, 20, 70], y: 0.02) { _, x, z in [x / Self.tile, z / Self.tile] },
                        Self.veil(shape.foam, mask: mask), name: "meer-wellen")
        }
        if let mask = Self.foamMask {
            let foam = Self.veil(shape.foam, mask: mask)
            // Saum an der Wasserlinie: liegt halb auf dem Strand.
            add(ring([-0.7, 0.55], y: 0.05) { d, x, z in [(d + 0.7) / 1.25, (x + z) / 5] }, foam, name: "meer-saum")
            for _ in 0..<2 {
                if let streak = add(ring([-0.35, 0.35], y: 0.035) { d, x, z in [(d + 0.35) / 0.7, (x - z) / 6] }, foam, name: "meer-brandung") {
                    surf.append(streak)
                }
            }
        }
        if horizon { addHorizon() }
        update(dt: 0)
    }

    func update(dt: Double) {
        time += Float(dt)
        let drift = (time * 0.3).truncatingRemainder(dividingBy: Self.tile)
        waves?.position = mirror(drift, 0, drift)
        let center = mirror(shape.centerX, 0, shape.centerZ)
        for (index, streak) in surf.enumerated() {
            let phase = (time / Self.surfPeriod + Float(index) * 0.5).truncatingRemainder(dividingBy: 1)
            // Je Achse so gestreckt, dass der Streifen überall gleich weit vor dem Strand liegt.
            let out = Self.surfReach * (1 - phase)
            let sx = 1 + out / (shape.halfX + shape.beach), sz = 1 + out / (shape.halfZ + shape.beach)
            streak.scale = [sx, 1, sz]
            streak.position = [center.x * (1 - sx), 0, center.z * (1 - sz)]
            // Entsteht draußen, bricht am Strand.
            streak.components.set(OpacityComponent(opacity: min(1, phase * 3) * min(1, (1 - phase) * 6) * 0.8))
        }
    }

    // MARK: Geometrie

    /// Ringe um die Insel, Abstände von der Wasserlinie aus nach außen; Lage in Szenen-Koordinaten.
    private func ring(_ offsets: [Float], y: Float, uv: (Float, Float, Float) -> SIMD2<Float>) -> MeshResource? {
        Self.rings(shape: shape, mirror: mirror, profile: offsets.map { ($0 + shape.beach, shape.level + y) }) { offset, x, z in
            uv(offset - shape.beach, x, z)
        }
    }

    /// Umlaufendes Band mit dem Querschnitt `profile` (Abstand vom Inselrand, Höhe), von innen nach außen.
    /// `uv` bekommt Abstand vom Inselrand und Ort in Babylon-Koordinaten.
    static func rings(shape: SeaShape, mirror: SeaMirror, profile: [(offset: Float, y: Float)], steps: Int = 180,
                      uv: (Float, Float, Float) -> SIMD2<Float>) -> MeshResource? {
        var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uvs: [SIMD2<Float>] = [], indices: [UInt32] = []
        for (index, point) in profile.enumerated() {
            // Gefälle aus den Nachbarn des Querschnitts: Normale senkrecht dazu, nach oben und außen.
            let before = profile[max(0, index - 1)], after = profile[min(profile.count - 1, index + 1)]
            let slope = simd_normalize(SIMD2(after.offset - before.offset, after.y - before.y))
            for step in 0...steps {
                let a = Float(step) / Float(steps) * 2 * .pi
                let r = max(0, shape.rim(a) + point.offset)
                let x = shape.centerX + cos(a) * r, z = shape.centerZ + sin(a) * r
                positions.append(mirror(x, point.y, z))
                normals.append(mirror(-slope.y * cos(a), slope.x, -slope.y * sin(a)))
                uvs.append(uv(point.offset, x, z))
            }
        }
        // Beide Spiegelungen kehren den Umlauf um: Diese Reihenfolge zeigt nach oben (innen, außen, innen weiter).
        let row = UInt32(steps + 1)
        for ring in 0..<UInt32(profile.count - 1) {
            for step in 0..<UInt32(steps) {
                let a = ring * row + step, b = a + row
                indices += [a, b, a + 1, a + 1, b, b + 1]
            }
        }
        return mesh("ring", positions, normals, uvs, indices)
    }

    static func mesh(_ name: String, _ positions: [SIMD3<Float>], _ normals: [SIMD3<Float>], _ uvs: [SIMD2<Float>],
                     _ indices: [UInt32]) -> MeshResource? {
        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.normals = MeshBuffers.Normals(normals)
        descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(uvs)
        descriptor.primitives = .triangles(indices)
        do {
            return try MeshResource.generate(from: [descriptor])
        } catch {
            hostLog("FEHLER Mesh \(name): \(error)")
            return nil
        }
    }

    @discardableResult
    private func add(_ mesh: MeshResource?, _ material: RealityKit.Material, name: String) -> Entity? {
        guard let mesh else { return nil }
        let entity = ModelEntity(mesh: mesh, materials: [material])
        entity.name = name
        entity.components.set(DynamicLightShadowComponent(castsShadow: false))
        root.addChild(entity)
        return entity
    }

    // MARK: Horizont

    /// Ferne Inseln und Wolken wie `ISLETS` und `CLOUDS` in `sea.ts`, aus Kugeln als Instanzen (drei Draws).
    private func addHorizon() {
        let outer = max(shape.halfX, shape.halfZ)
        func place(_ angle: Float, _ distance: Float, _ y: Float) -> SIMD3<Float> {
            let r = outer + distance
            return SIMD3<Float>(shape.centerX + cos(angle) * r, shape.level + y, shape.centerZ + sin(angle) * r)
        }
        var hills: [simd_float4x4] = [], shores: [simd_float4x4] = [], clouds: [simd_float4x4] = []
        func blob(_ at: SIMD3<Float>, _ scale: SIMD3<Float>) -> simd_float4x4 {
            Transform(scale: scale, translation: mirror(at.x, at.y, at.z)).matrix
        }
        for (angle, distance, size) in [(Float(0.35), Float(48), Float(7)), (0.95, 78, 13), (1.45, 105, 10), (1.95, 66, 8), (2.45, 92, 15),
                                        (2.95, 50, 6)] {
            let at = place(angle, distance, 0)
            shores.append(blob(at, [size * 1.3, size * 0.09, size * 1.1]))
            for i in 0..<3 {
                let s = size * (0.85 - Float(i) * 0.18)
                let shift = SIMD3<Float>(Float(i - 1) * size * 0.6, -s * 0.08, Float(i % 2) * size * 0.2)
                let height: Float = s * (0.62 + Float(i) * 0.1)
                hills.append(blob(at + shift, [s, height, s]))
            }
        }
        for (angle, distance, height, size) in [(Float(0.45), Float(120), Float(30), Float(9)), (0.95, 150, 44, 13), (1.4, 135, 27, 9),
                                                (1.75, 160, 48, 14), (2.2, 125, 32, 10), (2.75, 145, 40, 12)] {
            let at = place(angle, distance, height)
            for i in 0..<6 {
                let k = (Float(i) - 2.5) / 2.5
                let s = size * (0.62 - 0.3 * abs(k)) * (i % 2 == 0 ? 1.1 : 0.92)
                // Quer zur Blickrichtung verteilt, unten flach.
                let along: Float = k * size * 1.25
                clouds.append(blob(at + SIMD3<Float>(sin(angle) * along, s * 0.45, -cos(angle) * along), [s, s * 0.78, s]))
            }
        }
        let sphere = MeshResource.generateSphere(radius: 1)
        for (name, color, list) in [("huegel", "#7db56a", hills), ("ufer", "#f0dcae", shores), ("wolken", "#ffffff", clouds)] {
            guard let entity = add(sphere, MinigameBackdrop.plain(color, roughness: 1), name: "meer-\(name)") else { continue }
            do {
                let data = try LowLevelInstanceData(instanceCount: list.count)
                data.withMutableTransforms { transforms in
                    for (i, m) in list.enumerated() { transforms[i] = m }
                }
                entity.components.set(try MeshInstancesComponent(mesh: sphere, instances: data))
            } catch {
                entity.removeFromParent()
                hostLog("FEHLER Horizont (\(name)): \(error)")
            }
        }
    }

    // MARK: Texturen

    /// Weiße Lage, Deckkraft aus der Maske; beleuchtet, damit sie nachts nicht leuchtet.
    private static func veil(_ color: String, mask: TextureResource) -> RealityKit.Material {
        var material = PhysicallyBasedMaterial()
        material.baseColor = .init(tint: platformColor(color))
        material.roughness = 0.9
        material.blending = .transparent(opacity: .init(scale: 1, texture: .init(mask)))
        return material
    }

    /// Farbverlauf nach Uferabstand (waagerecht).
    private static func gradient(_ shape: SeaShape) -> TextureResource? {
        let near = SIMD3<Float>(rgb(shape.shallow)), far = SIMD3<Float>(rgb(shape.deep))
        return texture(width: 256, height: 4, mipmaps: false) { u, _ in
            near + (far - near) * smooth(0, 0.85, u)
        }
    }

    /// Kachelndes Netz aus hellen Linien (wie das Glitzernetz im Shader des Browser-Hosts); einmal gebaut.
    private static let waveMask: TextureResource? = texture(width: 256, height: 256, mipmaps: true) { u, v in
        let bend = SIMD2<Float>(noise(u, v, 4, 3), noise(u, v, 4, 19)) * 0.12
        let a: Float = 1 - abs(2 * noise(u + bend.x, v + bend.y, 7, 31) - 1)
        let b: Float = 1 - abs(2 * noise(u - bend.y, v + bend.x, 9, 41) - 1)
        return SIMD3(repeating: smooth(0.6, 0.9, a * b) * 0.45)
    }

    /// Schaum: quer (u) weich auslaufend, längs (v) in Flocken aufgelöst.
    private static let foamMask: TextureResource? = texture(width: 64, height: 256, mipmaps: true) { u, v in
        let across: Float = smooth(0, 0.35, u) * (1 - smooth(0.6, 1, u))
        let flakes: Float = smooth(0.25, 0.6, 0.35 + 0.65 * noise(u, v, 11, 5))
        return SIMD3(repeating: across * flakes)
    }

    /// Textur aus einer Funktion von (u, v) 0…1, Werte 0…1 (sRGB).
    static func texture(width: Int, height: Int, mipmaps: Bool, _ color: (Float, Float) -> SIMD3<Float>) -> TextureResource? {
        var pixels = [UInt8](repeating: 255, count: width * height * 4)
        for j in 0..<height {
            for i in 0..<width {
                let c = color((Float(i) + 0.5) / Float(width), (Float(j) + 0.5) / Float(height))
                for k in 0..<3 { pixels[(j * width + i) * 4 + k] = UInt8(max(0, min(255, c[k] * 255))) }
            }
        }
        return MinigameBackdrop.texture(pixels, width: width, height: height, mipmaps: mipmaps)
    }

    static func smooth(_ a: Float, _ b: Float, _ v: Float) -> Float {
        let t = min(1, max(0, (v - a) / (b - a)))
        return t * t * (3 - 2 * t)
    }

    /// Wertrauschen 0…1 mit `cells` Zellen je Kachel, an den Rändern nahtlos.
    static func noise(_ u: Float, _ v: Float, _ cells: Int, _ seed: Int) -> Float {
        func hash(_ x: Int, _ y: Int) -> Float {
            let px = ((x % cells) + cells) % cells, py = ((y % cells) + cells) % cells
            var h = UInt32(truncatingIfNeeded: px &* 374_761_393 &+ py &* 668_265_263 &+ seed &* 1_274_126_177)
            h = (h ^ (h >> 13)) &* 1_274_126_177
            return Float((h ^ (h >> 16)) & 0xffff) / 65535
        }
        let x = u * Float(cells), y = v * Float(cells)
        let ix = Int(floor(x)), iy = Int(floor(y))
        let fx = smooth(0, 1, x - floor(x)), fy = smooth(0, 1, y - floor(y))
        let low = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx, high = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx
        return low * (1 - fy) + high * fy
    }
}
