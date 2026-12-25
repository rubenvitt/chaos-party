# Gemeinsame Prüfungen für alle Minispiele

**Stand:** 2026-11-20 · **Zunder:** `CHAOS-84` (Epic `CHAOS-80`) · **Rahmen:** [`README.md`](README.md) §5.2, §5.3, §5.5 · **Messwerte:** [`pruefbericht.md`](pruefbericht.md)

Bei rund 200 Minispielen kann nicht jedes Spiel seine Rahmen-Tests selbst mitbringen. Fünf gemeinsame Prüfungen sichern alle gleich ab, eine sechste hält den Skizzen-Vorrat im Katalog groß und ausgewogen genug. Ein neues Spiel wird ohne eigenen Testcode mitgeprüft, sobald es im Katalog steht; für Fairness und Vielfalt braucht es je einen Eintrag (Bots, Steckbrief), sonst schlägt der Test fehl und sagt, was fehlt.

| Prüfung | Datei | Für | Läuft |
|---|---|---|---|
| Vertragstest | `packages/minigames/src/catalog.test.ts` | jedes Spiel in `MINIGAME_INFOS` | `pnpm test` (CI) |
| Bot-Fairness | `packages/minigames/src/checks/` (`fairness.ts`, `harnesses.ts`) | jedes Spiel in `ROTATION` | `pnpm test` (Stichprobe), Bericht mit `PRUEFBERICHT=1` |
| Fairness „Einer gegen alle“ | `packages/minigames/src/checks/` (`soloFairness.ts`, `soloHarnesses.ts`, `solo.test.ts`, `CHAOS-110`) | Spiele der Rotation mit Spielform `1v3` | `pnpm test` (Stichprobe), Bericht mit `PRUEFBERICHT=1` |
| Fairness „Zwei gegen zwei“ | `packages/minigames/src/checks/` (`pairFairness.ts`, `pairHarnesses.ts`, `pair.test.ts`, `CHAOS-111`) | Spiele der Rotation mit Spielform `2v2` | `pnpm test` (Stichprobe), Bericht mit `PRUEFBERICHT=1` |
| Gemeinsames Ziel „Koop“ | `packages/minigames/src/checks/` (`coopFairness.ts`, `coopHarnesses.ts`, `coop.test.ts`, `CHAOS-112`) | Spiele der Rotation mit Spielform `Koop`, zusätzlich zur Bot-Fairness aus Abschnitt 2 | `pnpm test` (Stichprobe), Bericht mit `PRUEFBERICHT=1` |
| Vielfalt | `packages/minigames/src/checks/variety.ts` mit den Steckbriefen aus `packages/minigames/src/steckbriefe.ts` (Baukasten, ADR-021) | jedes Spiel in `ROTATION` | `pnpm test` (CI) |
| Screenshots | `tests/e2e/m3-minispiele-bild.spec.ts` | jedes Spiel in `ROTATION` | `pnpm test:e2e` (CI) |
| Darstellung im Apple-Host | `apps/apple-host/test/darstellung.test.ts` (Prüffunktion `darstellung.ts`, `CHAOS-154`) | jedes Spiel in `MINIGAME_MODULES` | `pnpm test` (CI) |
| Katalog-Bestand | `packages/minigames/src/sketchCatalog.test.ts` | Skizzen in `docs/minigames/katalog.md` (≥ 200 aktiv, ≥ 30 % ohne Stick, ≥ 25 % Physik, `CHAOS-93`) | `pnpm test` (CI) |

## 1. Vertragstest

Schleife über alle Module, je Spiel:

