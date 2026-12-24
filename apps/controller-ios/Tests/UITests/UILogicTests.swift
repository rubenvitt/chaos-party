// UI logic behind the screens (CHAOS-115): ports of the web view functions and the intents
// the tap handlers send to `FakeControllerSession`. No XCUITest target exists (project.yml),
// so the handlers are exercised here the way the views call them.
import Foundation
import Testing

@testable import ChaosControllerKit

@Suite struct JoystickMathTests {
    @Test func deadZoneIsExactlyZero() {
        #expect(StickInput(dx: 10, dy: 5, radius: 100) == .zero)
    }

    @Test func fullDeflectionRightIsOne() {
        #expect(StickInput(dx: 100, dy: 0, radius: 100) == StickInput(x: 1, y: 0))
    }

    @Test func screenUpIsPositiveY() {
        #expect(StickInput(dx: 0, dy: -100, radius: 100) == StickInput(x: 0, y: 1))
    }

    @Test func outsideTheRingIsClampedAndNeverLongerThanOne() {
        for (dx, dy) in [(300.0, 300.0), (-170.0, 90.0), (71.0, -71.0), (1e6, 3.0)] {
            let stick = StickInput(dx: dx, dy: dy, radius: 100)
            #expect((stick.x * stick.x + stick.y * stick.y).squareRoot() <= 1)
        }
    }

    @Test func valuesAreTruncatedTowardZeroOnTheGrid() {
        let stick = StickInput(dx: 55.5, dy: -33.3, radius: 100)
        #expect(stick.x >= 0 && stick.y >= 0)
        #expect(abs(stick.x * 100 - (stick.x * 100).rounded()) < 1e-9)
        #expect(StickInput.quantize(-0.0049) == 0)
        #expect(StickInput.quantize(0.999) == 0.99)
    }

    @Test func invalidInputIsReleased() {
        #expect(StickInput(dx: .nan, dy: 1, radius: 100) == .zero)
        #expect(StickInput(dx: 50, dy: 1, radius: 0) == .zero)
    }

    @Test func knobStaysOnTheRing() {
        let knob = knobOffset(CGSize(width: 300, height: 400), radius: 50)
        #expect(abs(knob.width - 30) < 1e-9 && abs(knob.height - 40) < 1e-9)
    }
}

@MainActor
@Suite struct PadInputTests {
    /// Same edge handling as `PadButton.update()`: touch state AND connection.
    private func drive(_ steps: [(touching: Bool, online: Bool)]) -> [String] {
        let session = FakeControllerSession(.minigamePlaySample)
        var hold = Hold()
        for step in steps {
            switch hold.update(touching: step.touching, online: step.online) {
            case .press: session.press(slot: 1, .a)
            case .release: session.release(slot: 1, .a)
            case nil: break
            }
        }
        return session.sent
    }

    @Test func tapIsOnePressReleasePair() {
        #expect(drive([(true, true), (true, true), (false, true)]) == ["press 1 a", "release 1 a"])
    }

    @Test func connectionLossReleasesOnceAndLiftSendsNothingMore() {
        #expect(drive([(true, true), (true, false), (false, false), (false, true)]) == ["press 1 a", "release 1 a"])
    }

    @Test func fingerHeldThroughReconnectStaysInert() {
        #expect(drive([(true, true), (true, false), (true, true)]) == ["press 1 a", "release 1 a"])
        #expect(drive([(true, true), (true, false), (true, true), (false, true), (true, true)])
            == ["press 1 a", "release 1 a", "press 1 a"])
    }

    @Test func holdOnlyStartsWhileOnline() {
        #expect(drive([(true, false), (false, false)]).isEmpty)
    }
}

@MainActor
@Suite struct LayoutModelTests {
    @Test func minigamePlayShowsStickAndLabelledA() throws {
        let context = try #require(ControllerState.minigamePlaySample.contexts[1])
        let layout = PlayLayout(actions: context.actions, minigame: context.minigame)
        #expect(layout.stick)
        #expect(layout.stickHint == "Ziehen: Lenken")
        #expect(layout.buttons.map(\.button) == [.a])
        #expect(layout.buttons.map(\.label) == ["Pumpen"])
        #expect(layout.title == "Pump-Rennen")
    }

