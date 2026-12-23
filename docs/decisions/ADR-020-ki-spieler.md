# ADR-020: KI-Spieler – jeder Platz ist Mensch oder KI, Brett-KI im Server, Minispiel-KI im Host

**Status:** Angenommen (Ruben, 2026-11-19, Entscheidungen 1–5 im Chat, siehe CHAOS-178 `## Notizen`). Die übrigen Punkte sind Umsetzungsentscheidungen von Claude im Rahmen dieser Vorgaben.
**Datum:** 2026-11-20
**Aufgabe:** CHAOS-178 (Epic CHAOS-177); Folgeaufgaben CHAOS-179 … CHAOS-187
**Betroffene Annahmen:** `VISION.md` (Spieler), ADR-005 (Session-Server), ADR-008 (iPad-Zonen), ADR-009 (Reconnect), ADR-011 (Brettregeln im Server, Seeds), ADR-012 (Minispiel-Logik im Host), ADR-015 (Lobby, Revanche), ADR-019 (Apple-Host mit TS-Kern)

## Kontext

Bisher spielen nur Menschen, jeder Platz hängt an einem Controller (iPhone oder iPad-Zone). Bots gibt es nur für Messungen:

- **Brett:** `BotPolicy` in `packages/game-core/src/rules/simulate.ts` beantwortet alle Prompts (Würfeln, Item, Weg, Trophäe, Klau-Ziel, Reaktion) ohne echte Zeit. Zeitmodelle gibt es schon (`DelayModel`, log-normal wie menschliche Reaktionen; EXP-004: Median 1,1 / 1,5 / 2,3 s für fokussiert / typisch / abgelenkt). Ein einziger Bot-Strom `createRng(seed ^ 0x5bd1e995)` für alle Plätze.
- **Minispiele:** Bot-Eingaben nur im Headless-Harness und in Prototypen (`packages/minigames/src/prototypes/**`, z. B. `sockenregenBot.ts`, `kruemelKehrausBot.ts`). Kein Vertrag.

Zwei Eigenheiten der Architektur bestimmen, wo eine KI laufen kann:

1. **Brettregeln laufen im Server** (ADR-011). Der Server schickt jedem Controller einen Kontext mit offenen Prompts und nimmt `choose` entgegen. Am Apple-Host läuft derselbe TS-Server in JavaScriptCore (ADR-019).
2. **Minispiel-Logik läuft im Host** (ADR-012 §1), am PC im Browser, am Apple-Host headless in JavaScriptCore. Der Server leitet Controller-Eingaben nur als `input` an den Host weiter und kennt den Minispiel-Zustand nicht. Eine KI, die ein Minispiel spielt, braucht aber diesen Zustand.

### Rubens Entscheidungen (2026-11-19, Chat)

| # | Frage | Antwort | Folge |
|---|---|---|---|
| 1 | Solo oder nur Auffüllen? | „1 allein gegen KI ist ok. jeder Slot entweder Mensch oder KI“ | Solo erlaubt. Jeder der 4 Plätze ist Mensch oder KI, mindestens ein Mensch. |
| 2 | Wer verwaltet KI-Plätze? | „der erste Controller oder am Host“ | Host (Tastatur, Siri Remote) und der erste Controller. |
| 3 | Stärken | „beides. Stufen + dynamisch“ | Feste Stufen und eine dynamische Stärke. |
| 4 | Persönlichkeit | „auch Persönlichkeit, aber zufällig vergeben“ | Spielstile je KI-Platz per Seed, nicht wählbar. |
| 5 | Mensch übernimmt KI-Platz mitten in der Partie? | „ne“ | Kein Übernehmen während einer Partie. |

## Entscheidung

### 1. Plätze und Rolle

- Eine Partie hat **2–4 Plätze**, jeder ist `human` oder `ai`. **Mindestens ein Mensch.** Solo heißt 1 Mensch + 1–3 KI.
- Die Lobby bietet „Start“ erst ab zwei Plätzen an. Mit einem Menschen genügt also eine KI.
- Es bleibt ein **lokales** Spiel an einem Bildschirm. KI ersetzt keine Online-Mitspieler; die Nicht-Ziele in `VISION.md` gelten weiter.
- **In der Lobby** (vor dem Start, auch vor „Nochmal spielen“) darf ein Mensch einen KI-Platz einnehmen. Tritt jemand bei und ist kein Platz frei, verdrängt er den KI-Platz mit der höchsten Nummer. Sonst müsste erst jemand die KI von Hand entfernen. Das ist keine Übernahme im Sinne von Entscheidung 5, weil noch keine Partie läuft.
- **Während einer Partie** wechselt ein Platz nie die Art. Wer später kommt, spielt ab der nächsten Partie mit.

### 2. Verwaltung

- **Am Host:** KI hinzufügen, Stärke wählen, KI entfernen. Am PC per Tastatur und Maus, an der Apple TV per Siri Remote.
- **Am Controller:** dasselbe darf nur die **Spielleitung**. Das ist der verbundene Mensch mit der niedrigsten Platznummer. Trennt er sich, geht die Rolle an den nächsten. Am geteilten iPad gilt die Zone mit dieser Nummer.
- Protokoll: neue Controller-Absicht für KI-Plätze (Name und Form legt CHAOS-179 fest). Der Server prüft die Spielleitung und die Phase (nur Lobby). Verwaltet der Host, läuft das über `configure` oder eine eigene Host-Nachricht.

### 3. Wo die KI läuft