- Steckbrief gültig (`checkInfo`): ID, Titel ≤ 24, Untertitel ≤ 64, 1–3 Anleitungszeilen ≤ 64, Bedien-Texte ≤ 16, Dauer 5–90 s, Punkte-Einheit.
- 2, 3 und 4 Spieler mit Zufalls-Bots: Ergebnis ohne Rückfallwertung (`forced: false`), Ende spätestens bei `durationMs` (+50 ms), `checkResult` gültig (alle Slots genau einmal, Plätze passen zu den Punkten, Höhepunkte in den Grenzen), Szene nach `dispose()` leer (Meshes, Materialien, Texturen, Beobachter, Physik-Körper).
- **Leerlauf** (CHAOS-84): niemand drückt etwas; das Spiel endet am Zeitlimit mit gültigem Ergebnis.
- **Dauerdrücken** (CHAOS-84): alle vier hämmern A und B im Wechsel, Stick voll in eine Richtung; gültiges Ergebnis, nichts bricht.
- **Verbindungsabbruch** mitten im Spiel (3 Spieler, Slot 2 weg und wieder da).

Laufzeit: alle sechs Module zusammen ≈ 3 s.

## 2. Bot-Fairness

### Tische

Jedes Spiel spielt dieselben Tische mit Seeds `1 … n`:

| Tisch | Besetzung | Kennzahl |
|---|---|---|
| Gleich stark | 4× Normal | Gleichstand auf Platz 1, relativer Abstand Platz 1–2, Führungswechsel je Partie |
| Neuling | 1 Neuling + 3× Normal, Platz reihum | Siegquote Neuling (geteilte Siege anteilig; fair 25 %) |
| Profi | 1 Profi + 3× Normal, Platz reihum | Siegquote Profi (fair 25 %) |
| Eindringling | 1 Strategie + 2× Normal (3 Sp.), Platz reihum, alle Können Normal | Siegfaktor = Quote × 3 (1,00 = fair), je Strategie; die erste ist immer **Dauerdrücken** |

Die Kennzahlen sind dieselben wie in EXP-005/007/016/023; neu ist nur, dass die Tische für alle Spiele gleich sind (bisher hatte jedes Experiment eigene Besetzungen, etwa Profi/Gut/Normal/Neuling in EXP-005).

### Schwellen und Begründung

Die Schwellen sollen die **angenommenen** Spiele (Sockenregen A4, Pudding-Gerangel A5, Wackelturm A6, Kuckucks-Klatsche K2, Krümel-Kehraus R3) von den **verworfenen** Konzepten trennen und dabei Abstand zum Rauschen halten (`FAIRNESS_THRESHOLDS` in `fairness.ts`).

| Kennzahl | Schwelle | Angenommen (200 Seeds, CHAOS-84) | Verworfen (Experimente) | Begründung |
|---|---|---|---|---|
| Gleichstand Platz 1 | ≤ 25 % | 7–21 % | B (EXP-005) bis 32 %, Krümel B (EXP-006) 28–31 % | Geteilte Siege sind ein schwaches Ende; jede vierte Partie ist die Grenze. |
| Abstand Platz 1–2 | ≤ 45 % | 8–19 % | B1 67–98 %, B2 32–62 %, C1 16–57 % | Einseitige Partien ohne Spannung. |
| Führungswechsel | ≥ 1,0 | 2,2–6,9 | B1/B2 0,0–0,3, C1 0,1–0,9 | Ohne Wechsel steht der Sieger früh fest. |
| Siege Neuling | 2–25 % | 6–10 % | B1/B2/C1 0 % | Untergrenze: Neulinge gewinnen manchmal. Obergrenze fair: Können muss zählen (EXP-007: Außenseiter über fair = „Geschick zählt kaum“). |
| Siege Profi | ≥ 25 % | 34–72 % | – | Gegenstück: Wer besser spielt, gewinnt mindestens den fairen Anteil. |
| Eindringling | ≤ 1,50 | höchstens 1,54 (Wackelturm „gierig“; Quote im 95-%-Bereich der Grenze, keine Strategie gewinnt gegen alle, EXP-039) | EXP-007 B2 „gierig“ 1,97–2,75, A4 Raufbold ≥ 1,04 gegen alle | Eine Strategie, die die normale Spielweise um die Hälfte übertrifft, ist dominant. Leichte Vorteile (1,1–1,3) sind gewollte Taktik. |