    @Test func arenaWithoutMinigameShowsLettersOnly() {
        let layout = PlayLayout(actions: [.move, .buttonA, .buttonB], minigame: nil)
        #expect(layout.stick && layout.title == nil)
        #expect(layout.buttons.map(\.button) == [.a, .b])
        #expect(layout.buttons.allSatisfy { $0.label == nil })
        #expect(layout.stickHint == "Ziehen zum Laufen")
    }

    /// CHAOS-231: a cue (Schnellfeuer micro game) replaces the minigame's controls and shows its
    /// picture word; without a cue (older host) the union of the minigame applies.
    @Test func cueReplacesControlsAndShowsPictureWord() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.controls = MinigameControls(joystick: "Zielen", a: "Los!", b: nil)
        let union = PlayLayout(actions: [.move, .buttonA], minigame: minigame)
        #expect(union.stick && union.cue == nil)
        #expect(union.buttons.map(\.label) == ["Los!"])
        minigame.cue = MinigameCue(
            step: 0, steps: 5, icon: "⏰", word: "HAUEN!",
            controls: MinigameControls(joystick: nil, a: "Hauen", b: nil), double: false)
        let hauen = PlayLayout(actions: [.move, .buttonA], minigame: minigame)
        #expect(!hauen.stick)
        #expect(hauen.buttons.map(\.label) == ["Hauen"])
        #expect(hauen.cue?.word == "HAUEN!")
        #expect(MinigameHeader.progress(try #require(hauen.cue)) == "1/5")
        minigame.cue = MinigameCue(
            step: 4, steps: 5, icon: "🍰", word: "HALBIEREN!",
            controls: MinigameControls(joystick: "Messer", a: "Schneiden", b: nil), double: true)
        let finale = PlayLayout(actions: [.move, .buttonA], minigame: minigame)
        #expect(finale.stick && finale.stickHint == "Ziehen: Messer")
        #expect(MinigameHeader.progress(try #require(finale.cue)) == "5/5 ×2")
        #expect(finale != hauen)
    }

    /// CHAOS-242: a secret choice shows the options with aim and pick next to the unchanged
    /// controls; outside `play` there is none.
    @Test func secretShowsAimAndPick() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.controls = MinigameControls(joystick: "Tür zeigen", a: "Wählen", b: nil)
        let options = [
            MinigameSecretOption(id: "links", icon: "←", label: "5 Münzen"),
            MinigameSecretOption(id: "mitte", icon: "↑", label: "9 Münzen"),
            MinigameSecretOption(id: "rechts", icon: "→", label: "2 Münzen"),
        ]
        var secret = MinigameSecret(
            prompt: "Runde 1/8: deine Tür?", options: options, aim: "mitte", pick: nil, locked: false)
        minigame.secret = secret
        let aimed = PlayLayout(actions: [.move, .buttonA], minigame: minigame)
        #expect(aimed.stick && aimed.buttons.map(\.label) == ["Wählen"])
        let shown = try #require(aimed.secret)
        #expect(options.map { SecretStrip.state(of: $0, in: shown) } == [.idle, .aimed, .idle])
        #expect(SecretStrip.spoken(shown) == "Zeigt auf: ↑ 9 Münzen")
        secret.aim = nil
        secret.pick = "rechts"
        secret.locked = true
        minigame.secret = secret
        let picked = PlayLayout(actions: [.move, .buttonA], minigame: minigame)
        #expect(options.map { SecretStrip.state(of: $0, in: secret) } == [.idle, .idle, .picked])
        #expect(SecretStrip.spoken(secret) == "Deine Wahl: → 2 Münzen")
        #expect(picked != aimed)
        minigame.stage = .intro
        #expect(PlayLayout(actions: [.move, .buttonA], minigame: minigame).secret == nil)
    }

    /// CHAOS-244: options are tappable only while the server offers `pick` and the choice is open.
    @Test func secretIsTappableOnlyWhileOpen() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        var secret = MinigameSecret(
            prompt: "Runde 1/8: deine Tür?",
            options: [
                MinigameSecretOption(id: "links", icon: "←", label: "5 Münzen"),
                MinigameSecretOption(id: "rechts", icon: "→", label: "2 Münzen"),
            ], aim: nil, pick: nil, locked: false)
        func tappable(_ actions: [Action]) -> Bool {
            minigame.secret = secret
            return PlayLayout(actions: actions, minigame: minigame).secretTappable
        }
        #expect(tappable([.move, .buttonA, .pick]))
        // Older server: no `pick`, choosing stays stick plus A.
        #expect(!tappable([.move, .buttonA]))
        secret.pick = "links"
        #expect(!tappable([.move, .buttonA, .pick]))
        secret.pick = nil
        secret.locked = true
        #expect(!tappable([.move, .buttonA, .pick]))
    }

    @Test func controlsCanHideOfferedElements() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.controls = MinigameControls(joystick: nil, a: "Springen", b: nil)
        let layout = PlayLayout(actions: [.move, .buttonA, .buttonB], minigame: minigame)
        #expect(!layout.stick)
        #expect(layout.buttons.map(\.button) == [.a])
    }

    @Test func minigameIntroShowsFullInstructions() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.stage = .intro
        let text = MinigameCardText(minigame)
        #expect(text.kicker == "Minispiel")
        #expect(text.tagline == "Wer pumpt am schnellsten?")
        #expect(text.instructions == minigame.instructions)
        minigame.`repeat` = false
        #expect(MinigameCardText(minigame) == text)
    }

    /// CHAOS-128: like the browser controller, a repeat shows kicker, title and controls only.
    @Test func repeatedMinigameIntroIsShort() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.stage = .intro
        minigame.`repeat` = true
        let text = MinigameCardText(minigame)
        #expect(text.kicker == "Nochmal!")
        #expect(text.tagline == nil)
        #expect(text.instructions.isEmpty)
    }

    @Test func resultsKickerIsTheTitleEvenOnRepeat() throws {
        var minigame = try #require(ControllerState.minigamePlaySample.contexts[1]?.minigame)
        minigame.stage = .results
        minigame.`repeat` = true
        #expect(MinigameCardText(minigame).kicker == "Pump-Rennen")
    }

    /// CHAOS-214: the intro offers „Bereit!“ while the action is offered, locks after a tap and
    /// shows the waiting note once the server confirms; without `ready` the old line stays.
    @Test func minigameIntroReadyStates() throws {
        let offered = try #require(ControllerState.minigameIntroReadySample.contexts[1])
        let minigame = try #require(offered.minigame)
        #expect(MinigameIntroReady(minigame: minigame, actions: offered.actions, sent: false) == .offer)
        #expect(MinigameIntroReady(minigame: minigame, actions: offered.actions, sent: true) == .waiting)

        let confirmed = try #require(ControllerState.minigameIntroWaitingSample.contexts[1])
        let done = try #require(confirmed.minigame)
        #expect(MinigameIntroReady(minigame: done, actions: confirmed.actions, sent: false) == .waiting)

        let fixed = try #require(ControllerState.minigameIntroSample.contexts[1])
        let old = try #require(fixed.minigame)
        #expect(MinigameIntroReady(minigame: old, actions: fixed.actions, sent: false) == .fixed)
        // Waiting intro but the action is not offered (e.g. right after a pause): no button.
        #expect(MinigameIntroReady(minigame: minigame, actions: [], sent: false) == .fixed)

        var play = minigame
        play.stage = .play
        #expect(MinigameIntroReady(minigame: play, actions: [.ready], sent: false) == .fixed)
        #expect(MinigameIntroReady.waitingText == "Bereit! Warte auf die anderen …")
    }

    @Test func minigameIntroIgnoresEarlyTaps() {
        let shown = ContinuousClock.now
        #expect(!MinigameIntroReady.acceptsTap(shownAt: shown, now: shown))
        #expect(!MinigameIntroReady.acceptsTap(shownAt: shown, now: shown + .milliseconds(599)))
        #expect(MinigameIntroReady.acceptsTap(shownAt: shown, now: shown + .milliseconds(600)))
    }

    @Test func readyIntroIsAMinigameScreenAndPauseWins() {
        #expect(ControllerState.minigameIntroReadySample.slotScreen(1) == .minigame)
        var paused = ControllerState.minigameIntroReadySample
        paused.contexts[1]?.board?.paused = true
        #expect(paused.slotScreen(1) == .pause)
    }

    @Test func rollPromptHasDiceMainAndItemExtra() throws {
        let prompt = try #require(ControllerState.rollPromptSample.ownPrompt(1))
        let layout = PromptLayout(prompt.info)
        #expect(layout.main.map(\.id) == ["roll"])
        #expect(layout.main.first?.tone == .roll)
        #expect(layout.extra.map(\.id) == ["item:double-dice"])
        #expect(layout.extra.first?.tone == .item)
    }

    @Test func targetPromptColorsPlayersAndMovesCancelToExtra() throws {
        let prompt = try #require(ControllerState.targetPromptSample.ownPrompt(1))
        let layout = PromptLayout(prompt.info)
        #expect(layout.main.map(\.slot) == [2, 3])
        #expect(layout.main.allSatisfy { $0.tone == .target })
        #expect(layout.extra.map(\.tone) == [.cancel])
    }

    @Test func unknownPromptKindIsAPlainList() {
        let prompt = Prompt(
            id: 1, slot: 1, kind: "vote", title: "?", options: [PromptOption(id: "x", label: "X")],
            remainingMs: nil)
        let layout = PromptLayout(prompt)
        #expect(layout.kind == "other" && layout.main.map(\.tone) == [.plain])
    }

    /// CHAOS-261: end of the own turn, dice total while walking, key of the own turn.
    @Test func ownTurnSignals() throws {
        let prompt = Prompt(
            id: 2, slot: 1, kind: .continueTurn, title: "+3 Münzen",
            options: [PromptOption(id: "continue", label: "Weiter")], remainingMs: 15_000)
        let layout = PromptLayout(prompt)
        #expect(layout.kind == "continue" && layout.main.map(\.tone) == [.roll] && layout.extra.isEmpty)

        var context = try #require(ControllerState.lobbySample.contexts[1])
        context.layout = .board
        var board = ControllerBoardInfo(
            gamePhase: .turnStart, round: 2, rounds: 5, coins: 10, trophies: 0, items: [], activeSlot: 1,
            paused: false, character: .robot, minigameWins: 0)
        #expect(WaitingText.ownTurnHeadline(board) == "Du bist dran!")
        #expect(WaitingText.ownTurnLead(board) == "Gleich darfst du würfeln!")
        context.board = board
        #expect(TurnSignal.key(context, slot: 1) == "2:1")
        #expect(TurnSignal.key(context, slot: 2) == nil)
        board.gamePhase = .move
        #expect(WaitingText.ownTurnHeadline(board) == "Der Würfel rollt!")
        board.rolled = 5
        #expect(WaitingText.ownTurnHeadline(board) == "5 gewürfelt!")
        board.paused = true
        context.board = board
        #expect(TurnSignal.key(context, slot: 1) == nil)
    }

    /// CHAOS-263: same numbers as `input/shake.test.ts`.
    @Test func shakeMeterFollowsHoldingAndWiggling() {
        let t0 = ContinuousClock.now
        func at(_ ms: Int) -> ContinuousClock.Instant { t0 + .milliseconds(ms) }
        var still = ShakeMeter(startedAt: t0, at: .zero)
        let tapped = still.power(now: at(100))
        let held = still.power(now: at(5000))
        #expect(tapped == 0)
        #expect(abs(held - ShakeMeter.holdPower) < 1e-9)

        var wild = ShakeMeter(startedAt: t0, at: .zero)
        for step in 1...30 { wild.move(now: at(step * 50), to: CGPoint(x: step.isMultiple(of: 2) ? 0 : 140, y: 0)) }
        let wiggled = wild.power(now: at(1500))
        let calmed = wild.power(now: at(6000))
        #expect(wiggled > 0.95)
        #expect(abs(calmed - ShakeMeter.holdPower) < 0.01)

        // The device itself: resting noise counts for nothing, real shaking charges.
        var device = ShakeMeter(startedAt: t0, at: .zero)
        for step in 1...20 { device.jolt(now: at(step * 80), g: 0.1) }
        let resting = device.power(now: at(1600))
        for step in 21...40 { device.jolt(now: at(step * 80), g: 1.2) }
        let shaken = device.power(now: at(3200))
        #expect(abs(resting - ShakeMeter.holdPower) < 1e-9)
        #expect(shaken > 0.95)
    }

    @Test func shakeThrottleSendsChangesAndRepeats() {
        let t0 = ContinuousClock.now
        var throttle = ShakeThrottle()
        func send(_ power: Double, _ ms: Int) -> Bool { throttle.shouldSend(power, now: t0 + .milliseconds(ms)) }
        let sent = [send(0, 80), send(0.2, 160), send(0.21, 240), send(0.3, 320), send(0.3, 480), send(0.3, 560)]
        #expect(sent == [false, true, false, true, false, true])
    }

    /// Only the roll decision offers `shake`.
    @MainActor @Test func shakeIsSentOnlyWhenOffered() {
        let session = FakeControllerSession(.rollPromptSample)
        session.shake(slot: 1, power: 0.5)
        session.state.contexts[1]?.actions = [.choose]
        session.shake(slot: 1, power: 0.7)
        #expect(session.sent == ["shake 1 0.5"])
    }

    @Test func lobbyMarksTakenOwnerAndPendingPick() throws {
        let context = try #require(ControllerState.lobbySample.contexts[1])
        let fresh = try #require(LobbyModel(context: context, pending: nil))
        #expect(fresh.cards.map(\.state) == [.taken, .free, .free, .free])
        #expect(fresh.cards[0].ownerSlot == 2 && fresh.cards[0].tag == "Orange hat sie")
        #expect(fresh.hint == "Tippe auf eine Figur.")
        #expect(fresh.roundsLabel == "5 Runden")

        let picked = try #require(LobbyModel(context: context, pending: .cactus))
        #expect(picked.cards[1].state == .mine && picked.cards[1].pending)
        #expect(picked.cards[1].tag == "Wird gewählt …")
        // A pending pick of a taken character does not count.
        #expect(LobbyModel(context: context, pending: .robot)?.character == nil)
    }

    @Test func seatsRowForLeadOffersAiButtons() throws {
        let lobby = ControllerLobbyInfo(
            takenCharacters: [], rounds: 5, lead: true,
            seats: [LobbySeat(slot: 1, kind: "human"), LobbySeat(slot: 3, kind: "ai", strength: "schwer")])
        let model = try #require(SeatsModel(lobby: lobby, ownSlot: 1))
        #expect(model.lead)
        #expect(model.chips.map(\.kind) == [.own, .free, .ai, .free])
        #expect(model.chips.map(\.text) == ["Du", "+ KI", "KI · Schwer", "+ KI"])
        #expect(model.chips.map(\.tap) == [nil, "mittel", "dynamisch", "mittel"])
        #expect(model.chips.map(\.removable) == [false, false, true, false])
    }

    @Test func seatsRowForOthersOnlyShowsAi() throws {
        let seats = [LobbySeat(slot: 1, kind: "human"), LobbySeat(slot: 2, kind: "ai", strength: "leicht")]
        let model = try #require(
            SeatsModel(lobby: ControllerLobbyInfo(takenCharacters: [], rounds: 5, lead: false, seats: seats), ownSlot: 1))
        #expect(model.chips.map(\.text) == ["Du", "KI · Leicht", "frei", "frei"])
        #expect(model.chips.allSatisfy { $0.tap == nil && !$0.removable })
        // No AI and not the lead, or an older server without seats: no row.
        #expect(
            SeatsModel(
                lobby: ControllerLobbyInfo(takenCharacters: [], rounds: 5, lead: false, seats: [seats[0]]), ownSlot: 1)
                == nil)
        #expect(SeatsModel(lobby: ControllerLobbyInfo(takenCharacters: [], rounds: 5), ownSlot: 1) == nil)
    }

    @Test func otherTurnNamesAiSeat() {
        var board = ControllerBoardInfo(
            gamePhase: .turnStart, round: 2, rounds: 5, coins: 0, trophies: 0, items: [], activeSlot: 3,
            paused: false, character: .robot, minigameWins: 0)
        let players = [PlayerInfo(slot: 1, color: "#0072B2", label: "Anna")]
        // Older server without `activeSeat`: colour name, no AI mark.
        #expect(WaitingText.otherTurn(slot: 3, board: board, players: players) == "Grün ist dran")
        board.activeSeat = ActiveSeat(name: "Schraubi", kind: "ai")
        #expect(WaitingText.otherTurn(slot: 3, board: board, players: players) == "Schraubi (KI) ist dran")
        board.activeSeat = ActiveSeat(name: "Ben", kind: "human")
        #expect(WaitingText.otherTurn(slot: 3, board: board, players: players) == "Ben ist dran")
    }

    @Test func duelTextsFollowRoleAndOutcome() throws {
        #expect(ControllerState.duelSample.slotScreen(1) == .duel)
        var duel = try #require(ControllerState.duelSample.contexts[1]?.board?.duel)
        #expect(DuelModel(duel).title == "Halt fest!" && DuelModel(duel).lead == "In Gefahr: 4 von 6 Münzen")
        #expect(DuelModel(duel).good == nil && abs(DuelModel(duel).share - 0.44) < 0.001)
        #expect(DuelModel.label(.a, role: duel.role) == "Festhalten!" && DuelModel.label(.b, role: duel.role) == "Schild!")
        duel.startsInMs = 1_500
        #expect(DuelModel(duel).stage == .intro && DuelModel(duel).title == "Orange will klauen!")
        duel.startsInMs = 0
        duel.result = "mash"
        #expect(DuelModel(duel).title == "4 Münzen weg!" && DuelModel(duel).lead == "2 Münzen hast du gerettet.")
        duel.role = "attacker"
        #expect(DuelModel(duel).title == "4 Münzen geklaut!" && DuelModel(duel).good == true)
        duel.amount = 0
        #expect(DuelModel(duel).title == "Nichts erwischt!" && DuelModel(duel).good == false)
    }

    @Test func readyLobbyShowsReadyHint() throws {
        let context = try #require(ControllerState.lobbyReadySample.contexts[1])
        let model = try #require(LobbyModel(context: context, pending: nil))
        #expect(model.ready && !model.canReady)
        #expect(model.cards[1].state == .mine && !model.cards[1].pending)
    }
}