**Brett-KI im Server, als virtueller Controller.** Ein KI-Sitz liest denselben Kontext wie ein Controller (`contextFor(slot)`: offene Prompts und Optionen). Er antwortet über denselben Weg wie `choose`, mit derselben Prüfung durch game-core. Ungültige oder verspätete Antworten werden abgewiesen wie bei Menschen. Am Apple-Host läuft der Server-Code in JavaScriptCore, also gilt **eine Umsetzung für PC, Mac und Apple TV**. Die Entscheidungslogik kommt aus `simulate.ts` in ein gemeinsames Modul (`game-core/src/ai/`, CHAOS-181). Die Simulation nutzt danach dasselbe Modul.

**Minispiel-KI im Host, neben der Minispiel-Laufzeit.** Der Server kennt den Minispiel-Zustand nicht (ADR-012). Deshalb erzeugt der Host die Eingaben der KI-Plätze selbst. Sie gehen durch denselben Eingang wie Netz-Eingaben: `runner.handleInput` mit Achsenbegrenzung, Filter für doppelte Knopfdrücke, nur laufend, nur für Teilnehmer. Babylon-Host und Apple-Host nutzen dieselbe TS-Laufzeit (`createMinigameRunner`), also auch hier nur eine Umsetzung. Welche Plätze KI sind (mit Stärke und Persönlichkeit), erfährt der Host aus dem Brett-Stand.

**Vertrag für Minispiel-Bots** (Details in CHAOS-180):

- Jedes Minispiel-Modul liefert einen Bot-Erzeuger (Arbeitsname `createBot(slot, stärke, persönlichkeit, rng)`). Der Bot gibt je Takt Eingaben aus einer **Beobachtung**, die das Minispiel bereitstellt.
- Die Beobachtung enthält nur, was ein Mensch am Bildschirm sehen kann: keine künftigen Zufallswerte, keine versteckten Zeitpunkte. Bei Kuckucks-Klatsche reagiert der Bot also auf den sichtbaren Kuckuck, mit Reaktionszeit.
- Eingaben höchstens so oft wie ein Controller (`move` ≈ 30 Hz, wie `moveSender`).
- Ein Minispiel ohne Bot darf nicht in die Rotation (Vertragstest in `catalog.test.ts`, Pflicht in `docs/minigames/README.md`).

**Abgelehnt: KI auf einem eigenen Gerät oder als Netz-Client.** Ein Prozess, der sich wie ein Controller per WebSocket verbindet, bräuchte für Minispiele trotzdem den Zustand aus dem Host. Er hätte Netz-Verzögerung, Reconnect und Herzschlag ohne Nutzen.

### 4. Stärke

- In der Lobby gibt es je KI-Platz **eine Wahl mit vier Werten: leicht, mittel, schwer, dynamisch.** Standard ist **mittel**. Die Wahl bleibt über „Nochmal spielen“ erhalten.
- Intern ist die Stärke eine Zahl `s` von 0 bis 1: leicht = 0, mittel = 0,5, schwer = 1. Alle Parameter werden zwischen benannten Eckwerten für leicht und schwer **interpoliert**. So braucht „dynamisch“ keine eigene Logik in den Bots.
- Was `s` steuert:
  - **Brett:** Item-Einsatz gezielt statt zufällig, Weg zur Trophäe, Fallen meiden, Reaktionschance und Reaktionszeit, Wahl des Klau-Ziels.
  - **Minispiele:** Reaktionszeit, Zielfehler (Rauschen auf dem Joystick), Fehlerrate (falscher oder ausgelassener Knopf), Vorausschau.
- Die Eckwerte legt das Experiment in CHAOS-183 fest. Zielbild: „mittel“ gewinnt gegen die Mensch-Näherung etwa so oft wie ein durchschnittlicher Mensch. KI darf nie unfehlbar sein, auch „schwer“ nicht: Reaktionszeit nie unter der menschlichen Untergrenze (`minMs` ≈ 500 ms) und eine Rest-Fehlerrate.
- **Dynamisch** (CHAOS-187):
  - Startet bei `s = 0,5`.
  - Passt sich **nur am Rundenende** an, um höchstens **0,25 je Runde** (eine halbe Stufe), immer zwischen 0 und 1.
  - Maß ist der Abstand der KI zum **Median der Menschen**: Trophäen, Münzen und der Platz im letzten Minispiel zusammen (bis CHAOS-183 der Reihe nach, siehe Nachtrag 8). Bei Solo zählt der eine Mensch.
  - Liegt die KI vorn, sinkt `s`; liegt sie hinten, steigt `s`.
  - Die Regel hängt nur vom Spielstand ab und ist damit deterministisch.
  - Ob das mit Aufholhilfe (EXP-022) und Rückenwind (CHAOS-125) zu viel wird, prüft CHAOS-183.

### 5. Persönlichkeit

- Vier Spielstile als Gewichte über der Stärke (CHAOS-186): **Saboteur** (Klau und Fallen), **Sammler** (Münzen, meidet Risiko), **Draufgänger** (riskante Wege, Items sofort), **Fuchs** (spart Items für den passenden Moment).
- Vergabe **beim Partiestart per Seed**, ohne Doppelungen, solange es genug Stile gibt. Nicht wählbar, in der Lobby nicht sichtbar. Bei „Nochmal spielen“ werden sie mit dem neuen Seed neu gezogen.
- Eine Persönlichkeit ändert, **was** die KI tut, nicht **wie gut**. „Leicht“ bleibt leicht. Wie stark ein Stil die Siegquote verschieben darf, legt CHAOS-183 fest.

