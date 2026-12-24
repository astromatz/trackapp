# 🏃‍♂️ TrackApp – Gesundheit & Training PWA

Eine Progressive Web App (PWA) zum lokalen Erfassen von Körperwerten und täglichen Kraftübungen auf dem Smartphone. Entwickelt für die direkte Nutzung im Browser (z. B. via GitHub Pages) mit nativer App-Haptik auf dem Home-Bildschirm.

---

## ✨ Features

### ⚖️ Körperwerte & Gesundheit
- **Messwerte:** Erfassung von Gewicht (kg), optional Muskelanteil (%) und Fettanteil (%).
- **Automatische Berechnung:** Ermittlung des Body-Mass-Index (BMI) basierend auf deinen hinterlegten Einstellungen.
- **Verlaufsdiagramme:** Interaktive Verläufe über 7 Tage, 30 Tage, 3 Monate, das laufende Jahr (ab 1. Januar), 1 Jahr oder frei wählbare Zeiträume.
- **Gesunder Bereich:** Muskelanteil, Fettanteil und BMI als Halbkreis-Anzeige. Der grüne mittlere Teil ist der gesunde Bereich, darunter steht der Abstand in Worten. Antippen öffnet den Verlauf.
- **Herkunft der Bereiche:** BMI 18,5 bis 24,9 nach WHO. Muskel- und Fettanteil sind feste Richtwerte je Geschlecht ohne Altersbezug (siehe „Offene Punkte“).

### 💪 Training & Übungserfassung
- **Übungen:** Liegestütze und Kniebeugen mit Wiederholungen, Hanteltraining als Einheit mit einem Tipp.
- **Mehrere Einheiten pro Tag:** Mehrere Trainingsdurchgänge am selben Tag erfassbar; Wiederholungen werden tagesbasiert automatisch kumuliert.
- **Komfortable Eingabe:** Schnelle Mengenauswahl über Stepper-Buttons (±1 und ±5 Wiederholungen).
- **Rückwirkende Pflege:** Beliebiges Datum wählbar, um vergangene Trainingstage nachzutragen oder bestehende Einträge zu korrigieren.
- **Trainingsvisualisierung:** Eigene Verlaufsdiagramme für die Gesamtzahl pro Tag, bei langen Zeiträumen pro Monat.

### 🌙 Helles und dunkles Design
- Folgt automatisch der Einstellung des Geräts. Die Farben stehen in `index.html` unter `:root`.

### 💾 Datenmanagement & Privatsphäre
- **100 % lokal (Datenschutz):** Alle Daten verbleiben ausschließlich im `localStorage` deines Browsers. Es findet keine Übertragung an externe Server oder Clouds statt.
- **Keine fremden Server:** Die App verbindet sich nur mit GitHub, wo sie gehostet ist. GitHub sieht dabei wie jeder Hoster die IP-Adresse. Die Diagramm-Bibliothek liegt im Repo und wird nicht von einem CDN geladen.
- **Getrennte Datenhaltung:** Trainingsdaten (`exercises`) und Messwerte (`measurements`) werden unabhängig voneinander verwaltet, sodass historische Gewichtsdaten unberührt bleiben.
- **Export:** Eine CSV-Datei mit allen Messungen und sämtlichen Trainings. Vor dem Speichern liest die App die Datei testweise ein und bricht ab, wenn ein Eintrag fehlen würde.
- **Import mit Prüfung:** Ein Knopf für die Exportdatei, Sicherungsdateien und die früheren getrennten CSV-Dateien (auch mehrere zugleich), auch aus Excel (Semikolon, Dezimalkomma, TT.MM.JJJJ). Vor dem Speichern zeigt die App, was neu, vorhanden, abweichend oder nicht lesbar ist. Ein Import löscht nichts und lässt sich direkt danach rückgängig machen. Fehlende Muskel- und Fettwerte bleiben leer. Einträge mit ungültigem Datum lassen sich beim Import und im Bereich „Daten“ korrigieren.
- **Offline-Fähigkeit:** Dank Service Worker voll funktionsfähig ohne aktive Internetverbindung.

---

## 📱 Installation als App

### Auf dem iPhone (Safari)
1. Rufe deine GitHub-Pages-URL in **Safari** auf. https://astromatz.github.io/trackapp/
2. Tippe unten in der Menüleiste auf das **Teilen-Symbol** (Viereck mit Pfeil nach oben).
3. Scrolle im Menü nach unten und wähle **„Zum Home-Bildschirm“**.
4. Bestätige mit **„Hinzufügen“**. Die App startet danach im Vollbildmodus ohne Browserleisten.

### Auf Android (Chrome)
1. Öffne die URL in **Google Chrome**.
2. Tippe auf das Menü (Drei Punkte) oben rechts.
3. Wähle **„App installieren“** oder **„Zum Startbildschirm hinzufügen“**.

---

## 🚀 Deployment über GitHub Pages

1. **Dateien bereitstellen:** Lade alle Projektdateien in den Stammordner (`/`) deines GitHub-Repositories hoch.
2. **Pages aktivieren:**
   - Gehe im Repository auf **Settings** → **Pages**.
   - Wähle unter **Source** die Option *„Deploy from a branch“*.
   - Wähle als Branch `main` (oder `master`) und als Ordner `/ (root)`.
   - Klicke auf **Save**.
3. **Aufrufen:** Nach kurzer Bereitstellungszeit ist die App unter `https://<dein-nutzername>.github.io/<repository-name>/` erreichbar.

---

## 📁 Dateistruktur

```text
trackapp/
├── index.html        # Hauptansicht mit den Tabs: Gewicht, Training, Ergebnisse, Daten, Einstellungen
├── app.js            # Logik für Berechnungen, Diagramme, LocalStorage und CSV-Handling
├── sw.js             # Service Worker für Caching und Offline-Betrieb
├── lib/              # Chart.js 3.9.1 (Diagramme) mit Lizenztext
├── manifest.json     # PWA-Manifest (App-Metadaten, Standalone-Modus, Icons)
├── README.md         # Projektdokumentation
├── icon-120.png      # App-Icon (120x120)
├── icon-152.png      # App-Icon (152x152)
├── icon-180.png      # App-Icon für iOS Apple Touch Icon (180x180)
├── icon-192.png      # PWA-Icon Android (192x192)
└── icon-512.png      # PWA-Icon hochauflösend (512x512)
```

---

## 🔧 Technische Hinweise

- Aktuell: Version 13, Cache `gesundheitstracker-v14` (`sw.js`). Bei jeder Änderung beide Nummern erhöhen.
- Die Schlüssel im `localStorage` (`measurements`, `exercises`, `settings`, `lastBackup`, `lastBackupPrompt`) nicht umbenennen, sonst sind die Daten weg.
- Hanteltraining: Typ `hanteltraining`, `wiederholungen` ist die Zahl der Einheiten. Versionen bis 10 zeigen solche Einträge als Kniebeugen an.

## 📌 Offene Punkte

- Die Richtwerte für Muskel- und Fettanteil berücksichtigen das Alter nicht.

---

## 📄 Verwendete Bibliothek

Chart.js 3.9.1, MIT-Lizenz (siehe `lib/LICENSE-chart.js.txt`).
