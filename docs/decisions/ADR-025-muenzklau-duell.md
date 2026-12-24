# ADR-025: Münzklau als Drück-Duell auf dem Brett

**Status:** Angenommen
**Datum:** 2026-12-24
**Aufgabe:** CHAOS-262
**Betroffene Annahmen:** ADR-011 (Brettspiel, Reaktionsfenster), ADR-020 (KI-Spieler), EXP-004 (Reaktionsfenster)

## Kontext

Ruben nach dem Spielen: „Münzklauen auch minigame oder so auf der Karte man muss ganz schnell drücken und der andere abwehren“. Bisher drückte nur das Opfer einmal („Schild!“ oder „Festhalten!“), der Dieb schaute zu.

Die Minispiele vermeiden reines Fingerrennen (`docs/minigames/README.md`). Hier ist schnelles Drücken ausdrücklich gewollt; die Regel für Minispiele bleibt.

## Entscheidung

1. **Ablauf:** Nach der Zielwahl 2 s Ansage, 4 s Drücken, kurzes Ergebnis, dann würfelt der Dieb weiter. Beide drücken A. Alles läuft auf dem Brett, ohne Szenenwechsel und ohne Anleitung.
2. **Wertung:** Einsatz ist der bisherige Klau-Betrag (höchstens der Beutel des Opfers). Bei Gleichstand wechselt die Hälfte, der relative Vorsprung verschiebt den Anteil (`leadFactor` 2, EXP-057), gerundet zugunsten des Opfers. Drückt der Dieb nie, bekommt er nichts. Bei leerem Beutel gibt es kein Duell.
3. **Schild:** Wer einen hat, beendet das Duell mit B sofort und ohne Verlust, auch schon in der Ansage.
4. **Obergrenze:** Es zählen höchstens 14 Drücker je Sekunde (Vorrat 5 für gebündelte Netzpakete). Trommeln mit der ganzen Hand oder ein Skript bringt nichts darüber hinaus.
5. **Zustand:** Die Phase bleibt `reaction-window`, aber ohne Prompt; der Stand steht in `GameState.duel`. Die Eingabe ist das vorhandene `press` (`a`, `b`). Regel `rules.items.stealDuel`, in `DEFAULT_RULES` aus, damit Seeds und ältere Experimente gleich bleiben; Server und Apple-Host schalten sie ein. `MUENZKLAU_DUELL=aus` bzw. `--muenzklau-duell=aus` bringt das alte Fenster zurück.
6. **Protokoll (v4-Nachtrag, additiv):** `BoardView.duel`, `ControllerBoardInfo.duel`, Ereignisse `duel-opened` und `duel-resolved`. Danach folgt wie bisher `coins-stolen` oder `item-used`.
7. **KI:** Der Plan (Zeiten der Drücker, Schild) steht beim Öffnen fest und hängt nur an den Zufallsströmen des Platzes. Tempo 4 / 5,5 / 7 je Sekunde (leicht / mittel / schwer).
8. **„Mehr Zeit zum Reagieren“** verlängert die Ansage, nicht das Drücken.

## Betrachtete Alternativen

| Alternative | Warum nicht |
|---|---|
| Eigenes Minispiel mit Szenenwechsel | Zwei von vier Personen warten, dazu Laden und Anleitung für vier Sekunden Spiel. „Auf der Karte“ war der Wunsch. |
| Sieger bekommt alles | Ein Drücker Unterschied entschiede über den ganzen Betrag, und die schnellere Leitung hätte mehr davon. |
| Neue Phase `steal-duel` | Ältere Controller und Hosts kennen sie nicht; `reaction-window` hat dieselben Folgen (Pause, Trennung, Kamera). |

## Folgen

- Ältere iPhone-Apps kennen `board.duel` nicht und zeigen nur die Knöpfe A und B. Aus dem Code gelesen, nicht mit einer alten App ausprobiert.
- Drücker, die nach dem Ende ankommen, zählen nicht; es gibt keine Nachfrist. Bei 100 ms Verzögerung gehen so etwa die letzten 0,1 s verloren.
- Wer schnell tippt, ist im Vorteil. Bei 9 statt 6 Drückern je Sekunde steigt die Siegquote zu viert von 24 % auf 31 % (EXP-057, Bots).
- Ob es Spaß macht und ob die Daumen nach vier Sekunden reichen, zeigt nur das Spielen (Gerätecheckliste §60).