### 6. Denkpause und Timing

- Jede KI-Entscheidung kommt nach einer **Denkpause** aus einem Zeitmodell (`DelayModel`, log-normal), nie sofort.
- **Brett-Prompts** (Würfeln, Weg, Item, Trophäe, Ziel): etwa 0,8–2,5 s wie `decisionMs`. Leicht ist etwas langsamer. So kann man am Bildschirm verfolgen, was die KI tut, und die Partie zieht sich trotzdem nicht.
- **Reaktionsfenster** (Klau, Schild; 3 s, mit „Mehr Zeit zum Reagieren“ 5 s): Die Reaktionszeit kommt aus einem menschenähnlichen Modell je Stärke (Anhalt EXP-004: schwer ≈ fokussiert, mittel ≈ typisch, leicht ≈ abgelenkt). Die KI hält dieselbe Frist ein. Eine zu späte Antwort lehnt game-core ab (`stale-prompt`), wie bei Menschen. „Mehr Zeit zum Reagieren“ ist für Menschen gedacht. Die KI reagiert deshalb nach demselben Zeitmodell und nutzt die längere Frist nicht absichtlich aus.
- Die Pausen laufen über die Uhr des Servers (`now()` und Zeitgeber, am Apple-Host über die Brücke). **Pause, Auto-Pause nach Host-Verlust und Spielende halten alle KI-Zeitgeber an** bzw. verwerfen sie. Nach dem Fortsetzen beginnt die Denkpause neu.
- Ist **kein Mensch mehr verbunden**, pausiert die Partie. Die KI spielt nie allein weiter.

### 7. Kennzeichnung

- Ein KI-Platz heißt nach seiner Figur und trägt ein **KI-Zeichen**: am Spielerchip, in der Lobby, im HUD, im Minispiel-Ergebnis und auf dem Siegerpodest. Ab dem Start kommt der Stil dazu, z. B. „Schraubi · KI · Saboteur“.
- Die KI wählt in der Lobby **keine Figur**. Beim Start bekommt sie eine freie (`assignCharacters`, Menschen zuerst). So nimmt die KI keinem Menschen eine Figur weg.
- Das genaue Zeichen und die Farbe stimmt CHAOS-182 mit `docs/art-direction.md` ab. Emoji sind nur ein Platzhalter.
- Controller zeigen während eines KI-Zugs „<Name> (KI) ist am Zug“ wie bei Menschen.

### 8. Determinismus

- Jeder KI-Platz hat einen **eigenen Zufallsstrom**, abgeleitet aus Partie-Seed, Platz und Zweck: Brett-Entscheidungen, Denkpausen, Persönlichkeitsvergabe. So verschiebt eine zusätzliche KI-Entscheidung nicht die Würfel und Ereignisse der Partie (game-core-RNG) und nicht die anderen KI-Plätze.
- In Minispielen bekommt jeder Bot einen Strom aus Minispiel-Seed und Platz. `ctx.rng` des Minispiels bleibt unberührt.
- Gleicher Seed, gleiche Menschen-Eingaben und gleiche (Test-)Uhr ergeben dieselbe Partie. In echten Partien schwankt die Wanduhr. Das ist wie bei Menschen gewollt und kein Fehler.
- Die Balance-Simulation darf ihren bisherigen Strom behalten. Einen Regressionsvergleich verlangt CHAOS-181.

### 9. Geteiltes iPad, Reconnect, Revanche

- Eine KI belegt **keine iPad-Zone**. Das iPad zeigt nur Zonen für seine menschlichen Plätze (`join { seats }` wie bisher).
- KI-Plätze haben **keine Verbindung**: keinen Herzschlag, kein Token, keinen Reconnect. Sie gelten nie als getrennt und lösen keine Hinweise wie „Spieler getrennt“ aus.
- „Nochmal spielen“ behält KI-Plätze und ihre Stärke.

### 10. Protokoll

Die Erweiterung ist **additiv, als v4-Nachtrag ohne Versionssprung**, wie bisher bei CHAOS-40, 68 und 197:

- optionale Platzart und Stärke an `LobbyPlayer` und `BoardPlayer`
- die Persönlichkeit an `BoardPlayer`
- eine neue Controller-Absicht für die Spielleitung

Alte Controller ignorieren die Felder und zeigen KI-Plätze als normale Mitspieler. Das ist unschön, bricht aber nichts. Der Apple-Host-Vertrag (`apps/apple-host/src/contract.ts`) und die Fixtures der nativen Controller-App bekommen die Felder mit (CHAOS-179, CHAOS-182).

## Betrachtete Alternativen

| Alternative | Warum nicht |
|---|---|
| Nur Auffüllen (mindestens 2 Menschen) | Ruben hat Solo erlaubt (Entscheidung 1). |
| Ganze KI im Server, auch Minispiele | Der Server kennt den Minispiel-Zustand nicht (ADR-012). Er bräuchte Schnappschüsse vom Host mit Verzögerung, oder die Minispiele müssten in den Server (ADR-012 umkehren). |
| Ganze KI im Host, auch Brett | Brett-Prompts liegen im Server. Der Host müsste Entscheidungen zurückschicken, als eigene Rolle mit neuen Prüfungen. Zwei Hosts (Babylon, Apple) bräuchten die Brett-KI in ihrer Host-Schicht. |
| KI als eigener Netz-Client | Siehe §3: Netz, Herzschlag und Reconnect ohne Nutzen. Für Minispiele bräuchte sie trotzdem den Host-Zustand. |
| Stufen und „dynamisch“ als zwei getrennte Schalter | Mehr Bedienung in der Lobby, und offen bliebe, was „schwer + dynamisch“ heißt. Ein Wert mit vier Möglichkeiten reicht. |
| Persönlichkeit wählbar | Ruben: zufällig vergeben (Entscheidung 4). |
| KI wählt Figur in der Lobby | Kann Menschen eine Lieblingsfigur wegnehmen. Freie Figur beim Start ist einfacher. |
| Ein gemeinsamer KI-Zufallsstrom wie in `simulate.ts` | Eine Entscheidung mehr verschiebt alle folgenden Entscheidungen aller KI. Das macht Tests und Fehlersuche schwerer. |

