import AVFoundation
import Foundation

/// Hintergrundmusik (CHAOS-260): spielt das Stück aus `renderState().music`. Welches Stück wann läuft, entscheidet der
/// JS-Kern wie im Browser-Host (`apps/host/src/fx/music.ts`); hier wird nur abgespielt und überblendet.
///
/// Je Stück ein `AVAudioPlayer` (streamt, dekodiert nicht alles in den Speicher). Beim Wechsel blendet das alte aus und
/// hält danach an; kommt es wieder, spielt es an derselben Stelle weiter (Brett nach einem Minispiel).
/// `--stumm` schaltet alles ab, `--ohne-musik` nur die Musik.
@MainActor
final class MusicPlayer {
    /// Dauer der Blende in Sekunden.
    static let fade = 1.2

    private let muted = CommandLine.arguments.contains("--stumm") || CommandLine.arguments.contains("--ohne-musik")
    private var players: [String: AVAudioPlayer] = [:]
    private var missing = Set<String>()
    private var current: RenderState.MusicCue?

    /// Ordner mit den Musikstücken im Bündel.
    static var directory: URL? {
        Bundle.main.url(forResource: "web-assets", withExtension: nil)?.appending(path: "music")
    }

    /// Je Bild aufgerufen; tut nur etwas, wenn sich Stück oder Lautstärke ändern.
    func apply(_ cue: RenderState.MusicCue?) {
        guard !muted, cue != current else { return }
        let previous = current
        current = cue
        if let previous, previous.file != cue?.file { fadeOut(previous.file) }
        guard let cue, let player = player(cue.file) else { return }
        if !player.isPlaying {
            player.volume = 0
            guard player.play() else {
                hostLog("Musik \(cue.file) startet nicht")
                return
            }
        }
        let volume = min(1, max(0, cue.gain * BoardSounds.masterVolume))
        player.setVolume(Float(volume), fadeDuration: Self.fade)
    }

    private func fadeOut(_ file: String) {
        guard let player = players[file] else { return }
        player.setVolume(0, fadeDuration: Self.fade)
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.fade + 0.1) { [weak self] in
            MainActor.assumeIsolated {
                // Inzwischen wieder gewünscht: weiterspielen lassen.
                guard let self, self.current?.file != file else { return }
                player.pause()
            }
        }
    }

    private func player(_ file: String) -> AVAudioPlayer? {
        if let player = players[file] { return player }
        guard !missing.contains(file) else { return nil }
        guard let url = Self.directory?.appending(path: file), let player = try? AVAudioPlayer(contentsOf: url) else {
            missing.insert(file)
            hostLog("Musik \(file) fehlt oder ist nicht lesbar")
            return nil
        }
        #if os(tvOS) || os(iOS)
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        #endif
        player.numberOfLoops = -1
        player.volume = 0
        players[file] = player
        hostLog("Musik \(file) geladen (\(Int(player.duration)) s)")
        return player
    }

    /// Selbsttest: Zahl der lesbaren Stücke und Namen der unlesbaren.
    static func check() -> (Int, [String]) {
        guard let dir = directory,
              let names = try? FileManager.default.contentsOfDirectory(atPath: dir.path(percentEncoded: false))
        else { return (0, []) }
        let files = names.sorted().filter { $0.hasSuffix(".mp3") }
        let bad = files.filter { (try? AVAudioPlayer(contentsOf: dir.appending(path: $0))) == nil }
        return (files.count - bad.count, bad)
    }
}
