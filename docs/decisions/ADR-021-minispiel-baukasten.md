# ADR-021: Minispiel-Baukasten als eigenes Paket `minigame-kit` (Unterbau, keine Spielvorlage)

**Status:** Angenommen
**Datum:** 2026-11-20
**Aufgabe:** CHAOS-83 (Epic CHAOS-80, Konzept-Gate CHAOS-82)
**Betroffene Annahmen:** `docs/minigames/README.md` §5.1 und §5.5

## Kontext

Für rund 200 Minispiele (CHAOS-80) baut heute jedes Spiel Uhr, Spawner, Punkte, Höhepunkte, Slot-Abzeichen, Materialien und Bots selbst. Die Module der fünf Spiele haben 800–1 200 Zeilen. Ziel der Fabrik: höchstens 500 Zeilen Spielcode und 300 Zeilen Tests je neuem Spiel (README §1).

Ruben hat die Fabrik am 2026-11-16 mit einer Auflage freigegeben (CHAOS-82): Die Spiele dürfen „keinem Muster folgen“. Der Baukasten darf darum nur **Unterbau** sein. Eine Spielvorlage mit Lücken zum Ausfüllen gibt es nicht (README §5.5). Arenen sollen verschiedene Orte und Kameras können, nicht nur runde Arenen von oben.

Der Vertrag in `minigame-sdk` (ADR-012) ist stabil und wird vom Server, von game-core und vom Controller gelesen. Er soll nicht mit Hilfscode wachsen.

## Entscheidung

**1. Neues Paket `packages/minigame-kit`** mit zwei Einstiegen. Das SDK bleibt der Vertrag. Der Baukasten hängt vom SDK ab, nie umgekehrt.

- `@chaos-party/minigame-kit` (rein, ohne Babylon, für Logik, Bots und Tests):

| Modul | Inhalt | Herausgelöst aus |
|---|---|---|
| `clock.ts` | `MatchClock` (Spielzeit, Endphase „letzte n s“, Ende mit Toleranz für feste Schritte), `Countdown`, `Cooldown` | Sockenregen |
| `scoreboard.ts` | `Scoreboard` (Punkte, Führung, Plätze über `rankByScore`, HUD-Zeilen), `uniqueMax`, `LeadTracker` | Sockenregen, Kuckucks-Klatsche, Prototypen |
| `spawner.ts` | `Spawner` mit Vorwarnung (Takt, schnellerer Takt in der Endphase, nichts, was erst nach dem Ende ankäme), `warningProgress` | Sockenregen |
| `hazards.ts` | `HazardField`: Zonen (Kreis, Rechteck, Ring) mit Phasen Warnung → scharf → vorbei | neu nach README §4 (Familie 2) |
| `status.ts` | `StatusTimers`, `StunTracker` (Benommenheit mit Schonfrist, Trefferzähler) | Sockenregen, Kuckucks-Klatsche |
| `bank.ts` | `RiskBank`: Sichern/Riskieren-Konto (Topf, sichern, platzen) | neu nach README §4 (Familie 11) |
| `movement.ts` | Laufen, Hechten, Benommenheit (`stepWalker`, `tryDash`, `stunWalker`), Rempeln (`resolveBumps`), Greifen/Tragen/Werfen (`grabNearest`, `carryAlong`, `letGo`), Physik-Lenkung für Havok (`steeringDeltaV`, `clampStick`, `clampHorizontalSpeed`) | Sockenregen, Pudding-Gerangel |
| `geometry.ts` | Grenzen (Kreis/Rechteck), Wurfparabel, Zufallspunkte, `nearestWithin` | Sockenregen |
| `arena.ts` | Grundrisse `rund`, `eckig`, `bahnen`, `insel` (mit Kante), `eigenbereiche` (vier Felder) mit Grenzen, Bahnen, Feldern, Startpunkten | neu |
| `bots.ts` | Bot-Profile Neuling, Normal, Gut, Profi, **Störenfried** (`mischief`); `BotSenses` (Reaktionszeit, Aufmerksamkeit), `noisyStick`; Schnittstelle `MinigameBot` + `BotMatchAdapter`; `runBotMatch` und `matchMetrics` (Kennzahlen wie EXP-005/EXP-016) | Arcade-Prototypen (EXP-005) |
| `highlights.ts` | `EventTally` und Vorlagen (`top`, `last`, `custom`) mit Textgrenzen | Sockenregen, Kuckucks-Klatsche, Wackelturm |
| `steckbrief.ts` | Vielfalts-Steckbrief (siehe Punkt 3), `differences`, `mostSimilar`, `bedienungOf` | neu (README §5.5) |

- `@chaos-party/minigame-kit/babylon` (Host und Tests mit NullEngine):

| Modul | Inhalt |
|---|---|
| `stage.ts` | `MinigameStage`: sammelt alles fürs Aufräumen, Materialien im Look (`ctx.look`, ADR-014) oder ohne Look, geteilt je Wunsch; Kulisse über `backdrop`, ohne Look Grundlicht; Bau-Helfer `node` (mit `markVisual`) und `add`; Requisiten aus dem Katalog mit `prop` (Nachtrag 1) |
| `arena.ts` | `buildArena`: Spielfläche zum Grundriss an einem **Ort** (`garten`, `kueche`, `bad`, `teich`, `spielzimmer`, `wald`, `dachboden`) mit eigener Farbwelt und Unterlage (Wiese/Decke) |
| `camera.ts` | Kamera-Vorlagen `draufsicht`, `schraeg`, `seite` (auch von links), `verfolger` (rückt weich zur Mitte der Figuren und zoomt mit ihrem Abstand), `fest` |
| `badges.ts` | Slot-Symbol (● ▲ ■ ★), Abzeichen, Ring in Slot-Farbe, Benommenheits-Sterne |
| `figures.ts` | `pickAnimation`, `AnimationSync`, `celebrate`, `SlotFigure` (Figur + Kennzeichen, `place`/`show`) |
| `pool.ts` | `NodePool`: im Aufbau vorwärmen, im Spiel nur ein- und ausblenden (ADR-012 Nachtrag 4) |

**2. Regeln gegen Gleichförmigkeit (README §5.5) im Baukasten selbst:**

- Es gibt **keine Basisklasse und keinen Spielablauf** im Baukasten. Jedes Spiel implementiert `Minigame` (ADR-012) selbst und entscheidet, welche Bausteine es nimmt. Kernverb, Ziel, Kniff, Requisiten und Ablauf schreibt das Spiel.
- Arena-Vorlagen sind nur die Spielfläche. Requisiten-Sets je Familie kommen mit CHAOS-88; was ein Spiel ausmacht, baut es selbst.
- Arenen gibt es in fünf Formen an sieben Orten, Kameras in fünf Vorlagen. Kein Spiel muss rund und von oben sein.
- Bots schreibt jedes Spiel selbst (was ein guter Zug ist, weiß nur das Spiel), aber gegen die gemeinsame Schnittstelle. So kommt jedes Spiel ohne Extra-Code in die Fairness-Messung (CHAOS-84).

**3. Felder des Vielfalts-Steckbriefs** (`Steckbrief`, je Spiel in `packages/minigames/src/steckbriefe.ts`):

| Feld | Werte |
|---|---|
| Kernverb | fangen, sammeln, ausweichen, rempeln, zielen, werfen, stapeln, balancieren, timen, reagieren, pumpen, rennen, merken, zocken, waehlen, malen, fahren, schaetzen, liefern, verstecken |
| Ziel | meiste, ueberleben, zuerst, genau, mehrheit, letzter |
| Arena-Form | rund, eckig, bahnen, insel, eigenbereiche, strecke, buehne, frei |
| Kamera | draufsicht, schraeg, seite, verfolger, fest |
| Bedienung | A, AB, S, SA, SAB (muss zu `info.controls` passen, Test) |
| Spielform | FFA, 1v3, 2v2, Koop, Mikro |
| Tempo | ruhig, wechselnd, hektisch |
| Ort (zählt nicht zum Abstand) | garten, kueche, bad, teich, spielzimmer, wald, dachboden |

Der Mindestabstand ist `MIN_DIFFERENCES = 3` Merkmale zum ähnlichsten Spiel (README §5.5). `mostSimilar` nennt das ähnlichste Spiel. Durchgesetzt wird der Abstand im gemeinsamen Vertragstest (CHAOS-84). Der Ort zählt nicht, weil eine andere Farbwelt allein kein neues Spiel macht.

**4. Beweis am Bestand, ohne Verhaltensänderung.** Sockenregen nutzt den Baukasten für Uhr, Wurf-Takt, Bewegung, Benommenheit, Führung, Höhepunkte, Bühne, Abzeichen, Ring, Sterne, Animationen und Bot-Partie. Weitere Dubletten sind entfernt: das Slot-Symbol in Kuckucks-Klatsche und Krümel-Kehraus, `uniqueMax`/Kürzen in Kuckucks-Klatsche und Wackelturm, die Lenkung in Pudding-Gerangel (auch für Krümel-Kehraus). Die Prototypen von EXP-005 beziehen Profile und Kennzahlen aus dem Baukasten. Nachweis „keine Verhaltensänderung“ (2026-11-20, einmalige Vergleichsläufe, nicht eingecheckt):

- Logik und Bots von Sockenregen: Prüfsumme über 45 Bot-Partien (2–4 Spieler, Seeds 1–15), jeden Schritt aller Läufer und die Höhepunkte, vorher und nachher gleich.
- Szenengraph (Name, Eltern, Lage, Größe, Material, Farbe, Kennzeichnung je Mesh und Knoten zu drei Zeitpunkten), Effekt-Protokoll und Ergebnis von Sockenregen, Kuckucks-Klatsche, Krümel-Kehraus, Pudding-Gerangel und Wackelturm mit 2 und 4 Spielern: vorher und nachher gleich.
- Alle bisherigen Tests und die Screenshot-Baselines bleiben grün.

**5. Muster-Minispiel „Hallo Baukasten“** (`packages/minigames/src/hallo-baukasten/`, nicht in der Rotation): Glühwürmchen landen angekündigt am Teich; wer im Lichtkreis steht, fängt sie. Steckbrief, Logik und Ansicht haben zusammen 300 Zeilen (ein Test hält die Grenze), der Bot 71 Zeilen. Es zeigt die Aufteilung `info.ts` / `logic.ts` (rein) / `bot.ts` / `index.ts` (Ansicht) und läuft automatisch durch die Katalog-Prüfungen (CHAOS-34). Es ist ein Lesebeispiel, keine Vorlage zum Kopieren der Spielidee.

