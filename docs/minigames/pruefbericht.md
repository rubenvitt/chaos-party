# Prüfbericht Minispiele

Erzeugt von `packages/minigames/src/checks/checks.test.ts` (CHAOS-84) mit 200 Seeds je Tisch. Regeln, Tische und Begründung der Schwellen: [`pruefungen.md`](pruefungen.md). Neu erzeugen:

```sh
PRUEFBERICHT=1 pnpm exec vitest run packages/minigames/src/checks --silent=false
```

## Bot-Fairness

| Spiel | Seeds | Gleichstand P1 (≤ 25 %) | Abstand 1–2 (≤ 45 %) | Führungswechsel (≥ 1,0) | Siege Neuling (2 %–25 %) | Siege Profi (≥ 25 %) | Eindringling max. (≤ 1,50) | Rechenzeit s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sockenregen | 200 | 12 % | 17 % | 2,9 | 6 % | 72 % | 0,35 (Dauerdrücken (Hechtsprung)) | 1,9 |
| pudding-gerangel | 200 | 12 % | 8 % | 6,9 | 7 % | 34 % | 0,35 (Dauerrempler) | 52,6 |
| wackelturm | 200 | 9 % | 14 % | 6,2 | 10 % | 44 % | 1,54 (gierig (7–10 Törtchen)) | 3,1 |
| kuckucks-klatsche | 200 | 10 % | 15 % | 3,8 | 8 % | 53 % | 1,12 (Raffzahn (klaut alles)) | 0,4 |
| kruemel-kehraus | 200 | 21 % | 19 % | 2,2 | 7 % | 37 % | 0,98 (Dauerrempler) | 108,5 |
| toaster-timing | 200 | 5 % | 10 % | 9,2 | 8 % | 75 % | 0,00 (Dauerdrücken (Toast sofort raus)) | 0,4 |
| nussregen-netz | 200 | 1 % | 21 % | 4,9 | 18 % | 57 % | 0,00 (Dauerdrücken (immer weit schwingen)) | 1,0 |
| matschmaler | 200 | 10 % | 14 % | 17,0 | 20 % | 45 % | 0,83 (Dauerdrücken (Bauchplatscher, sobald bereit)) | 28,8 |
| rasensprenger-rodeo | 200 | 2 % | 2 % | 3,6 | 7 % | 56 % | 0,99 (Dauerdrücken (A ist ohne Wirkung)) | 8,2 |
| schnapp-den-kaese | 200 | 6 % | 15 % | 5,9 | 11 % | 44 % | 0,76 (Greift beim Zucken) | 0,6 |
| eiswuerfel-sumo | 200 | 3 % | 20 % | 2,0 | 5 % | 39 % | 0,55 (Dauerrempler) | 37,4 |
| bienenstock-honig | 200 | 2 % | 13 % | 5,7 | 7 % | 51 % | 0,92 (Dauerdrücken (nur zapfen)) | 1,1 |
| drei-tueren | 200 | 3 % | 40 % | 1,1 | 21 % | 35 % | 1,15 (Stur (immer dieselbe Tür)) | 0,6 |
| gluehwuermchen-glas | 200 | 5 % | 15 % | 4,1 | 4 % | 93 % | 0,37 (Dauerdrücken (Deckel)) | 6,4 |
| pilzpfluecker | 200 | 4 % | 22 % | 3,9 | 4 % | 58 % | 1,30 (Hastig (pflückt sofort)) | 2,9 |
| kruemelkarussell | 200 | 4 % | 15 % | 4,5 | 12 % | 51 % | 0,92 (Dauerdrücken (ohne Wirkung)) | 3,4 |
| magnet-maeuse | 200 | 7 % | 25 % | 13,4 | 10 % | 56 % | 0,59 (Dauerdrücken (Umpolen)) | 13,3 |
| beeren-rally | 200 | 0 % | 11 % | 7,5 | 4 % | 49 % | 0,00 (Dauerdrücken (Werfen und Leeren)) | 2,5 |
| seifenblasen-platzer | 200 | 9 % | 12 % | 6,6 | 6 % | 68 % | 0,91 (Spielverderber) | 1,3 |
| goldfisch-teich | 200 | 4 % | 19 % | 3,7 | 18 % | 45 % | 0,92 (Gierig (ab 1)) | 2,6 |
| sternschnuppen | 200 | 7 % | 15 % | 4,1 | 3 % | 86 % | 0,92 (Dauerdrücken (ohne Wirkung)) | 3,7 |
| kirschbaum-ruetteln | 200 | 10 % | 14 % | 3,7 | 5 % | 42 % | 0,30 (Schnorrer (rüttelt nie)) | 11,4 |
| kegelkugel-allee | 200 | 1 % | 21 % | 3,7 | 15 % | 42 % | 0,97 (Dauerdrücken (Hüpfen)) | 3,5 |
| pendel-parade | 200 | 9 % | 22 % | 2,4 | 7 % | 74 % | 1,12 (Dauerdrücken (ohne Wirkung)) | 2,9 |
| igel-kreuzung | 200 | 7 % | 22 % | 5,2 | 14 % | 65 % | 0,04 (Dauerdrücken (Einrollen)) | 10,5 |
| pfannkuchen-wende | 200 | 11 % | 9 % | 3,9 | 4 % | 83 % | 0,03 (Dauerdrücken (Springen)) | 2,5 |
| boden-ist-brei | 200 | 4 % | 4 % | 3,2 | 3 % | 59 % | 0,22 (Drängler (vollstes Kissen)) | 5,7 |
| gewitterwolke | 200 | 10 % | 17 % | 6,4 | 8 % | 77 % | 0,99 (Dauerdrücken (Blitz)) | 5,7 |
| saugroboter-sog | 200 | 5 % | 24 % | 4,6 | 10 % | 67 % | 1,02 (Dauerdrücken (ohne Wirkung)) | 6,6 |
| eiszapfen-tauwetter | 200 | 13 % | 10 % | 1,5 | 17 % | 35 % | 1,18 (Dauerdrücken (ohne Wirkung)) | 17,4 |
| tortenschleuder | 200 | 3 % | 25 % | 7,0 | 7 % | 83 % | 0,08 (Einigler (Deckel immer oben)) | 1,6 |
| wackelfloss | 200 | 17 % | 14 % | 2,5 | 2 % | 81 % | 0,11 (Dauerdrücken (Festkrallen antippen)) | 6,5 |
| kissenburg | 200 | 7 % | 19 % | 3,4 | 3 % | 72 % | 0,68 (Dauerdrücken (schwache Würfe)) | 3,8 |
| huepfburg-hoppla | 200 | 4 % | 22 % | 2,4 | 10 % | 32 % | 0,70 (Fluggast (plumpst nie)) | 2,9 |
| pinguin-kegeln | 200 | 4 % | 14 % | 6,2 | 13 % | 50 % | 1,21 (Flipperkugel (nur Bande zu Bande)) | 8,5 |
| spieluhr-tanzflaeche | 200 | 6 % | 23 % | 2,8 | 7 % | 47 % | 1,21 (Dauerdrücken (Rempeln)) | 4,9 |
| melonen-rodeo | 200 | 9 % | 8 % | 6,4 | 13 % | 51 % | 0,84 (Dauerdrücken (Schub)) | 6,1 |
| wippen-streit | 200 | 5 % | 23 % | 4,4 | 11 % | 54 % | 0,87 (Dauerdrücken (Schubsen)) | 2,9 |
| teppich-zieher | 200 | 4 % | 13 % | 3,9 | 12 % | 66 % | 1,35 (Brav (zieht nie)) | 6,4 |
| badewannen-wellen | 200 | 7 % | 30 % | 2,3 | 22 % | 35 % | 0,04 (Dauerdrücken (Bauchklatscher)) | 37,1 |
| specht-trommel | 200 | 2 % | 9 % | 11,8 | 3 % | 93 % | 0,01 (Einhändig (nur A)) | 1,8 |
| frosch-chor | 200 | 6 % | 4 % | 17,7 | 5 % | 44 % | 0,53 (Kurzatmig (hält nie)) | 1,6 |
| schlangen-seilspringen | 200 | 9 % | 11 % | 2,8 | 6 % | 95 % | 0,28 (Metronom (ignoriert Finten)) | 0,8 |
| waescheleine | 200 | 10 % | 4 % | 20,7 | 3 % | 89 % | 0,17 (Dauerdrücken (Klammern ins Leere)) | 1,8 |
| raupen-metronom | 200 | 0 % | 4 % | 25,7 | 4 % | 81 % | 0,00 (Dauerdrücken (beide Seiten)) | 1,0 |
| zwoelf-uhr-stopp | 200 | 5 % | 18 % | 4,0 | 9 % | 92 % | 0,78 (Immer die letzte Zwölf) | 1,2 |
| glockenspiel-kette | 200 | 9 % | 5 % | 15,0 | 2 % | 74 % | 0,00 (Dauerdrücken (wildes Läuten)) | 1,3 |
| kanu-paddel | 200 | 0 % | 2 % | 10,6 | 8 % | 69 % | 0,69 (Sturer Wechsel ohne Lenken) | 2,5 |
| eichhoernchen-schanze | 200 | 3 % | 7 % | 10,7 | 3 % | 93 % | 0,00 (Dauerdrücken (zu früher Absprung)) | 0,8 |
| maulwurf-beet | 200 | 18 % | 8 % | 1,6 | 6 % | 41 % | 0,01 (Dauerdrücken (haut blind)) | 1,4 |
| wasserpistolen-duell | 200 | 16 % | 10 % | 4,5 | 5 % | 75 % | 0,38 (Spritzt bei jedem Wort) | 1,0 |
| ampel-raser | 200 | 0 % | 3 % | 5,2 | 10 % | 37 % | 0,11 (Brav (fährt nur bei Grün)) | 1,4 |
| farbklatsch | 200 | 19 % | 11 % | 5,2 | 7 % | 69 % | 0,00 (Dauerdrücken (A und B zugleich)) | 0,8 |
| fliegenklatsche | 200 | 8 % | 16 % | 4,6 | 8 % | 95 % | 0,41 (Dauerdrücken (haut ständig)) | 3,4 |
| popcorn-topf | 200 | 7 % | 9 % | 10,1 | 8 % | 85 % | 0,00 (Dauerdrücken (Deckel klappert)) | 2,6 |
| eulen-starren | 200 | 7 % | 14 % | 1,4 | 17 % | 44 % | 0,38 (Stur (blinzelt nie)) | 1,1 |
| tierfoto | 200 | 2 % | 18 % | 3,5 | 17 % | 39 % | 0,65 (Knipser (sobald im Rahmen)) | 1,0 |
| heisse-kartoffel | 200 | 7 % | 23 % | 5,0 | 12 % | 38 % | 1,39 (Gierig (wartet auf Stufe 5)) | 1,2 |
| luftmatratze | 200 | 18 % | 3 % | 24,4 | 4 % | 73 % | 0,00 (Dauerdrücken (halbe Hübe)) | 1,3 |
| kurbelradio | 200 | 4 % | 4 % | 4,0 | 1 % | 81 % | 1,07 (Dauerdrücken (ohne Wirkung)) | 4,0 |
| muehlrad-mehl | 200 | 1 % | 9 % | 10,7 | 4 % | 83 % | 0,49 (Gierig (ab 95)) | 1,0 |
| marshmallow-feuer | 200 | 9 % | 7 % | 8,9 | 5 % | 93 % | 0,04 (Pustet stur im Takt) | 2,0 |
| ruebenziehen | 200 | 0 % | 4 % | 10,0 | 2 % | 84 % | 0,21 (Zieht sauber, hört nie auf) | 1,0 |
| schaumschlaeger | 200 | 5 % | 7 % | 1,2 | 17 % | 35 % | 1,11 (Dauerdrücken (ohne Wirkung)) | 2,9 |
| zaehneputz-wette | 200 | 6 % | 10 % | 9,0 | 4 % | 82 % | 1,00 (Dauerdrücken (ohne Wirkung)) | 5,4 |
| heissluft-korridor | 200 | 2 % | 7 % | 3,7 | 5 % | 47 % | 0,00 (Dauerdrücken (Brenner stottert)) | 2,1 |
| wasserbomben | 200 | 1 % | 11 % | 10,4 | 11 % | 49 % | 0,47 (Wirft blind mit 90 %) | 1,3 |
| kreisel-kampf | 200 | 4 % | 23 % | 3,2 | 21 % | 49 % | 1,08 (Dauerdrücken (ohne Wirkung)) | 2,3 |
| dosen-roboter | 200 | 1 % | 20 % | 4,2 | 3 % | 53 % | 0,14 (Dauerdrücken (zielt nie)) | 4,6 |
| schneeball-fort | 200 | 11 % | 18 % | 3,9 | 12 % | 48 % | 0,68 (Wirft nur Riesenbälle, weicht nie aus) | 9,1 |
| giesskannen-garten | 200 | 9 % | 4 % | 14,0 | 4 % | 66 % | 0,15 (Lässt das Wasser immer laufen) | 8,9 |
| frisbee-hund | 200 | 4 % | 19 % | 5,5 | 3 % | 73 % | 0,87 (Dauerdrücken (nie eine Kurve)) | 28,8 |
| kaktus-darts | 200 | 14 % | 29 % | 1,7 | 6 % | 56 % | 1,20 (Wirft nur auf die teuerste Farbe) | 2,2 |
| tomaten-torwand | 200 | 10 % | 5 % | 14,6 | 2 % | 66 % | 0,00 (Dauerdrücken (Tomate im Gesicht)) | 3,3 |
| angel-auswurf | 200 | 0 % | 23 % | 4,6 | 10 % | 50 % | 0,11 (Wirft immer weit) | 3,2 |
| papierflieger-post | 200 | 2 % | 20 % | 4,3 | 7 % | 60 % | 0,63 (Zielt direkt auf den Kasten) | 10,3 |
| kirschkern-spucken | 200 | 5 % | 11 % | 7,8 | 10 % | 48 % | 0,06 (Dauerdrücken (flach und schwach)) | 3,2 |
| wuerstchenkanone | 200 | 0 % | 16 % | 2,5 | 13 % | 55 % | 0,99 (Dauerdrücken (stellt nie nach)) | 2,3 |
| tablett-kellner | 200 | 0 % | 16 % | 5,7 | 17 % | 33 % | 1,05 (Dauerdrücken (ohne Wirkung)) | 13,8 |
| steinmaennchen | 200 | 3 % | 11 % | 9,2 | 11 % | 36 % | 1,05 (Legt alles flach in die Mitte) | 12,9 |
| seiltanz | 200 | 0 % | 6 % | 4,4 | 11 % | 51 % | 1,09 (Dauerdrücken (rüttelt ständig)) | 2,0 |
| kartenhaus | 200 | 11 % | 18 % | 8,2 | 10 % | 49 % | 0,85 (Niest, sobald es geht) | 2,1 |
| vier-arm-waage | 200 | 4 % | 22 % | 2,3 | 11 % | 46 % | 0,83 (Dauerdrücken (erste Schale am Weg)) | 9,6 |
| neige-labyrinth | 200 | 13 % | 10 % | 4,6 | 6 % | 68 % | 1,08 (Dauerdrücken (ohne Wirkung)) | 27,0 |
| jonglier-robo | 200 | 3 % | 8 % | 20,1 | 3 % | 85 % | 0,00 (Dauerdrücken (greift ins Leere)) | 7,2 |
| stelzenlauf | 200 | 10 % | 5 % | 8,9 | 5 % | 77 % | 0,58 (Tippt stur im Takt abwechselnd) | 2,0 |
| spielzeugkran | 200 | 3 % | 15 % | 8,1 | 12 % | 57 % | 0,00 (Dauerdrücken (lässt sofort los)) | 26,8 |
| katzenbrett | 200 | 19 % | 4 % | 3,6 | 7 % | 26 % | 0,00 (Dauerdrücken (tippt nur kurz)) | 3,0 |
| schneckenrennen | 200 | 0 % | 3 % | 10,2 | 9 % | 65 % | 1,14 (Dauerdrücken (kriecht stur)) | 4,0 |
| bach-huepfen | 200 | 0 % | 7 % | 3,1 | 5 % | 79 % | 0,03 (Dauerdrücken (springt geradeaus)) | 12,0 |
| rolltreppen-chaos | 200 | 0 % | 11 % | 2,7 | 7 % | 51 % | 0,92 (Dauerdrücken (ohne Wirkung)) | 3,6 |
| kletterbaum | 200 | 0 % | 9 % | 7,6 | 3 % | 68 % | 0,30 (Dauerdrücken (klammert sich fest)) | 7,7 |
| ameisenstrasse | 200 | 0 % | 9 % | 3,1 | 13 % | 43 % | 1,05 (Dauerdrücken (ohne Wirkung)) | 24,3 |
| klopapier-abhang | 200 | 0 % | 1 % | 14,5 | 15 % | 36 % | 0,96 (Dauerdrücken (ohne Wirkung)) | 17,8 |
| wasserrutsche | 200 | 0 % | 10 % | 4,1 | 14 % | 43 % | 1,02 (Dauerdrücken (ohne Wirkung)) | 4,1 |
| gartenparcours | 200 | 0 % | 1 % | 11,0 | 7 % | 61 % | 0,78 (Rennt innen und springt pausenlos) | 11,9 |
| krebsgang | 200 | 0 % | 2 % | 9,1 | 4 % | 75 % | 1,05 (Dauerdrücken (ohne Wirkung)) | 8,2 |
| aufzieh-wettlauf | 200 | 0 % | 5 % | 11,2 | 12 % | 59 % | 0,21 (Zieht immer sehr fest auf) | 1,9 |
| fasslaeufer | 200 | 0 % | 0 % | 16,5 | 14 % | 62 % | 0,11 (Bremst nie, springt beim ersten Grün) | 3,4 |
| huetchen-huhn | 200 | 5 % | 23 % | 1,2 | 19 % | 34 % | 1,07 (Dauerdrücken) | 5,1 |
| spuren-im-schnee | 200 | 0 % | 9 % | 3,6 | 4 % | 77 % | 0,98 (Dauerdrücken) | 1,4 |
| murmelbahn-merken | 200 | 7 % | 19 % | 3,3 | 16 % | 30 % | 0,14 (Dauerdrücken) | 1,2 |
| seerosen-paare | 200 | 0 % | 27 % | 1,9 | 14 % | 40 % | 0,90 (Dauerdrücken) | 5,0 |
| rezept-reihenfolge | 200 | 17 % | 36 % | 1,8 | 7 % | 59 % | 0,23 (Dauerdrücken) | 1,4 |
| farbraupe | 200 | 5 % | 42 % | 4,5 | 3 % | 85 % | 0,08 (Frisst nur fremde Enden) | 5,4 |
| leuchtturm-blinken | 200 | 6 % | 34 % | 1,1 | 20 % | 56 % | 0,75 (Dauerdrücken) | 1,2 |
| vogel-melodie | 200 | 11 % | 32 % | 1,1 | 20 % | 52 % | 0,95 (Dauerdrücken) | 0,9 |
| wer-fehlt | 200 | 5 % | 21 % | 1,1 | 15 % | 66 % | 0,65 (Dauerdrücken) | 0,9 |
| schattenraten | 200 | 10 % | 15 % | 1,0 | 6 % | 71 % | 1,06 (Dauerdrücken) | 2,9 |
| einkaufsliste | 200 | 11 % | 15 % | 3,8 | 4 % | 86 % | 0,00 (Rafft alles aus einer Kiste und zahlt) | 3,3 |
| schatzgrube | 200 | 2 % | 4 % | 14,8 | 16 % | 54 % | 0,00 (Dauerdrücken) | 1,5 |
| grillmeister | 200 | 5 % | 12 % | 8,9 | 7 % | 67 % | 0,62 (Dauerdrücken) | 4,5 |
| kuehlschrank-glueck | 200 | 7 % | 19 % | 1,2 | 19 % | 36 % | 0,08 (Geht nach dem ersten Happen) | 1,1 |
| ballon-ballast | 200 | 2 % | 11 % | 7,4 | 12 % | 38 % | 0,00 (Dauerdrücken) | 2,1 |
| henne-im-schlaf | 200 | 2 % | 12 % | 8,3 | 8 % | 80 % | 0,61 (Rennt immer mit vier Eiern) | 5,7 |
| klippen-bremse | 200 | 1 % | 21 % | 1,8 | 11 % | 62 % | 0,21 (Bremst immer an derselben Stelle) | 1,8 |
| brunnen-eimer | 200 | 0 % | 6 % | 14,3 | 12 % | 52 % | 0,00 (Dauerdrücken) | 1,2 |
| pinata-poker | 200 | 9 % | 35 % | 2,9 | 21 % | 36 % | 0,76 (Dauerdrücken) | 1,0 |
| nussknacker | 200 | 2 % | 20 % | 6,1 | 19 % | 43 % | 0,95 (Sichert immer nach drei Nüssen) | 1,4 |
| wackelsteg | 200 | 5 % | 6 % | 10,4 | 10 % | 81 % | 0,00 (Dauerdrücken) | 1,3 |
| knopfkante | 200 | 7 % | 12 % | 9,5 | 15 % | 40 % | 0,58 (Schnipst immer mit halber Kraft) | 8,4 |
| schere-stein-socke | 200 | 5 % | 31 % | 1,4 | 17 % | 46 % | 1,21 (Dauerdrücken) | 3,5 |
| eichel-auktion | 200 | 5 % | 35 % | 1,3 | 16 % | 47 % | 1,03 (Dauerdrücken) | 2,2 |
| fuchs-und-baue | 200 | 3 % | 15 % | 1,2 | 12 % | 57 % | 0,84 (Dauerdrücken) | 7,8 |
| kuchenmarkt | 200 | 7 % | 9 % | 1,2 | 17 % | 50 % | 0,97 (Dauerdrücken) | 3,8 |
| luegen-kiste | 200 | 6 % | 12 % | 1,3 | 20 % | 39 % | 0,98 (Dauerdrücken) | 1,7 |
| gleiche-antwort | 200 | 10 % | 15 % | 1,4 | 20 % | 42 % | 0,91 (Dauerdrücken) | 5,8 |
| huehnerleiter | 200 | 4 % | 28 % | 1,3 | 20 % | 31 % | 0,79 (Setzt sich immer ganz nach unten) | 2,4 |
| kuchen-schnapper | 200 | 8 % | 27 % | 1,2 | 17 % | 35 % | 0,46 (Dauerdrücken) | 1,5 |
| floss-fracht | 200 | 8 % | 15 % | 1,2 | 21 % | 36 % | 0,54 (Dauerdrücken) | 3,3 |
| rasenmaeher-muster | 200 | 3 % | 11 % | 5,0 | 8 % | 42 % | 0,84 (Dauerdrücken) | 4,8 |
| schneeengel | 200 | 5 % | 14 % | 4,8 | 6 % | 62 % | 0,00 (Dauerdrücken) | 8,0 |
| gartenzaun | 200 | 2 % | 25 % | 11,1 | 7 % | 74 % | 0,00 (Dauerdrücken) | 12,5 |
| wendefliesen | 200 | 5 % | 4 % | 8,1 | 9 % | 51 % | 0,94 (Dauerdrücken) | 12,8 |
| spinnennetz | 200 | 8 % | 23 % | 2,6 | 12 % | 52 % | 1,36 (Dauerdrücken) | 10,2 |
| laternen-lichter | 200 | 2 % | 15 % | 2,0 | 11 % | 62 % | 0,00 (Dauerdrücken) | 7,3 |
| domino-linien | 200 | 2 % | 15 % | 4,0 | 20 % | 50 % | 1,24 (Dauerdrücken) | 6,2 |
| beet-und-giesskanne | 200 | 14 % | 6 % | 22,6 | 12 % | 31 % | 0,00 (Dauerdrücken) | 14,9 |
| schneewalze | 200 | 4 % | 23 % | 19,7 | 18 % | 43 % | 1,24 (Immer volle Bälle) | 15,2 |
| lichterkette | 200 | 1 % | 34 % | 4,9 | 3 % | 70 % | 0,88 (Blind im Takt) | 1,7 |
| autoscooter-markt | 200 | 4 % | 25 % | 4,7 | 5 % | 31 % | 1,20 (Fährt immer auf den Nächsten zu) | 7,0 |
| einkaufswagen | 200 | 6 % | 25 % | 2,7 | 12 % | 31 % | 0,37 (Springt nie auf) | 13,0 |
| seifenkisten-hang | 200 | 0 % | 7 % | 5,1 | 9 % | 36 % | 0,93 (Dauerdrücken) | 34,6 |
| schubkarre | 200 | 6 % | 17 % | 4,1 | 12 % | 37 % | 0,96 (Dauerdrücken) | 7,8 |
| skateboard-hund | 200 | 2 % | 16 % | 6,5 | 6 % | 74 % | 0,00 (Dauerdrücken) | 1,0 |
| mini-u-boot | 200 | 3 % | 22 % | 6,0 | 8 % | 53 % | 0,96 (Dauerdrücken) | 3,7 |
| drachensteigen | 200 | 1 % | 14 % | 2,6 | 10 % | 32 % | 0,83 (Dauerdrücken) | 3,3 |
| hamsterkugeln | 200 | 5 % | 15 % | 5,1 | 8 % | 32 % | 1,06 (Will nur die goldene Nuss) | 76,0 |
| kettenkarussell | 200 | 0 % | 17 % | 3,9 | 8 % | 40 % | 0,01 (Dauerdrücken) | 3,2 |
| blasebalg-boot | 200 | 0 % | 9 % | 8,3 | 8 % | 46 % | 0,00 (Dauerdrücken) | 3,7 |
| schafe-zaehlen | 200 | 3 % | 13 % | 1,2 | 12 % | 79 % | 0,00 (Dauerdrücken) | 2,4 |
| absurde-waage | 200 | 6 % | 21 % | 1,3 | 12 % | 74 % | 0,92 (Dauerdrücken) | 1,6 |
| fehlerbild | 200 | 3 % | 17 % | 2,3 | 5 % | 72 % | 0,01 (Dauerdrücken) | 2,0 |
| groesster-kuerbis | 200 | 4 % | 15 % | 1,4 | 14 % | 46 % | 0,83 (Rennt immer zum hintersten Kürbis) | 4,9 |
| wo-knackt-es | 200 | 2 % | 17 % | 1,8 | 5 % | 88 % | 1,19 (Dauerdrücken) | 3,9 |
| pfeilwirrwarr | 200 | 9 % | 12 % | 1,3 | 4 % | 89 % | 1,02 (Dauerdrücken) | 1,8 |
| gerade-linie | 200 | 3 % | 8 % | 7,2 | 4 % | 45 % | 1,07 (Dauerdrücken) | 5,6 |
| ein-liter | 200 | 6 % | 12 % | 2,0 | 9 % | 88 % | 0,00 (Dauerdrücken) | 2,5 |
| kipppunkt | 200 | 5 % | 12 % | 1,8 | 7 % | 90 % | 0,08 (Stoppt immer genau in der Mitte) | 1,4 |
| schnecke-im-busch | 200 | 3 % | 16 % | 2,4 | 12 % | 53 % | 0,22 (Drückt sofort beim zweiten Glitzern) | 1,4 |
| pausenbrot-fabrik | 200 | 0 % | 23 % | 4,5 | 2 % | 58 % | 0,26 (Wirft nie) | 5,2 |
| schnecken-post | 200 | 0 % | 17 % | 5,9 | 6 % | 51 % | 1,06 (Jagt nur Schnecken) | 6,6 |
| eiswagen | 200 | 4 % | 7 % | 11,6 | 8 % | 53 % | 0,00 (Dauerdrücken) | 3,9 |
| sockenpaare | 200 | 7 % | 19 % | 3,2 | 4 % | 89 % | 0,00 (Dauerdrücken) | 5,1 |
| pizza-band | 200 | 4 % | 22 % | 6,0 | 10 % | 58 % | 0,01 (Wirft im festen Takt) | 2,1 |
| fundbuero | 200 | 4 % | 10 % | 8,0 | 5 % | 67 % | 0,16 (Fragt immer alles) | 5,2 |
| spielzeug-waschstrasse | 200 | 0 % | 11 % | 9,2 | 12 % | 45 % | 0,63 (Hält nie die Plane) | 8,9 |
| zoofuetterung | 200 | 7 % | 13 % | 6,7 | 2 % | 79 % | 0,50 (Tauscht nie und wirft alles) | 5,0 |
| pizzateig-wirbel | 200 | 5 % | 9 % | 9,3 | 5 % | 64 % | 0,00 (Dauerdrücken) | 1,3 |
| senf-oder-ketchup | 200 | 4 % | 5 % | 15,9 | 3 % | 85 % | 0,00 (Dauerdrücken) | 1,7 |
| arche-zimmern | 200 | 5 % | 12 % | 5,8 | 1 % | 52 % | 0,00 (Dauerdrücken) | 4,2 |
| sandburg-flut | 200 | 9 % | 10 % | 1,3 | 10 % | 34 % | 0,00 (Dauerdrücken) | 1,5 |
| ameisen-picknick | 200 | 4 % | 13 % | 6,5 | 6 % | 67 % | 1,24 (Dauerdrücken) | 16,3 |
| waesche-gewitter | 200 | 15 % | 9 % | 7,6 | 11 % | 52 % | 0,00 (Dauerdrücken) | 2,4 |
| schafe-gatter | 200 | 6 % | 20 % | 3,5 | 14 % | 64 % | 0,00 (Rennt immer) | 31,8 |
| ballon-seile | 200 | 7 % | 22 % | 3,1 | 17 % | 42 % | 0,00 (Dauerdrücken) | 2,5 |
| weichensteller | 200 | 7 % | 19 % | 3,1 | 12 % | 38 % | 0,90 (Dauerdrücken) | 2,3 |
| haengebruecke | 200 | 4 % | 6 % | 14,0 | 13 % | 85 % | 0,00 (Dauerdrücken) | 1,3 |
| wurm-fuetterung | 200 | 6 % | 13 % | 5,2 | 6 % | 48 % | 0,00 (Dauerdrücken) | 10,5 |
| raketenstart | 200 | 7 % | 8 % | 10,2 | 5 % | 86 % | 0,00 (Dauerdrücken) | 1,2 |