**Stichprobe und Rauschen:** In CI misst jedes Spiel nur eine Stichprobe (`ciSeeds`: 60 bei reiner Logik, 12 bzw. 8 bei Havok-Spielen), damit die Prüfung unter 10 s je Spiel bleibt. Quoten (Gleichstand, Siege, Eindringling) gelten deshalb erst als verletzt, wenn ihr ganzer 95-%-Vertrauensbereich (Wilson) jenseits der Schwelle liegt; Mittelwerte (Abstand, Führungswechsel) werden direkt verglichen. Bei den Havok-Spielen findet die Stichprobe nur grobe Verstöße; maßgeblich ist der Prüfbericht mit 200 Seeds je Tisch, der dieselbe Regel nutzt.

**Ausnahmen** stehen am Harness (`exceptions` mit Kennzahl, Wert und Begründung ≥ 40 Zeichen) und gehören in den Katalog-Eintrag des Spiels. Aktuell keine.

- **Wackelturm** hatte bis 2026-11-21 Ausnahmen für `maxNoviceWins` (32 %) und `minProWins` (17 %). `CHAOS-215` (EXP-039) hat gezeigt, dass es ein Bot-Artefakt war: Im Bot-Modell aus EXP-007 liefen Geschickte mit mehr Abstand zur Kippgrenze und bremsten früher, also langsamer statt sicherer. Mit dem Modell „Kippgefühl wächst mit Geschick“ gewinnt der Neuling 10 %, der Profi 44 %; die Ausnahmen sind entfernt.

### Bots je Spiel

`harnesses.ts` verbindet die vorhandenen Experiment-Bots mit der Vorlage:

| Spiel | Bots | Können Profi / Normal / Neuling | Eindringlinge |
|---|---|---|---|
| Sockenregen | `SockenregenBot` (EXP-005) auf der echten Logik | Profile aus EXP-005 | Dauerdrücken (Hechtsprung, sobald bereit) |
| Kuckucks-Klatsche | `simulateKuckucksKlatsche` (EXP-016) | Profile aus EXP-005 | Dauerklatscher, Raffzahn, brav |
| Wackelturm | `playWackelturm` (EXP-007) mit Bot-Modell `KIPPGEFUEHL_BOT_MODEL` (EXP-039), normale Spielweise „zufällig“ | Geschick 0,9 / 0,6 / 0,2 | Raufbold (rempelt immer), gierig, vorsichtig |
| Pudding-Gerangel | `wackelBot` (EXP-006) auf dem echten Modul (Havok, headless, `havokHarness`) | `SKILLS` aus EXP-006 + Profi (plant alle 6 Schritte, Streuung 0,12) | Dauerrempler |
| Krümel-Kehraus | `simulateKruemel` R3 (EXP-023, Havok, headless) | wie Pudding-Gerangel | Dauerrempler, Torsteher, Raufbold |

| Eiswürfel-Sumo | `sumoDecision` auf dem echten Modul (Havok, headless, `havokHarness`) | `PAWN_BOT_SKILLS` | Dauerrempler, Mittelsteher |

Neue Spiele auf dem Baukasten (`CHAOS-83`) binden ihre Bots über dessen Bot-Profile an; sie brauchen dann nur einen kurzen Harness-Eintrag: `kitHarness` aus dem `BotMatchAdapter` (reine Logik), `havokHarness` für Havok-Spiele (echtes Modul headless, Entscheid je Platz und Strategie, CHAOS-241).

### Einer gegen alle (CHAOS-110)

Spiele mit der Spielform `1v3` haben zwei verschiedene Rollen. Ein Tisch „jeder gegen jeden“ sagt darüber nichts, deshalb messen sie mit `checks/soloFairness.ts` (Einträge in `soloHarnesses.ts`, Test `solo.test.ts`) nach Seiten. Der Platz der Einzelnen wechselt mit jedem Seed.