**6. Zusammenspiel mit den KI-Spielern (ADR-020).** ADR-020 verlangt für jedes Minispiel der Rotation einen Bot, den der Host für KI-Plätze nutzt; den Vertrag dafür legt CHAOS-180 fest. Die Bausteine hier sind dafür die Grundlage: `BotProfile` mit Reaktionszeit, Zielrauschen, Aufmerksamkeit und Fehlerrate entspricht den Stellgrößen der Stärke aus ADR-020, `BotSenses` lässt einen Bot nur sehen, was ein Mensch sehen kann (angekündigt, mit Reaktionszeit). Die Stärke 0–1 aus ADR-020 auf ein Profil abzubilden (zwischen Neuling und Profi interpolieren) und die Beobachtung statt der ganzen Logik zu übergeben, gehört zu CHAOS-180, nicht hierher.

## Betrachtete Alternativen

| Alternative | Warum nicht |
|---|---|
| Bausteine in `minigame-sdk` | Das SDK ist der Vertrag, den auch Server und Controller lesen. Hilfscode würde ihn aufblähen und bei jeder Änderung den Vertrag berühren. |
| Basisklasse `BaseMinigame` mit Hooks (`onSpawn`, `onScore`, …) | Genau die „Spielvorlage mit Lücken“, die Ruben mit „keinem Muster folgen“ ausgeschlossen hat (README §5.5). Spiele würden sich im Ablauf gleichen. |
| Deklarative Spielbeschreibung (JSON/DSL) | Für 20 sehr verschiedene Familien zu eng; Kniffe ließen sich nur über Ausnahmen ausdrücken. |
| Arena-Vorlagen mit fertigen Requisiten | Würden Optik vereinheitlichen; Requisiten-Sets kommen je Familie aus dem Art-Kit (CHAOS-88). |
| Bestehende Spiele nicht anfassen | Ohne Umstellung wäre nicht belegt, dass die Bausteine tragen. Mit Prüfsummen lässt sich das ohne Risiko nachweisen. |

## Konsequenzen

**Positiv**

- Ein neues Spiel schreibt nur noch seine Regeln, seine Ansicht und seinen Bot. Das Muster kommt mit 300 Zeilen aus. Sockenregen ist nach der Umstellung 190 Zeilen kürzer (Modul, Logik und Höhepunkte 1 488 → 1 298), obwohl es seine Optik behält.
- Jedes Spiel kann über `runBotMatch` in die Fairness-Messung, mit dem Störenfried als Eindringling-Test.
- Gleiche Dinge sehen überall gleich aus (Slot-Abzeichen, Sterne) und räumen sich gleich auf.
- Der Steckbrief macht Vielfalt messbar, bevor ein Spiel gebaut wird.

**Negativ / Risiken**

- Ein zweites Paket, das gepflegt werden will. Änderungen an geteilten Bausteinen wirken auf viele Spiele. Darum sind die Bausteine klein, rein getestet (60 Tests) und ohne Spielablauf.
- Arena-Vorlagen und Orte sind bisher nur Farbwelten mit Grundkörpern. Ob sie am Fernseher unterscheidbar genug wirken, zeigt erst die Pilotwelle (CHAOS-91) und die Zwischenabnahme (CHAOS-92).
- Pudding-Gerangel, Wackelturm, Kuckucks-Klatsche und Krümel-Kehraus nutzen erst einzelne Bausteine. Weiter umgestellt wird nur, wenn ein Spiel ohnehin angefasst wird.

## Nachtrag 1 (2026-11-22, CHAOS-241): Havok-Figur und Havok-Harness

Die Pilotwelle (CHAOS-91) zeigte, dass jedes Physik-Spiel dieselbe Figuren-Physik und denselben headless Fairness-Harness neu schreibt (Eiswürfel-Sumo ≈ 105 + 55 Zeilen). 28 % des Katalogs sind Physik-Skizzen. Darum kommen in den Baukasten:

- **`havokPawn(stage, player, opts)` → `HavokPawn`** (`minigame-kit/babylon/pawn.ts`): aufrechte Kapsel (Trägheit 0, Füße am Knotenursprung), `input` (Stick, Blick, A vormerken), `steer(now, dt)` (Antritt setzt das Tempo in Blickrichtung, Abklingzeit, Lenkpause, sonst Lenk-Impuls aus `steeringDeltaV`), `park`/`recall`/`teleport` mit `settle()` am Anfang jedes `update` (`disablePreStep`), `view(now)` als `PawnBotView` für Bots und `show(...)` für Figur und Animation. Wann gelenkt wird (auf dem Boden, auf dem Eis), entscheidet das Spiel.
- **`bonkPawns(pawns, now)`** löst Rempler auf (Treffer im Vorwärtskegel in Reichweite, Stoß für das Opfer, Rückstoß und Lenkpausen) und meldet sie; Punkte, Gutschrift und Geräusch macht das Spiel (`bonkFx` für die übliche Wirkung).
- **`HavokBlock`**: statischer Körper mit tauschbarer Box (schmelzende Scholle, schrumpfende Insel).
- **Eckige Insel**: `arenaLayout({ form: 'insel', halfX, halfZ })` mit Kante ringsum (`offEdge` über die Ecke), `buildArena` baut Block und Deckel.
- **`havokHarness`** (`packages/minigames/src/checks/havokHarness.ts`), Gegenstück zu `kitHarness`: echtes Modul headless, Instanz über `create`, sichtbare Lage über `view`, Entscheid je Platz und Strategie über `decide`, getaktet wie `pawnBotDriver` (auch der erste Plan sofort), Können `PAWN_BOT_SKILLS`, Führungswechsel über `LeadCounter`.

Umgestellt: Eiswürfel-Sumo (Spielcode 625 → 500 Zeilen; Physik und KI-Partien bit-gleich, der Harness plant jetzt wie der Laufzeit-Bot gleich im ersten Schritt, Zahlen bei 200 Seeds weiter in allen Schwellen) und der Fairness-Harness von Pudding-Gerangel (bit-gleiche Zahlen). Pudding-Gerangel und Krümel-Kehraus behalten ihre eigene Figuren-Physik: Pudding rempelt additiv ohne Vorwärtskegel und mit Führungs-Zuschlag auf einem kippenden Pudding, Krümel misst seine Fairness über die Simulation aus EXP-023. Eine Umstellung würde Verhalten und Baselines ändern, ohne dass die Spiele ohnehin angefasst werden (Regel aus „Negativ / Risiken“).

## Überprüfung

Neu bewerten bei der Zwischenabnahme nach der Pilotwelle (CHAOS-92): Liegen die Pilot-Spiele bei höchstens 500 Zeilen Spielcode? Fühlen sie sich verschieden an? Wenn Spiele den Baukasten umgehen müssen, um ihren Kniff zu bauen, ist ein Baustein zu eng geschnitten.

## Nachtrag 1 (2026-11-22, CHAOS-237): Requisiten laden mit `stage.prop`

Die Requisiten-Sets aus CHAOS-88 kommen jetzt ins Spiel. Vertrag im SDK: `MinigameContext.props` (`PropFactory`, optional wie `look`) liefert synchron ein `PropHandle` (Wurzel, `tint`, `dispose`) oder `null`. Der Browser-Host lädt vor `prepare` die Sets des Spiels (`apps/host/src/minigame/props.ts`, Schlüssel in `MINIGAME_PROP_SETS` ist jetzt die Minispiel-ID statt der Katalog-Nummer, weil die Laufzeit nur die ID kennt).

```ts
const toaster = stage.prop('toaster', {
  role: 'toaster', key: player.slot, akzent: player.color,
  fallback: (root) => { /* Grundkörper in Modell-Maßen unter root */ return { akzent: [body] }; },
});
toaster.root.position.set(x, 0, z);
toaster.root.scaling.setAll(1.75);
toast.tint('zustand', breadColor(browning), { finish: 'matt' });
```

- **Rückfall Pflicht:** Ohne Modell (Unit-Tests mit NullEngine, headless Apple-Host, Laden gescheitert, Requisit nicht im Set) baut `fallback(root)` Grundkörper in den Maßen des Modells. So bleiben Tests, Bot-Fairness und Darstellungs-Vertrag ohne GLB-Dateien lauffähig, und der Apple-Host hat etwas zu zeigen, falls ein USDZ fehlt.
- **Statisch:** Requisiten haben keine beweglichen Teile. Was sich im Spiel bewegt (Mausefallen-Bügel, Sprenger-Arm), bleibt ein eigener Knoten mit Rolle, an dem auch ein eigenes Requisit hängen kann (`mausefalle-buegel`, CHAOS-246), oder das ganze Requisit bewegt sich.
- **Farbe:** `tint('akzent' | 'zustand', hex)` färbt Modell und Grundkörper gleich und hält die Farbe in der Requisit-Kennung fest (`markProp`), die der Apple-Host liest (ADR-019 Nachtrag 8). Gleiche Farbe zweimal kostet nichts (Spiele färben je Bild).
- **Neue Spiele:** Sets in `MINIGAME_PROP_SETS` eintragen, dann `stage.prop`. `check:assets` rechnet das Budget je Spiel, `apps/apple-host/test/stage.test.ts` prüft, dass ein Spiel nur Requisiten seiner Sets nennt.

## Nachtrag 3 (2026-11-22, CHAOS-240): Ablauf-Rahmen `KitMinigame`, Requisiten-Teile, Bot-Anschluss

**Anlass.** Die Pilotwelle (CHAOS-91, EXP-042, `docs/minigames/pilotwelle.md`) verfehlte das Zeilenziel: Mittel 607 statt höchstens 500 Zeilen Spielcode. Der größte Posten war Code, den alle acht Spiele gleich geschrieben hatten. Dazu gehörten der Ablauf des SDK (prepare/start/createBot/handleInput/update/getHud/finish/dispose mit Feiern, Höhepunkten und Ergebnis, ≈ 50–90 Zeilen), Requisiten aus Grundkörpern (Prettier bricht je Mesh auf ≈ 5 Zeilen) und die Bot-Verkabelung (Adapter für die Bot-Partie und Laufzeit-Bot, ≈ 15 Zeilen).