## Einer gegen alle

| Spiel | Seeds | Allein gegen 3 (35 %–55 %) | gegen 2 (30 %–65 %) | gegen 1 (30 %–70 %) | Remis (≤ 25 %) | Abstand der Seiten (≤ 45 %) | Führungswechsel (≥ 1,0) | Können allein / zu dritt (≥ 10 %) | Eindringling max. (≤ 1,50) | Langsame Leitung allein / zu dritt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| katz-und-maeuse | 200 | 47 % | 67 % | 43 % | 4 % | 20 % | 2,6 | 36 % / 5 % | 1,21 (Bewacht ein Loch / bringt jedes Stück einzeln, zu dritt) | 0,79 / 0,96 |
| vogelscheuche | 200 | 48 % | 40 % | 43 % | 8 % | 8 % | 7,8 | 68 % / 88 % | 0,56 (Dauerdrücken, zu dritt) | 0,97 / 0,97 |
| geist-im-schrank | 200 | 40 % | 43 % | 51 % | 5 % | 21 % | 2,9 | 11 % / 33 % | 0,92 (Läuft nur im Kreis, zu dritt) | 0,83 / 0,98 |
| kegelriese | 200 | 53 % | 60 % | 62 % | 5 % | 22 % | 3,0 | 64 % / 92 % | 1,24 (Lenkt nie nach / hüpft nur auf der Stelle, zu dritt) | 0,98 / 0,92 |
| leuchtturmwaerter | 200 | 39 % | 50 % | 45 % | 3 % | 39 % | 1,8 | 35 % / 30 % | 1,00 (Dauerdrücken, allein) | 0,93 / 0,99 |
| riesenhuhn | 200 | 49 % | 55 % | 37 % | 3 % | 10 % | 6,5 | 39 % / 63 % | 1,37 (Dauerdrücken, allein) | 1,00 / 0,99 |
| taktstock | 200 | 45 % | 52 % | 55 % | 0 % | 15 % | 2,3 | 85 % / 81 % | 1,00 (Dauerdrücken, allein) | 1,06 / 1,00 |
| schneefestung | 200 | 46 % | 54 % | 62 % | 8 % | 24 % | 1,7 | 51 % / 15 % | 1,29 (Dauerdrücken, zu dritt) | 0,68 / 1,05 |
| busch-versteck | 200 | 50 % | 62 % | 65 % | 5 % | 13 % | 3,8 | 33 % / 20 % | 1,25 (Dauerdrücken, zu dritt) | 0,96 / 1,01 |
| hahn-auf-dem-mist | 200 | 42 % | 54 % | 49 % | 4 % | 29 % | 1,9 | 14 % / 39 % | 1,09 (Drückt A im festen Takt, allein) | 0,96 / 0,83 |

