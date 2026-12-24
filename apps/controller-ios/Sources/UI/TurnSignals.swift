// Own turn made tangible (CHAOS-261, port of `board/turnSignals.ts` and `ui/useTurnSignals.ts`): full
// screen flare and haptics when the turn starts, a glowing frame while it lasts, reminders
// while a decision stays open. Attacks keep their own signal (`BoardPanel`, CHAOS-122).
import SwiftUI

enum TurnSignal {
    /// Reminders while the own decision is open, measured from its appearance; then silence.
    static let nudgeAfter: [Duration] = [.seconds(8), .seconds(20), .seconds(40)]

    private static let phases: [GamePhase] = [
        .turnStart, .roll, .chooseTarget, .move, .choosePath, .trophyOffer, .spaceEvent, .reactionWindow,
    ]

    /// Key of the own turn (`<round>:<slot>`) or `nil` while someone else is on turn.
    static func key(_ context: SlotContext?, slot: Int) -> String? {
        guard let context, context.layout == .board, let board = context.board,
            !board.paused, board.activeSlot == slot, phases.contains(board.gamePhase)
        else { return nil }
        return "\(board.round):\(slot)"
    }
}

extension View {
    func turnSignals(state: ControllerState, slot: Int, tint: Tint) -> some View {
        modifier(TurnSignals(state: state, slot: slot, tint: tint))
    }
}

private struct TurnSignals: ViewModifier {
    let state: ControllerState
    let slot: Int
    let tint: Tint
    @State private var nudges = 0

    func body(content: Content) -> some View {
        let key = TurnSignal.key(state.contexts[slot], slot: slot)
        let prompt = state.ownPrompt(slot)
        // Open decision of this slot, without attacks and only until the choice is sent.
        let openId: Int? = prompt?.info.kind == .reaction || state.isLocked(slot) ? nil : prompt?.info.id
        content
            .overlay { if key != nil { TurnFrame(tint: tint) } }
            .overlay { if let key { TurnFlare(slot: slot, tint: tint).id(key) } }
            .sensoryFeedback(.success, trigger: key) { _, new in new != nil }
            .sensoryFeedback(.impact(weight: .medium), trigger: openId) { _, new in new != nil }
            .sensoryFeedback(.warning, trigger: nudges) { old, new in new > old }
            .task(id: openId) {
                nudges = 0
                guard openId != nil else { return }
                var waited = Duration.zero
                for at in TurnSignal.nudgeAfter {
                    do { try await Task.sleep(for: at - waited) } catch { return }
                    waited = at
                    nudges += 1
                }
            }
    }
}

/// Wide pulsing frame in the player colour while the own turn lasts (`data-own-turn`).
private struct TurnFrame: View {
    let tint: Tint
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let steps: [Double] = reduceMotion ? [1] : [0.55, 1]
        ZStack {
            Rectangle().strokeBorder(tint.color, lineWidth: 34).blur(radius: 22)
            Rectangle().strokeBorder(tint.color, lineWidth: 11)
            Rectangle().strokeBorder(.white.opacity(0.85), lineWidth: 3)
        }
        .phaseAnimator(steps) { view, opacity in
            view.opacity(opacity)
        } animation: { _ in
            .easeInOut(duration: 0.9)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Short full-screen announcement; touches go through to the buttons below.
private struct TurnFlare: View {
    let slot: Int
    let tint: Tint
    @State private var visible = true

    var body: some View {
        VStack(spacing: 14) {
            Text(Slots.style(slot).symbol).font(.system(size: 110, weight: .bold))
            Text("Du bist dran!").font(.system(size: 44, weight: .heavy)).minimumScaleFactor(0.6).lineLimit(1)
        }
        .foregroundStyle(tint.on)
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(tint.color.opacity(0.92).ignoresSafeArea())
        .opacity(visible ? 1 : 0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task {
            do { try await Task.sleep(for: .seconds(1)) } catch { return }
            withAnimation(.easeOut(duration: 0.5)) { visible = false }
        }
    }
}