**Entscheidung.** Drei neue Bausteine, alle freiwillig:

| Baustein | Ort | Was er übernimmt |
| --- | --- | --- |
| `KitMinigame<L, E>` | `babylon/minigame.ts` | Logik und Bühne anlegen, Start-Ton, Bot an die laufende Logik hängen, Eingaben nur im Lauf weitergeben, feste Schritte mit Ereignissen, HUD aus `scores` plus optional `status`/`banner`, Ende mit `celebrateFigures`, Höhepunkten und Ergebnis, Aufräumen der Figuren und der Bühne |
| `buildProp` / `fallbackParts` / `PropPart` | `babylon/props.ts` | Requisit als Teile-Tabelle (`fallbackParts` baut damit den Grundkörper-Rückfall eines Katalog-Requisits aus `stage.prop`, Teile in `SLOT_COLOR` oder mit `tint` vertreten die Laufzeit-Materialien): eine Zeile je Kasten, Zylinder oder Kugel mit Maßen, Farbe (`SLOT_COLOR`), Lage, Material und Skalierung. Der Rollen-Knoten trägt `markVisual`, dazu Lage, Eltern, Gesamtskalierung und `hidden`. |
| `kitBotAdapter` / `kitRuntimeBot` | `bots.ts` | `BotMatchAdapter` aus Logik- und Bot-Klasse; das Spiel gibt nur `apply` und `scores` an. Laufzeit-Bot mit `profileForStrength` über `kitBotDriver`. |

**Verhältnis zu Punkt 2 und zur verworfenen `BaseMinigame`.** Abgelehnt war eine Basisklasse mit Spiel-Hooks (`onSpawn`, `onScore` …), weil sie den Ablauf eines Spiels vorgibt. `KitMinigame` hat keine solchen Hooks. Die abstrakten Methoden sind der Lebenslauf des SDK-Vertrags selbst (`build` = Aufbau in `prepare`, `input` = `handleInput`, `onEvent` = was die eigene Logik meldet, `sync` = Ansicht je Schritt, `scores` = Wertung). Was ein Spiel ausmacht, bleibt im Spiel: Regeln und Kniff in `logic.ts`, Kernverb in `input`, Requisiten, Kamera und Ansicht in `build`/`sync`, der Bot in `bot.ts`. Der Rahmen gilt nur für „Logik-Spiele“ mit einer reinen Logik, die Uhr, `finished`, `step` und `highlights` hat. Spiele mit Abschnitten, Havok oder eigenem Ende implementieren `Minigame` weiter selbst. Damit gilt Punkt 2 „kein Spielablauf im Baukasten“ weiter für den Spielablauf, aber nicht mehr für den SDK-Ablauf.

**Nachweis ohne Verhaltensänderung.** Toaster-Timing, Schnapp den Käse und Bienenstock-Honig sind umgestellt, auf dem Stand nach CHAOS-237. Ein einmaliger Vergleichslauf (2026-11-22, nicht eingecheckt) prüfte je Spiel 2, 3 und 4 Spieler, Seeds 1 und 7 und Bots auf allen Plätzen mit Stärken 0,1/0,5/0,9/0,7, dazu Eingaben vor dem Start und nach dem Ende. Er lief zweimal: einmal ohne Requisiten-Modelle (Grundkörper-Rückfall) und einmal mit einem nachgebildeten Requisiten-Lieferanten (`ctx.props`), der jede Färbung mitschrieb. Verglichen wurden der Szenengraph alle 240 Schritte (Rolle, Sichtbarkeit, Ecken, Lage, Größe, Farbe, Alpha je Mesh), das HUD alle 30 Schritte, das Effekt-Protokoll, die Animationen, die Färbungen der Requisiten, das Ergebnis und der Szenen-Rest. Vorher und nachher war beides byte-gleich. Nur die Namen der Meshes haben sich geändert (`<präfix>-<rolle>-<schlüssel>-<n>`). Die Bild-Baselines (`m3-minispiele-bild.spec.ts`), alle Tests und die Apple-Host-Bot-Partien bleiben grün.

| Spiel | vorher | nachher | Szene vorher → nachher |
| --- | --- | --- | --- |
| Toaster-Timing | 535 | 443 | 257 → 186 |
| Schnapp den Käse | 527 | 447 | 238 → 179 |
| Bienenstock-Honig | 693 | 559 | 384 → 271 |

„Vorher“ ist der Stand nach CHAOS-237 (Katalog-Requisiten über `stage.prop` mit Grundkörper-Rückfall), der die Szenen um 15–75 Zeilen verlängert hat. Bienenstock-Honig bleibt damit über 500: Es hat sieben Teile-Gruppen, Bienen auf Kreisbahnen und einen Stock, der bebt. Weiter kürzen lässt es sich nur mit eigenen Bausteinen (CHAOS-245), nicht durch Zusammenschieben von Zeilen.

Gezählt wird Spielcode wie im Pilotbericht: `info.ts`, `logic.ts`, `bot.ts` und `index.ts`, mit `wc -l` nach Prettier. Die Logik bleibt unverändert, Bots werden je ≈ 20 Zeilen kürzer.

**Offen:** Die übrigen Bausteine aus der Pilotwelle und die Umstellung der restlichen vier Spiele kommen mit CHAOS-245 (Nachtrag 4).

## Nachtrag 4 (2026-12-23, CHAOS-245): Übrige Bausteine der Pilotwelle

**Anlass.** Nach Nachtrag 3 lagen Nussregen-Netz, Rasensprenger-Rodeo, Matschmaler und Drei Türen noch bei 644–819 Zeilen Spielcode, Bienenstock-Honig bei 553. Vor den Familien-Wellen sollten die Bausteine heraus, die dort wieder gebraucht werden.

| Baustein | Ort | Was er übernimmt |
| --- | --- | --- |
| `Raster`, `countOwned` | `raster.ts` | Felder 1 × 1 um die Mitte: Mitte, Feld unter einem Punkt, Felder im Umkreis oder nach Bedingung |
| `Beam`, `beamContains`, `timeToSweep` | `hazards.ts` | Drehende Gefahr: Treffer mit Körperbreite, Sekunden bis zum Überstreichen (für Bots) |
| `slideWalker` (`slip`, `obstacles`), `pushOutOf`, `polar` | `movement.ts`, `geometry.ts` | Laufen mit Trägheit und runden Hindernissen |
| `LaneWalker`, `setLaneStick`, `stepLane` | `movement.ts` | Laufen auf einer Linie (Seitenansicht) |
| `HeartState`, `loseHeart`, `heartsText` | `status.ts` | Herzen mit Schonzeit |
| `EventTally.peak` | `highlights.ts` | Höhepunkt „Höchstwert“ statt Summe |
| `SecretPicks` | `secret.ts` | Geheime Wahl: zeigen, einmal festlegen, aufdecken; die Wahl ist von außen nicht lesbar |
| `BotAction.hold`, `KitBot`, `KitIntruder`, `kitIntruder`, `dauerDruecker` | `bots.ts` | Halten im Bot-Treiber, Grundausstattung eines Bots, Eindringlinge (bisher in `checks/kitHarness.ts`) |
| `MatchRules` | `rules.ts` | Uhr, Punkte, Zählung, Ende nach Zeit und Höhepunkte einer Logik |
| `zoom`, `targetY` | `babylon/camera.ts` | Abstand und Blickhöhe der Kamera-Vorlage anpassen |
| `placeProp`, `PROP_PARTS`; Formen `ring`, `disc`, Optionen `rot`, `detail`, `STATE_COLOR`, `turn` | `babylon/props.ts`, `propParts.ts`, `parts.ts` | Katalog-Requisit mit Lage, Größe und Farben in einem Zug aufstellen; der Grundkörper-Rückfall steht einmal je Requisit im Baukasten statt in jedem Spiel |

`scores` hat in `KitMinigame` und `kitBotAdapter` jetzt einen Standard aus `logic.board`; Bienenstock-Honig (Konto) ersetzt ihn.

**Keine Spielvorlage.** `MatchRules` und `KitBot` legen nur an, was jedes Spiel wortgleich angelegt hatte. Beide haben keinen Spiel-Hook (`onSpawn`, `onScore` …): `step`, Eingaben, Wertung, Höhepunkt-Sätze und `act` schreibt das Spiel. `PROP_PARTS` gehört zum Requisiten-Katalog, nicht zu einem Spiel: Die Tabelle ersetzt ein fehlendes Modell, und mehrere Spiele stellen dasselbe Requisit auf. Eigene Grundkörper eines Spiels (Eichhörnchen, Strahl, Münzraster) bleiben im Spiel und zählen dort.

**Nachweis ohne Verhaltensänderung.** Vergleichslauf wie in Nachtrag 3 (2026-12-23, nicht eingecheckt): 2, 3 und 4 Spieler, Seeds, Bots auf allen Plätzen, mit und ohne Requisiten-Modelle, dazu die Punkte aus Fairness-Partien. Verglichen wurden Szenengraph samt Weltlage von Eckpunkten je Mesh, HUD, Effekte und Ergebnis. Matschmaler, Drei Türen, Toaster-Timing, Schnapp den Käse und Bienenstock-Honig sind gleich. Zwei Unterschiede:

- **Nussregen-Netz:** Kamera-Abstand 14,5018 statt 14,5, weil `zoom` ein Faktor auf die Vorlage ist (≈ 2 mm, nicht sichtbar).
- **Rasensprenger-Rodeo:** Die Umstellung selbst ist gleich. Der Vergleich deckte aber einen Fehler im alten Bot auf: Nach mehr als zwei Umdrehungen rechnete er mit negativer Restzeit und hielt einen fernen Strahl für schon da. Das ist getrennt behoben. Fairness mit 200 Seeds: Neuling 7 % (vorher 8 %), Profi 56 % (52 %), stärkster Eindringling 0,99 (1,06), alle Schwellen erfüllt.

| Spiel | vorher | nachher |
| --- | --- | --- |
| Nussregen-Netz | 724 | 525 |
| Rasensprenger-Rodeo | 716 | 500 |
| Matschmaler | 644 | 481 |
| Drei Türen | 819 | 624 |
| Bienenstock-Honig | 553 | 515 |
| Schnapp den Käse | 458 | 418 |
| Toaster-Timing | 443 | 414 |