## Zwei gegen zwei

| Spiel | Seeds | Erste Seite 2 gegen 2 (40 %–60 %) | 1 gegen 1 (38 %–62 %) | Allein gegen 2 (30 %–65 %) | unter Neulingen / Profis (20 %–80 %) | Remis (≤ 25 %) | Abstand der Seiten (≤ 45 %) | Führungswechsel (≥ 1,0) | Können (≥ 10 %) | Eine Person untätig: Siege (≤ 45 %) / Punkte | Eindringling max. (≤ 1,50) | Langsame Leitung |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pudding-tauziehen | 200 | 54 % | 54 % | 41 % | 44 % / 20 % | 3 % | 10 % | 1,3 | 100 % | 0 % / 0,47 | 0,17 (Dauerdrücken) | 0,97 |
| schubkarren-paar | 200 | 51 % | 50 % | 43 % | 41 % / 49 % | 4 % | 23 % | 2,2 | 24 % | 37 % / 0,95 | 1,20 (Immer Vollgas) | 0,98 |
| melonen-volley | 200 | 50 % | 53 % | 43 % | 47 % / 45 % | 11 % | 30 % | 1,2 | 57 % | 31 % / 0,88 | 1,32 (Schlägt immer hart) | 0,87 |
| laken-schleuder | 200 | 50 % | 50 % | 57 % | 45 % / 53 % | 9 % | 36 % | 1,0 | 66 % | 30 % / 0,81 | 0,00 (Dauerdrücken) | 0,99 |
| fass-ins-tor | 200 | 50 % | 48 % | 54 % | 70 % / 24 % | 5 % | 40 % | 1,1 | 37 % | 40 % / 0,92 | 0,96 (Dauerdrücken) | 0,90 |
| bretter-bruecke | 200 | 48 % | 52 % | 54 % | 62 % / 36 % | 13 % | 11 % | 3,7 | 76 % | 0 % / 0,58 | 1,43 (Dauerdrücken) | 0,96 |
| kissen-fussball | 200 | 54 % | 47 % | 31 % | 41 % / 45 % | 10 % | 30 % | 1,3 | 64 % | 6 % / 0,54 | 1,42 (Bleibt im Tor stehen) | 0,88 |
| karottenstaffel | 200 | 49 % | 50 % | 46 % | 39 % / 65 % | 8 % | 6 % | 5,8 | 76 % | 0 % / 0,76 | 0,06 (Hüpft im Takt) | 0,97 |
| leiter-tragen | 200 | 51 % | 45 % | 39 % | 33 % / 47 % | 7 % | 28 % | 1,8 | 44 % | 8 % / 0,68 | 1,12 (Dauerdrücken) | 0,89 |
| eimerkette | 200 | 54 % | 49 % | 53 % | 30 % / 60 % | 18 % | 3 % | 11,6 | 67 % | 0 % / 0,69 | 0,68 (Dauerdrücken) | 1,00 |

## Gemeinsam gegen das Chaos

| Spiel | Seeds | Stufe zu zweit / dritt / viert (1,2–2,7) | Stufe 0 / 1 / 2 / 3 zu viert | Neulinge / Profis (Abstand ≥ 0,25) | Eine Person untätig: Münzen (≤ 50 %) / Stufe (≥ 0,5) | Eindringling max. in Münzen (≤ 1,40) | Langsame Leitung (≥ 0,60) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| arche-zimmern | 200 | 2,5 / 2,4 / 2,4 | 0 % / 6 % / 49 % / 45 % | 1,8 / 2,5 | 30 % / 2,0 | 1,40 (Nur kleine Lecks) | 0,69 |
| sandburg-flut | 200 | 2,5 / 2,5 / 2,6 | 0 % / 0 % / 45 % / 56 % | 1,6 / 3,0 | 22 % / 1,5 | 0,49 (Immer Graben) | 0,88 |
| ameisen-picknick | 200 | 2,0 / 2,4 / 2,7 | 0 % / 4 % / 19 % / 78 % | 1,2 / 3,0 | 19 % / 1,3 | 0,74 (Dauerdrücken) | 0,77 |
| waesche-gewitter | 200 | 1,5 / 1,5 / 1,4 | 0 % / 55 % / 45 % / 0 % | 1,2 / 1,7 | 27 % / 1,0 | 1,31 (Nur neben dem Korb) | 0,96 |
| schafe-gatter | 200 | 1,5 / 1,5 / 1,5 | 10 % / 39 % / 46 % / 5 % | 1,0 / 2,1 | 24 % / 0,9 | 1,24 (Lauert am Tor) | 0,85 |
| ballon-seile | 200 | 1,8 / 2,0 / 1,9 | 0 % / 13 % / 83 % / 4 % | 1,7 / 2,2 | 16 % / 0,7 | 0,58 (Zieht immer zu sich) | 0,91 |
| weichensteller | 200 | 2,4 / 2,1 / 1,7 | 0 % / 35 % / 60 % / 5 % | 1,3 / 2,5 | 33 % / 1,5 | 1,02 (Nimmt jeden goldenen Zug) | 1,02 |
| haengebruecke | 200 | 2,6 / 2,6 / 2,5 | 0 % / 5 % / 41 % / 55 % | 1,9 / 3,0 | 33 % / 2,1 | 0,02 (Schaukelt absichtlich) | 0,96 |
| wurm-fuetterung | 200 | 2,2 / 2,1 / 2,0 | 0 % / 15 % / 69 % / 17 % | 1,4 / 2,3 | 24 % / 1,1 | 0,25 (Dauerdrücken) | 0,84 |
| raketenstart | 200 | 2,2 / 2,0 / 1,9 | 0 % / 20 % / 69 % / 12 % | 1,5 / 3,0 | 21 % / 1,0 | 1,45 (Zieht genau auf null) | 0,98 |

## Ergebnis je Spiel