@MainActor
@Suite struct FakeIntentTests {
    @Test func lobbyTapsSendPickAndReady() throws {
        let session = FakeControllerSession(.lobbySample)
        let context = try #require(session.state.contexts[1])
        let card = try #require(LobbyModel(context: context, pending: nil)?.cards.first { $0.selectable })
        session.pickCharacter(slot: 1, card.id)
        session.setReady(slot: 1)
        #expect(session.sent == ["pick-character 1 cactus", "ready 1"])
        #expect(session.state.slotScreen(1) == .lobby)
        #expect(session.state.contexts[1]?.layout == .wait)
    }

    @Test func leadSendsAiSeat() {
        let session = FakeControllerSession(.lobbySample)
        session.setAiSeat(slot: 1, seat: 3, strength: "mittel")
        session.setAiSeat(slot: 1, seat: 3, strength: nil)
        #expect(session.sent == ["ai-seat 1 3 mittel", "ai-seat 1 3 aus"])
    }

    /// CHAOS-214: „Bereit!“ in the intro sends `ready` for the slot and keeps the intro.
    @Test func minigameIntroTapSendsReady() throws {
        let session = FakeControllerSession(.minigameIntroReadySample)
        session.setReady(slot: 1)
        #expect(session.sent == ["ready 1"])
        let context = try #require(session.state.contexts[1])
        #expect(context.layout == .board && context.actions.isEmpty)
        #expect(context.minigame?.ready == true)
        #expect(session.state.slotScreen(1) == .minigame)
        let minigame = try #require(context.minigame)
        #expect(MinigameIntroReady(minigame: minigame, actions: context.actions, sent: false) == .waiting)
    }