**Zeilenziel nur zum Teil erreicht.** Das Ziel ≤ 500 verfehlen Nussregen-Netz, Bienenstock-Honig und vor allem Drei Türen. Bei Nussregen-Netz und Bienenstock-Honig ist der Rest eigene Kulisse und Kniff (Baum und Eichhörnchen, Weit-Schwung; Bienen auf Kreisbahnen). Drei Türen hat einen Bot, der Gewohnheiten aus den Aufdeckungen schätzt (167 Zeilen), und eine Türansicht mit eigenem Blatt. Das in den Baukasten zu schieben hieße, Spielcode mit genau einem Nutzer an eine Stelle zu legen, die nicht mitgezählt wird. Für die Wellen heißt das: 500 bleibt das Ziel, eine Überschreitung braucht einen Grund im Spiel und nicht im Unterbau.

## Nachtrag 5 (2026-12-23, CHAOS-94): Kleine Ergänzungen aus Welle 1

**Anlass.** Die neun Spiele der Welle 1 „Fangen & Sammeln“ laufen auf dem Baukasten nach Nachtrag 4. Zwei Bot-Helfer brauchten fast alle Bots, und sieben Katalog-Requisiten hatten noch keinen Grundkörper-Rückfall.

| Baustein | Ort | Was er übernimmt |
| --- | --- | --- |
| `stickTo` | `bots.ts` | Stick von A nach B mit Lenkungsrauschen, bleibt nah am Ziel stehen |
| `KitBot.looks()` | `bots.ts` | Taktet, wann ein Bot neu hinschaut (halbe Reaktionszeit); was er dabei entscheidet, schreibt das Spiel |
| `sammelkorb`, `fliegenpilz`, `steg`, `baumstumpf`, `ast`, `quietscheente`, `seifenstueck` | `babylon/propParts.ts` | Grundkörper-Rückfall für weitere Katalog-Requisiten |

**Magnet-Mäuse und Kirschbaum-Rütteln ohne Havok.** Beide Spiele haben die Kategorie Physik, rechnen Anziehung, Stoß und Kullern aber selbst (`physics: false`). Die Kräfte sind einfach (Punkt auf Ebene), der Ablauf bleibt bitgleich je Seed, und die Fairness-Prüfung dauert Sekunden statt Minuten.

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Glühwürmchen-Glas | 493 |
| Pilzpflücker | 532 |
| Krümelkarussell | 482 |
| Magnet-Mäuse | 548 |
| Beeren-Rally | 532 |
| Seifenblasen-Platzer | 499 |
| Goldfisch-Teich | 513 |
| Sternschnuppen | 519 |
| Kirschbaum-Rütteln | 519 |

Ø 515, Ziel ≤ 500. Die Überschreitungen liegen bei höchstens 10 % und stecken im Spiel selbst: Magnet-Mäuse (Maus mit Magnet, Schrauben auf zwei Kreisbahnen, Magnetkraft), Pilzpflücker (drei Wuchsstufen, Lunte, Wolke), Beeren-Rally (Busch, Korb, Matsch), Kirschbaum-Rütteln (Hang, Wurzeln, kippende Schüssel), Sternschnuppen (Hüpfbahnen) und Goldfisch-Teich (Schwarmverhalten). Kein Teil davon kommt in zwei Spielen vor, darum wandert nichts davon in den Baukasten.

## Nachtrag 6 (2026-12-24, CHAOS-95): Bausteine aus Welle 2

**Anlass.** In der Familie „Ausweichen & Überleben“ springen mehrere Figuren, fast jeder Bot sucht einen sicheren Fleck, und viele Szenen zeigen eine wechselnde Zahl gleicher Dinge.

| Baustein | Ort | Was er übernimmt |
| --- | --- | --- |
| `HopState`, `NO_HOP`, `tryHop`, `isHopping`, `hopHeight` | `movement.ts` | Sprung auf der Spielzeit-Achse: Absprung mit Pause nach der Landung, Höhe als Parabel |
| `spotsAround` | `bots.ts` | Mögliche Ausweichziele ringsum (eigener Platz zuerst); wie sicher ein Ziel ist, bewertet das Spiel |
| `propPool` | `babylon/props.ts` | Vorrat gleicher, aus Teilen gebauter Dinge (Kugeln, Zapfen, Torten), schon beim Aufbau angelegt |

**Alle neun ohne Havok.** Rutschen, Kippen und Sog sind einfache Kräfte in der Ebene; Begründung wie in Nachtrag 5.

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Kegelkugel-Allee | 487 |
| Pendel-Parade | 472 |
| Igel-Kreuzung | 531 |
| Pfannkuchen-Wende | 529 |
| Der Boden ist Brei | 608 |
| Gewitterwolke | 583 |
| Saugroboter-Sog | 603 |
| Eiszapfen-Tauwetter | 593 |
| Tortenschleuder | 625 |

Ø 559, Ziel ≤ 500. Überschreitungen stecken im Spiel selbst: Tortenschleuder (Roboter, Deckel mit Dellen, Flugbahnen mit Abprallern), Der Boden ist Brei (Flut, sinkende Kissen), Saugroboter-Sog (Sog und Auspusten), Eiszapfen-Tauwetter (Raster mit Hindernissen) und Gewitterwolke (Wolke und Blitzkette).

## Nachtrag 7 (2026-12-24, CHAOS-96): Bausteine aus Welle 3

**Anlass.** In der Familie „Rempeln & Runterschubsen“ schieben sich Figuren weg, fallen über einen Rand und kommen zurück, und fast immer muss feststehen, wer dafür Punkte bekommt.

| Baustein (`shove.ts`) | Was er übernimmt |
| --- | --- |
| `Shover`, `createShover`, `stepShover` | Figur mit Eigenlauf und abklingendem Schwung aus Stößen |
| `shove`, `blame` | Stoß geben und merken, wer es zuletzt war |
| `fallOut`, `returners`, `comeBack`, `isOut`, `isSafe`, `fallHeight` | Sturz mit Zurechnung, Auszeit, Rückkehr mit Schonfrist, Fallhöhe fürs Bild |
| `Puck`, `bouncePucks` | Zusammenstoß runder Körper mit Masse und Abprall; meldet, wer mehr Schwung hatte |

`isOut` gilt, bis das Spiel `comeBack` aufruft, nicht nur bis zum Ende der Auszeit. Sonst fällt eine Figur, die noch jenseits des Rands liegt, im selben Schritt noch einmal und kommt nie zurück (im Bot-Lauf gefunden, durch `shove.test.ts` abgesichert).

**Alle neun ohne Havok.** Stöße sind Kreise in der Ebene, Wippe und Floß ein Winkel aus der Summe der Gewichte. So bleibt der Ablauf je Seed gleich, und die drei Spiele mit der längsten Rechenzeit im Prüfbericht (Krümel-Kehraus, Pudding-Gerangel, Eiswürfel-Sumo) sind genau die mit Havok.

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Wackelfloß | 618 |
| Kissenburg | 567 |
| Hüpfburg-Hoppla | 555 |
| Pinguin-Kegeln | 532 |
| Spieluhr-Tanzfläche | 529 |
| Melonen-Rodeo | 559 |
| Wippen-Streit | 462 |
| Teppich-Zieher | 535 |
| Badewannen-Wellen | 680 |

Ø 560, Ziel ≤ 500. Überschreitungen stecken im Spiel selbst: Badewannen-Wellen (Wellen, Enten, Strudel), Wackelfloß (Neigung, Stämme, Fische), Kissenburg (Flugbahnen, Federwolken, Runden) und Melonen-Rodeo (zwei Fortbewegungsarten).

## Nachtrag 8 (2026-12-24, CHAOS-97): Bausteine aus Welle 4

**Anlass.** In der Familie „Timing & Rhythmus“ entscheidet eine Zehntelsekunde. Zwischen Bild am Fernseher und Druck in der Spiellogik liegen Anzeige, Funk und Browser, und diese Zeit ist je Gerät verschieden. Der Host kennt sie nicht (ADR-010: kein Uhrabgleich).

| Baustein (`tempo.ts`) | Was er übernimmt |
| --- | --- |
| `LagTrim`, `LAG_RULES` | Ausgleich der Verspätung je Platz: Median der letzten Drücke, Start bei 50 ms, höchstens 160 ms |
| `HIT_WINDOWS`, `gradeOf`, `missedAfter` | Trefferfenster (genau ±100 ms, gut ±220 ms) und wann ein Ziel auch auf der langsamsten Leitung verpasst ist |
| `BeatClock` | Takt-Uhr mit wechselndem Tempo |
| `TimedBot`, `pressTime` | Bot, der auf einen Zeitpunkt zielt und je nach Stärke danebenliegt |

**Warum aus den Drücken lernen statt messen?** Die RTT aus ADR-010 enthält den Fernseher nicht, und der verzögert oft mehr als das WLAN. Wer immer gleich viel zu spät kommt, hat eine langsame Leitung; wer mal zu früh und mal zu spät kommt, hat kein Taktgefühl. Der Median trennt beides. Gelernt wird auch aus knappen Fehlversuchen, sonst findet der Ausgleich eine langsame Leitung nie ganz. Zwölf-Uhr-Stopp und Eichhörnchen-Schanze haben nur wenige Drücke je Partie und lernen deshalb schneller (`new LagTrim(1)`).

**Grenzen.** Die 50 ms zum Start sind eine Annahme, keine Messung. Der Ausgleich beginnt in jedem Minispiel neu. Wer absichtlich immer gleich spät drückt, bekommt das bis 160 ms ausgeglichen; daraus entsteht kein Vorteil, weil alle auf denselben Zeitpunkt zielen. Kanu-Paddel braucht keinen Ausgleich, dort zählt nur der Abstand der eigenen Schläge.