- **sockenregen:** besteht
- **pudding-gerangel:** besteht
- **wackelturm:** besteht
- **kuckucks-klatsche:** besteht
- **kruemel-kehraus:** besteht
- **toaster-timing:** besteht
- **nussregen-netz:** besteht
- **matschmaler:** besteht
- **rasensprenger-rodeo:** besteht
- **schnapp-den-kaese:** besteht
- **eiswuerfel-sumo:** besteht
- **bienenstock-honig:** besteht
- **drei-tueren:** besteht
- **gluehwuermchen-glas:** besteht
- **pilzpfluecker:** besteht
- **kruemelkarussell:** besteht
- **magnet-maeuse:** besteht
- **beeren-rally:** besteht
- **seifenblasen-platzer:** besteht
- **goldfisch-teich:** besteht
- **sternschnuppen:** besteht
- **kirschbaum-ruetteln:** besteht
- **kegelkugel-allee:** besteht
- **pendel-parade:** besteht
- **igel-kreuzung:** besteht
- **pfannkuchen-wende:** besteht
- **boden-ist-brei:** besteht
- **gewitterwolke:** besteht
- **saugroboter-sog:** besteht
- **eiszapfen-tauwetter:** besteht
- **tortenschleuder:** besteht
- **wackelfloss:** besteht
- **kissenburg:** besteht
- **huepfburg-hoppla:** besteht
- **pinguin-kegeln:** besteht
- **spieluhr-tanzflaeche:** besteht
- **melonen-rodeo:** besteht
- **wippen-streit:** besteht
- **teppich-zieher:** besteht
- **badewannen-wellen:** besteht
- **specht-trommel:** besteht
- **frosch-chor:** besteht
- **schlangen-seilspringen:** besteht
- **waescheleine:** besteht
- **raupen-metronom:** besteht
- **zwoelf-uhr-stopp:** besteht
- **glockenspiel-kette:** besteht
- **kanu-paddel:** besteht
- **eichhoernchen-schanze:** besteht
- **maulwurf-beet:** besteht
- **wasserpistolen-duell:** besteht
- **ampel-raser:** besteht
- **farbklatsch:** besteht
- **fliegenklatsche:** besteht
- **popcorn-topf:** besteht
- **eulen-starren:** besteht
- **tierfoto:** besteht
- **heisse-kartoffel:** besteht
- **luftmatratze:** besteht
- **kurbelradio:** besteht
- **muehlrad-mehl:** besteht
- **marshmallow-feuer:** besteht
- **ruebenziehen:** besteht
- **schaumschlaeger:** besteht
- **zaehneputz-wette:** besteht
- **heissluft-korridor:** besteht
- **wasserbomben:** besteht
- **kreisel-kampf:** besteht
- **dosen-roboter:** besteht
- **schneeball-fort:** besteht
- **giesskannen-garten:** besteht
- **frisbee-hund:** besteht
- **kaktus-darts:** besteht
- **tomaten-torwand:** besteht
- **angel-auswurf:** besteht
- **papierflieger-post:** besteht
- **kirschkern-spucken:** besteht
- **wuerstchenkanone:** besteht
- **tablett-kellner:** besteht
- **steinmaennchen:** besteht
- **seiltanz:** besteht
- **kartenhaus:** besteht
- **vier-arm-waage:** besteht
- **neige-labyrinth:** besteht
- **jonglier-robo:** besteht
- **stelzenlauf:** besteht
- **spielzeugkran:** besteht
- **katzenbrett:** besteht
- **schneckenrennen:** besteht
- **bach-huepfen:** besteht
- **rolltreppen-chaos:** besteht
- **kletterbaum:** besteht
- **ameisenstrasse:** besteht
- **klopapier-abhang:** besteht
- **wasserrutsche:** besteht
- **gartenparcours:** besteht
- **krebsgang:** besteht
- **aufzieh-wettlauf:** besteht
- **fasslaeufer:** besteht
- **huetchen-huhn:** besteht
- **spuren-im-schnee:** besteht
- **murmelbahn-merken:** besteht
- **seerosen-paare:** besteht
- **rezept-reihenfolge:** besteht
- **farbraupe:** besteht
- **leuchtturm-blinken:** besteht
- **vogel-melodie:** besteht
- **wer-fehlt:** besteht
- **schattenraten:** besteht
- **einkaufsliste:** besteht
- **schatzgrube:** besteht
- **grillmeister:** besteht
- **kuehlschrank-glueck:** besteht
- **ballon-ballast:** besteht
- **henne-im-schlaf:** besteht
- **klippen-bremse:** besteht
- **brunnen-eimer:** besteht
- **pinata-poker:** besteht
- **nussknacker:** besteht
- **wackelsteg:** besteht
- **knopfkante:** besteht
- **schere-stein-socke:** besteht
- **eichel-auktion:** besteht
- **fuchs-und-baue:** besteht
- **kuchenmarkt:** besteht
- **luegen-kiste:** besteht
- **gleiche-antwort:** besteht
- **huehnerleiter:** besteht
- **kuchen-schnapper:** besteht
- **floss-fracht:** besteht
- **rasenmaeher-muster:** besteht
- **schneeengel:** besteht
- **gartenzaun:** besteht
- **wendefliesen:** besteht
- **spinnennetz:** besteht
- **laternen-lichter:** besteht
- **domino-linien:** besteht
- **beet-und-giesskanne:** besteht
- **schneewalze:** besteht
- **lichterkette:** besteht
- **autoscooter-markt:** besteht
- **einkaufswagen:** besteht
- **seifenkisten-hang:** besteht
- **schubkarre:** besteht
- **skateboard-hund:** besteht
- **mini-u-boot:** besteht
- **drachensteigen:** besteht
- **hamsterkugeln:** besteht
- **kettenkarussell:** besteht
- **blasebalg-boot:** besteht
- **schafe-zaehlen:** besteht
- **absurde-waage:** besteht
- **fehlerbild:** besteht
- **groesster-kuerbis:** besteht
- **wo-knackt-es:** besteht
- **pfeilwirrwarr:** besteht
- **gerade-linie:** besteht
- **ein-liter:** besteht
- **kipppunkt:** besteht
- **schnecke-im-busch:** besteht
- **pausenbrot-fabrik:** besteht
- **schnecken-post:** besteht
- **eiswagen:** besteht
- **sockenpaare:** besteht
- **pizza-band:** besteht
- **fundbuero:** besteht
- **spielzeug-waschstrasse:** besteht
- **zoofuetterung:** besteht
- **pizzateig-wirbel:** besteht
- **senf-oder-ketchup:** besteht
- **arche-zimmern:** besteht
- **sandburg-flut:** besteht
- **ameisen-picknick:** besteht
- **waesche-gewitter:** besteht
- **schafe-gatter:** besteht
- **ballon-seile:** besteht
- **weichensteller:** besteht
- **haengebruecke:** besteht
- **wurm-fuetterung:** besteht
- **raketenstart:** besteht
- **katz-und-maeuse:** besteht
- **vogelscheuche:** besteht
- **geist-im-schrank:** besteht
- **kegelriese:** besteht
- **leuchtturmwaerter:** besteht
- **riesenhuhn:** besteht
- **taktstock:** besteht
- **schneefestung:** besteht
- **busch-versteck:** besteht
- **hahn-auf-dem-mist:** besteht
- **pudding-tauziehen:** besteht
- **schubkarren-paar:** besteht
- **melonen-volley:** besteht
- **laken-schleuder:** besteht
- **fass-ins-tor:** besteht
- **bretter-bruecke:** besteht
- **kissen-fussball:** besteht
- **karottenstaffel:** besteht
- **leiter-tragen:** besteht
- **eimerkette:** besteht
- **arche-zimmern (gemeinsames Ziel):** besteht
- **sandburg-flut (gemeinsames Ziel):** besteht
- **ameisen-picknick (gemeinsames Ziel):** besteht
- **waesche-gewitter (gemeinsames Ziel):** besteht
- **schafe-gatter (gemeinsames Ziel):** besteht
- **ballon-seile (gemeinsames Ziel):** besteht
- **weichensteller (gemeinsames Ziel):** besteht
- **haengebruecke (gemeinsames Ziel):** besteht
- **wurm-fuetterung (gemeinsames Ziel):** besteht
- **raketenstart (gemeinsames Ziel):** besteht

## Eindringling-Test je Strategie

3 Spieler, Strategie gegen zwei normale Bots, Platz reihum. Siegfaktor = Siegquote × 3 (1,00 = fair).