    /// CHAOS-219: a thumb sends `rate` for the run and the vote shows as selected.
    @Test func thumbSendsRate() throws {
        let session = FakeControllerSession(.minigamePracticeSample)
        #expect(session.rate(slot: 1, .down))
        #expect(session.sent == ["rate 1 pump-race 2 down"])
        let context = try #require(session.state.contexts[1])
        let minigame = try #require(context.minigame)
        #expect(MinigameVoting(minigame: minigame, actions: context.actions, pending: nil).selected == .down)
        #expect(!FakeControllerSession(.minigameResultsSample).rate(slot: 1, .up))
    }

    @Test func choiceIsSentOncePerPrompt() {
        let session = FakeControllerSession(.rollPromptSample)
        #expect(session.choose(slot: 1, promptId: 7, option: "roll"))
        #expect(!session.choose(slot: 1, promptId: 7, option: "item:double-dice"))
        #expect(session.sent == ["choose 1 7 roll"])
        #expect(session.state.isLocked(1))
    }
}

@Suite struct HapticTests {
    @Test func feedbackKindsMapToPatterns() {
        #expect(haptic(.confirm) == .impact)
        #expect(haptic(.hit) == .impact)
        #expect(haptic(.win) == .success)
        #expect(haptic(.lose) == .warning)
        #expect(haptic(.miss) != nil)
        #expect(haptic("future-kind") == nil)
        #expect(haptic(nil) == nil)
    }
}