**Absicherung.** `packages/minigames/src/checks/latency.test.ts` verzögert in jedem der neun Spiele einen von drei gleich starken Bots um 100 ms. Er muss mindestens das 0,4-Fache seines fairen Anteils gewinnen (Werte in EXP-054).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Specht-Trommel | 489 |
| Frosch-Chor | 498 |
| Schlangen-Seilspringen | 416 |
| Wäscheleine im Wind | 448 |
| Raupen-Metronom | 459 |
| Zwölf-Uhr-Stopp | 438 |
| Glockenspiel-Kette | 458 |
| Kanu-Paddel | 503 |
| Eichhörnchen-Schanze | 504 |

Ø 468, Ziel ≤ 500. Kanu-Paddel (Strömung, Strudel, Heckwelle) und Eichhörnchen-Schanze (Anlauf, Flug, Wertung) liegen drei und vier Zeilen darüber.

## Nachtrag 9 (2026-12-24, CHAOS-98): Bausteine aus Welle 5

**Anlass.** Die Familie „Reflex & Reaktion“ verführt zum Fingerrennen, und das gewinnt die schnellere Leitung (EXP-005, EXP-016). Mehrere Skizzen brauchen außerdem Zeichen mit Finten und viele kleine, wiederverwendete Teile.

| Baustein | Was er übernimmt |
| --- | --- |
| `SignalPlan` (`signal.ts`) | Runden aus Finten und einem echten Zeichen am Schluss, nie zweimal dieselbe Finte hintereinander, wenn es eine andere gibt |
| `Deck` (`signal.ts`) | Gemischter Stapel, der sich neu mischt; ausgewogener als einzelnes Würfeln |
| `SIGNAL_GRACE_S` (`signal.ts`) | Nachfrist von 150 ms, wenn ein Zeichen gerade verschwunden ist |
| `NodePool.retain` (`babylon/pool.ts`) | Legt alle Knoten zurück, deren Schlüssel nicht mehr lebt |

**Nachfrist statt Ausgleich.** `LagTrim` (Nachtrag 8) hilft bei einem genauen Zeitpunkt. In dieser Welle gibt es ihn nur in Tierfoto. In den übrigen acht Spielen stehen die Zeichen lange genug, und kurze Nachfristen fangen den Rest ab.

**Pools groß genug anlegen.** Ein zu kleiner `NodePool` legt mitten im Spiel neue Meshes an. Das fällt im Browser kaum auf, muss auf dem Apple-Host aber nachgeladen werden; `apps/apple-host/test/stage.test.ts` schlägt dann an (im Popcorn-Topf passiert).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Maulwurf-Beet | 505 |
| Wasserpistolen-Duell | 474 |
| Ampel-Raser | 457 |
| Farbklatsch | 439 |
| Fliegenklatsche | 554 |
| Popcorn-Topf | 490 |
| Eulen-Starren | 468 |
| Tierfoto | 502 |
| Heiße Kartoffel | 518 |

Ø 490, Ziel ≤ 500. Darüber liegen Fliegenklatsche (Anschleichen, Wespen, Kuchenstücke), Heiße Kartoffel, Maulwurf-Beet und knapp Tierfoto; die Mehrzeilen stecken im Spiel selbst.

## Nachtrag 10 (2026-12-24, CHAOS-99): Baustein aus Welle 6

**Anlass.** Drei Spiele der Familie „Pumpen, Kurbeln, Dosieren“ brauchen Kreise mit dem Stick, auch in den kleinen Zonen am geteilten iPad.

| Baustein | Was er übernimmt |
| --- | --- |
| `StickCrank` (`crank.ts`) | Macht aus Stick-Stellungen Umdrehungen mit Vorzeichen und eine geglättete Drehzahl |
| `BotThumb` (`crank.ts`) | Daumen eines Bots, der den Stick mit gewünschter Drehzahl im Kreis führt, je nach Können unruhig |

**Bewegungsrichtung statt Winkel.** Der Stick-Ring springt dorthin, wo der Daumen aufsetzt. Wer am Rand seines Kreises ansetzt, kreist um einen Punkt neben der Mitte; der Winkel zur Mitte wäre dann falsch. `StickCrank` zählt darum, wie sich die Bewegungsrichtung dreht: Jeder geschlossene Kreis ergibt eine Umdrehung, egal wo er liegt und wie klein er ist. Hin und her rütteln zählt nicht.

**Halten und Dosieren bekommen keinen Baustein.** Pumpen, Glut, Brenner, Mahlen und Füllen teilen nur „A ist unten seit“. Was daraus wird, ist in jedem Spiel die Idee selbst (README §5.5).

**Kernverben.** Der Steckbrief kennt jetzt `kurbeln` und `dosieren`.

**Swift-Harness.** 68 Spiele brauchen fünf Teile (höchstens 15 je Teil); der nächste Schritt kommt ab 76 Spielen.

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Luftmatratze | 426 |
| Kurbelradio | 454 |
| Mühlrad-Mehl | 480 |
| Marshmallow-Feuer | 428 |
| Rübenziehen | 462 |
| Schaumschläger | 420 |
| Zähneputz-Wette | 493 |
| Heißluft-Korridor | 454 |
| Wasserbomben-Füllen | 515 |
| Kreisel-Kampf | 535 |

Ø 467, Ziel ≤ 500. Darüber liegen Kreisel-Kampf (Aufziehen und Kampf sind zwei Phasen) und Wasserbomben-Füllen (Flugbahn, Entenbecken).

## Nachtrag 11 (2026-12-24, CHAOS-100): Bausteine aus Welle 7

**Anlass.** Vier Zielkreuze zugleich müssen am Fernseher lesbar bleiben, und mehrere Spiele der Familie „Zielen & Werfen“ brauchen Flugbahnen und Wind.

| Baustein | Was er übernimmt |
| --- | --- |
| `createAim`, `setAimStick`, `stepAim` (`aim.ts`) | Zielpunkt, den der Stick in einem Rechteck schiebt |
| `Flights`, `flightShare`, `throwArc` (`aim.ts`) | Würfe mit fester Flugzeit, Anteil des Wegs und Wurfbogen für die Ansicht |
| `steerAim` (`aim.ts`) | Bot-Daumen, der den Punkt zum Ziel führt und davor bremst |
| `buildCrosshair`, `buildSlotPlate` (`babylon/crosshair.ts`) | Zielkreuz mit Ring, Punkt und Symbolschild des Platzes; Schild auch einzeln für Blumen, Hunde und Pfeile |
| `WindView` (`babylon/wind.ts`) | Windsäcke und Windstriche, deren Richtung und Länge den Wind zeigen |

**Lesbarkeit.** Jedes Schild sitzt an einer eigenen Ecke seines Kreuzes (Platz 1 links oben, 2 rechts oben, 3 rechts unten, 4 links unten). Stehen alle vier Kreuze auf einem Fleck, liegen die Ringe übereinander, die vier Schilder bleiben frei. Ein Test in `babylon.test.ts` rechnet die Abstände nach, gesehen haben wir es am Bild in 1920×1080. Ein dunkler Rand trennt Ring und Schild von jedem Hintergrund. Am PC-Host werfen die Rollen `zielkreuz` und `slotschild` keinen Schatten (`stageLook.ts`), sonst sähe er wie ein zweites Ziel aus.

**Was kein Baustein wurde.** Wurfkraft, Lenken im Flug und Pendelpfeil sind in jedem Spiel die Idee selbst (README §5.5).

**Swift-Harness.** 78 Spiele brauchen sechs Teile (höchstens 15 je Teil); der nächste Schritt kommt ab 91 Spielen. Der Job „Native Apps“ lief mit fünf Teilen schon 44 von 45 erlaubten Minuten. Der Harness läuft darum jetzt als eigener Job „Apple-Host – Bot-Partien“ daneben; „Alle Checks grün“ wartet auf beide.

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Dosen-Roboter | 524 |
| Schneeball-Fort | 567 |
| Gießkannen-Garten | 560 |
| Frisbee-Hund | 627 |
| Kaktus-Darts | 572 |
| Tomaten-Torwand | 573 |
| Angel-Auswurf | 640 |
| Papierflieger-Post | 536 |
| Kirschkern-Spucken | 567 |
| Würstchenkanone | 545 |

Ø 571, Ziel ≤ 500. Alle zehn liegen darüber: Jedes Spiel hat neben dem Zielen eine zweite Regel mit eigener Flugbahn, eigenen Requisiten und einem Bot, der vorhalten muss. Das ist der Preis dafür, dass die Spiele nicht demselben Muster folgen; bei der nächsten Familie gilt das Ziel wieder.

## Nachtrag 12 (2026-12-24, CHAOS-101): Bausteine aus Welle 8

**Anlass.** Die Familie „Balance & Stapeln“ braucht zwei Dinge mehrfach: etwas, das von allein kippt, und einen Stapel, von dem man weiß, was hält.

| Baustein | Was er übernimmt |
| --- | --- |
| `upright`, `stepLean` (`balance.ts`) | Schieflage, die sich selbst verstärkt, mit Schub, Dämpfung und Meldung beim Umkippen (Seiltanz, Stelzenlauf) |
| `leanAhead` (`balance.ts`) | Schieflage in kurzer Zeit, damit Bots vorausschauen |
| `landingY`, `stackTop`, `restingOn` (`stack.ts`) | Worauf ein fallender Block landet, wie hoch der Stapel ist, was auf einem Block liegt |
| `balanceStack` (`stack.ts`) | Schwerpunkt über jeder Auflage, auch mit seitlichem Wind; nennt den obersten Block, der kippt, und die Seite (Steinmännchen, Spielzeugkran) |
| `TumbleView` (`babylon/tumble.ts`) | Abgekippte Teile purzeln im Bild noch zur Seite, während die Logik schon weiterspielt |

**Keine Physik-Engine.** Alle zehn Spiele rechnen eigene feste Schritte statt Havok. So ist jede Partie mit gleichem Seed gleich, Bots können vorausrechnen, und der Turm kippt aus einem Grund, den man sieht.