## Konsequenzen

**Positiv**

- Eine Umsetzung für alle Hosts: Die Brett-KI liegt im Server-Code, die Minispiel-KI in der Minispiel-Laufzeit. Beides ist TypeScript und läuft am PC wie am Apple-Host.
- KI-Antworten gehen durch dieselben Prüfungen wie Menschen-Eingaben. Die KI kann nicht schummeln, und Fehler in der KI können den Spielstand nicht beschädigen.
- Man kann allein oder zu zweit eine volle Partie spielen. Auch Ruben kann so allein testen.
- Simulation und Live-KI nutzen dieselbe Entscheidungslogik. Balance-Messungen sagen dann auch etwas über die Live-KI.

**Negativ / Risiken**

- Jedes Minispiel braucht einen Bot (Mehraufwand je Spiel, auch für den Ausbau auf ~200 Minispiele, CHAOS-80). Der Baukasten (CHAOS-83) muss Bots mitliefern.
- Die Minispiel-KI hängt am Host. Lädt der Host neu, startet das Minispiel neu (ADR-012 §6), die Bots mit. Das ist kein neuer Fehlerfall.
- Ob die KI Spaß macht (fair, erkennbar, angenehme Pausen), zeigt nur ein Test mit Menschen (CHAOS-185). Bot-gegen-Bot-Messungen sind nur eine Näherung.
- Die dynamische Stärke kann sich wie ein Gummiband anfühlen. Gegenmittel sind kleine Schritte nur am Rundenende und Rubens Playtest.
- Alte native Controller-Apps zeigen KI-Plätze ohne Kennzeichnung, bis sie aktualisiert sind.

## Überprüfung

- Nach dem Stärke-Experiment (CHAOS-183): Eckwerte und Ziel-Siegquoten eintragen (Nachtrag).
- Nach Rubens Playtest (CHAOS-185): Denkpausen, Kennzeichnung und den Standard „mittel“ prüfen.
- Wenn Minispiel-Logik je in den Server wandert (Umkehr von ADR-012), muss auch die Minispiel-KI umziehen.

## Nachtrag 1 (2026-11-21, CHAOS-180): Vertrag der Minispiel-Bots

Umsetzungsentscheidungen von Claude im Rahmen von §3, §4 und §8:

- **Ort des Erzeugers:** `createBot` ist eine optionale Methode des Minispiel-**Exemplars** (`Minigame.createBot(options)`), nicht des Moduls. Nur das Exemplar kennt nach `prepare` seinen Zustand, und so braucht der Vertrag keinen Typparameter für die Beobachtung. Die Regel „nur Beobachtbares“ ist Konvention jedes Bots (Review, Tests wie `KuckuckDoorWatcher` gegen die Logik-Ereignisse), nicht vom Typsystem erzwungen. Pflicht wird sie über den Vertragstest der Rotation.
- **Laufzeit:** `createMinigameRunner` bekommt die KI-Plätze als Option `bots` (Platz und Stärke). Ab `start` ruft sie je Platz und festem Schritt `tick()` vor `update` auf und leitet die Eingaben durch den Controller-Eingang. Stick-Eingaben drosselt sie auf 30 Hz (`BOT_MOVE_STEPS = 2`); Knöpfe warten hinter einem gedrosselten Stick, damit ein Rempler in die gewollte Richtung geht. In der Pause fragt sie keinen Bot, danach entscheiden die Bots neu. Wirft ein Bot, steht nur sein Platz still (neutrale Eingaben), das Minispiel läuft weiter. Der Host übergibt die KI-Plätze, sobald er sie aus dem Brett-Stand kennt (CHAOS-179/182).
- **Zufall:** `botSeed(minigameSeed, slot)` je Platz. Ein Test prüft, dass Bots den Spielzufall (`ctx.rng`) nicht verschieben.
- **Eckwerte:** Für Spiele mit `BotProfile` ist leicht = Neuling und schwer = Profi aus der Fairness-Messung (EXP-005), für Havok-Figurenspiele die Stufen aus EXP-006 bzw. CHAOS-84. Im Wackelturm gilt Geschick 0,2/0,9 mit dem Kippgefühl K3 aus CHAOS-215 (EXP-039). Mit dem alten Kippgefühl verlor der Profi-Bot gegen den Neuling (EXP-040).
- **Untergrenze der Reaktionszeit:** Die ≈ 500 ms aus §4 gelten für Reaktionsfenster am **Brett** (`DelayModel.minMs`). In Minispielen wäre 500 ms langsamer als ein durchschnittlicher Couch-Mensch (Normal-Profil: 400 ms inklusive Bildschirm- und Funklatenz). Dort ist die Grenze das Profi-Profil (230 ms Mittel, log-normal gestreut) mit Rest-Aussetzern (≥ 2 %), Zielrauschen und Fehlstarts. „Nie unfehlbar“ gilt damit weiter. Die endgültigen Eckwerte stellt CHAOS-183 nach Messung gegen eine Mensch-Näherung ein.
- **Persönlichkeit** (`createBot(…, persönlichkeit, …)` im Arbeitsnamen) ist noch nicht im Vertrag. Sie kommt mit CHAOS-186 als weiteres Feld in `MinigameBotOptions`.