/// Result texts of the minigame card (`minigame/view.ts`, `ui/minigame.tsx`; CHAOS-127).
@Suite struct MinigameResultTextTests {
    private func info(reward: Int? = nil, prizes: [ItemKind]? = nil) throws -> ControllerMinigameInfo {
        var minigame = try #require(ControllerState.minigameConsolationSample.contexts[1]?.minigame)
        minigame.reward = reward
        minigame.prizes = prizes
        return minigame
    }

    @Test func rewardMatchesTheWebController() throws {
        #expect(try info(reward: 0).rewardText == "Keine Münzen")
        #expect(try info(reward: 1).rewardText == "+1 Münze")
        #expect(try info(reward: 10).rewardText == "+10 Münzen")
        #expect(try info().rewardText == nil)
    }

    @Test func prizeUsesTheItemNames() throws {
        #expect(try info(prizes: [.trap]).prizeText == "Trostpreis: Falle")
        #expect(try info(prizes: [.trap, .shield]).prizeText == "Trostpreis: Falle, Schild")
        #expect(try info(prizes: ["mystery-box"]).prizeText == "Trostpreis: mystery-box")
    }

    @Test func noPrizeNoLine() throws {
        #expect(try info().prizeText == nil)
        #expect(try info(prizes: []).prizeText == nil)
    }