| Spiel | Strategie | Siegfaktor |
| --- | --- | --- |
| sockenregen | Dauerdrücken (Hechtsprung) | 0,35 |
| pudding-gerangel | Dauerrempler | 0,35 |
| wackelturm | Raufbold (rempelt immer) | 0,65 |
| wackelturm | gierig (7–10 Törtchen) | 1,54 |
| wackelturm | vorsichtig (2–4 Törtchen) | 0,03 |
| kuckucks-klatsche | Dauerklatscher | 0,47 |
| kuckucks-klatsche | Raffzahn (klaut alles) | 1,12 |
| kuckucks-klatsche | brav (klaut nie) | 0,99 |
| kruemel-kehraus | Dauerrempler | 0,98 |
| kruemel-kehraus | Torsteher | 0,03 |
| kruemel-kehraus | Raufbold (jagt die Führung) | 0,02 |
| toaster-timing | Dauerdrücken (Toast sofort raus) | 0,00 |
| nussregen-netz | Dauerdrücken (immer weit schwingen) | 0,00 |
| matschmaler | Dauerdrücken (Bauchplatscher, sobald bereit) | 0,83 |
| rasensprenger-rodeo | Dauerdrücken (A ist ohne Wirkung) | 0,99 |
| rasensprenger-rodeo | Stillsteher | 0,00 |
| rasensprenger-rodeo | Randläufer (im Kreis am Rand) | 0,01 |
| schnapp-den-kaese | Dauerdrücken (greift sofort) | 0,22 |
| schnapp-den-kaese | Greift beim Zucken | 0,76 |
| eiswuerfel-sumo | Dauerrempler | 0,55 |
| eiswuerfel-sumo | Mittelsteher (rempelt nie) | 0,00 |
| bienenstock-honig | Dauerdrücken (nur zapfen) | 0,92 |
| bienenstock-honig | Gierhals (sichert spät) | 0,00 |
| bienenstock-honig | Angsthase (sichert jeden Zapfer) | 0,01 |
| drei-tueren | Dauerdrücken (A sofort) | 1,01 |
| drei-tueren | Zufall (würfelt die Tür) | 1,09 |
| drei-tueren | Gierhals (immer höchste Tür) | 0,66 |
| drei-tueren | Stur (immer dieselbe Tür) | 1,15 |
| gluehwuermchen-glas | Dauerdrücken (Deckel) | 0,37 |
| gluehwuermchen-glas | Hamster (trägt ab 2 heim) | 0,11 |
| pilzpfluecker | Dauerdrücken (Pflücken) | 0,00 |
| pilzpfluecker | Hastig (pflückt sofort) | 1,30 |
| kruemelkarussell | Dauerdrücken (ohne Wirkung) | 0,92 |
| kruemelkarussell | Mittelsteher | 0,06 |
| magnet-maeuse | Dauerdrücken (Umpolen) | 0,59 |
| magnet-maeuse | Mäusejäger | 0,08 |
| beeren-rally | Dauerdrücken (Werfen und Leeren) | 0,00 |
| beeren-rally | Sprinter (2 Beeren) | 0,00 |
| seifenblasen-platzer | Dauerdrücken (Pieksen) | 0,45 |
| seifenblasen-platzer | Spielverderber | 0,91 |
| goldfisch-teich | Dauerdrücken (Ducken und Schnappen) | 0,00 |
| goldfisch-teich | Gierig (ab 1) | 0,92 |
| goldfisch-teich | Geduldig (ab 4) | 0,77 |
| sternschnuppen | Dauerdrücken (ohne Wirkung) | 0,92 |
| sternschnuppen | Schattenläufer | 0,00 |
| kirschbaum-ruetteln | Dauerdrücken (Rütteln und Strecken) | 0,00 |
| kirschbaum-ruetteln | Schnorrer (rüttelt nie) | 0,30 |
| kegelkugel-allee | Dauerdrücken (Hüpfen) | 0,97 |
| kegelkugel-allee | Hüpfer (läuft nie) | 0,26 |
| pendel-parade | Dauerdrücken (ohne Wirkung) | 1,12 |
| pendel-parade | Blindläufer (wartet nie) | 0,15 |
| igel-kreuzung | Dauerdrücken (Einrollen) | 0,04 |
| igel-kreuzung | Fußgänger (rollt nie) | 0,00 |
| pfannkuchen-wende | Dauerdrücken (Springen) | 0,03 |
| pfannkuchen-wende | Steher (läuft nie) | 0,00 |
| boden-ist-brei | Dauerdrücken (Satz) | 0,00 |
| boden-ist-brei | Drängler (vollstes Kissen) | 0,22 |
| gewitterwolke | Dauerdrücken (Blitz) | 0,99 |
| gewitterwolke | Blitzjäger (läuft der Wolke nach) | 0,00 |
| saugroboter-sog | Dauerdrücken (ohne Wirkung) | 1,02 |
| saugroboter-sog | Klette (immer dicht am Roboter) | 0,00 |
| eiszapfen-tauwetter | Dauerdrücken (ohne Wirkung) | 1,18 |
| eiszapfen-tauwetter | Stillsteher | 0,01 |
| tortenschleuder | Dauerdrücken (Deckel tippen) | 0,06 |
| tortenschleuder | Einigler (Deckel immer oben) | 0,08 |
| wackelfloss | Dauerdrücken (Festkrallen antippen) | 0,11 |
| wackelfloss | Klammeraffe (krallt sich immer fest) | 0,00 |
| wackelfloss | Raufbold (rennt nur in andere) | 0,00 |
| kissenburg | Dauerdrücken (schwache Würfe) | 0,68 |
| kissenburg | Schlafmütze (Mitte, wirft nie) | 0,00 |
| huepfburg-hoppla | Dauerdrücken (Plumps) | 0,36 |
| huepfburg-hoppla | Fluggast (plumpst nie) | 0,70 |
| pinguin-kegeln | Dauerdrücken (ohne Wirkung) | 1,06 |
| pinguin-kegeln | Flipperkugel (nur Bande zu Bande) | 1,21 |
| spieluhr-tanzflaeche | Dauerdrücken (Rempeln) | 1,21 |
| spieluhr-tanzflaeche | Klammeraffe (immer an der Ballerina) | 0,00 |
| melonen-rodeo | Dauerdrücken (Schub) | 0,84 |
| melonen-rodeo | Flüchter (rollt nur davon) | 0,00 |
| wippen-streit | Dauerdrücken (Schubsen) | 0,87 |
| wippen-streit | Türsteher (steht in der Mitte) | 0,04 |
| teppich-zieher | Dauerdrücken (Ziehen antippen) | 0,99 |
| teppich-zieher | Dauerzieher (zieht pausenlos) | 0,82 |
| teppich-zieher | Brav (zieht nie) | 1,35 |
| badewannen-wellen | Dauerdrücken (Bauchklatscher) | 0,04 |
| badewannen-wellen | Eckensteher (klatscht nur in der Ecke) | 0,00 |
| specht-trommel | Dauerdrücken (falsche Töne) | 0,00 |
| specht-trommel | Einhändig (nur A) | 0,01 |
| frosch-chor | Dauerdrücken (heiser) | 0,00 |
| frosch-chor | Kurzatmig (hält nie) | 0,53 |
| schlangen-seilspringen | Dauerdrücken (dauernd hüpfen) | 0,09 |
| schlangen-seilspringen | Metronom (ignoriert Finten) | 0,28 |
| waescheleine | Dauerdrücken (Klammern ins Leere) | 0,17 |
| waescheleine | Nur Laken | 0,00 |
| raupen-metronom | Dauerdrücken (beide Seiten) | 0,00 |
| raupen-metronom | Immer links | 0,00 |
| zwoelf-uhr-stopp | Dauerdrücken (sofort stoppen) | 0,00 |
| zwoelf-uhr-stopp | Immer die erste Zwölf | 0,22 |
| zwoelf-uhr-stopp | Immer die letzte Zwölf | 0,78 |
| glockenspiel-kette | Dauerdrücken (wildes Läuten) | 0,00 |
| glockenspiel-kette | Saboteur (reißt die Kette) | 0,00 |
| kanu-paddel | Dauerdrücken (Platschen) | 0,00 |
| kanu-paddel | Abwechselnd hämmern | 0,00 |
| kanu-paddel | Sturer Wechsel ohne Lenken | 0,69 |
| eichhoernchen-schanze | Dauerdrücken (zu früher Absprung) | 0,00 |
| eichhoernchen-schanze | Springt immer an der Kante | 0,00 |
| maulwurf-beet | Dauerdrücken (haut blind) | 0,01 |
| maulwurf-beet | Goldgierig (haut nur Gold) | 0,00 |
| wasserpistolen-duell | Dauerdrücken (nur Tropfen) | 0,00 |
| wasserpistolen-duell | Spritzt bei jedem Wort | 0,38 |
| wasserpistolen-duell | Pumpt erst bei „LOS“ | 0,00 |
| ampel-raser | Dauerdrücken (stottert) | 0,00 |
| ampel-raser | Vollgas (bremst nie) | 0,04 |
| ampel-raser | Brav (fährt nur bei Grün) | 0,11 |
| farbklatsch | Dauerdrücken (A und B zugleich) | 0,00 |
| farbklatsch | Neinsager (drückt immer B) | 0,00 |
| fliegenklatsche | Dauerdrücken (haut ständig) | 0,41 |
| fliegenklatsche | Trampel (schleicht nie) | 0,00 |
| popcorn-topf | Dauerdrücken (Deckel klappert) | 0,00 |
| popcorn-topf | Immer offen | 0,00 |
| popcorn-topf | Angsthase (sichert sofort) | 0,00 |
| eulen-starren | Dauerdrücken (blinzelt ständig) | 0,00 |
| eulen-starren | Stur (blinzelt nie) | 0,38 |
| eulen-starren | Vorsichtig (blinzelt früh) | 0,02 |
| tierfoto | Dauerdrücken (Film sofort leer) | 0,00 |
| tierfoto | Knipser (sobald im Rahmen) | 0,65 |
| heisse-kartoffel | Dauerdrücken (verbrennt sich) | 1,04 |
| heisse-kartoffel | Sofort weg damit | 1,36 |
| heisse-kartoffel | Gierig (wartet auf Stufe 5) | 1,39 |
| luftmatratze | Dauerdrücken (halbe Hübe) | 0,00 |
| luftmatratze | Flickt nie | 0,00 |
| luftmatratze | Hämmert, flickt normal | 0,00 |
| kurbelradio | Dauerdrücken (ohne Wirkung) | 1,07 |
| kurbelradio | Kurbelt so schnell es geht | 0,00 |
| kurbelradio | Kurbelt immer mittel, immer rechts | 0,00 |
| muehlrad-mehl | Dauerdrücken (bindet nie zu) | 0,00 |
| muehlrad-mehl | Lauter kleine Säcke (ab 35) | 0,00 |
| muehlrad-mehl | Gierig (ab 95) | 0,49 |
| marshmallow-feuer | Dauerdrücken (kein Atem) | 0,00 |
| marshmallow-feuer | Pustet ohne Pause | 0,00 |
| marshmallow-feuer | Pustet stur im Takt | 0,04 |
| ruebenziehen | Dauerdrücken (fällt um) | 0,00 |
| ruebenziehen | Hämmert abwechselnd | 0,00 |
| ruebenziehen | Zieht sauber, hört nie auf | 0,21 |
| schaumschlaeger | Dauerdrücken (ohne Wirkung) | 1,11 |
| schaumschlaeger | Kurbelt so schnell es geht | 0,11 |
| schaumschlaeger | Kurbelt gemütlich weiter | 0,00 |
| zaehneputz-wette | Dauerdrücken (ohne Wirkung) | 1,00 |
| zaehneputz-wette | Fährt nur Runden | 0,00 |
| zaehneputz-wette | Jagt nur Monster | 0,01 |
| heissluft-korridor | Dauerdrücken (Brenner stottert) | 0,00 |
| heissluft-korridor | Brenner immer an | 0,00 |
| heissluft-korridor | Schwebt stur in der Mitte | 0,00 |
| wasserbomben | Dauerdrücken (nur Pfft) | 0,00 |
| wasserbomben | Wirft lauter kleine Ballons | 0,00 |
| wasserbomben | Wirft blind mit 90 % | 0,47 |
| kreisel-kampf | Dauerdrücken (ohne Wirkung) | 1,08 |
| kreisel-kampf | Überdreht immer | 0,00 |
| kreisel-kampf | Kurbelt auch im Kampf | 0,00 |
| kreisel-kampf | Bleibt in der Mitte | 0,38 |
| dosen-roboter | Dauerdrücken (zielt nie) | 0,14 |
| dosen-roboter | Zielt nie, wirft nur | 0,00 |
| dosen-roboter | Bleibt auf dem unteren Brett | 0,00 |
| schneeball-fort | Dauerdrücken (nur Pulver) | 0,00 |
| schneeball-fort | Wirft lauter kleine Bälle | 0,00 |
| schneeball-fort | Wirft nur Riesenbälle, weicht nie aus | 0,68 |
| giesskannen-garten | Dauerdrücken (zielt nie) | 0,00 |
| giesskannen-garten | Lässt das Wasser immer laufen | 0,15 |
| giesskannen-garten | Gießt nur fremde Blumen | 0,00 |
| frisbee-hund | Dauerdrücken (nie eine Kurve) | 0,87 |
| frisbee-hund | Wirft immer gerade | 0,00 |
| frisbee-hund | Lenkt immer voll nach rechts | 0,10 |
| kaktus-darts | Dauerdrücken (trifft besetzte Felder) | 0,08 |
| kaktus-darts | Wirft auf jedes freie Feld | 0,22 |
| kaktus-darts | Wirft nur auf die teuerste Farbe | 1,20 |
| tomaten-torwand | Dauerdrücken (Tomate im Gesicht) | 0,00 |
| tomaten-torwand | Wirft erst auf offene Münder | 0,00 |
| tomaten-torwand | Bleibt bei einem Mund | 0,00 |
| angel-auswurf | Dauerdrücken (wirft zu kurz) | 0,00 |
| angel-auswurf | Wirft immer kurz | 0,00 |
| angel-auswurf | Wirft immer weit | 0,11 |
| papierflieger-post | Dauerdrücken (zielt nie) | 0,39 |
| papierflieger-post | Vergisst den Wind | 0,15 |
| papierflieger-post | Zielt direkt auf den Kasten | 0,63 |
| kirschkern-spucken | Dauerdrücken (flach und schwach) | 0,06 |
| kirschkern-spucken | Bläst die Backen nur halb auf | 0,03 |
| kirschkern-spucken | Spuckt immer ganz flach | 0,06 |
| wuerstchenkanone | Dauerdrücken (stellt nie nach) | 0,99 |
| wuerstchenkanone | Schießt immer flach | 0,39 |
| wuerstchenkanone | Schießt immer im Bogen | 0,00 |
| tablett-kellner | Dauerdrücken (ohne Wirkung) | 1,05 |
| tablett-kellner | Rennt immer mit vollem Stick | 0,09 |
| tablett-kellner | Schleicht nur mit halbem Stick | 0,95 |
| steinmaennchen | Dauerdrücken (lässt sofort los) | 0,46 |
| steinmaennchen | Stellt jeden Stein hochkant | 0,60 |
| steinmaennchen | Legt alles flach in die Mitte | 1,05 |
| seiltanz | Dauerdrücken (rüttelt ständig) | 1,09 |
| seiltanz | Rennt stur geradeaus | 0,00 |
| seiltanz | Rüttelt nie | 0,09 |
| seiltanz | Bleibt bei keiner Welle stehen | 0,43 |
| kartenhaus | Dauerdrücken (zittert und niest) | 0,01 |
| kartenhaus | Legt, ohne aufs Zittern zu achten | 0,00 |
| kartenhaus | Niest, sobald es geht | 0,85 |
| kartenhaus | Niest nie | 0,49 |
| vier-arm-waage | Dauerdrücken (erste Schale am Weg) | 0,83 |
| vier-arm-waage | Legt alles in die eigene Schale | 0,74 |
| vier-arm-waage | Legt alles in fremde Schalen | 0,01 |
| neige-labyrinth | Dauerdrücken (ohne Wirkung) | 1,08 |
| neige-labyrinth | Neigt immer direkt zum Ziel | 0,00 |
| neige-labyrinth | Rührt nur im Kreis | 0,00 |
| jonglier-robo | Dauerdrücken (greift ins Leere) | 0,00 |
| jonglier-robo | Hämmert abwechselnd auf A und B | 0,00 |
| jonglier-robo | Fängt nur mit links | 0,00 |
| stelzenlauf | Dauerdrücken (Trippelschritte) | 0,00 |
| stelzenlauf | Tippt so schnell es geht abwechselnd | 0,00 |
| stelzenlauf | Tippt stur im Takt abwechselnd | 0,58 |
| spielzeugkran | Dauerdrücken (lässt sofort los) | 0,00 |
| spielzeugkran | Wirft alles in die Mitte | 0,00 |
| spielzeugkran | Legt nur ganz unten ab | 0,00 |
| katzenbrett | Dauerdrücken (tippt nur kurz) | 0,00 |
| katzenbrett | Hält beide Knöpfe | 0,00 |
| katzenbrett | Neigt stur hin und her | 0,00 |
| schneckenrennen | Dauerdrücken (kriecht stur) | 1,14 |
| schneckenrennen | Zieht sich nie ein | 0,00 |
| schneckenrennen | Versteckt sich beim ersten Schatten | 0,00 |
| bach-huepfen | Dauerdrücken (springt geradeaus) | 0,03 |
| bach-huepfen | Springt sofort irgendwohin nach vorn | 0,00 |
| rolltreppen-chaos | Dauerdrücken (ohne Wirkung) | 0,92 |
| rolltreppen-chaos | Nimmt stur die nächste Treppe | 0,01 |
| kletterbaum | Dauerdrücken (klammert sich fest) | 0,30 |
| kletterbaum | Klettert ohne Pause | 0,01 |
| kletterbaum | Rastet auf jedem Ast ganz | 0,06 |
| ameisenstrasse | Dauerdrücken (ohne Wirkung) | 1,05 |
| ameisenstrasse | Hält immer stur aufs Fähnchen | 0,80 |
| ameisenstrasse | Steigt auf und nie wieder ab | 0,00 |
| klopapier-abhang | Dauerdrücken (ohne Wirkung) | 0,96 |
| klopapier-abhang | Lenkt nie | 0,04 |
| klopapier-abhang | Fährt immer dem Vordermann nach | 0,66 |
| wasserrutsche | Dauerdrücken (ohne Wirkung) | 1,02 |
| wasserrutsche | Liegt immer flach und lenkt nie | 0,00 |
| wasserrutsche | Bremst in jeder Kurve voll | 0,00 |
| gartenparcours | Dauerdrücken (hüpft im Stand) | 0,00 |
| gartenparcours | Rennt innen und springt pausenlos | 0,78 |
| gartenparcours | Rennt innen und springt nie | 0,00 |
| krebsgang | Dauerdrücken (ohne Wirkung) | 1,05 |
| krebsgang | Läuft stur hin und her, gräbt nie | 0,96 |
| krebsgang | Lenkt wie bei einer normalen Figur | 0,00 |
| aufzieh-wettlauf | Dauerdrücken (zieht nur kurz auf) | 0,00 |
| aufzieh-wettlauf | Zieht immer nur kurz auf | 0,00 |
| aufzieh-wettlauf | Zieht immer sehr fest auf | 0,21 |
| fasslaeufer | Dauerdrücken (ohne Wirkung) | 0,00 |
| fasslaeufer | Tippt stur zweimal je Sekunde | 0,00 |
| fasslaeufer | Bremst nie, springt beim ersten Grün | 0,11 |
| huetchen-huhn | Dauerdrücken | 1,07 |
| huetchen-huhn | Läuft immer zum Topf in der Mitte | 0,25 |
| huetchen-huhn | Läuft dem Stärksten hinterher | 0,17 |
| spuren-im-schnee | Dauerdrücken | 0,98 |
| spuren-im-schnee | Schaut nicht hin und rät jeden Tritt | 0,11 |
| murmelbahn-merken | Dauerdrücken | 0,14 |
| murmelbahn-merken | Drückt immer nur links | 0,11 |
| seerosen-paare | Dauerdrücken | 0,90 |
| seerosen-paare | Deckt der Reihe nach alles auf | 0,85 |
| rezept-reihenfolge | Dauerdrücken | 0,23 |
| rezept-reihenfolge | Wirft immer dieselbe Zutat | 0,00 |
| farbraupe | Dauerdrücken | 0,02 |
| farbraupe | Frisst nur fremde Enden | 0,08 |
| leuchtturm-blinken | Dauerdrücken | 0,75 |
| leuchtturm-blinken | Blinkt immer nur kurz | 0,38 |
| vogel-melodie | Dauerdrücken | 0,95 |
| vogel-melodie | Rührt den Stick wild im Kreis | 0,04 |
| wer-fehlt | Dauerdrücken | 0,65 |
| wer-fehlt | Tippt sofort nach oben | 0,46 |
| schattenraten | Dauerdrücken | 1,06 |
| schattenraten | Leuchtet immer der führenden Lampe nach | 0,06 |
| einkaufsliste | Dauerdrücken | 0,00 |
| einkaufsliste | Rafft alles aus einer Kiste und zahlt | 0,00 |
| schatzgrube | Dauerdrücken | 0,00 |
| schatzgrube | Klettert nach drei Schichten raus | 0,00 |
| schatzgrube | Gräbt immer bis zum Fels | 0,00 |
| grillmeister | Dauerdrücken | 0,62 |
| grillmeister | Klaut nur aus fremden Händen | 0,08 |
| kuehlschrank-glueck | Dauerdrücken | 0,00 |
| kuehlschrank-glueck | Bleibt immer bis zum Schluss | 0,03 |
| kuehlschrank-glueck | Geht nach dem ersten Happen | 0,08 |
| ballon-ballast | Dauerdrücken | 0,00 |
| ballon-ballast | Bleibt tief und landet dauernd | 0,00 |
| ballon-ballast | Steigt ganz hoch und landet erst am Schluss | 0,00 |
| henne-im-schlaf | Dauerdrücken | 0,14 |
| henne-im-schlaf | Rennt für jedes Ei einzeln | 0,01 |
| henne-im-schlaf | Rennt immer mit vier Eiern | 0,61 |
| klippen-bremse | Dauerdrücken | 0,00 |
| klippen-bremse | Bremst sofort und bleibt stehen | 0,00 |
| klippen-bremse | Bremst nie | 0,00 |
| klippen-bremse | Bremst immer an derselben Stelle | 0,21 |
| brunnen-eimer | Dauerdrücken | 0,00 |
| brunnen-eimer | Kurbelt ohne Pause | 0,00 |
| brunnen-eimer | Holt nur kleine Schlucke | 0,00 |
| brunnen-eimer | Wartet auf randvoll und kurbelt durch | 0,00 |
| pinata-poker | Dauerdrücken | 0,76 |
| pinata-poker | Haut immer fest zu | 0,76 |
| pinata-poker | Klopft immer nur | 0,41 |
| pinata-poker | Haut nur frische Piñatas | 0,68 |
| nussknacker | Dauerdrücken | 0,00 |
| nussknacker | Sichert nach jeder Nuss | 0,20 |
| nussknacker | Sichert nie vor dem Ende | 0,05 |
| nussknacker | Sichert immer nach drei Nüssen | 0,95 |
| wackelsteg | Dauerdrücken | 0,00 |
| wackelsteg | Erntet immer nur zwei Kürbisse | 0,00 |
| wackelsteg | Legt blind fünf Kürbisse | 0,00 |
| knopfkante | Dauerdrücken | 0,03 |
| knopfkante | Schnipst immer mit voller Kraft | 0,01 |
| knopfkante | Schnipst immer mit halber Kraft | 0,58 |
| schere-stein-socke | Dauerdrücken | 1,21 |
| schere-stein-socke | Wirft immer Stein | 0,76 |
| eichel-auktion | Dauerdrücken | 1,03 |
| eichel-auktion | Bietet immer alles | 0,37 |
| fuchs-und-baue | Dauerdrücken | 0,84 |
| fuchs-und-baue | Wählt immer den linken Bau | 0,01 |
| kuchenmarkt | Dauerdrücken | 0,97 |
| kuchenmarkt | Ist immer der Billigste | 0,49 |
| luegen-kiste | Dauerdrücken | 0,98 |
| luegen-kiste | Sagt Plunder und zweifelt immer | 0,17 |
| gleiche-antwort | Dauerdrücken | 0,91 |
| gleiche-antwort | Nimmt immer die erste Antwort | 0,43 |
| huehnerleiter | Dauerdrücken | 0,68 |
| huehnerleiter | Setzt sich immer ganz nach unten | 0,79 |
| kuchen-schnapper | Dauerdrücken | 0,46 |
| kuchen-schnapper | Schnappt jedes Mal | 0,41 |
| floss-fracht | Dauerdrücken | 0,54 |
| floss-fracht | Lädt nur Federn | 0,00 |
| rasenmaeher-muster | Dauerdrücken | 0,84 |
| rasenmaeher-muster | Dauerkurve | 0,00 |
| schneeengel | Dauerdrücken | 0,00 |
| schneeengel | Fallen nach der Uhr | 0,00 |
| gartenzaun | Dauerdrücken | 0,00 |
| gartenzaun | Kleines Quadrat | 0,00 |
| wendefliesen | Dauerdrücken | 0,94 |
| wendefliesen | Zeile für Zeile | 0,00 |
| spinnennetz | Dauerdrücken | 1,36 |
| spinnennetz | Immer derselbe Faden | 0,28 |
| laternen-lichter | Dauerdrücken | 0,00 |
| laternen-lichter | Bewacht eine Laterne | 0,00 |
| domino-linien | Dauerdrücken | 1,24 |
| domino-linien | Legt nur Kreise | 0,10 |
| beet-und-giesskanne | Dauerdrücken | 0,00 |
| beet-und-giesskanne | Pflanzt nur | 0,00 |
| schneewalze | Dauerdrücken | 0,95 |
| schneewalze | Immer volle Bälle | 1,24 |
| lichterkette | Dauerdrücken | 0,00 |
| lichterkette | Blind im Takt | 0,88 |
| autoscooter-markt | Dauerdrücken | 1,04 |
| autoscooter-markt | Dreht nur Runden | 0,07 |
| autoscooter-markt | Fährt immer auf den Nächsten zu | 1,20 |
| einkaufswagen | Dauerdrücken | 0,05 |
| einkaufswagen | Springt nie auf | 0,37 |
| seifenkisten-hang | Dauerdrücken | 0,93 |
| seifenkisten-hang | Lenkt nie | 0,30 |
| seifenkisten-hang | Fährt dem Ersten hinterher | 0,39 |
| schubkarre | Dauerdrücken | 0,96 |
| schubkarre | Bringt jeden Kürbis einzeln | 0,00 |
| skateboard-hund | Dauerdrücken | 0,00 |
| skateboard-hund | Dreht immer | 0,00 |
| skateboard-hund | Dreht nie | 0,00 |
| mini-u-boot | Dauerdrücken | 0,96 |
| mini-u-boot | Schießt nie | 0,35 |
| drachensteigen | Dauerdrücken | 0,83 |
| drachensteigen | Reißt den Stick hin und her | 0,00 |
| drachensteigen | Fliegt dem Höchsten in die Leine | 0,66 |
| hamsterkugeln | Rammt immer die nächste Kugel | 0,00 |
| hamsterkugeln | Will nur die goldene Nuss | 1,06 |
| kettenkarussell | Dauerdrücken | 0,01 |
| kettenkarussell | Hängt immer ganz außen | 0,00 |
| blasebalg-boot | Dauerdrücken | 0,00 |
| blasebalg-boot | Pustet immer beide | 0,00 |
| schafe-zaehlen | Dauerdrücken | 0,00 |
| schafe-zaehlen | Zählt nie und nimmt eine mittlere Zahl | 0,00 |
| absurde-waage | Dauerdrücken | 0,92 |
| absurde-waage | Stellt sich zur Mehrheit der anderen | 0,84 |
| absurde-waage | Setzt immer alles auf rechts | 0,31 |
| fehlerbild | Dauerdrücken | 0,01 |
| fehlerbild | Stempelt alles, was unter die Lupe kommt | 0,01 |
| groesster-kuerbis | Dauerdrücken | 0,81 |
| groesster-kuerbis | Nimmt immer den nächstbesten Kürbis | 0,01 |
| groesster-kuerbis | Rennt immer zum hintersten Kürbis | 0,83 |
| wo-knackt-es | Dauerdrücken | 1,19 |
| wo-knackt-es | Schiebt seine Lampe der führenden nach | 0,69 |
| wo-knackt-es | Lässt die Lampe in der Mitte stehen | 0,00 |
| pfeilwirrwarr | Dauerdrücken | 1,02 |
| pfeilwirrwarr | Folgt jedem Pfeil, auch dem roten | 0,12 |
| pfeilwirrwarr | Springt immer dem Führenden hinterher | 0,28 |
| gerade-linie | Dauerdrücken | 1,07 |
| gerade-linie | Fährt immer mit vollem Stick | 0,66 |
| ein-liter | Dauerdrücken | 0,00 |
| ein-liter | Hält A, bis die Zeit um ist | 0,00 |
| ein-liter | Hört auf, wo die Skala aufhört | 0,00 |
| kipppunkt | Dauerdrücken | 0,00 |
| kipppunkt | Stoppt immer genau in der Mitte | 0,08 |
| schnecke-im-busch | Dauerdrücken | 0,00 |
| schnecke-im-busch | Drückt sofort beim zweiten Glitzern | 0,22 |
| pausenbrot-fabrik | Dauerdrücken | 0,00 |
| pausenbrot-fabrik | Wirft nie | 0,26 |
| pausenbrot-fabrik | Bewirft nur die Führung | 0,12 |
| schnecken-post | Dauerdrücken | 0,94 |
| schnecken-post | Jagt nur Schnecken | 1,06 |
| eiswagen | Dauerdrücken | 0,00 |
| eiswagen | Gibt jede Kugel einzeln ab | 0,00 |
| sockenpaare | Dauerdrücken | 0,00 |
| sockenpaare | Nimmt einfach die nächsten zwei | 0,00 |
| pizza-band | Dauerdrücken | 0,00 |
| pizza-band | Wirft im festen Takt | 0,01 |
| fundbuero | Dauerdrücken | 0,00 |
| fundbuero | Fragt nie nach | 0,08 |
| fundbuero | Fragt immer alles | 0,16 |
| spielzeug-waschstrasse | Dauerdrücken | 0,00 |
| spielzeug-waschstrasse | Hält nie die Plane | 0,63 |
| spielzeug-waschstrasse | Schickt halb sauber raus | 0,00 |
| zoofuetterung | Dauerdrücken | 0,00 |
| zoofuetterung | Tauscht nie und wirft alles | 0,50 |
| pizzateig-wirbel | Dauerdrücken | 0,00 |
| pizzateig-wirbel | Dreht immer mit voller Kraft | 0,00 |
| senf-oder-ketchup | Dauerdrücken | 0,00 |
| senf-oder-ketchup | Drückt nur Senf | 0,00 |
| arche-zimmern | Dauerdrücken | 0,00 |
| sandburg-flut | Dauerdrücken | 0,00 |
| ameisen-picknick | Dauerdrücken | 1,24 |
| waesche-gewitter | Dauerdrücken | 0,00 |
| schafe-gatter | Rennt immer | 0,00 |
| ballon-seile | Dauerdrücken | 0,00 |
| weichensteller | Dauerdrücken | 0,90 |
| haengebruecke | Dauerdrücken | 0,00 |
| wurm-fuetterung | Dauerdrücken | 0,00 |
| raketenstart | Dauerdrücken | 0,00 |