**Was kein Baustein wurde.** Rutschende Gläser, rollende Kugeln, Katze und Waage haben je eine eigene kurze Rechnung. Das ist jeweils die Idee des Spiels (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Tablett-Kellner | 644 |
| Steinmännchen | 605 |
| Seiltanz | 471 |
| Kartenhaus | 499 |
| Vier-Arm-Waage | 632 |
| Neige-Labyrinth | 603 |
| Jonglier-Robo | 536 |
| Stelzenlauf | 474 |
| Spielzeugkran | 601 |
| Katzenbrett | 459 |

Ø 552, Ziel ≤ 500. Darüber liegen Tablett-Kellner, Steinmännchen, Vier-Arm-Waage, Neige-Labyrinth, Jonglier-Robo, Spielzeugkran: Sie haben neben dem Balancieren eine zweite Regel (Tische, Wind, Gegengewichte, Löcher, Ente, Laster) mit eigenen Requisiten und einem Bot, der sie versteht.

## Nachtrag 13 (2026-12-24, CHAOS-102): Bausteine aus Welle 9

**Anlass.** Die Familie „Rennen & Parcours“ braucht eine Strecke mit Fortschritt, eine Zielreihenfolge und ein Bild, in dem vier Leute auf einer langen Strecke erkennbar bleiben.

| Baustein | Was er übernimmt |
| --- | --- |
| `RaceRules` (`course.ts`) | Fortschritt werten und Zieleinlauf: Nur der Erste bekommt die volle Strecke, alle anderen zählen mit dem Stand beim Zieleinlauf |
| `gapToLead` (`course.ts`) | Rückstand auf den Ersten, Grundlage für die kleine Aufholhilfe je Spiel |
| `pullAlong` (`course.ts`) | Zieht mit, wer aus dem Bild fallen würde; geschenkte Meter zählen nicht |
| `squeeze` (`course.ts`), `LaneView` (`babylon/course.ts`) | Eigene Bahnen: Jede rollt für sich, Abstände sind im Bild gestaucht |
| `GroupView` (`babylon/course.ts`) | Gemeinsame Strecke: eine Bildmitte für alle, dazu gehört `pullAlong` |
| `goalArch`, `goalLine`, `showAt` (`babylon/course.ts`) | Zielbogen, Ziellinie, Streckenteile nur im sichtbaren Bereich |

**Kamera für vier auf einer Strecke.** Drei Lösungen, je nach Spiel:

| Lösung | Wann | Spiele |
| --- | --- | --- |
| Eigene Bahnen mit gestauchten Abständen (`LaneView`) | Man stört sich nicht auf der Strecke | Schneckenrennen, Wasserrutsche, Aufzieh-Wettlauf, Fassläufer |
| Mitfahrende Sicht mit Mitziehen (`GroupView`) | Alle teilen sich Weg und Hindernisse | Kletterbaum, Klopapier-Abhang |
| Pendeln oder Rundkurs in einem stehenden Bild | Die Strecke lässt sich falten | Bach-Hüpfen, Rolltreppen-Chaos, Ameisenstraße, Gartenparcours, Krebsgang |

Ein geteiltes Bild mit vier Kameras ist verworfen: Es viertelt die Fläche am Fernseher und vervielfacht die Zeichenaufrufe. Die Babylon-Kamera bleibt überall stehen, bewegt wird die Strecke. So gilt dieselbe Lösung ohne Änderung im Apple-Host.

**Was kein Baustein wurde.** Wie man vorankommt und was einen aufhält, rechnet jedes Spiel selbst (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Schneckenrennen | 484 |
| Bach-Hüpfen | 568 |
| Rolltreppen-Chaos | 481 |
| Kletterbaum | 582 |
| Ameisenstraße | 528 |
| Klopapier-Abhang | 528 |
| Wasserrutsche | 502 |
| Gartenparcours | 554 |
| Krebsgang | 509 |
| Aufzieh-Wettlauf | 554 |
| Fassläufer | 480 |

Ø 525, Ziel ≤ 500. Deutlich darüber liegen Bach-Hüpfen, Kletterbaum, Ameisenstraße, Klopapier-Abhang, Gartenparcours, Aufzieh-Wettlauf: Sie haben neben dem Rennen eine zweite Regel (Schildkröten, Nüsse, Bau, Papier, Rechen, Hügel) mit eigenen Requisiten und einem Bot, der sie versteht.

## Nachtrag 14 (2026-12-24, CHAOS-103): Bausteine aus Welle 10

**Anlass.** Die Familie „Gedächtnis & Muster“ braucht Runden aus Zeigen, Fragen und Auflösen und Bots, die glaubhaft vergessen.

| Baustein (`recall.ts`) | Was er übernimmt |
| --- | --- |
| `RecallRounds` | Ablauf je Runde: zeigen, fragen, auflösen. `hurry` kürzt ab, sobald alle geantwortet haben |
| `drawSequence` | Folge aus Zeichen, dasselbe höchstens so oft hintereinander wie erlaubt |
| `drawSome` | Mehrere verschiedene Dinge in zufälliger Reihenfolge |
| `recallChance` | Wie sicher ein Bot eines von mehreren gemerkten Dingen noch weiß |

Dazu in `babylon/props.ts`: `mergedPool`, ein Vorrat wie `propPool`, aber mit einem einzigen Mesh je Stück. Gedacht für einfarbige Dinge, die oft im Bild sind (Spuren im Schnee: 302 statt 502 Zeichenaufrufe).

**Antworten im gemeinsamen Fenster.** Alle antworten gleichzeitig, aufgelöst wird erst danach. „Wer zuerst drückt“ ist verworfen: Es bevorzugt die schnellere Leitung, und wer als Zweiter drückt, hat umsonst nachgedacht. „Der Reihe nach“ ist verworfen, weil dann drei Leute warten.

**Was geheim ist, steht nicht in der Szene.** Zugedeckte Dinge sind keine unsichtbaren Netze, sondern gar nicht aktiv. Antworten zeigt der Bildschirm nur als Zahl oder Haken. Wer fehlt? nutzt dafür zusätzlich die private Auswahl am eigenen Controller (`getSecret`, ADR-012 Nachtrag 12).

**Eigenes Tempo ohne `RecallRounds`.** Einkaufsliste, Seerosen-Paare, Spuren im Schnee, Farbraupe und Rezept-Reihenfolge fragen laufend ab; dort steuert das Spiel selbst, wann gezeigt wird.

**Was kein Baustein wurde.** Was gezeigt wird, wie man antwortet und was eine Antwort zählt, schreibt jedes Spiel selbst (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Hütchen-Huhn | 580 |
| Spuren im Schnee | 554 |
| Einkaufsliste | 595 |
| Vogel-Melodie | 579 |
| Wer fehlt? | 641 |
| Seerosen-Paare | 662 |
| Schattenraten | 596 |
| Rezept-Reihenfolge | 603 |
| Farbraupe | 654 |
| Leuchtturm-Blinken | 589 |
| Murmelbahn-Merken | 565 |

Alle liegen über dem Ziel von 500 Zeilen. Der Überhang sind die gezeigten Dinge: Acht Tiere, acht Waren oder acht Umrisse brauchen je eine eigene Form, sonst gäbe es nichts zu merken.

## Nachtrag 15 (2026-12-24, CHAOS-104): Bausteine aus Welle 11

**Anlass.** In der Familie „Zocken & Push-your-luck“ sammelt man erst ungesichert und zählt später.

**`RiskBank` mit Punktetafel.** Das Konto aus `bank.ts` nimmt jetzt wahlweise das `Scoreboard` des Spiels an. Gesichertes steht dann sofort auf der Tafel, und kein Spiel führt zwei Stände nebeneinander. Spiele, bei denen eine Fuhre mehr zählt als ihre Stücke (Henne im Schlaf), rechnen die Punkte selbst aus und lassen die Tafel weg.

**Ungesichertes steht in der Punkteliste** mit Pluszeichen, etwa „+6 im Rucksack“. Ohne das Zeichen las sich „51 6 im Rucksack“ wie eine einzige Zahl.

**Zu früh gedrückt gilt trotzdem.** Schatzgrube und Henne im Schlaf merken sich einen Druck, der höchstens 0,2 s vor Ablauf der Pause kommt, und führen ihn gleich danach aus. Das hilft langsamen Leitungen und ungeduldigen Daumen. Es sind drei Zeilen je Spiel, deshalb ist es kein Baustein.

**Kulisse auch an eckigen Inseln.** `buildArena` stellt die Requisiten des Orts jetzt auch hinter Tische (Klippen-Bremse, Knopfkante). Vorher hat die eckige Insel `kulisse` still ignoriert.

**Was kein Baustein wurde.** Wann die Gefahr zuschlägt, wie sie sich ankündigt und was ein Topf wert ist, schreibt jedes Spiel selbst (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Schatzgrube | 566 |
| Grillmeister | 573 |
| Kühlschrank-Glück | 626 |
| Ballon-Ballast | 576 |
| Henne im Schlaf | 618 |
| Klippen-Bremse | 497 |
| Brunnen-Eimer | 456 |
| Piñata-Poker | 501 |
| Nussknacker | 454 |
| Wackelsteg | 495 |
| Knopfkante | 569 |

Ø 539, Ziel ≤ 500. Deutlich darüber liegen Kühlschrank-Glück und Henne im Schlaf: Beide haben eine eigene große Figur mit mehreren Zuständen (Gurkenmonster, Henne), und beide Bots müssen auch die Mitspieler einschätzen.

## Nachtrag 16 (2026-12-24, CHAOS-105): Bausteine aus Welle 12

**Anlass.** Alle Spiele der Familie „Bluff & geheime Wahl“ laufen gleich ab: wählen, aufdecken, werten. Was zur Wahl steht und was sie bedeutet, ist jedes Mal anders.

**`vote.ts` (rein).** `VoteRules` führt durch ein Drehbuch aus Abschnitten (`VoteScript`), auch mit zwei Wahlen je Runde (erst verstecken, dann tippen). Die Wahl liegt in einem privaten Feld. Bots und Bildschirm sehen nur `hasChosen`, das Spiel bekommt sie erst in `decide`, der eigene Controller über `secretOf` (ADR-012 Nachtrag 12). Haben alle gewählt, geht es sofort weiter. Bei Spielen mit zwei Möglichkeiten wählt man mit A oder B, sonst mit Stick und A oder durch Antippen.

**`VoteBot`.** Der Bot folgt entweder seinem Bauchgefühl (`hunch`) oder stellt sich ein paar Mal vor, was die anderen tun, und nimmt, was ihm dabei am meisten bringt (`gain`). Beides schreibt das Spiel. Je Schritt macht er sich nur **eine** Vorstellung, damit es auf dem Apple TV nicht ruckelt. Er schummelt nicht: Er kennt nur, was auf dem Bildschirm steht, und merkt sich gezeigte Gewohnheiten.

**`babylon/vote.ts`.** `VoteMinigame` stellt die Figuren auf, lässt sie hüpfen und zeigt zwei gemeinsame Zeichen: den Haken über dem Kopf („hat gewählt“, nie was) und den Zeitbalken. Szene, Aufdecken und Effekte baut jedes Spiel selbst.

**`NodePool.recycle` und `sweep`.** Wer sein Bild jeden Schritt neu legt, blendete bisher alles aus und wieder ein. Mit dem Paar bleibt sichtbar, was gebraucht wird.

**`mergedPool` teilt die Geometrie.** Nur das erste Stück wird gebaut, alle weiteren sind Kopien mit derselben Geometrie. Das spart Ladezeit und Speicher, auch in den älteren Spielen, die ihn benutzen.

**Was kein Baustein wurde.** Punkteregeln, Bauchgefühl und Szene (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`, bei Gleiche Antwort auch `questions.ts`):

| Spiel | Zeilen |
| --- | --- |
| Schere, Stein, Socke | 386 |
| Eichel-Auktion | 401 |
| Fuchs und Baue | 393 |
| Kuchenmarkt | 324 |
| Lügen-Kiste | 489 |
| Gleiche Antwort | 662 |
| Hühnerleiter | 379 |
| Kuchen-Schnapper | 375 |
| Floß-Fracht | 402 |

Ø 423, Ziel ≤ 500. Über dem Ziel liegt nur Gleiche Antwort: Zehn Fragen mit je vier gebauten Antworten sind reine Tabelle.

## Nachtrag 17 (2026-12-25, CHAOS-106): Bausteine aus Welle 13

**Anlass.** In Revierspielen gehören Felder, Lampen oder Pfosten jemandem, und das muss auch ohne Farbensehen zu erkennen sein. Wie man etwas bekommt und verliert, ist jedes Mal anders.

**`territory.ts` (rein).** `Territory` merkt sich je Feld den Besitzer (`claim`, `claimAll`, `count`, `largestPatch`). Was ein Feld wert ist, bestimmt das Spiel. Dazu kommen kleine Helfer in `raster.ts` (`step`, `neighbors`), `geometry.ts` (`insidePolygon`, `segmentsCross`, `distanceToSegment`) und `bots.ts` (`stickOnto`: genau auf einen Punkt laufen, ohne darüber hinauszuschießen).

**`babylon/territory.ts`.** `TerritoryView` legt je Feld eine Platte in der Farbe des Platzes, aus der sein Zeichen (● ▲ ■ ★) ausgeschnitten ist, und fasst nur an, was sich geändert hat. `symbolPool` baut das Zeichen als stehenden oder liegenden Klotz, `SlotPools` hält einen Vorrat je Platz. Ein Test rechnet nach, dass die Platzfarben auch unter simulierten Sehschwächen Abstand halten und dass die Flächen nach außen zeigen.

**`propPool` und `mergedPool`** nehmen jetzt `PropOptions` an, zum Beispiel `slotColor`.

**Falle.** Babylon zeigt Dreiecke nur von einer Seite. Selbst gebaute Meshes mit falscher Laufrichtung sind unsichtbar oder von innen zu sehen, im Bild fällt das erst spät auf. Deshalb der Test `facesOutward`.

**Was kein Baustein wurde.** Regeln fürs Erobern, Punkte und Szene (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Rasenmäher-Muster | 579 |
| Schneeengel | 527 |
| Gartenzaun | 599 |
| Wendefliesen | 532 |
| Spinnennetz | 614 |
| Laternen-Lichter | 459 |
| Domino-Linien | 517 |
| Beet und Gießkanne | 682 |
| Schneewalze | 506 |
| Lichterkette | 473 |

Ø 549, Ziel ≤ 500. Etwas darüber: Diese Spiele zeichnen mehr eigene Dinge (Zaun, Netz, Beet mit Hasen) als die Wahlspiele aus Welle 12. Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 18 (2026-12-25, CHAOS-107): Bausteine aus Welle 14

**Anlass.** Fahrzeuge sollen Schwung haben, sich aber jedes Mal anders anfühlen: griffig auf der Bahn, glatt auf Eis, schwer mit voller Karre.

**`vehicle.ts` (rein).** `driveVehicle` zieht längs und bremst quer, `turnTowards` dreht mit begrenztem Tempo zur Stickrichtung. Dazu kommen Bande (`bounceBounds`), feste Kästen (`bounceBlocks`), die Seite eines Aufpralls (`ramSide`) und für Bots der Weg um Hindernisse (`clearWay`, `wayAround`). Zusammenstöße zwischen Fahrzeugen rechnet weiter `bouncePucks`.

**Havok nur, wo es etwas bringt.** Von den zehn Spielen rechnen nur die Hamsterkugeln mit Havok: Kugeln auf Rampen, die sich gegenseitig wegstoßen, sind genau sein Fall. Die anderen neun fahren mit `vehicle.ts` oder einer eigenen kleinen Rechnung. Das ist billig, mit gleichem Seed bitgenau wiederholbar und ohne Bühne testbar.

**`KitMinigame` ohne Bot-Klasse.** Der Bot im Konstruktor ist jetzt freiwillig. Physik-Spiele mit Figuren-Bot lassen ihn weg und ersetzen `bot()`; wer beides vergisst, bekommt eine Fehlermeldung mit dem Namen des Spiels.

**Falle.** Eine Regel, die im Text steht, kann in Wirklichkeit nie eintreten: Die volle Schubkarre kippte in der ersten Fassung auch beim schärfsten Wenden nicht. Die Bots merkten davon nichts, erst der Regel-Test „leer darf man scharf wenden, voll kippt die Karre“ hat es gezeigt.

**Was kein Baustein wurde.** Was ein Aufprall kostet, Punkte und Szene (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Autoscooter-Markt | 489 |
| Einkaufswagen | 564 |
| Seifenkisten-Hang | 543 |
| Schubkarre | 464 |
| Skateboard-Hund | 469 |
| Mini-U-Boot | 594 |
| Drachensteigen | 555 |
| Hamsterkugeln | 618 |
| Kettenkarussell | 571 |
| Blasebalg-Boot | 444 |

Ø 531, Ziel ≤ 500. Über dem Ziel liegen die Spiele mit vielen eigenen Dingen in der Szene (Laden mit Regalen, Becken, Karussell, Käfig mit Rampen). Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 19 (2026-12-25, CHAOS-108): Bausteine aus Welle 15

**Anlass.** Beim Schätzen legt man sich auf eine Zahl oder eine Stelle fest. Eine Zahl vom Handy aus einzustellen, ohne dass die anderen sie sehen, gab es noch nicht.

**`dial.ts` (rein).** `NumberDial` ist das Auswahl-Rad: Der Stick dreht die Zahl, je weiter ausgelenkt, desto schneller, und ein kurzer Ausschlag ändert sie um genau eins. `lock` legt fest, `secret` zeigt die Zahl nur auf dem eigenen Gerät, und `choose` nimmt dieselbe Wahl per Antippen an (ADR-012 Nachtrag 12). `steerDial` lenkt das Rad für Bots.

**Neues Kernverb `suchen`.** Fehlerbild und „Wo knackt es?“ leben davon, eine Stelle zu finden. Das ist weder Merken noch Schätzen, und ohne eigenes Verb hätte die Vielfalts-Prüfung sie falsch verglichen.

**Runden aus `recall.ts` reichen.** Sieben der zehn Spiele laufen in Zeigen, Fragen, Auflösen und nutzen dafür `RecallRounds` unverändert, auch wenn nichts gemerkt werden muss.

**Inhalte sind Daten.** Gewichte, Gefäße, Kurven, krumme Dinge und Herden stehen als Tabellen in `logic.ts`. Beim Kipppunkt entstehen Bild und Schwerpunkt aus denselben Teilen, beim Liter Bild und Füllhöhe aus demselben Umriss. So kann das Bild der Regel nicht widersprechen.

**Falle.** Sollen starke Bots dasselbe wollen und teilen müssen, schlagen sie schwache kaum. Sie brauchen einen Blick dafür, wer schon fast dort ist (Größter Kürbis).

**Was kein Baustein wurde.** Wie Nähe in Punkte umgerechnet wird: Jedes Spiel misst etwas anderes, und jedes soll sich anders anfühlen (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Schafe zählen | 486 |
| Absurde Waage | 594 |
| Fehlerbild | 665 |
| Größter Kürbis | 493 |
| Wo knackt es? | 518 |
| Pfeilwirrwarr | 494 |
| Gerade Linie | 575 |
| Ein Liter | 552 |
| Kipppunkt | 592 |
| Schnecke im Busch | 533 |

Ø 550, Ziel ≤ 500. Über dem Ziel liegen vor allem Fehlerbild (zwölf Dinge mit je vier Unterschieden) und die Absurde Waage (dreizehn Dinge). Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 20 (2026-12-25, CHAOS-109): Bausteine aus Welle 16

**Anlass.** In der Küche und im Laden bestellt immer jemand etwas. Bestellungen ziehen, Stück für Stück erledigen und als Bild anzeigen brauchen mehrere Spiele gleich, und die Aufgabe verlangt Bestellungen nur als Bilder.

**`orders.ts` (rein).** `OrderBook` zieht Bestellungen nach einem `OrderPlan` (Sorten, Größe, Wiederholungen) und nie zweimal hintereinander dieselbe. `OrderDesk` hält die laufende Bestellung: `serve` sagt „passt“, „fertig“ oder „falsch“, auf Wunsch zählt die Reihenfolge, `undo` nimmt das Letzte zurück, `patience` misst die Geduld. `stationAt` findet die nächste Ablage in Reichweite, egal ob Kiste, Tresen oder Mitspieler.

**`babylon/orders.ts`.** `GoodsPools` hält je Sorte einen Vorrat an Ware. `OrderCards` zeigt dieselben Teile in klein auf einer Karte, dadurch können Karte und Ware nie auseinanderlaufen. Erledigtes verschwindet und hinterlässt einen grünen Haken.

**`compact` und `compactPool` (`babylon/props.ts`).** Teile mit demselben Material werden zu einem Mesh vereint, `compactPool` teilt die Geometrie zusätzlich unter allen Stücken. Sechs Spiele der Welle lagen vorher über etwa 380 Zeichenaufrufen, danach liegen alle bei höchstens 373 (EXP-067). `mergedPool` bleibt für einfarbige Stücke und baut darauf auf. Einzelne Teile sind danach nicht mehr ansprechbar.

**Jeder Platz hat sein eigenes Bestellbuch, wo man für sich arbeitet.** Mit gemeinsamen Bestellungen gewann fast immer, wer etwas schneller war. Mit eigenen Büchern und seltenen Glückstreffern (Goldbrot, Geburtstagskind, Rennauto, Riesenwurst) bleibt es bis zum Schluss offen.

**Falle.** Hektische Spiele bestrafen eine langsame Leitung doppelt, wenn ein kurz zu früher Druck verfällt. Pausenbrot-Fabrik und Eiswagen merken ihn sich deshalb für einen Moment.

**Was kein Baustein wurde.** Was mit falscher Ware passiert und wie Geduld belohnt wird: Das ist in jedem Spiel der Witz (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Pausenbrot-Fabrik | 561 |
| Schnecken-Post | 511 |
| Eiswagen | 526 |
| Sockenpaare | 579 |
| Pizza-Band | 476 |
| Fundbüro | 599 |
| Spielzeug-Waschstraße | 542 |
| Zoofütterung | 601 |
| Pizzateig-Wirbel | 428 |
| Senf oder Ketchup | 448 |

Ø 527, Ziel ≤ 500. Über dem Ziel liegen die Spiele mit vielen gezeigten Dingen: fünf Tiere mit vier Sorten Futter, 24 Fundstücke, sechs Zutaten. Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 21 (2026-12-25, CHAOS-110): Bausteine aus Welle 17

**Anlass.** Welle 17 bringt die ersten Rotationsspiele mit der Spielform „Einer gegen alle“ (CHAOS-89). Wer allein ist, wie nach Seiten gewertet wird und wie Werte an der Zahl der Gegner hängen, brauchen alle zehn gleich.

**`solo.ts` (rein).** `SoloRules` erweitert `MatchRules` um `solo` und `rest`, zählt die Summe je Seite (`sides`) und nennt die Siegerseite (`winner`). `perRival` wählt einen Wert gegen einen, zwei oder drei Gegner. Ohne Aufstellung ist der erste Platz allein, dann bleibt jedes Spiel auch in der lokalen Vorschau spielbar. `strollRules` und `keepApart` sind Laufen und Ausweichen ohne Hechten.

**`babylon/solo.ts`.** `SoloMinigame` gibt die Rolle aus `ctx.teams` an die Logik, meldet `outcome` und Plätze nach Seiten und zeigt beide Summen in der Kopfzeile. `KitMinigame` hat dafür den Haken `outcome`.

**`checks/soloFairness.ts`.** Die Tische aus `fairness.ts` rechnen jeden gegen jeden und passen nicht. Die neue Vorlage misst nach Seiten und in beiden Rollen, zu viert, zu dritt und zu zweit. Schwellen: `docs/minigames/pruefungen.md`.

**`KitBot.settle`.** Rückt das Können eines Bots zur Mitte. Gebraucht wird es nur, wo Können in einer Rolle viel stärker wirkt als in der anderen, sonst gewinnt unter Anfängern und unter Profis immer dieselbe Seite. Der zweite Wert `keepWeak` (CHAOS-265) gilt nur für Werte, die schlechter als „Normal“ sind. So lässt sich „leicht“ angleichen, ohne „mittel“ und „schwer“ zu verschieben.

**Falle.** Mit mittleren Bots ausgewogen heißt noch nichts für leicht und schwer. Beide Enden früh mitmessen.

**Was kein Baustein wurde.** Was die Einzelne kann und wofür es Punkte gibt: Das ist in jedem Spiel der Witz (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Katz und Mäuse | 555 |
| Vogelscheuche | 594 |
| Geist im Schrank | 609 |
| Kegelriese | 613 |
| Leuchtturmwärter | 488 |
| Riesenhuhn | 558 |
| Taktstock-Kanon | 458 |
| Schneefestung | 563 |
| Busch-Versteck | 567 |
| Hahn auf dem Mist | 547 |

Ø 555, Ziel ≤ 500. Fast alle liegen darüber, weil jedes Spiel zwei Rollen hat und damit auch zwei Bots und zweierlei Kostüme braucht. Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 22 (2026-12-25, CHAOS-111): Bausteine aus Welle 18

**Anlass.** Welle 18 bringt die Spielform „Zwei gegen zwei“ (CHAOS-89) in die Rotation. Alle zehn Spiele brauchen Seiten, Partner, eine Wertung je Seite und einen Ersatz zu dritt und zu zweit. Zwei Spiele tragen außerdem etwas Langes zu zweit.

**`pair.ts` (rein).** `PairRules` erweitert `MatchRules` um `crews`, `sideOf` und `partner`, verteilt Punkte an eine Seite (`credit`), zählt die Summen (`sides`) und nennt die Siegerseite. `bySize` wählt einen Wert für eins gegen eins, allein gegen zwei und zu zweit. `awake` und `hands` sagen, wer gerade mitmacht: Nach vier Sekunden ohne Eingabe übernimmt die andere Person, damit ein Spiel mit geteilter Steuerung nie stillsteht.

**`rod.ts` (rein).** Eine Stange mit zwei Enden: Enden ziehen, Länge halten, an Kästen und anderen Stangen anstoßen. Leiter und Bretter nutzen dieselbe Rechnung, ohne Havok und damit gleich auf jedem Gerät.

**`babylon/pair.ts`.** `PairMinigame` gibt die Aufstellung an die Logik, meldet `outcome` und Plätze nach Seiten und zeigt beide Summen. `addFigures` und `pose` stellen die Figuren samt Zeichen ihrer Seite auf, `buildEmblem` legt Sonne oder Mond auf Tor, Stall oder Bahn.

**`checks/pairFairness.ts`.** Misst nach Seiten, auch zu dritt und zu zweit, und zusätzlich mit einer Person, die nichts tut. Schwellen: `docs/minigames/pruefungen.md`.

**Falle.** Handeln die Bots im Test in der Reihenfolge der Seiten statt der Plätze, gewinnt eine Seite öfter, ohne dass das Spiel schief ist.

**Was kein Baustein wurde.** Wie sich zwei die Arbeit teilen: Das ist in jedem Spiel der Witz (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Pudding-Tauziehen | 416 |
| Schubkarren-Paar | 497 |
| Melonen-Volley | 473 |
| Laken-Schleuder | 518 |
| Fass ins Tor | 535 |
| Bretter-Brücke | 554 |
| Kissen-Fußball | 594 |
| Karottenstaffel | 617 |
| Leiter tragen | 521 |
| Eimerkette | 572 |

Ø 530, Ziel ≤ 500. Sieben liegen darüber, am weitesten Karottenstaffel, Kissen-Fußball und Eimerkette, weil jede Person dort mehrere Aufgaben hat und die Bots sich abstimmen müssen. Kein Spiel überschreitet sein Bündel-Budget.

## Nachtrag 23 (2026-12-25, CHAOS-112): Bausteine aus Welle 19

**Anlass.** Welle 19 bringt die Spielform „Koop mit Einzelwertung“ (CHAOS-89) in die Rotation. Alle zehn Spiele brauchen ein gemeinsames Ziel mit Stufen, eine Anzeige dafür und einen Test, dass sich Trittbrettfahren nicht lohnt.

**`coop.ts` (rein).** `CoopRules` erweitert `MatchRules` um den gemeinsamen Stand (`shared`), die Ziele je Personenzahl (`goals`), die Stufe 0 bis 3 (`tier`) und den Text dazu (`sharedText`). Bei Spielen, deren Stand nur sinken kann (Boot, Picknick), heißt es „haltet Stufe 3!“ statt „alles geschafft!“ (`sinks`). `perCrew` wählt einen Wert für zwei, drei oder vier Personen, `awake` sagt, wer zuletzt noch mitgemacht hat.

**`babylon/coop.ts`.** `CoopMinigame` meldet `outcome` mit der Stufe und Plätze nach den eigenen Punkten, zeigt den gemeinsamen Stand als Zeile oben im Bild und stellt die Figuren auf.

**`checks/coopFairness.ts`.** Misst die Stufen zu zweit, zu dritt und zu viert und rechnet Eindringlinge und Untätige in Münzen um. Die Einzelwertung läuft weiter durch die normale Bot-Fairness. Schwellen: `docs/minigames/pruefungen.md`.

**Kleines.** `bestOf` (bestes Ding nach Wert), `shuffled` (mischt eine Kopie) und `spanBetween` (spannt Seile und Schnüre zwischen zwei Punkte) standen in mehreren Spielen dieser Welle gleich.

**Fallen.** Die KI-Stärken im echten Modul spielen etwas anders als die Profile der Fairness-Messung. Ein enges Zeitfenster (Eimer in der Sandburg-Flut) kann im Test gut aussehen und im Spiel fast nie gelingen, deshalb die Stufen früh auch headless messen. In Spielen mit festen Plätzen zählt außerdem, wer wem gegenüber sitzt: Beim Ballon am Seil sind es jetzt die Plätze 1 und 2 sowie 3 und 4, sonst ziehen gleich starke Bots gegeneinander.

**Was kein Baustein wurde.** Womit man der Gruppe hilft und was man für sich behält: Das ist in jedem Spiel der Witz (README §5.5).

**Zeilen Spielcode** (`info.ts`, `logic.ts`, `bot.ts`, `index.ts`):

| Spiel | Zeilen |
| --- | --- |
| Arche zimmern | 452 |
| Sandburg-Flut | 535 |
| Ameisen-Picknick | 571 |
| Wäsche vorm Gewitter | 566 |
| Schafe ins Gatter | 533 |
| Ballon am Seil | 543 |
| Weichensteller | 478 |
| Hängebrücke | 518 |
| Wurm-Fütterung | 612 |
| Raketenstart | 492 |

Ø 530, Ziel ≤ 500. Sieben liegen darüber, am weitesten Wurm-Fütterung, Ameisen-Picknick und Wäsche vorm Gewitter, weil dort viele bewegliche Dinge zugleich unterwegs sind.