| Kennzahl | Schwelle | Begründung |
|---|---|---|
| Einzelne gewinnt gegen drei | 35–55 % | Akzeptanzkriterium aus CHAOS-110; Unentschieden zählen halb. |
| … gegen zwei | 30–65 % | Ersatzform zu dritt: gleiche Mitte, etwas mehr Spiel, weil sie seltener vorkommt. |
| … gegen eine Person | 30–70 % | Ersatzform zu zweit, ebenso. |
| Unentschieden, Abstand der Seiten, Führungswechsel | ≤ 25 %, ≤ 45 %, ≥ 1,0 | wie oben, nur je Seite statt je Person |
| Können allein und zu dritt | ≥ 10 Prozentpunkte | Siegquote mit Profi minus Siegquote mit Neuling. Beide Rollen sollen belohnen, wer besser spielt. |
| Eindringling | ≤ 1,50 | wie oben, in beiden Rollen gemessen |
| Langsame Leitung | > 0,60 | Eine Person ist 100 ms später dran. Ihre Seite behält mindestens 60 % ihres üblichen Punkteanteils. |

**Rauschen:** Bei Quoten zählt wieder der ganze 95-%-Bereich. Bei Können und Eindringlingen, wo zwei Quoten verrechnet werden, wird ein Zuschlag von 1/√n abgezogen (beim Eindringling das Anderthalbfache). Ein Wert knapp unter der Schwelle kann deshalb noch bestehen.

**Warum die langsame Leitung anders gemessen wird:** `latency.test.ts` vergleicht Siegquoten. Hier sammeln beide Seiten viele Punkte und liegen eng beieinander, darum kippt die Siegquote schon bei kleinen Unterschieden ganz. Der Punkteanteil zeigt, wie sehr die Leitung wirklich stört. Er ist milder und sagt nicht, wie viele Partien dadurch anders ausgehen.

**KI-Stärke:** `botStrength.test.ts` lässt eine starke gegen eine schwache Seite spielen, abwechselnd in beiden Rollen (64 Seeds). Schwer gewinnt mindestens 65 %, mittel mehr als die Hälfte.

**Nur leichte KI-Spieler (CHAOS-265):** Bei Kegelriese und Schneefestung prüft `solo.test.ts` zusätzlich, dass die Einzelne auch dann 30 bis 65 % der Partien gewinnt (100 Seeds im echten Modul). `SOLO_SEEDS` druckt die Quote auf allen drei Stufen für jedes Spiel.

### Zwei gegen zwei (CHAOS-111)

Spiele mit der Spielform `2v2` messen mit `checks/pairFairness.ts` (Einträge in `pairHarnesses.ts`, Test `pair.test.ts`) nach Seiten, zu viert, zu dritt und zu zweit.

| Kennzahl | Schwelle | Begründung |
|---|---|---|
| Erste Seite gewinnt 2 gegen 2 | 40–60 % | Beide Hälften des Felds sind gleich gut; Unentschieden zählen halb. |
| … 1 gegen 1 | 38–62 % | Ersatzform zu zweit, ebenso. |
| Allein gegen zwei | 30–65 % | Ersatzform zu dritt, wie bei „Einer gegen alle“. |
| … unter Neulingen und unter Profis | 20–80 % | Der Ausgleich für die Einzelperson soll auf keiner Stufe kippen. |
| Unentschieden, Abstand der Seiten, Führungswechsel | ≤ 25 %, ≤ 45 %, ≥ 1,0 | wie oben, nur je Seite |
| Können | ≥ 10 Prozentpunkte | Siegquote mit zwei Profis minus Siegquote mit zwei Neulingen |
| Eine Person tut nichts | ≤ 45 % Siege, ≥ 0,25 des Punkteanteils | Mitmachen lohnt sich, aber das Spiel steht nicht still, wenn jemand das Handy weglegt. |
| Eindringling | ≤ 1,50 | Eine Person spielt stur, die andere normal. |
| Langsame Leitung | > 0,60 | Eine Person ist 100 ms später dran, gemessen am Punkteanteil ihrer Seite wie oben. |

Rauschen wird wie bei „Einer gegen alle“ abgezogen. Die Bots handeln in der Reihenfolge der Plätze wie im echten Spiel; nach Seiten sortiert hätte eine Seite einen kleinen Vorteil. In `botStrength.test.ts` spielt ein starkes Paar gegen ein schwaches, und wer mit wem spielt, wechselt je Seed.