## Vielfalts-Steckbriefe

| Spiel | kernverb | ziel | arena | kamera | bedienung | spielform | tempo | Ort | ähnlichstes Spiel | Abstand |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sockenregen | fangen | meiste | rund | schraeg | SA | FFA | hektisch | bad | pudding-gerangel | 3 / 7 |
| pudding-gerangel | rempeln | meiste | insel | schraeg | SA | FFA | wechselnd | garten | sockenregen | 3 / 7 |
| wackelturm | stapeln | meiste | frei | schraeg | SAB | FFA | ruhig | garten | pilzpfluecker | 3 / 7 |
| kuckucks-klatsche | reagieren | meiste | buehne | fest | A | FFA | wechselnd | spielzimmer | schnapp-den-kaese | 3 / 7 |
| kruemel-kehraus | rempeln | meiste | eckig | draufsicht | SA | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| toaster-timing | timen | genau | eigenbereiche | fest | A | FFA | ruhig | kueche | specht-trommel | 3 / 7 |
| nussregen-netz | fangen | meiste | frei | seite | SA | FFA | wechselnd | garten | sockenregen | 3 / 7 |
| matschmaler | malen | mehrheit | frei | schraeg | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| rasensprenger-rodeo | ausweichen | ueberleben | rund | draufsicht | S | FFA | wechselnd | garten | igel-kreuzung | 3 / 7 |
| schnapp-den-kaese | reagieren | meiste | eigenbereiche | schraeg | A | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| eiswuerfel-sumo | rempeln | letzter | insel | fest | SA | FFA | hektisch | kueche | pudding-gerangel | 3 / 7 |
| bienenstock-honig | zocken | meiste | rund | schraeg | AB | FFA | wechselnd | garten | sockenregen | 3 / 7 |
| drei-tueren | waehlen | meiste | buehne | fest | SA | FFA | ruhig | garten | kuckucks-klatsche | 3 / 7 |
| gluehwuermchen-glas | liefern | meiste | rund | verfolger | SA | FFA | ruhig | wald | sockenregen | 3 / 7 |
| pilzpfluecker | sammeln | meiste | frei | draufsicht | SA | FFA | ruhig | wald | wackelturm | 3 / 7 |
| kruemelkarussell | sammeln | meiste | insel | schraeg | S | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| magnet-maeuse | fahren | meiste | eckig | verfolger | SA | FFA | wechselnd | spielzimmer | pudding-gerangel | 3 / 7 |
| beeren-rally | rennen | zuerst | strecke | schraeg | SAB | FFA | wechselnd | garten | boden-ist-brei | 3 / 7 |
| seifenblasen-platzer | zielen | meiste | buehne | seite | SA | FFA | hektisch | bad | sockenregen | 3 / 7 |
| goldfisch-teich | verstecken | meiste | rund | draufsicht | A | FFA | ruhig | teich | gluehwuermchen-glas | 3 / 7 |
| sternschnuppen | fangen | meiste | frei | draufsicht | S | FFA | hektisch | dachboden | sockenregen | 3 / 7 |
| kirschbaum-ruetteln | balancieren | meiste | bahnen | fest | AB | FFA | wechselnd | garten | kuckucks-klatsche | 3 / 7 |
| kegelkugel-allee | ausweichen | ueberleben | bahnen | fest | SA | FFA | hektisch | garten | eiswuerfel-sumo | 3 / 7 |
| pendel-parade | timen | meiste | strecke | fest | S | FFA | wechselnd | teich | kuckucks-klatsche | 3 / 7 |
| igel-kreuzung | ausweichen | meiste | bahnen | draufsicht | SA | FFA | wechselnd | wald | pudding-gerangel | 3 / 7 |
| pfannkuchen-wende | timen | genau | rund | schraeg | SA | FFA | wechselnd | kueche | sockenregen | 3 / 7 |
| boden-ist-brei | rennen | ueberleben | frei | schraeg | SA | FFA | wechselnd | kueche | pudding-gerangel | 3 / 7 |
| gewitterwolke | ausweichen | meiste | frei | verfolger | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| saugroboter-sog | balancieren | meiste | eckig | schraeg | S | FFA | wechselnd | spielzimmer | pudding-gerangel | 3 / 7 |
| eiszapfen-tauwetter | ausweichen | ueberleben | frei | schraeg | S | FFA | hektisch | bad | matschmaler | 3 / 7 |
| tortenschleuder | werfen | meiste | eigenbereiche | fest | SA | FFA | hektisch | spielzimmer | sockenregen | 3 / 7 |
| wackelfloss | balancieren | ueberleben | insel | fest | SA | FFA | wechselnd | teich | pudding-gerangel | 3 / 7 |
| kissenburg | werfen | letzter | eckig | schraeg | SA | FFA | hektisch | spielzimmer | sockenregen | 3 / 7 |
| huepfburg-hoppla | timen | zuerst | insel | schraeg | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| pinguin-kegeln | fahren | meiste | eckig | fest | S | FFA | hektisch | teich | kruemel-kehraus | 3 / 7 |
| spieluhr-tanzflaeche | rempeln | mehrheit | rund | draufsicht | SA | FFA | wechselnd | dachboden | pudding-gerangel | 3 / 7 |
| melonen-rodeo | rempeln | ueberleben | rund | verfolger | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| wippen-streit | balancieren | meiste | strecke | seite | SA | FFA | ruhig | kueche | nussregen-netz | 3 / 7 |
| teppich-zieher | reagieren | ueberleben | frei | fest | SA | FFA | ruhig | dachboden | drei-tueren | 3 / 7 |
| badewannen-wellen | malen | mehrheit | eckig | fest | SA | FFA | wechselnd | bad | matschmaler | 3 / 7 |
| specht-trommel | merken | genau | buehne | fest | AB | FFA | ruhig | wald | toaster-timing | 3 / 7 |
| frosch-chor | timen | meiste | rund | verfolger | A | FFA | wechselnd | teich | kuckucks-klatsche | 3 / 7 |
| schlangen-seilspringen | ausweichen | ueberleben | strecke | seite | A | FFA | wechselnd | garten | rasensprenger-rodeo | 3 / 7 |
| waescheleine | fangen | meiste | bahnen | seite | A | FFA | hektisch | garten | sockenregen | 3 / 7 |
| raupen-metronom | timen | zuerst | bahnen | seite | AB | FFA | wechselnd | wald | kirschbaum-ruetteln | 3 / 7 |
| zwoelf-uhr-stopp | zocken | genau | rund | draufsicht | A | FFA | wechselnd | dachboden | rasensprenger-rodeo | 3 / 7 |
| glockenspiel-kette | reagieren | meiste | strecke | verfolger | A | FFA | ruhig | spielzimmer | kuckucks-klatsche | 3 / 7 |
| kanu-paddel | rennen | zuerst | strecke | verfolger | AB | FFA | hektisch | teich | beeren-rally | 3 / 7 |
| eichhoernchen-schanze | timen | meiste | bahnen | schraeg | A | FFA | ruhig | wald | wackelturm | 3 / 7 |
| maulwurf-beet | zielen | ueberleben | eigenbereiche | draufsicht | SA | FFA | wechselnd | garten | rasensprenger-rodeo | 3 / 7 |
| wasserpistolen-duell | pumpen | meiste | eckig | fest | A | FFA | ruhig | garten | kuckucks-klatsche | 3 / 7 |
| ampel-raser | fahren | zuerst | bahnen | verfolger | A | FFA | wechselnd | spielzimmer | magnet-maeuse | 3 / 7 |
| farbklatsch | reagieren | genau | frei | fest | AB | FFA | hektisch | dachboden | teppich-zieher | 3 / 7 |
| fliegenklatsche | zielen | meiste | rund | fest | SA | FFA | wechselnd | kueche | sockenregen | 3 / 7 |
| popcorn-topf | sammeln | meiste | frei | schraeg | A | FFA | wechselnd | kueche | pudding-gerangel | 3 / 7 |
| eulen-starren | zocken | meiste | buehne | seite | A | FFA | ruhig | wald | kuckucks-klatsche | 3 / 7 |
| tierfoto | zielen | genau | strecke | seite | A | FFA | hektisch | teich | seifenblasen-platzer | 3 / 7 |
| heisse-kartoffel | zocken | meiste | rund | fest | A | FFA | hektisch | wald | sockenregen | 3 / 7 |
| luftmatratze | pumpen | meiste | eigenbereiche | draufsicht | AB | FFA | wechselnd | teich | bienenstock-honig | 3 / 7 |
| kurbelradio | kurbeln | meiste | buehne | seite | S | FFA | wechselnd | dachboden | kuckucks-klatsche | 3 / 7 |
| muehlrad-mehl | liefern | zuerst | buehne | fest | A | FFA | ruhig | garten | kuckucks-klatsche | 3 / 7 |
| marshmallow-feuer | dosieren | genau | rund | seite | A | FFA | ruhig | wald | toaster-timing | 3 / 7 |
| ruebenziehen | reagieren | zuerst | eigenbereiche | seite | AB | FFA | hektisch | garten | schnapp-den-kaese | 3 / 7 |
| schaumschlaeger | kurbeln | genau | bahnen | seite | S | FFA | hektisch | kueche | waescheleine | 3 / 7 |
| zaehneputz-wette | malen | meiste | frei | fest | S | FFA | ruhig | bad | wackelturm | 3 / 7 |
| heissluft-korridor | balancieren | genau | frei | seite | A | FFA | wechselnd | garten | nussregen-netz | 3 / 7 |
| wasserbomben | werfen | meiste | insel | draufsicht | A | FFA | hektisch | garten | kruemel-kehraus | 3 / 7 |
| kreisel-kampf | rempeln | letzter | rund | schraeg | S | FFA | wechselnd | spielzimmer | pudding-gerangel | 3 / 7 |
| dosen-roboter | werfen | zuerst | buehne | fest | SA | FFA | wechselnd | spielzimmer | kuckucks-klatsche | 3 / 7 |
| schneeball-fort | werfen | meiste | eckig | draufsicht | SAB | FFA | wechselnd | wald | kruemel-kehraus | 3 / 7 |
| giesskannen-garten | zielen | meiste | eckig | schraeg | SA | FFA | ruhig | garten | sockenregen | 3 / 7 |
| frisbee-hund | werfen | genau | frei | draufsicht | SA | FFA | wechselnd | garten | nussregen-netz | 3 / 7 |
| kaktus-darts | zielen | mehrheit | rund | fest | A | FFA | ruhig | dachboden | toaster-timing | 3 / 7 |
| tomaten-torwand | timen | genau | buehne | fest | SA | FFA | hektisch | kueche | toaster-timing | 3 / 7 |
| angel-auswurf | dosieren | zuerst | bahnen | fest | SA | FFA | ruhig | teich | drei-tueren | 3 / 7 |
| papierflieger-post | liefern | genau | strecke | draufsicht | SA | FFA | ruhig | garten | gluehwuermchen-glas | 3 / 7 |
| kirschkern-spucken | werfen | genau | strecke | fest | A | FFA | wechselnd | garten | kuckucks-klatsche | 3 / 7 |
| wuerstchenkanone | zielen | zuerst | bahnen | schraeg | SA | FFA | wechselnd | kueche | pudding-gerangel | 3 / 7 |
| tablett-kellner | balancieren | zuerst | eckig | draufsicht | S | FFA | hektisch | kueche | kruemel-kehraus | 3 / 7 |
| steinmaennchen | stapeln | meiste | eigenbereiche | seite | AB | FFA | ruhig | teich | wackelturm | 3 / 7 |
| seiltanz | balancieren | zuerst | strecke | verfolger | SA | FFA | wechselnd | wald | magnet-maeuse | 3 / 7 |
| kartenhaus | timen | meiste | rund | fest | AB | FFA | ruhig | dachboden | toaster-timing | 3 / 7 |
| vier-arm-waage | waehlen | mehrheit | rund | schraeg | SA | FFA | ruhig | kueche | sockenregen | 3 / 7 |
| neige-labyrinth | balancieren | meiste | eigenbereiche | draufsicht | S | FFA | ruhig | spielzimmer | pilzpfluecker | 3 / 7 |
| jonglier-robo | fangen | meiste | buehne | fest | AB | FFA | hektisch | dachboden | sockenregen | 3 / 7 |
| stelzenlauf | balancieren | zuerst | strecke | schraeg | AB | FFA | ruhig | garten | beeren-rally | 3 / 7 |
| spielzeugkran | stapeln | ueberleben | buehne | seite | SA | FFA | wechselnd | spielzimmer | nussregen-netz | 3 / 7 |
| katzenbrett | balancieren | ueberleben | bahnen | seite | AB | FFA | ruhig | teich | kirschbaum-ruetteln | 3 / 7 |
| schneckenrennen | verstecken | zuerst | strecke | draufsicht | AB | FFA | wechselnd | garten | beeren-rally | 3 / 7 |
| bach-huepfen | waehlen | zuerst | eckig | draufsicht | SA | FFA | wechselnd | teich | kruemel-kehraus | 3 / 7 |
| rolltreppen-chaos | waehlen | zuerst | buehne | fest | S | FFA | hektisch | spielzimmer | drei-tueren | 3 / 7 |
| kletterbaum | zocken | zuerst | frei | seite | SA | FFA | ruhig | wald | nussregen-netz | 3 / 7 |
| ameisenstrasse | fahren | zuerst | rund | draufsicht | S | FFA | ruhig | garten | rasensprenger-rodeo | 3 / 7 |
| klopapier-abhang | fahren | zuerst | frei | schraeg | S | FFA | wechselnd | bad | beeren-rally | 3 / 7 |
| wasserrutsche | dosieren | zuerst | bahnen | verfolger | S | FFA | hektisch | bad | kanu-paddel | 3 / 7 |
| gartenparcours | rennen | zuerst | rund | fest | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| krebsgang | rennen | zuerst | eckig | fest | S | FFA | wechselnd | teich | beeren-rally | 3 / 7 |
| aufzieh-wettlauf | zocken | zuerst | bahnen | schraeg | AB | FFA | hektisch | spielzimmer | bienenstock-honig | 3 / 7 |
| fasslaeufer | balancieren | zuerst | bahnen | fest | A | FFA | hektisch | teich | kirschbaum-ruetteln | 3 / 7 |
| huetchen-huhn | merken | genau | buehne | schraeg | S | FFA | wechselnd | garten | pfannkuchen-wende | 3 / 7 |
| spuren-im-schnee | merken | zuerst | bahnen | draufsicht | S | FFA | wechselnd | wald | rasensprenger-rodeo | 3 / 7 |
| murmelbahn-merken | merken | meiste | frei | seite | AB | FFA | hektisch | spielzimmer | nussregen-netz | 3 / 7 |
| seerosen-paare | merken | zuerst | eckig | schraeg | S | FFA | ruhig | teich | saugroboter-sog | 3 / 7 |
| rezept-reihenfolge | merken | zuerst | rund | schraeg | A | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| farbraupe | merken | zuerst | frei | draufsicht | SA | FFA | hektisch | garten | kruemel-kehraus | 3 / 7 |
| leuchtturm-blinken | merken | zuerst | bahnen | verfolger | AB | FFA | ruhig | bad | specht-trommel | 3 / 7 |
| vogel-melodie | merken | ueberleben | buehne | seite | S | FFA | ruhig | wald | specht-trommel | 3 / 7 |
| wer-fehlt | merken | genau | frei | schraeg | SA | FFA | ruhig | spielzimmer | wackelturm | 3 / 7 |
| schattenraten | zielen | genau | frei | fest | S | FFA | wechselnd | dachboden | pendel-parade | 3 / 7 |
| einkaufsliste | merken | genau | eckig | draufsicht | SAB | FFA | hektisch | kueche | kruemel-kehraus | 3 / 7 |
| schatzgrube | zocken | ueberleben | eigenbereiche | seite | AB | FFA | wechselnd | wald | bienenstock-honig | 3 / 7 |
| grillmeister | sammeln | genau | rund | draufsicht | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| kuehlschrank-glueck | waehlen | mehrheit | buehne | fest | AB | FFA | wechselnd | kueche | kuckucks-klatsche | 3 / 7 |
| ballon-ballast | dosieren | meiste | strecke | seite | AB | FFA | wechselnd | teich | nussregen-netz | 3 / 7 |
| henne-im-schlaf | zocken | ueberleben | rund | draufsicht | SA | FFA | ruhig | garten | rasensprenger-rodeo | 3 / 7 |
| klippen-bremse | fahren | genau | insel | schraeg | A | FFA | ruhig | kueche | toaster-timing | 3 / 7 |
| brunnen-eimer | kurbeln | zuerst | eigenbereiche | fest | AB | FFA | wechselnd | wald | kirschbaum-ruetteln | 3 / 7 |
| pinata-poker | zocken | letzter | rund | seite | AB | FFA | ruhig | garten | bienenstock-honig | 3 / 7 |
| nussknacker | schaetzen | ueberleben | buehne | schraeg | AB | FFA | hektisch | dachboden | eiszapfen-tauwetter | 3 / 7 |
| wackelsteg | stapeln | ueberleben | strecke | schraeg | A | FFA | ruhig | teich | wackelturm | 3 / 7 |
| knopfkante | zielen | genau | eckig | draufsicht | A | FFA | ruhig | dachboden | toaster-timing | 3 / 7 |
| schere-stein-socke | waehlen | letzter | rund | seite | SA | FFA | hektisch | bad | sockenregen | 3 / 7 |
| eichel-auktion | schaetzen | genau | rund | fest | SA | FFA | ruhig | wald | toaster-timing | 3 / 7 |
| fuchs-und-baue | verstecken | ueberleben | insel | schraeg | SA | FFA | ruhig | wald | pudding-gerangel | 3 / 7 |
| kuchenmarkt | schaetzen | genau | strecke | seite | SA | FFA | wechselnd | garten | nussregen-netz | 3 / 7 |
| luegen-kiste | schaetzen | genau | eigenbereiche | schraeg | AB | FFA | ruhig | dachboden | toaster-timing | 3 / 7 |
| gleiche-antwort | waehlen | mehrheit | eigenbereiche | draufsicht | SA | FFA | hektisch | spielzimmer | kruemel-kehraus | 3 / 7 |
| huehnerleiter | waehlen | genau | strecke | seite | S | FFA | ruhig | garten | wippen-streit | 3 / 7 |
| kuchen-schnapper | waehlen | meiste | rund | draufsicht | AB | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| floss-fracht | stapeln | ueberleben | insel | schraeg | AB | FFA | wechselnd | teich | pudding-gerangel | 3 / 7 |
| rasenmaeher-muster | fahren | genau | eckig | draufsicht | S | FFA | wechselnd | garten | rasensprenger-rodeo | 3 / 7 |
| schneeengel | malen | genau | insel | verfolger | SA | FFA | wechselnd | wald | pudding-gerangel | 3 / 7 |
| gartenzaun | malen | mehrheit | insel | draufsicht | SA | FFA | ruhig | garten | matschmaler | 3 / 7 |
| wendefliesen | malen | mehrheit | insel | schraeg | S | FFA | wechselnd | bad | pudding-gerangel | 3 / 7 |
| spinnennetz | fangen | mehrheit | buehne | seite | SA | FFA | ruhig | wald | nussregen-netz | 3 / 7 |
| laternen-lichter | sammeln | mehrheit | frei | verfolger | SA | FFA | wechselnd | teich | nussregen-netz | 3 / 7 |
| domino-linien | stapeln | mehrheit | strecke | fest | SA | FFA | hektisch | spielzimmer | matschmaler | 3 / 7 |
| beet-und-giesskanne | dosieren | ueberleben | eckig | schraeg | SAB | FFA | wechselnd | garten | beeren-rally | 3 / 7 |
| schneewalze | dosieren | mehrheit | frei | schraeg | A | FFA | ruhig | wald | wackelturm | 3 / 7 |
| lichterkette | timen | mehrheit | rund | schraeg | AB | FFA | hektisch | dachboden | sockenregen | 3 / 7 |
| autoscooter-markt | rempeln | mehrheit | eckig | schraeg | S | FFA | hektisch | dachboden | kruemel-kehraus | 3 / 7 |
| einkaufswagen | liefern | zuerst | eckig | verfolger | SA | FFA | hektisch | kueche | kruemel-kehraus | 3 / 7 |
| seifenkisten-hang | fahren | zuerst | strecke | seite | S | FFA | hektisch | wald | pinguin-kegeln | 3 / 7 |
| schubkarre | balancieren | meiste | rund | verfolger | S | FFA | hektisch | garten | sockenregen | 3 / 7 |
| skateboard-hund | fahren | genau | eigenbereiche | seite | SA | FFA | hektisch | spielzimmer | seifenblasen-platzer | 3 / 7 |
| mini-u-boot | sammeln | mehrheit | eckig | seite | SA | FFA | hektisch | bad | kruemel-kehraus | 3 / 7 |
| drachensteigen | balancieren | mehrheit | frei | seite | S | FFA | ruhig | garten | wippen-streit | 3 / 7 |
| hamsterkugeln | sammeln | mehrheit | rund | fest | S | FFA | wechselnd | spielzimmer | rasensprenger-rodeo | 3 / 7 |
| kettenkarussell | sammeln | zuerst | rund | seite | SA | FFA | wechselnd | garten | nussregen-netz | 3 / 7 |
| blasebalg-boot | pumpen | zuerst | frei | verfolger | AB | FFA | wechselnd | teich | raupen-metronom | 3 / 7 |
| schafe-zaehlen | schaetzen | genau | bahnen | schraeg | SA | FFA | hektisch | garten | sockenregen | 3 / 7 |
| absurde-waage | schaetzen | meiste | insel | seite | S | FFA | ruhig | spielzimmer | kruemelkarussell | 3 / 7 |
| fehlerbild | suchen | genau | eckig | fest | AB | FFA | wechselnd | wald | kirschbaum-ruetteln | 3 / 7 |
| groesster-kuerbis | schaetzen | meiste | frei | verfolger | S | FFA | wechselnd | garten | nussregen-netz | 3 / 7 |
| wo-knackt-es | suchen | genau | frei | draufsicht | S | FFA | ruhig | wald | pilzpfluecker | 3 / 7 |
| pfeilwirrwarr | reagieren | ueberleben | rund | fest | S | FFA | hektisch | teich | rasensprenger-rodeo | 3 / 7 |
| gerade-linie | malen | genau | eigenbereiche | draufsicht | S | FFA | hektisch | kueche | sternschnuppen | 3 / 7 |
| ein-liter | dosieren | genau | eigenbereiche | schraeg | A | FFA | wechselnd | bad | toaster-timing | 3 / 7 |
| kipppunkt | schaetzen | meiste | eigenbereiche | seite | A | FFA | wechselnd | kueche | kuckucks-klatsche | 3 / 7 |
| schnecke-im-busch | schaetzen | genau | frei | verfolger | A | FFA | ruhig | garten | toaster-timing | 3 / 7 |
| pausenbrot-fabrik | liefern | zuerst | rund | draufsicht | SAB | FFA | hektisch | kueche | tablett-kellner | 3 / 7 |
| schnecken-post | liefern | zuerst | rund | verfolger | S | FFA | wechselnd | garten | rasensprenger-rodeo | 3 / 7 |
| eiswagen | waehlen | meiste | bahnen | fest | SAB | FFA | hektisch | teich | drei-tueren | 3 / 7 |
| sockenpaare | suchen | zuerst | frei | draufsicht | SAB | FFA | wechselnd | bad | beeren-rally | 3 / 7 |
| pizza-band | werfen | meiste | strecke | schraeg | AB | FFA | hektisch | kueche | sockenregen | 3 / 7 |
| fundbuero | suchen | genau | strecke | fest | SAB | FFA | ruhig | dachboden | toaster-timing | 3 / 7 |
| spielzeug-waschstrasse | malen | meiste | eigenbereiche | schraeg | SAB | FFA | wechselnd | spielzimmer | pudding-gerangel | 3 / 7 |
| zoofuetterung | werfen | genau | buehne | seite | SAB | FFA | wechselnd | wald | kurbelradio | 3 / 7 |
| pizzateig-wirbel | dosieren | genau | buehne | seite | AB | FFA | hektisch | kueche | seifenblasen-platzer | 3 / 7 |
| senf-oder-ketchup | timen | genau | strecke | draufsicht | AB | FFA | hektisch | garten | kanu-paddel | 3 / 7 |
| katz-und-maeuse | fangen | meiste | eckig | draufsicht | SA | 1v3 | wechselnd | kueche | kruemel-kehraus | 3 / 7 |
| vogelscheuche | ausweichen | meiste | eckig | fest | SA | 1v3 | ruhig | garten | drei-tueren | 3 / 7 |
| geist-im-schrank | suchen | meiste | rund | draufsicht | SA | 1v3 | ruhig | dachboden | gluehwuermchen-glas | 3 / 7 |
| kegelriese | zielen | meiste | bahnen | fest | SA | 1v3 | hektisch | spielzimmer | seifenblasen-platzer | 3 / 7 |
| leuchtturmwaerter | reagieren | meiste | insel | schraeg | S | 1v3 | ruhig | teich | kruemelkarussell | 3 / 7 |
| riesenhuhn | sammeln | meiste | insel | verfolger | SA | 1v3 | hektisch | garten | kruemelkarussell | 3 / 7 |
| taktstock | timen | genau | buehne | fest | S | 1v3 | wechselnd | spielzimmer | pendel-parade | 3 / 7 |
| schneefestung | werfen | meiste | eigenbereiche | schraeg | SA | 1v3 | wechselnd | wald | pudding-gerangel | 3 / 7 |
| busch-versteck | verstecken | meiste | frei | schraeg | SA | 1v3 | ruhig | wald | wackelturm | 3 / 7 |
| hahn-auf-dem-mist | timen | meiste | strecke | seite | A | 1v3 | wechselnd | garten | pendel-parade | 3 / 7 |
| pudding-tauziehen | timen | meiste | strecke | seite | AB | 2v2 | hektisch | kueche | murmelbahn-merken | 3 / 7 |
| schubkarren-paar | fahren | meiste | eckig | verfolger | S | 2v2 | ruhig | garten | magnet-maeuse | 3 / 7 |
| melonen-volley | timen | meiste | eckig | schraeg | SA | 2v2 | wechselnd | garten | pudding-gerangel | 3 / 7 |
| laken-schleuder | zielen | meiste | buehne | fest | A | 2v2 | ruhig | teich | kuckucks-klatsche | 3 / 7 |
| fass-ins-tor | rempeln | meiste | eckig | draufsicht | S | 2v2 | wechselnd | wald | kruemel-kehraus | 3 / 7 |
| bretter-bruecke | stapeln | meiste | insel | schraeg | SA | 2v2 | ruhig | teich | pudding-gerangel | 3 / 7 |
| kissen-fussball | fangen | meiste | eckig | fest | SA | 2v2 | hektisch | spielzimmer | sockenregen | 3 / 7 |
| karottenstaffel | rennen | meiste | bahnen | schraeg | SA | 2v2 | hektisch | garten | sockenregen | 3 / 7 |
| leiter-tragen | liefern | meiste | frei | draufsicht | S | 2v2 | ruhig | dachboden | pilzpfluecker | 3 / 7 |
| eimerkette | liefern | meiste | strecke | fest | SA | 2v2 | wechselnd | wald | pendel-parade | 3 / 7 |
| arche-zimmern | pumpen | meiste | insel | schraeg | SA | Koop | hektisch | teich | sockenregen | 3 / 7 |
| sandburg-flut | stapeln | meiste | eigenbereiche | schraeg | AB | Koop | wechselnd | teich | bienenstock-honig | 3 / 7 |
| ameisen-picknick | fangen | meiste | eckig | draufsicht | SAB | Koop | hektisch | garten | kruemel-kehraus | 3 / 7 |
| waesche-gewitter | sammeln | meiste | strecke | seite | SA | Koop | hektisch | garten | seifenblasen-platzer | 3 / 7 |
| schafe-gatter | rennen | meiste | frei | verfolger | S | Koop | ruhig | wald | zaehneputz-wette | 3 / 7 |
| ballon-seile | dosieren | meiste | rund | fest | A | Koop | ruhig | garten | goldfisch-teich | 3 / 7 |
| weichensteller | reagieren | meiste | strecke | draufsicht | A | Koop | wechselnd | spielzimmer | kuckucks-klatsche | 3 / 7 |
| haengebruecke | balancieren | meiste | frei | seite | AB | Koop | wechselnd | wald | nussregen-netz | 3 / 7 |
| wurm-fuetterung | werfen | meiste | insel | fest | SA | Koop | wechselnd | teich | pudding-gerangel | 3 / 7 |
| raketenstart | timen | meiste | buehne | fest | AB | Koop | wechselnd | dachboden | kuckucks-klatsche | 3 / 7 |
