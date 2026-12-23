# Übergabe TrackApp – Redesign und Hanteltraining

> Dieser Branch (`claude/handover`) wird **nie** in `main` übernommen. Er dient nur der Übergabe an die nächste Sitzung.
> Stand: 23.12.2026

## Live-Stand

- `main`: Commit `c7de362`, in der App steht „Version 10“, Cache `gesundheitstracker-v11` (`sw.js`)
- Live-Adresse: https://astromatz.github.io/trackapp/ (GitHub Pages, veröffentlicht `main`)
- Am App-Code wurde für das Redesign **noch nichts geändert**.

## Auftrag von Mathias

1. Das Layout soll schicker und moderner werden, die Funktionen bleiben im Prinzip gleich.
2. Im Training kommt ein neuer Button **Hanteltraining** dazu. Unter dem Button steht, wie viele Trainingseinheiten an dem Tag absolviert wurden.
3. Erst drei Vorschläge als Mockup, dann entscheidet er.

## Erledigt

Drei klickbare Entwürfe, je fünf Bereiche, mit Beispieldaten. Der Link öffnet nur mit Mathias' Konto:

- Übersicht: https://claude.ai/artifact/RTvKiswvcJbQkAwPZxM7ws
- A Klar: https://claude.ai/artifact/RTvKiswvcJbQkAwPZxM7ws#play-Main
- B Abend: https://claude.ai/artifact/RTvKiswvcJbQkAwPZxM7ws#play-B
- C Plakat: https://claude.ai/artifact/RTvKiswvcJbQkAwPZxM7ws#play-C

| Entwurf | Stil | Hanteltraining | Schrift | Schwäche |
|---|---|---|---|---|
| A Klar | hell, ruhig, Blau `#2447E8` | dritte Übungskachel, Zähler darin, zwei Tipps | Instrument Sans | zwei Tipps statt einem |
| B Abend | dunkles Petrol `#0C2B30`, Apricot `#FFB08F`, Wochenleiste | eigener Button, darunter Zähler mit Scheiben | Outfit | Tagesübersicht erst nach Scrollen |
| C Plakat | Farbflächen: Liegestütze `#FF7A52`, Kniebeugen `#A9C1FF`, Hanteln `#FFD84A`, Gewicht `#FFBBD0` | eigener Button, darunter „2 Einheiten an diesem Tag“ | Archivo (breit) | am lautesten |

Claudes Empfehlung war C: alle drei Tageswerte ohne Scrollen, Hanteleinheit mit einem Tipp. Sonst A mit dem Ein-Tipp-Button aus C.

Quelltext der Entwürfe: Artifact-Slug `c61d86f6-83ac-4f24-b1f4-c84b37756c56`. Mit `list_files` und `read_file` lesen (`read_artifact` geht hier nicht). A steht in `project/Main.dc.html`, B in `project/B.dc.html`, C in `project/C.dc.html`. Die übrigen Dateien zeigen nur dieselben Entwürfe mit anderem Startbereich.

In allen Entwürfen neu gegenüber heute:
- Navigation unten
- kurze Hinweise statt `alert()`, Löschen von Trainingseinheiten mit „Rückgängig“ statt `confirm()`
- Gewicht vorausgefüllt, in 0,1-kg-Schritten verstellbar
- Datentabelle: Zeile antippen, dann Bearbeiten oder Löschen

## Offene Fragen an Mathias

1. **Welcher Entwurf?** Er wollte eine Nacht darüber schlafen. Mischungen sind möglich.
2. **Was zählt der Zähler?** In den Entwürfen nur Hanteleinheiten. Alternative: alle Trainingseinheiten des Tages. Noch nicht bestätigt.

## Erkenntnisse für die Umsetzung

Der Code kennt nur zwei Übungen. Betroffene Stellen in `app.js` (Zeilen bei Commit `c7de362`):

| Stelle | Problem |
|---|---|
| 220 ff. `setExerciseType`, 236 ff. `saveExercise` | nur zwei Umschalter, Wiederholungen sind Pflicht |
| 290/291 `updateDaySummary` | Tagessummen nur für zwei Übungen |
| 324/325 Tagesliste | alles außer Liegestütze heißt „Kniebeugen“ |
| `saveEditedExercise` und Auswahl `editExTyp` in `index.html` | Hanteltraining fehlt, Wiederholungen sind Pflicht |
| 678 ff. `updateExerciseCharts` | drittes Diagramm fehlt |
| 890 und 903 Datentabelle | alles außer Liegestütze zählt als Kniebeugen |
| 1138 `importExerciseCSV` | unbekannte Übungen werden **ohne Hinweis übersprungen** |

- Vorschlag Datenmodell: neuer Typ `hanteltraining` mit `wiederholungen: 1` je Einheit. Dann passen Summen, CSV-Format und die Prüfung `wiederholungen > 0` ohne Umbau, und alte Daten bleiben unverändert.
- Die JSON-Sicherung filtert nicht nach Übung und sollte Hanteleinheiten ohne Änderung mitnehmen (aus dem Code gelesen, nicht getestet).
- **Risiko beim Zurücksetzen:** Nach einem Revert würde die alte Version schon gespeicherte Hanteleinheiten in Tagesliste und Datentabelle als Kniebeugen anzeigen. Ihr CSV-Import würde sie überspringen.
- **Schriften** nicht von Google laden, sondern als woff2 ins Repo legen, mit Lizenztext und Eintrag in der Cache-Liste. Die Entwürfe laden sie nur im Mockup von Google.
- `touch-action: manipulation` (`index.html:30`) behalten: verhindert den Doppeltipp-Zoom auf den Zählertasten.
- Die Schlüssel im `localStorage` (`measurements`, `exercises`, `settings`, `lastBackup`, `lastBackupPrompt`) nicht umbenennen, sonst sind die Daten weg.
- Fortgeschriebene Muskel- und Fettwerte bleiben in der Tabelle grau.

## Nächste Schritte

1. **Mathias:** die zwei offenen Fragen beantworten.
2. **Mathias, vor dem Live-Gang:** in der App unter Einstellungen „Sicherung erstellen“.
3. **Claude:** neuer Branch von `main`, z. B. `claude/redesign`. Entwurf und Hanteltraining umsetzen, alle Stellen aus der Tabelle, README nachziehen, Version 11 und Cache v12.
4. **Claude:** im Browser testen (Desktop und 390 px): vorhandene Daten bleiben erhalten, Neuladen, CSV-Export und -Import mit Hanteleinheiten, Sicherung und Wiederherstellung, keine Anfragen an fremde Server.
5. **Claude:** Screenshot in Handybreite schicken, dann Pull Request. Nicht direkt auf `main`, solange Mathias das nicht ausdrücklich freigibt.
6. **Mathias:** Pull Request übernehmen, auf dem iPhone testen.

Aufräumen, unkritisch: `claude/fix-doppeltipp-zoom` steckt vollständig in `main`. `claude/readme-link` wurde nie übernommen, der Link zur App steht aber inzwischen in der README. Beide kann Mathias unter „Branches“ löschen.

## Wie getestet, was ungetestet ist

- Entwürfe: alle 15 Bildschirme angesehen (jeweils der obere Ausschnitt). Eintragen, Zählen, Löschen, Rückgängig, Tageswechsel und Zeiträume per Skript geprüft.
- Nicht getestet: Bedienung der Entwürfe auf dem iPhone.
- Die Live-Seite war aus der Sitzung nicht erreichbar (Netzwerkfreigabe).