### Gemeinsam gegen das Chaos (CHAOS-112)

Koop-Spiele werden einzeln gewertet. Sie halten deshalb alle Schwellen der Bot-Fairness wie jedes andere Spiel ein. Dazu misst `checks/coopFairness.ts` (Einträge in `coopHarnesses.ts`, Test `coop.test.ts`), ob das gemeinsame Ziel passt und ob sich Trittbrettfahren lohnt. Gerechnet wird in Münzen: Platzprämie 12/9/6/3 mal erreichte Stufe geteilt durch 3.

| Kennzahl | Schwelle | Begründung |
|---|---|---|
| Mittlere Stufe zu zweit, zu dritt und zu viert | 1,2–2,7 | Erreichbar, aber nicht geschenkt; die Ziele hängen an der Personenzahl. |
| Häufigste Stufe zu viert | ≤ 85 % | Sonst ist das Ergebnis vorher klar. |
| Vier Neulinge | ≥ 0,6 | Auch wer zum ersten Mal spielt, bekommt meistens Münzen. |
| Profis minus Neulinge | ≥ 0,25 Stufen | Können bringt die Gruppe weiter. |
| Eine Person tut nichts: ihre Münzen | ≤ 50 % vom Mitspielen | **Trittbrettfahrer-Test:** Nichtstun darf sich nicht lohnen. |
| … Stufe der Gruppe | ≥ 0,5 | Fehlt jemand, sind die anderen nicht verloren. |
| Eindringling, in Münzen | ≤ 1,40 | Auch wer stur nur an sich denkt, verdient nicht viel mehr als normale Mitspielende. |
| Langsame Leitung | ≥ 0,60 | Punkteanteil einer Person mit 100 ms Verzögerung im Verhältnis zum fairen Anteil. |

Rauschen wird wie oben abgezogen. In `botStrength.test.ts` laufen Koop-Spiele als normales Duell, denn am Ende zählt, wer am meisten beigetragen hat. Weil je zwei gleich starke Bots dort auf den Plätzen 1 und 3 oder 2 und 4 sitzen, sollten sich in einem Spiel mit festen Plätzen nicht genau diese beiden gegenüberstehen (Ballon am Seil).

### Prüfbericht

```sh
PRUEFBERICHT=1 pnpm exec vitest run packages/minigames/src/checks --silent=false
```

misst alle Spiele der Rotation mit 200 Seeds je Tisch (`FAIRNESS_SEEDS` ändert das) und schreibt [`pruefbericht.md`](pruefbericht.md): Kennzahlen je Spiel, Ergebnis mit Ausnahmen, Eindringling je Strategie, Vielfalts-Steckbriefe. Dauer ≈ 4 min (Havok-Spiele 70–170 s). Mit `PRUEFBERICHT_NUR=<id>` nur ein Spiel, Ausgabe auf der Konsole – die Zeile gehört in den Katalog-Eintrag.

Die Bots sind Annahmen über Couch-Spieler, nicht gemessen. Die Prüfung findet unfaire oder früh entschiedene Spiele; ob ein Spiel Spaß macht, zeigen erst Menschen (Daumen-Bewertung, CHAOS-87).

## 3. Vielfalt (Auflage aus dem Konzept-Gate)

Jedes Spiel hat einen Vielfalts-Steckbrief aus dem Baukasten (`CHAOS-83`, ADR-021): Typ `Steckbrief` und Wertelisten in `packages/minigame-kit/src/steckbrief.ts`, Daten in `packages/minigames/src/steckbriefe.ts`. Sieben Merkmale zählen (`STECKBRIEF_MERKMALE`): Kernverb, Ziel, Arena, Kamera, Bedienung, Spielform, Tempo. Der Ort zählt nicht, weil Optik allein kein neues Spiel macht. Dass jedes Spiel einen Steckbrief hat und die Bedienung zu `info.controls` passt, prüft `steckbriefe.test.ts`.

