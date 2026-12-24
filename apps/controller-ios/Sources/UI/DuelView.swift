// Mash duel for stolen coins (CHAOS-262, ADR-025; port of `board/duel.ts` and `ui/duel.tsx`): the
// thief taps as fast as possible, the victim taps against it. The server counts and decides.
import SwiftUI

/// Texts and shares of the duel from the own point of view (`describeDuel`).
struct DuelModel: Equatable {
    enum Stage: String { case intro, mash, result }
    let stage: Stage
    let title: String
    let lead: String
    let own: Int
    let other: Int
    /// Own share of the tug bar 0…1; exactly the middle without presses.
    let share: Double
    /// Outcome from the own point of view, `nil` while running.
    let good: Bool?
    let opponentSlot: Int

    init(_ duel: ControllerDuelInfo) {
        let thief = duel.role == "attacker"
        let name = duel.opponent.name
        stage = duel.result != nil ? .result : duel.startsInMs > 0 ? .intro : .mash
        switch stage {
        case .intro:
            title = thief ? "Gleich klauen!" : "\(name) will klauen!"
            lead = thief ? "Tippe schneller als \(name)." : "Tippe schneller und halt dagegen."
        case .mash:
            title = thief ? "Schnell tippen!" : "Halt fest!"
            lead = "\(thief ? "Beute" : "In Gefahr"): \(duel.amount) von \(Self.coins(duel.stake))"
        case .result:
            if duel.result == "shield" {
                title = thief ? "Schild!" : "Abgewehrt!"
                lead = thief ? "\(name) hat alles behalten." : "Dein Schild hat alle Münzen gerettet."
            } else if thief {
                title = duel.amount > 0 ? "\(Self.coins(duel.amount)) geklaut!" : "Nichts erwischt!"
                lead = duel.amount > 0 ? "Von \(name)." : "\(name) hat alles festgehalten."
            } else if duel.amount == 0 {
                title = "Alles gerettet!"
                lead = "\(name) geht leer aus."
            } else if duel.amount * 2 <= duel.stake {
                title = "\(Self.coins(duel.stake - duel.amount)) gerettet!"
                lead = "\(name) bekommt nur \(duel.amount)."
            } else {
                title = "\(Self.coins(duel.amount)) weg!"
                lead =
                    duel.amount < duel.stake
                    ? "\(Self.coins(duel.stake - duel.amount)) hast du gerettet." : "Nächstes Mal schneller!"
            }
        }
        own = duel.presses
        other = duel.opponentPresses
        let total = own + other
        share = total == 0 ? 0.5 : Double(own) / Double(total)
        good = stage == .result ? (thief ? duel.amount > 0 : duel.amount * 2 <= duel.stake) : nil
        opponentSlot = duel.opponent.slot
    }

    static func coins(_ count: Int) -> String { count == 1 ? "1 Münze" : "\(count) Münzen" }

    /// Button labels: A taps, B is the victim's shield (`duelButtonLabels`).
    static func label(_ button: Button, role: String) -> String {
        button == .b ? "Schild!" : role == "attacker" ? "Klauen!" : "Festhalten!"
    }
}

struct DuelPanel: View {
    let session: any ControllerSessionProtocol
    let slot: Int
    let context: SlotContext
    let duel: ControllerDuelInfo
    let tint: Tint
    let landscape: Bool
    @State private var alerted = false

    var body: some View {
        let model = DuelModel(duel)
        let online = if case .online = session.state.link { true } else { false }
        let buttons: [(button: Button, label: String?)] = [(Button.a, Action.buttonA), (.b, .buttonB)].compactMap {
            context.actions.contains($1) ? ($0, DuelModel.label($0, role: duel.role)) : nil
        }
        let stack = landscape ? AnyLayout(HStackLayout(spacing: 20)) : AnyLayout(VStackLayout(spacing: 14))
        stack {
            card(model).frame(maxWidth: 460)
            if !buttons.isEmpty {
                ButtonArea(buttons: buttons, tint: tint, online: online) { button, edge in
                    if edge == .press { session.press(slot: slot, button) } else { session.release(slot: slot, button) }
                }
                .opacity(model.stage == .intro ? 0.55 : 1)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        // The victim looks at the TV: buzz when the attack starts.
        .onAppear { alerted = duel.role == "target" }
        .sensoryFeedback(.warning, trigger: alerted)
    }

    private func card(_ model: DuelModel) -> some View {
        VStack(spacing: 10) {
            Text(model.title)
                .font(model.stage == .result ? .largeTitle.weight(.heavy) : .title.weight(.heavy))
                .foregroundStyle(model.good.map { $0 ? Palette.mint : Palette.sun } ?? Palette.ink)
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            Text(model.lead).font(.headline).multilineTextAlignment(.center)
            if model.stage != .intro { tug(model) }
            if let timer = context.duelTimer, model.stage != .result {
                CountdownBar(
                    deadline: model.stage == .intro ? timer.startsAt : timer.endsAt,
                    totalMs: model.stage == .intro ? timer.introMs : duel.playMs, big: true)
            }
        }
    }

    private func tug(_ model: DuelModel) -> some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Rectangle().fill(Color(hex: Slots.style(model.opponentSlot).hex))
                Rectangle().fill(tint.color).frame(width: geo.size.width * model.share)
                Rectangle().fill(.white).frame(width: 4).offset(x: geo.size.width * model.share - 2)
                HStack {
                    Text("\(model.own)")
                    Spacer()
                    Text("\(model.other)")
                }
                .font(.title3.weight(.heavy).monospacedDigit())
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.75), radius: 3)
                .padding(.horizontal, 14)
            }
        }
        .frame(height: 38)
        .clipShape(Capsule())
        .overlay(Capsule().strokeBorder(.white.opacity(0.35), lineWidth: 2))
        .animation(.linear(duration: 0.1), value: model.share)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Du \(model.own), Gegenseite \(model.other)")
    }
}