    /// CHAOS-87/CHAOS-219: practice round without coin line, lead back to the lobby.
    @Test func practiceRoundHasNoCoinsAndLeadsToTheLobby() throws {
        let practice = try #require(ControllerState.minigamePracticeSample.contexts[1]?.minigame)
        #expect(practice.resultRewardText == nil)
        #expect(practice.resultLead == "Übungsrunde ohne Münzen – gleich geht’s zurück in die Lobby.")
        var withZero = practice
        withZero.reward = 0
        #expect(withZero.resultRewardText == nil)
        let normal = try info(reward: 0)
        #expect(normal.resultRewardText == "Keine Münzen")
        #expect(normal.resultLead == "Gleich geht’s auf dem Brett weiter.")
    }

    @Test func consolationSampleShowsAPrize() {
        let minigame = ControllerState.minigameConsolationSample.contexts[1]?.minigame
        #expect(minigame?.stage == .results)
        #expect(minigame?.prizeText == "Trostpreis: Falle")
    }
}

/// Thumbs after the minigame (CHAOS-87, CHAOS-219; `describeVote` in `minigame/view.ts`).
@Suite struct MinigameVotingTests {
    private func results(_ sample: ControllerState) throws -> (ControllerMinigameInfo, [Action]) {
        let context = try #require(sample.contexts[1])
        return (try #require(context.minigame), context.actions)
    }

    @Test func openOnlyWhileRateIsOffered() throws {
        let (minigame, actions) = try results(.minigameVoteSample)
        let voting = MinigameVoting(minigame: minigame, actions: actions, pending: nil)
        #expect(voting.open)
        #expect(voting.selected == .up)
        // Older server or pause: no `rate` → no thumbs.
        #expect(!MinigameVoting(minigame: minigame, actions: [], pending: nil).open)
        var intro = minigame
        intro.stage = .intro
        let introVoting = MinigameVoting(minigame: intro, actions: [.rate], pending: nil)
        #expect(!introVoting.open)
        #expect(introVoting.selected == nil)
    }

    @Test func pendingTapWinsOverTheServerVote() throws {
        let (minigame, actions) = try results(.minigameVoteSample)
        #expect(MinigameVoting(minigame: minigame, actions: actions, pending: .down).selected == .down)
        let (fresh, freshActions) = try results(.minigamePracticeSample)
        #expect(MinigameVoting(minigame: fresh, actions: freshActions, pending: nil).selected == nil)
    }

    @Test func textsMatchTheWebController() {
        #expect(MinigameVoting.question == "Hat’s Spaß gemacht?")
        #expect(MinigameVoting.options == [.up, .down])
        #expect(MinigameVoting.options.map(MinigameVoting.symbol) == ["👍", "👎"])
        #expect(MinigameVoting.options.map(MinigameVoting.label) == ["Daumen hoch", "Daumen runter"])
    }
}

/// Team role and outcome like the web controller (`ui/minigameTeam.ts`, CHAOS-89/CHAOS-229).
@Suite struct MinigameTeamTextTests {
    private func team(
        _ layout: MinigameTeamLayout, _ role: MinigameTeamRole, index: Int = 0, mates: [Int] = [],
        opponents: [Int] = [], advantage: Bool = false, result: MinigameTeamResult? = nil, tier: Int? = nil
    ) -> ControllerMinigameTeam {
        ControllerMinigameTeam(
            layout: layout, role: role, index: index, mates: mates, opponents: opponents,
            advantage: advantage, result: result, tier: tier)
    }