**Regel** (`checks/variety.ts`): Ein Spiel muss sich von **jedem** anderen Spiel der Rotation in mindestens `MIN_DIFFERENCES` = 3 Merkmalen unterscheiden. Geprüft wird jedes Paar und nicht nur das ähnlichste Spiel; sonst könnte eine Ausnahme für ein Paar ein zweites, ebenso nahes Spiel verdecken. Bei einem Verstoß nennt der Test das zu ähnliche Spiel und die gleichen Merkmale. Ausnahmen stehen in `VARIETY_EXCEPTIONS` (Spiel, ähnliches Spiel, Begründung) und brauchen einen Satz im Katalog-Eintrag, warum sich die Spiele trotzdem verschieden anfühlen. Spiele außerhalb der Rotation (Pump-Parade, das Muster „Hallo Baukasten“) prüft die Regel nicht.

Heute liegt der kleinste Abstand bei 3, und zwar dreimal: zwischen Sockenregen, Pudding-Gerangel und Krümel-Kehraus. Alle fünf Spiele haben dasselbe Ziel („meiste“) und dieselbe Spielform (FFA), drei davon dieselbe Bedienung (SA). Neue Spiele sollten deshalb bei Ziel, Spielform oder Bedienung abweichen, sonst wird der Mindestabstand eng.

## 4. Screenshots

`m3-minispiele-bild.spec.ts` erzeugt je Spiel der Rotation zwei Baselines ohne Extra-Code:

- `minispiel-<id>-intro`: Anleitungskarte vor dem Start (lokaler Ablauf `flow=1`, Seed 7, vier Spieler). Vorher prüft `expectStableWrapping`, dass kein Anleitungstext an einer Umbruchkante steht.
- `minispiel-<id>`: Spielszene nach genau 2 s.

Neues Spiel: unter Linux `pnpm test:e2e m3-minispiele-bild --update-snapshots=missing`, die neuen PNGs ansehen, einchecken (siehe `docs/testing.md`, Screenshot-Baselines).

**Gefunden beim Einführen (CHAOS-84):** Die Anleitungszeile „Lauf unter die Schatten und fang die Socken. Gold zählt 3.“ (58 Zeichen) lag bei 30 px Schrift genau an der Umbruchkante der Karte; erlaubt sind 64 Zeichen. Die Anleitungsschrift ist jetzt 26 px (`.minigame-instructions li`), damit 64-Zeichen-Zeilen einzeilig bleiben.

## 5. Darstellung im Apple-Host

Der native Host (Mac, Apple TV) zeichnet ein Minispiel aus dem, was die Headless-Bühne exportiert: Körper mit echter Geometrie, Figuren als USDZ, Kamera, Kulisse, Effekte (ADR-019 Nachtrag 5 und 7). `darstellung.test.ts` spielt jedes Modul 8 s lang in genau diesem Pfad (vier Spieler, Stick kreist, A und B im Wechsel) und scheitert bei:

- **Körper ohne Geometrie:** Swift zeigte dann nur Kugel, Quader oder Zylinder. Die Meldung nennt die Rolle bzw. den Mesh-Namen.
- **Bewegt ohne Rolle:** ein Körper ohne `markVisual`, der sich bewegt, dreht, skaliert, auftaucht oder verschwindet. Abhilfe: Wurzelknoten mit `markVisual(node, rolle, schlüssel)` oder `stage.node(name, rolle)` kennzeichnen. Ungekennzeichnetes ist Kulisse und muss stillstehen.
- **Am Export vorbei:** Partikelsysteme, Sprites, GUI-Ebenen, Linien-Meshes, Texturen. Für Effekte gibt es `ctx.fx.burst`, für Text das HUD des Hosts.

Laufzeit: alle Module zusammen unter 2 s. Der Test prüft die eigene Prüffunktion an einem absichtlich kaputten Mini-Spiel.

**Gefunden beim Einführen (CHAOS-154):** Das erste Bild nach dem Aufbau zeigte statische Teile im Ursprung und ohne Skalierung (veraltete Weltmatrix in derselben Render-ID), behoben in `apps/apple-host/src/stage.ts`. Ohne Rolle bewegten sich die Ballons der Pump-Spiele und die Sterne der Kuckucks-Klatsche.
