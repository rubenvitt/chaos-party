// Shaking the die (CHAOS-263, port of `input/shake.ts` and `ui/RollButton.tsx`): hold the roll
// button, wiggle the finger or the whole device, let go to throw. The power 0…1 is display only
// (big screen, button, haptics); the server draws the number independently of it.
import CoreMotion
import SwiftUI

/// Time and movement in, power out (`createShakeMeter`).
struct ShakeMeter {
    /// A short tap does not shake, it just throws.
    static let holdDelay = Duration.milliseconds(150)
    /// Holding still: the power grows up to `holdPower` in this time.
    static let holdRamp = Duration.milliseconds(900)
    static let holdPower = 0.45
    /// Finger way (pt) that charges the movement completely, and its half-life.
    static let moveFull = 260.0
    static let moveHalfLife = Duration.milliseconds(180)
    static let movePower = 0.75
    /// Device shaking per tick: ignored below `motionFloor` (g), a steady ≈ 1 g charges completely.
    static let motionFloor = 0.15
    static let motionGain = 0.3

    private let startedAt: ContinuousClock.Instant
    private var last: CGPoint
    private var energy = 0.0
    private var energyAt: ContinuousClock.Instant

    init(startedAt: ContinuousClock.Instant, at point: CGPoint) {
        self.startedAt = startedAt
        last = point
        energyAt = startedAt
    }

    mutating func move(now: ContinuousClock.Instant, to point: CGPoint) {
        charge(now: now, hypot(point.x - last.x, point.y - last.y) / Self.moveFull)
        last = point
    }

    /// Acceleration of the device without gravity (g), once per tick.
    mutating func jolt(now: ContinuousClock.Instant, g: Double) {
        charge(now: now, max(0, g - Self.motionFloor) * Self.motionGain)
    }

    mutating func power(now: ContinuousClock.Instant) -> Double {
        decay(now)
        let held = now - startedAt - Self.holdDelay
        guard held > .zero else { return 0 }
        return min(1, Self.holdPower * min(1, held / Self.holdRamp) + Self.movePower * energy)
    }

    private mutating func charge(now: ContinuousClock.Instant, _ amount: Double) {
        decay(now)
        energy = min(1, energy + amount)
    }

    private mutating func decay(_ now: ContinuousClock.Instant) {
        energy *= pow(0.5, max(0, (now - energyAt) / Self.moveHalfLife))
        energyAt = now
    }
}

/// Which powers go to the server (`createShakeLoop`): changes, and a repetition while shaking.
struct ShakeThrottle {
    static let interval = Duration.milliseconds(80)
    static let repeatAfter = Duration.milliseconds(240)
    static let minChange = 0.03

    private(set) var sent = 0.0
    private var sentAt: ContinuousClock.Instant?

    mutating func shouldSend(_ power: Double, now: ContinuousClock.Instant) -> Bool {
        let due = sentAt.map { now - $0 >= Self.repeatAfter } ?? true
        guard abs(power - sent) >= Self.minChange || (power > 0 && due) else { return false }
        sent = power
        sentAt = now
        return true
    }
}

/// Device motion, polled while the button is held. Without a sensor (simulator) always 0.
@MainActor
private final class DeviceShake {
    private let manager = CMMotionManager()

    func start() {
        guard manager.isDeviceMotionAvailable else { return }
        manager.deviceMotionUpdateInterval = 1.0 / 50
        manager.startDeviceMotionUpdates()
    }

    func stop() { manager.stopDeviceMotionUpdates() }

    var g: Double {
        guard let a = manager.deviceMotion?.userAcceleration else { return 0 }
        return (a.x * a.x + a.y * a.y + a.z * a.z).squareRoot()
    }
}

/// Hold, wiggle, let go. A tap and the VoiceOver action throw directly.
struct RollShake: ViewModifier {
    @Binding var held: Bool
    let radius: CGFloat
    let onShake: (Double) -> Void
    let onThrow: () -> Void
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @GestureState private var touching = false
    @State private var meter: ShakeMeter?
    @State private var throttle = ShakeThrottle()
    @State private var device = DeviceShake()
    @State private var power = 0.0
    @State private var tick = 0

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) {
                // Fill level along the lower edge.
                GeometryReader { geo in
                    Capsule().fill(.white.opacity(0.85))
                        .frame(width: max(0, geo.size.width - 2 * radius) * power, height: 8)
                        .position(x: geo.size.width / 2, y: geo.size.height - 14)
                }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
            .rotationEffect(.degrees(reduceMotion ? 0 : (tick.isMultiple(of: 2) ? 1 : -1) * 3 * power))
            .scaleEffect(held ? 0.97 : 1)
            .animation(.linear(duration: 0.08), value: tick)
            .gesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .global)
                    .updating($touching) { _, state, _ in state = true }
                    .onChanged { value in
                        guard enabled else { return }
                        if meter == nil {
                            meter = ShakeMeter(startedAt: .now, at: value.startLocation)
                            throttle = ShakeThrottle()
                            held = true
                        }
                        meter?.move(now: .now, to: value.location)
                    }
                    .onEnded { _ in
                        guard meter != nil else { return }
                        stop()
                        if enabled { onThrow() }
                    }
            )
            // A gesture the system took away does not end, it only resets: the die calms down.
            .onChange(of: touching) { _, now in
                guard !now, meter != nil else { return }
                Task { @MainActor in
                    guard meter != nil, !touching else { return }
                    let shaking = throttle.sent > 0
                    stop()
                    if shaking { onShake(0) }
                }
            }
            .task(id: held) {
                guard held else { return }
                device.start()
                defer { device.stop() }
                while !Task.isCancelled {
                    do { try await Task.sleep(for: ShakeThrottle.interval) } catch { return }
                    step()
                }
            }
            .sensoryFeedback(trigger: tick) { _, _ in
                power > 0 ? .impact(weight: .light, intensity: power) : nil
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { if enabled { onThrow() } }
    }

    private func step() {
        guard var current = meter else { return }
        let now = ContinuousClock.now
        current.jolt(now: now, g: device.g)
        power = (current.power(now: now) * 100).rounded() / 100
        meter = current
        tick += 1
        if throttle.shouldSend(power, now: now) { onShake(power) }
    }

    private func stop() {
        meter = nil
        held = false
        power = 0
    }
}