## Nachtrag 2 (2026-11-21, CHAOS-179): KI-Sitze im Server

Umsetzungsentscheidungen von Claude im Rahmen von §1–§10:

- **Protokoll (v4-Nachtrag, `packages/protocol/src/version.ts`):** `kind` fehlt bei Menschen und steht nur als `ai` (mit Pflicht-`strength`, bei `BoardPlayer` optional `personality`). So ändern sich Nachrichten ohne KI nicht. Controller-Absicht `ai-seat { slot, seq, seat, strength | null }`: `slot` ist der Absender, `seat` der Platz; Stärke setzt bzw. ändert, `null` entfernt. Der Host nutzt `configure.aiSeat { seat, strength | null }`. Neuer Fehler `not-lead` (nicht Spielleitung; bekommen nur Absender von `ai-seat`). Platz eines Menschen: `invalid-choice` am Controller, `bad-message` am Host. Der Lobby-Kontext des Controllers trägt `lead` und `seats` (belegte Plätze mit Art und Stärke).
- **Lobby:** Eine KI heißt „KI <Farbe>“, ist immer `connected` und `ready` und hat keine Figur. Beim Start bekommen Menschen zuerst ihre Figuren, die KI die freien, und heißt dann nach ihrer Figur. „Nochmal spielen“ setzt Name und Figur der KI zurück, Stärke bleibt.
- **Start:** Der Server verlangt nur mindestens einen verbundenen Menschen. „Mindestens zwei Plätze“ (§1) ist eine Regel der Lobby-Oberfläche (CHAOS-182), damit Übungsrunden und bestehende Tests mit einem Menschen weiter gehen.
- **Virtueller Controller (`apps/server/src/aiSeat.ts`):** Nach jedem Ereignis plant die Session je KI-Sitz eine Antwort auf den offenen Prompt bzw. „Bereit“ in der Minispiel-Anleitung, mit Denkpause aus einer austauschbaren `AiSeatPolicy`. Fällig geht sie durch dieselben Prüfungen wie `choose`/`ready` eines Menschen (Pause, angebotene Aktion, game-core). Abgewiesene KI-Antworten zählt `snapshot().aiRejected`. Danach fällt der Sitz einmal auf eine angebotene Option zurück (Standardoption, falls angeboten, sonst die erste), damit ein Prompt ohne Frist nicht hängt. Bis CHAOS-181 antwortet ein Platzhalter mit dieser sicheren Option nach 1,2 s (Bereit nach 1 s).
- **Pausen:** Pause, Auto-Pause und Spielende verwerfen geplante Antworten; danach beginnt die Denkpause neu. Neuer Pausengrund `no-humans`: Ist in einer Partie mit KI kein Mensch mehr verbunden, pausiert die Session. Kommt ein Mensch zurück, geht es weiter, fehlt dann der Host, wird daraus die Auto-Pause `host-lost`. Kommt der Host ohne Menschen zurück, wird aus `host-lost` wieder `no-humans`. `resume` des Hosts ohne Menschen lehnt der Server mit `paused` ab. Partien nur mit Menschen verhalten sich wie bisher.
- **Apple-Host-Vertrag:** `renderState().lobby.players[]` hat `kind` und `strength`. `hostCommand('configure:aiSeat=<platz>:<stärke|aus>')` verwaltet KI-Plätze. Die native Controller-App kennt `ai-seat`, `not-lead` und `lead`/`seats` (Fixtures), eine Oberfläche dafür folgt mit CHAOS-182.

## Nachtrag 3 (2026-11-22, CHAOS-181): Brett-KI im Live-Spiel

Umsetzungsentscheidungen von Claude im Rahmen von §3, §4, §6 und §8:

- **Modul `packages/game-core/src/ai/`:** `board.ts` (`decideBoardPrompt`, Wegwahl, `distanceTo`, gezielter Item-Einsatz), `timing.ts` (`DelayModel`, `sampleDelay`), `strength.ts` (Eckwerte, `boardAiParams`), `seat.ts` (KI-Platz mit Strömen, `answerBoardPrompt`). `simulate.ts` nutzt `decideBoardPrompt` und die Zeitmodelle von dort und exportiert die alten Namen weiter. **Regressionsvergleich:** Alle Balance-Experimente (`runAllExperiments`, Balance, Brett, Aufholhilfe, M4, Teams, Schnellfeuer; Seeds 1–12, 2–4 Spieler) und 30 Roh-Simulationen liefern vor und nach dem Umzug byte-gleiche Ergebnisse. Dauerhaft prüft `ai/board.test.ts` jede Wahl und den Zufallsverbrauch gegen eine eingefrorene Kopie der alten Logik.
- **Was die KI sieht:** den Spielstand, den der Bildschirm zeigt (Felder, Figuren, Münzen, Trophäen-Felder, sichtbare Fallen, Stellung drehender Felder), nie `state.internal` (künftige Würfel). Der Server reicht dazu `game.state`, das Brett und den Prompt in game-core-Form an die Politik (`AiPromptRequest.game`).
- **Stärke:** benannte Eckwerte für leicht, mittel **und** schwer (`BOARD_AI_LEICHT/MITTEL/SCHWER`), stückweise linear interpoliert. Ein dritter Eckwert bei mittel trifft das „typische“ Reaktionsprofil aus EXP-004 genau; zwischen leicht und schwer allein läge mittel bei 1,7 statt 1,5 s. „Dynamisch“ ist bis CHAOS-187 mittel. Was `s` steuert: zufälliger Item-Einsatz, **gezielter** Item-Einsatz (Klau nur bei einem Ziel mit ≥ 6 Münzen, Doppelwürfel nur mit Geld für eine Trophäe und weitem Weg, Falle nur mit einem Mitspieler dahinter, sonst Item aufheben), Klau auf den Reichsten, Trophäe kaufen (leicht vergisst es manchmal), Weg zur Trophäe, Fallen meiden, Reaktionschance und Reaktionszeit (EXP-004: abgelenkt, typisch, fokussiert), Denkpause (leicht 1,0–2,5 s, schwer 0,8–1,8 s), Pause bis „Bereit“. Auch schwer reagiert nur mit 90 % und nie unter 500 ms. Die Werte stellt CHAOS-183 nach Messung ein.
- **Persönlichkeit:** Haken `BoardAiWeights` (Zuschlag je Wahrscheinlichkeit, auf [0, 1] begrenzt); die Zuordnung Stil → Gewichte kommt mit CHAOS-186.
- **Ströme:** `aiStreamSeed(partieSeed, platz, zweck)` mit den Zwecken `decision`, `delay` und (reserviert) `personality`. Die Session erzeugt die Politik bei jedem Partiestart neu (`SessionOptions.aiPolicy` ist ein Erzeuger `(seed) => AiSeatPolicy`), auch bei „Nochmal spielen“.
- **Reaktion verpasst:** Die Politik darf `option: null` liefern. Die Session antwortet dann nicht, die Frist entscheidet (`timeout`) wie bei einem Menschen, der nicht reagiert. Eine Reaktionszeit hinter der Frist kommt nicht mehr an, weil der Prompt dann schon zu ist.
- **Fristen:** Bei Prompts mit Frist (außer Reaktion) bleibt die Denkpause mindestens 300 ms vor der Frist (`AI_DEADLINE_MARGIN_MS`).
- **Platzhalter:** `PLACEHOLDER_AI_POLICY` bleibt als feste Test-Politik für Tests, die genaue Zeiten prüfen.

## Nachtrag 4 (2026-11-22, CHAOS-182): Lobby, Kennzeichnung, Übergabe an die Minispiel-Bots

Umsetzungsentscheidungen von Claude im Rahmen von §1, §2, §4 und §7:

- **KI-Zeichen (§7):** ein Abzeichen mit dem Text „KI“, Creme `#f6efe2` auf Tinte `#3b3f58` mit Creme-Rand (Farben aus `docs/art-direction.md`), kein Emoji. Es steht neben dem Slot-Symbol, nie statt seiner. Ab dem Start trägt es den Stil („KI · Fuchs“), sobald CHAOS-186 ihn vergibt. Texte zentral in `packages/protocol/src/aiLabels.ts` (`AI_BADGE`, `AI_STRENGTH_NAMES`, `aiTagline`, `nextAiStrength`); Swift hat die Stärken als kleine Kopie (`AiStrength` im Apple-Host, `AiStrengths` in der Controller-App).
- **Wo das Abzeichen steht:** Lobby-Karte, Brett-HUD (unter dem Namen), Minispiel-Anleitung, Punkte und Ergebnis (statt der Figur, weil eine KI nach ihrer Figur heißt), Trophäenzählung und Endstand. Das 3D-Podest bleibt ohne Abzeichen. Brett-Banner und Ticker nennen nur den Namen; „(KI)“ am Controller während eines KI-Zugs braucht die Platzart im Brett-Kontext und folgt mit CHAOS-239. **Umgesetzt (CHAOS-239):** `ControllerBoardInfo.activeSeat` (optional, v4-Nachtrag) nennt Name und Platzart des Platzes am Zug; Browser-Controller, iPad-Zonen und native App zeigen „Schraubi (KI) ist dran“. Ohne das Feld (älterer Server) bleibt es beim Farbnamen.
- **Bedienung am Host:** „+ KI“ je freiem Platz (Stärke mittel), Stärke als Wechselknopf in der Reihenfolge leicht → mittel → schwer → dynamisch, „✕“ bzw. „Entfernen“. Am PC echte Knöpfe (Maus, Tab, Leertaste/Enter), am Apple-Host fokussierbare Knöpfe (Siri Remote) mit `configure:aiSeat=<platz>:<stärke|aus>`. Die M1-Arena bietet keine KI an.
- **Bedienung am Controller:** Reihe „Mitspieler“ über der Figurenwahl (iPhone im Browser und native App). Die Spielleitung sieht sie immer und bekommt Knöpfe; andere sehen sie nur, wenn es eine KI gibt. In iPad-Zonen gibt es die Reihe noch nicht (Platz, CHAOS-238), dort verwaltet der Host.
- **Start (§1):** Der Knopf leuchtet ab zwei Plätzen (Menschen und KI) mit mindestens einem verbundenen Menschen, wenn alle Menschen bereit sind. **Abweichung:** Ein einzelner Mensch ohne KI kann weiter einen Probelauf starten (wie seit M1, für Demos und bestehende Tests), der Knopf leuchtet dann aber nicht und der Hinweis schlägt eine KI vor. Ohne verbundenen Menschen bleibt der Knopf aus.
- **Minispiel-Bots:** Beide Hosts übergeben die KI-Plätze aus dem Brett-Stand an `createMinigameRunner({ bots })` (`botSeatsFromView` in `apps/host/src/minigame/plan.ts`). „Dynamisch“ spielt dort bis CHAOS-187 wie „mittel“ (`s = 0,5`), seitdem mit `strengthLevel` (Nachtrag 5).
- **Apple-Host-Vertrag:** optionales Feld `ai` (Abzeichen-Text) an HUD-Spielern, Minispiel-Spielern (Punkte, Bereitschaft, Teams, Ergebnis) und Finale-Spielern; fehlt bei Menschen.