    @Test func teamNamesMarkMatesAndOpponents() {
        let text = TeamRoleText(team(.twoVsTwo, .team, index: 1, mates: [3], opponents: [1, 2]))
        #expect(text.title == "Team Mond")
        #expect(text.symbol == "☾")
        #expect(text.detail == "Du und Grün gegen Blau und Orange.")
        let sun = TeamRoleText(team(.twoVsTwo, .team, index: 0, mates: [1], opponents: [2, 4]))
        #expect(sun.title == "Team Sonne")
        #expect(sun.symbol == "☀")
    }

    @Test func soloMentionsTheAdvantage() {
        let text = TeamRoleText(team(.oneVsTwo, .solo, opponents: [2, 3], advantage: true))
        #expect(text.title == "Allein gegen alle")
        #expect(text.detail == "Du gegen Orange und Grün. Du hast einen Vorteil.")
        let duel = TeamRoleText(team(.oneVsOne, .solo, opponents: [2]))
        #expect(duel.title == "Eins gegen eins")
        #expect(duel.detail == "Du gegen Orange.")
    }

    @Test func pairAgainstOneAndKoop() {
        let pair = TeamRoleText(team(.oneVsTwo, .team, index: 1, mates: [3], opponents: [1]))
        #expect(pair.title == "Gemeinsam gegen eine Person")
        #expect(pair.detail == "Du und Grün gegen Blau.")
        let koop = TeamRoleText(team(.koop, .koop, mates: [2, 3, 4]))
        #expect(koop.title == "Alle zusammen")
        #expect(koop.symbol == "♥")
        #expect(koop.detail == "Spielt gemeinsam – jede Hilfe zählt.")
        #expect(TeamRoleText.names([1, 2, 3]) == "Blau, Orange und Grün")
    }