## Nachtrag 5 (2026-11-22, CHAOS-187): Dynamische Stärke

Umsetzungsentscheidungen von Claude im Rahmen von §4 und §8:

- **Regel (`packages/game-core/src/ai/dynamic.ts`):** `dynamicStanding(stand, kiPlatz, menschen)` misst den Abstand der KI zum Median der Menschen (Trophäen und Münzen jetzt, Plätze im Minispiel der Runde; Abbruch zählt nicht). `dynamicLead` macht daraus einen Vorsprung von −1 bis 1 in fester Reihenfolge: **Trophäen** ab einer halben Trophäe Abstand (eine ganze = voll), sonst **Münzen** ab 3 Abstand (voll ab 10), sonst das **letzte Minispiel** mit 0,25 je Platz, höchstens 0,5. `nextDynamicStrength(s, abstand) = s − Vorsprung · 0,25`, begrenzt auf [0, 1], auf Tausendstel gerundet. Von leicht nach schwer dauert es also mindestens vier Runden. Benannte Werte `DYNAMIC_*`, kein Zufall.
- **Wo `s` lebt:** `BoardGame` im Server (`apps/server/src/game.ts`) hält `s` je KI mit „dynamisch“, Start 0,5, und rechnet beim Ereignis `round-ended` neu. Der Stand dort enthält schon Rückenwind und das Ergebnis des Minispiels. „Nochmal spielen“ erzeugt ein neues `BoardGame` und beginnt wieder bei 0,5. Die Brett-KI bekommt `s` als `AiPromptRequest.strengthLevel` (auch für die Pause bis „Bereit“).
- **Protokoll (v4-Nachtrag):** `BoardPlayer.strengthLevel` (0–1), nur und immer bei `strength: 'dynamisch'`. Beide Hosts geben es über `botSeatsFromView` an die Minispiel-Bots weiter. Der Apple-Host-Vertrag ändert sich nicht, weil der JS-Kern denselben Brett-Stand liest.
- **Zusammenspiel mit Aufholhilfe (EXP-022) und Rückenwind (CHAOS-125):** Beide helfen nur dem, der hinten liegt, nach festen Regeln für alle Plätze; die dynamische Stärke ändert nur, wie gut die KI entscheidet. Liegt die KI hinten, bekommt sie Rückenwind und wird stärker. Liegen Menschen hinten, schließt Rückenwind die Münzlücke, bevor sie gemessen wird, und die KI wird dann weniger schwächer. Doppelt wirkt also nichts in dieselbe Richtung gegen einen Menschen. Ob die Summe beim Aufholen zu viel wird, misst CHAOS-183 mit der Siegquoten-Spanne (Akzeptanzkriterium von CHAOS-187). Dafür braucht die Simulation eine Stärke je Platz (`simulate.ts` hat bisher eine Politik für alle).
- **Anzeige:** Die Lobby zeigt weiter „Dynamisch“; den aktuellen Wert `s` zeigt kein Bildschirm (sonst lädt er zum Taktieren ein).

## Nachtrag 6 (2026-11-22, CHAOS-243): Stärke-Test bei geheimer Wahl

Ruben hat am 22.11.2026 eine Ausnahme für den KI-Stärke-Test (`packages/minigames/src/checks/botStrength.test.ts`) angenommen:

- **Spiele mit `info.secretChoice`** messen **einen** stärkeren gegen drei leichte Plätze (Aufstellung `allein`, Sitz wechselt je Seed, 64 Seeds). Schwellen: schwer ≥ 0,375 Siege (1,5 × fairer Anteil 0,25), mittel > 0,25, jeweils mehr Punkte als leicht.
- **Grund:** In Anti-Koordinations-Spielen (nur wer allein steht, punktet) stehen zwei gleich kluge Spieler ohne Absprache spieltheoretisch in ≥ 50 % der Runden an derselben Stelle. Das Duell 2 gegen 2 misst dort vor allem diese Kollision; selbst ein Orakel-Bot, der die Wahl der anderen kennt, gewinnt nur 0,81. Mehr Runden, Gedränge-Strafe, ohne Doppelrunde und ein Gleichgewichts-Bot mit Rang-Stil hoben Drei Türen nicht über 0,64 (EXP-043).
- Alle anderen Spiele bleiben beim Duell 2 gegen 2 (schwer ≥ 0,65, mittel > 0,5).

## Nachtrag 7 (2026-11-22, CHAOS-186): Spielstile

Umsetzungsentscheidungen von Claude im Rahmen von §5, §7 und §8:

- **Datensatz `packages/game-core/src/ai/personality.ts`:** vier Stile (`BOARD_AI_STYLES`), Namen wie `AI_PERSONALITIES` im Protokoll (Test in `apps/server/src/boardAi.integration.test.ts`). Je Stil:
  - **Zuschläge** auf die Brett-Wahrscheinlichkeiten (`BoardAiWeights`, nach der Stärke, auf [0, 1] begrenzt): zufälliger und gezielter Item-Einsatz, Klau-Ziel, Fallen meiden.
  - **Item-Vorliebe** beim zufälligen Einsatz (`itemWeights`, `pickItem` über `pickWeighted`; ohne Vorliebe genau `pickOne`, gleicher Zufallsverbrauch).
  - **Schwellen des gezielten Einsatzes** (`SmartItemTuning`): Saboteur klaut ab 3 Münzen und legt Fallen bis 18 Felder vor Verfolgern, Sammler klaut erst ab 10 und legt gezielt keine Fallen, Fuchs wartet auf lohnende Ziele (Klau ab 9, Doppelwürfel ab 6 Feldern).
  - **Minispiel-Neigung** (`MinigameBotStyle`: `risk` −1…1, `mischief` 0…1).
- **Stärke bleibt Stärke:** Reaktionschance, Reaktionszeit, Denkpausen, Trophäenkauf und Bereit-Pause hängen nur an `s` (Test `personality.test.ts`). Gemessen in EXP-044: Siegquote je Stil 21–28 % bei vier gleich starken KI (fair 25 %), Grenze vorläufig ± 5 Prozentpunkte bis CHAOS-183.
- **Vergabe:** `assignBoardAiPersonalities(seed, kiPlätze)` mischt die vier Stile einmal aus dem Strom `personality` (Anker Platz 1, unabhängig davon, welche Plätze KI sind) und verteilt sie nach Platznummer. Höchstens drei KI-Plätze (mindestens ein Mensch), also nie doppelt. Die Session zieht beim Partiestart (`startBoardGame`), also auch bei „Nochmal spielen“ mit dem neuen Seed; Übungsrunden ebenso. In der Lobby ist kein Stil sichtbar.
- **Weg zum Bildschirm:** `BoardGamePlayer.ai.personality` → `BoardPlayer.personality` (v4-Feld aus CHAOS-179) → `aiTagline` „KI · Saboteur“ an allen Stellen aus Nachtrag 4, am PC- und Apple-Host. Der Controller zeigt den Stil nicht (Brett-Kontext ohne Platzart, CHAOS-239).
- **Minispiel-Vertrag:** `MinigameBotOptions.style` (immer gesetzt, `clampBotStyle`, neutral ohne Stil) und `MinigameBotSeat.style` (optional). Die Hosts holen die Neigung mit `minigameBotStyleOf(personality)` in `botSeatsFromView`. `profileForStrength(s, style)`: Reaktionszeit × (1 − 0,12 · Risiko), Fehlstarts × (1 + 0,6 · Risiko), `mischief` aus dem Stil. `pawnSkillForStrength(s, style)`: Rempel-Neigung + 0,2 · Risiko + 0,2 · Unfug. Wackelturm hat ein eigenes Bot-Modell und bleibt ohne Stil. Nur Hallo-Baukasten wertet `mischief` heute aus.
- **Simulation:** `simulateGame` hat zwei optionale Haken, `seatAnswer` (Live-KI-Antwort je Prompt, eigene Ströme) und `onEvent`. Ohne sie ist die Simulation unverändert (alle Balance-Tests gleich).

## Nachtrag 8 (2026-12-23, CHAOS-183): Stärken eingestellt

Messung und Zahlen: [EXP-045](../experiments.md). Umsetzungsentscheidungen von Claude im Rahmen von §4 und §5:

- **Zielwerte:** Eine KI allein gegen drei typische Mensch-Näherungen gewinnt mit leicht 5–15 %, mittel 20–35 %, schwer 35–50 % der Partien (gemessen 6,9 / 23,9 / 44,3 %). `strengthExperiment.test.ts` prüft das in der CI.
- **Eckwerte:** `BOARD_AI_LEICHT` spielt am Brett etwas zielstrebiger (Trophäen, Items, Reaktion). `BOARD_AI_MITTEL`, `BOARD_AI_SCHWER` und die Minispiel-Eckwerte `BOT_STRENGTH_CORNERS` bleiben.
- **„Dynamisch“ (ersetzt die Reihenfolge aus Nachtrag 5):** Vorsprung = Trophäen-Abstand + Münz-Abstand / 15 + 0,25 je Platz im letzten Minispiel, begrenzt auf −1 bis 1. Schrittweite, Start und Zeitpunkt bleiben. Die Konstanten `DYNAMIC_TROPHY_MIN_GAP`, `DYNAMIC_COIN_DEAD_ZONE`, `DYNAMIC_COIN_FULL_GAP` und `DYNAMIC_PLACE_MAX_LEAD` entfallen, neu ist `DYNAMIC_COINS_PER_TROPHY`.
- **Aufholhilfe und Rückenwind** bleiben unverändert: Sie bevorzugen weder KI noch Mensch und verstärken „dynamisch“ nicht.
- **Spielstile:** Die Grenze ± 5 Prozentpunkte je Stil gilt endgültig, je Minispiel ist eine Siegquote von 0,35–0,65 im Stil-Duell akzeptiert.
- **Schnellfeuer (CHAOS-184):** Auch dieses Minispiel braucht `createBot`, obwohl es nicht in der Rotation steht. Der Stärke-Test `botStrength.test.ts` prüft es seitdem mit.