    @Test func outcomeFromOwnPointOfView() {
        let solo = team(.oneVsThree, .solo, opponents: [2, 3, 4])
        #expect(solo.resultText == nil)
        var won = solo
        won.result = .won
        #expect(won.resultText == "Du hast allein gewonnen!")
        var lost = solo
        lost.result = .lost
        #expect(lost.resultText == "Die anderen waren stärker.")
        #expect(team(.twoVsTwo, .team, result: .won).resultText == "Dein Team hat gewonnen!")
        #expect(team(.twoVsTwo, .team, result: .lost).resultText == "Dein Team hat verloren.")
        #expect(team(.twoVsTwo, .team, result: .draw).resultText == "Unentschieden!")
        #expect(team(.koop, .koop, tier: 2).resultText == "Gemeinsam geschafft: Stufe 2 von 3")
        #expect(team(.koop, .koop, tier: 0).resultText == "Leider nicht geschafft (Stufe 0 von 3)")
    }

    @Test func samplesCarryTheRole() {
        #expect(ControllerState.minigameTeamIntroSample.contexts[1]?.minigame?.team?.layout == .twoVsTwo)
        #expect(ControllerState.minigameSoloIntroSample.contexts[1]?.minigame?.team?.advantage == true)
        #expect(ControllerState.minigameKoopResultsSample.contexts[1]?.minigame?.team?.resultText
            == "Gemeinsam geschafft: Stufe 2 von 3")
        #expect(ControllerState.minigameIntroSample.contexts[1]?.minigame?.team == nil)
    }
}
