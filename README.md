# Danish OS – Personal Management Cockpit

Danish OS ist ein persönliches Management-Informationssystem für Lebensplanung,
Zielverfolgung, Zeiterfassung und Fortschrittsanalyse. Der Aufbau orientiert sich
an einem Fahrzeug-Cockpit: wenige präzise Instrumente, klare Linien, ein einziger
roter Akzent als „Zeiger“. Das Design folgt einem ruhigen skandinavischen Stil.

Die App läuft lokal im Browser und braucht kein Benutzerkonto. Alle Daten liegen
in der IndexedDB des jeweiligen Geräts. Optional lassen sich mehrere Geräte
(iPhone, Mac) über die **eigene Dropbox** synchronisieren. Das geschieht nur, wenn
du Dropbox ausdrücklich verbindest.

**Online-Version (installierbar als App):** https://danreborn.github.io/Danish-OS/

---

## Installation und lokaler Start

Voraussetzung: **Node.js ≥ 20** (getestet mit Node 26) und npm.

```bash
cd Danish-OS
npm install          # Abhängigkeiten installieren
npm run dev          # Entwicklungsserver → http://localhost:5173
```

Weitere Befehle:

| Befehl              | Zweck                                                   |
| ------------------- | ------------------------------------------------------- |
| `npm run build`     | Typprüfung + Produktions-Build nach `dist/`             |
| `npm run preview`   | Produktions-Build lokal ausliefern                      |
| `npm test`          | Unit- und Integrationstests (Vitest, fake-indexeddb)    |
| `npm run typecheck` | Nur TypeScript-Prüfung                                  |

Für den Produktions-Build reicht ein beliebiger statischer Webserver, der `dist/`
ausliefert. Einen Server oder eine Datenbank braucht die App nicht.

### Als Mac-App (Danish OS.app)

```bash
npm run app:build    # → release/Danish OS-darwin-universal/Danish OS.app + release/Danish-OS-<version>-mac.zip
npm run app:dev      # App lokal starten, ohne zu paketieren
```

Die App ist ein **Universal Binary** und läuft auf Apple-Silicon- und Intel-Macs.
Sie funktioniert komplett offline, Netzwerkzugriffe sind technisch gesperrt. Die
Daten liegen unter `~/Library/Application Support/Danish OS`.

**Auf einen anderen Mac übertragen:**

1. `release/Danish-OS-<version>-mac.zip` übertragen, z. B. per AirDrop, USB-Stick oder Cloud.
2. Auf dem Ziel-Mac das ZIP entpacken und `Danish OS.app` in den Ordner *Programme* ziehen.
3. Beim ersten Start meldet macOS, dass der Entwickler nicht verifiziert ist. Die App
   ist lokal gebaut und nicht bei Apple notarisiert.
   Lösung: *Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“*.
   Alternativ im Terminal: `xattr -dr com.apple.quarantine "/Applications/Danish OS.app"`
4. Bestehende Daten mitnehmen: auf dem alten Gerät *Einstellungen → Backup → Exportieren*,
   auf dem neuen Gerät *Einstellungen → Backup → Importieren*.

### Als App auf iPhone und Mac (PWA) – empfohlen

Die gehostete Version ist eine installierbare Web-App. Sie funktioniert nach dem
ersten Laden auch offline.

**iPhone (Safari):**
1. https://danreborn.github.io/Danish-OS/ in **Safari** öffnen.
2. Teilen-Symbol (□↑) → **„Zum Home-Bildschirm“** → „Als Web-App öffnen“ aktiviert lassen → **Hinzufügen**.
3. Danish OS ab jetzt immer über das Icon auf dem Home-Bildschirm starten. Es läuft
   dann im Vollbild ohne Safari-Leisten und hat einen eigenen Datenspeicher.

**Mac (Safari, macOS 14+):**
1. Die URL in Safari öffnen → Menü **Ablage → „Zum Dock hinzufügen …“**.
2. Danish OS erscheint im Dock und in *Programme* wie eine normale App.

*Wichtig:* Jede installierte App hat ihren **eigenen** Speicher. Ein Safari-Tab und
die Home-Bildschirm-App teilen keine Daten. Deshalb immer die installierte App nutzen.

### Synchronisation über Dropbox (kostenlos)

Alle Geräte lesen und schreiben eine einzige Datei
`Apps/<App-Name>/danish-os-sync.json` in **deiner** Dropbox. Es gibt keinen eigenen
Server, und niemand außer dir und Dropbox sieht die Daten. Der kostenlose
Dropbox-Basic-Tarif reicht aus.

**Einmalig: Dropbox-App anlegen (ca. 3 Minuten)**
1. https://www.dropbox.com/developers/apps → **Create app**.
2. *Scoped access* → *App folder* → Name, z. B. `DanishOS-<dein-name>` → **Create app**.
3. Reiter **Permissions**: `files.metadata.read`, `files.content.read` und `files.content.write` anhaken → **Submit**.
4. Reiter **Settings**: den **App key** kopieren. Er ist nicht geheim, ein Redirect-URI ist nicht nötig.

**Auf jedem Gerät:**
1. *Einstellungen → Synchronisation*: App key ist bereits in `.env` (im Repository) hinterlegt
   und wird beim Build eingebaut. Ohne `.env` fragt die App einmalig danach.
2. **„1. Bei Dropbox anmelden“** → erlauben → den angezeigten **Code kopieren**.
3. Zurück in Danish OS: Code einfügen → **Verbinden**.
4. Auf einem **zweiten Gerät** bei der Ersteinrichtung nicht „Bereiche übernehmen“
   wählen, sondern unten **„Danish OS schon auf einem anderen Gerät?“**. Sonst entstehen
   doppelte Bereiche.

**Verhalten:** Danish OS synchronisiert beim Start, beim Zurückkehren in die App,
4 Sekunden nach jeder Änderung und alle 2 Minuten. Offline erfasste Daten werden
später zusammengeführt. Gleichzeitige Änderungen an *verschiedenen* Einträgen gehen
nie verloren. Wird *derselbe* Eintrag auf zwei Geräten geändert, gewinnt die zuletzt
gespeicherte Änderung. Endgültig Gelöschtes bleibt auf allen Geräten gelöscht. Ein
Backup-Import oder „Alles zurücksetzen“ wirkt auf allen verbundenen Geräten.
Darstellung, Widgets und Timer bleiben pro Gerät.

*Hinweis:* Firmennetzwerke blockieren Dropbox teilweise. Dann zeigt Danish OS einen
Sync-Fehler, lokal funktioniert die App aber weiter. Die Mac-App (Electron) ist
bewusst komplett offline und unterstützt keine Synchronisation.

**Bestehende Daten umziehen:** im alten Danish OS (localhost oder Mac-App)
*Einstellungen → Backup → Exportieren* wählen und in der installierten App
*Importieren*. Danach Dropbox verbinden.

### Veröffentlichen (GitHub Pages)

```bash
npm run deploy   # Build + Push von dist/ auf den Branch gh-pages
```

---

## Funktionsumfang (MVP, Phasen 1–4)

| Bereich | Inhalt |
| --- | --- |
| **Cockpit (Dashboard)** | Vier Rundinstrumente zeigen Wochenzeit gegen Wochenbudget, erledigte Tagesprioritäten, den durchschnittlichen Zielfortschritt messbarer Ziele und die aktuelle Aktivitätsserie. Dazu kommen konfigurierbare Widgets: Schnellerfassung mit Timer und Gewohnheits-Check-ins, höchstens drei Tagesprioritäten, Lebensbereiche, Zielfortschritt, Fristen und Meilensteine (30 Tage, überfällige rot markiert), Aktivität der Woche, Zeitverteilung, Soll/Ist, Regelmäßigkeit und eigene Kennzahlen. Unter „Dashboard anpassen“ lassen sich Widgets ein- und ausblenden und neu anordnen. |
| **Lebensbereiche** | Beim ersten Start werden zehn Bereiche vorgeschlagen und einzeln ausgewählt. Danach liegen sie nur noch als Daten vor. Bereiche lassen sich anlegen, umbenennen und mit Farbe und Icon versehen. Außerdem können sie sortiert, archiviert, gelöscht und wiederhergestellt werden. Pro Bereich sind ein Wochenbudget (Soll) und **eigene Kennzahlen** möglich, jeweils mit Einheit, Aggregation (Summe, Durchschnitt oder letzter Wert), Periode (Woche oder Monat), optionalem Sollwert und Anzeige auf dem Dashboard. |
| **Ziele** | Jedes Ziel hat Titel, Beschreibung, Start- und optionales Zieldatum, Priorität, Status, Zielwert, aktuellen Wert, Einheit und Meilensteine. Unterstützte Typen: quantitativ, zeitbasiert, prozentual, Ja/Nein, Gewohnheit (Tage pro Woche), Meilensteine und ohne Zielwert. Der Fortschritt wird abhängig vom Typ berechnet. Ziele ohne messbaren Zielwert zeigen **keine** Prozentzahl. Für jedes Ziel gibt es einen historischen Verlauf. Ziele lassen sich archivieren, löschen und wiederherstellen. |
| **Zeiterfassung** | Start-Stopp-Timer, der auch nach dem Neuladen weiterläuft, und manuelle Einträge mit Datum, Bereich, Ziel, Dauer, Beschreibung, Menge und Kennzahl. Die Wochenansicht ist nach Tagen gruppiert. Einträge lassen sich bearbeiten und löschen, mit „Rückgängig“ und Papierkorb. Taste **N** öffnet die Schnellerfassung von jeder Seite aus. |
| **Statistik** | Zeiträume: Woche, Monat, 12 Wochen und 12 Monate. Filter nach Bereich. Diagramme: gestapelte Balken für den Zeitverlauf, ein Ring für die Zeitverteilung, eine Linie für den Wochentrend mit Mittelwert, Soll/Ist, eine Regelmäßigkeits-Heatmap und Regelmäßigkeit je Bereich. Dazu Zielfortschritt, historische Zielentwicklung und eigene Kennzahlen in ihrer jeweiligen Einheit. CSV-Export für Zeit nach Bereich, Aktivitäten und Zielfortschritt. |
| **Reflexion** | Private Einträge vom Typ Tag, Woche oder Erkenntnis, mit optionaler Stimmung. Einträge können mit Zielen verknüpft werden. Die Übersicht ist chronologisch nach Monaten gegliedert. Volltextsuche über Text, Titel und verknüpfte Ziele, dazu ein Typfilter. |
| **Wochenreview** | Wird automatisch erzeugt und zeigt: erreichte Meilensteine, investierte Zeit pro Bereich im Vergleich zur Vorwoche, Fortschritt der wichtigsten Ziele mit ihrem Beitrag in dieser Woche und nicht erreichte Wochenziele. Dazu kommen ein Feld für die persönliche Reflexion und die Planung von bis zu fünf Prioritäten für die kommende Woche. Über die Navigation lassen sich frühere Wochen ansehen. |
| **Einstellungen** | Light-, Dark- oder System-Modus, Dashboard-Widgets, JSON-Backup (Export und Import mit vollständiger Validierung), Papierkorb (wiederherstellen oder endgültig löschen) und das Zurücksetzen aller Daten. |
| **KI-Export** | Ein selbsterklärendes Markdown-Dokument als Quelle für NotebookLM, ChatGPT o. Ä. Es enthält eine Lesehilfe zum Datenmodell, eine Gesamtübersicht, alle Bereiche und Ziele mit Fortschritt und Meilensteinen, Wochenübersichten mit Wochenprioritäten, Tagesprioritäten, Reflexionen und das Aktivitätsprotokoll. Zeitraum, Reflexionen und Protokoll sind wählbar. |
| **Mobil** | Responsives Layout ab 320 px Breite, Menü als ausklappbare Sidebar und schwebender „+“-Button zum Erfassen. |

### Datenprinzipien

* **Nur echte Daten:** Jede Kennzahl wird aus erfassten Daten berechnet. Fehlen
  Daten, erscheint ein leerer Zustand mit einem Hinweis. Platzhalterwerte gibt es nicht.
* **Keine vermischten Einheiten:** Zeit (Minuten), Zielmengen und eigene
  Kennzahlen werden getrennt ausgewertet. Diagramme zeigen jeweils nur eine Einheit.
  Der Durchschnitt im Cockpit mittelt ausschließlich einheitenlose Erfüllungsgrade.
* **Löschen ist umkehrbar:** Was gelöscht wird, landet im Papierkorb
  (Soft Delete). Erst ein endgültiges Löschen entfernt die Daten. Dabei wird
  konsistent aufgeräumt: Ein Bereich nimmt seine Ziele und Aktivitäten mit. Bei einem
  Ziel bleiben die verknüpften Zeiten im Bereich erhalten, nur die Zielzuordnung
  entfällt. Verknüpfungen in Reflexionen und Prioritäten werden entfernt.

---

## Architektur

```
src/
├── domain/           Datenmodell + reine Geschäftslogik (ohne React, ohne Browser-APIs)
│   ├── types.ts        Entitäten, Backup-Format, Sync-Format, Erweiterungspunkt ReflectionAnalyzer
│   ├── defaults.ts     Vorschläge für die Ersteinrichtung, Widget-Katalog, Beschriftungen
│   ├── factories.ts    Erzeugung neuer Entitäten mit Standardwerten
│   ├── dates.ts        Datums- und Wochenlogik (ISO-Wochen, lokale Zeitzone), deutsche Formatierung
│   ├── progress.ts     Fortschritt je Zieltyp, historische Zielentwicklung, Fristen
│   ├── stats.ts        Statistik-Engine (Zeitreihen, Verteilung, Soll/Ist, Regelmäßigkeit, Kennzahlen, CSV)
│   ├── review.ts       Wochenreview, Reflexionssuche
│   ├── aiExport.ts     KI-Export als Markdown (NotebookLM, ChatGPT …)
│   ├── selectors.ts    Abgeleitete Sichten (aktive Bereiche/Ziele), Werteprotokoll
│   ├── sync.ts         Sync-Zusammenführung: Last-Writer-Wins je Datensatz, Tombstones, Referenzbereinigung
│   └── validation.ts   Backup-Validierung (Struktur, Wertebereiche, IDs, Referenzen)
├── data/             Persistenz
│   ├── db.ts           IndexedDB-Schema (via `idb`), ein Object Store je Entität + Tombstones (v2)
│   └── repository.ts   CRUD, Archivieren, Papierkorb, kaskadierendes Löschen, atomarer Import, applyMerge
├── sync/
│   ├── engine.ts       syncOnce: lesen → zusammenführen → mit Revision hochladen (Konflikt → erneut)
│   └── dropbox.ts      Dropbox-Client: OAuth PKCE (Code-Eingabe), Token-Refresh, Datei mit Revision
├── state/
│   ├── store.tsx       React-Context: verbindet UI mit Repository + Domäne (IndexedDB = Single Source of Truth)
│   └── sync.tsx        Sync-Auslöser (Start, Sichtbarkeit, Online, nach Änderungen, Intervall) + Status
├── sw-template.js    Service Worker (Offline-Cache der App-Dateien; wird beim Build erzeugt)
└── ui/               Darstellung
    ├── App.tsx         Shell: Sidebar, Hash-Routing, Theme, Onboarding-Weiche
    ├── components/     Wiederverwendbare Bausteine (Card, Modal, Gauge, ProgressView, Diagramme, Timer, Toast/Confirm)
    ├── forms/          Formulare für Bereich, Ziel und Aktivität (inkl. globaler Schnellerfassung)
    ├── widgets/        Dashboard-Widgets (Registry: WidgetType → Komponente)
    └── pages/          Cockpit, Zeiterfassung, Ziele, Lebensbereiche, Statistik, Wochenreview, Reflexion, Einstellungen
electron/main.cjs     Mac-App-Hülle: eigenes Protokoll danish://, Netzwerk gesperrt, ein Fenster
scripts/package-mac.mjs  Paketierung als Universal-App + ZIP (ad-hoc signiert)
scripts/deploy-pages.mjs Veröffentlichung auf GitHub Pages
public/               PWA-Manifest und App-Icons
build/                App-Icon (SVG → icns)
tests/                Vitest: Domänenlogik, Repository-Lebenszyklus, Backup, KI-Export, Zwei-Geräte-Sync
```

**Schichtung.** `domain` hängt von keiner anderen Schicht ab. `data` kennt nur
`domain`. `ui` greift über `state/store.tsx` auf Daten zu und ruft die reinen
Domänenfunktionen direkt auf, um Kennzahlen zu berechnen. Nach jeder
Schreiboperation wird der Bestand neu aus IndexedDB geladen. Für die
Datenmengen eines einzelnen Menschen ist das schnell genug und hält den Zustand
garantiert konsistent.

**Technologie.** React 19, TypeScript, Vite, Tailwind CSS 4 (Design-Tokens als
CSS-Variablen für Light und Dark), Recharts, `idb` für IndexedDB und
`lucide-react` für Icons. Routing erfolgt über Hash-URLs (`#/goals/<id>`), daher
ist keine Serverkonfiguration nötig.

**Barrierearmut.** Die App nutzt semantische Landmarks und einen Skip-Link.
Interaktive Elemente haben `aria-label`, Statusanzeigen nutzen `aria-checked`
bzw. `aria-pressed`, und Fortschrittsbalken haben `role="progressbar"`.
Fokusrahmen sind deutlich sichtbar, Dialoge lassen sich mit Escape schließen
und führen den Fokus zurück. Bei `prefers-reduced-motion` werden Animationen
deaktiviert, Diagramme sind grundsätzlich nicht animiert. Ziffern sind
tabellarisch gesetzt, damit Werte ruhig stehen.

### Erweiterbarkeit

* **Weitere Sync-Ziele:** `RemoteStore` in `sync/engine.ts` hat nur zwei Methoden
  (`read`, `write` mit Revision). Google Drive, WebDAV/Nextcloud oder ein eigener
  Server lassen sich daher als weitere Adapter ergänzen. Die Zusammenführung
  (`domain/sync.ts`) bleibt unverändert.
* **KI-Reflexionsanalyse (nicht in v1):** Die Schnittstelle `ReflectionAnalyzer`
  nimmt Reflexionen und Ziele entgegen. Über `runsLocally` lässt sich ein lokales
  Modell von einem externen Dienst unterscheiden, der eine ausdrückliche
  Zustimmung erfordern würde.
* **Schema-Migrationen:** `DB_VERSION` (IndexedDB) und `SCHEMA_VERSION`
  (Backup) sind getrennt versioniert.

---

## Datenschutz

* Keine Tracker, keine Schriften aus dem Netz. Externe Requests gehen ausschließlich
  an Dropbox und nur, wenn du die Synchronisation selbst verbunden hast. Die
  Sync-Datei ist unverschlüsselt und liegt in deiner Dropbox. Sie enthält auch
  Reflexionen und Finanzkennzahlen.
* Die App fordert beim Browser dauerhaften Speicher an
  (`navigator.storage.persist()`). Der Status steht unter Einstellungen.
* Backups sind unverschlüsselte JSON-Dateien. Sie enthalten auch private
  Reflexionen und Finanzkennzahlen und sollten entsprechend sicher abgelegt werden.

## Tests

```bash
npm test
```

Die Tests decken ab:

* Fortschrittsberechnung aller Zieltypen, darunter „keine Prozentzahl ohne
  Zielwert“ und Werte über 100 %
* historische Entwicklung, Fristen, Statistik, Kennzahl-Aggregation, CSV,
  Wochenreview und Suche
* den Datenlebenszyklus in IndexedDB: Erstellen, Bearbeiten, Sortieren,
  Archivieren und Wiederherstellen, Papierkorb und Wiederherstellen,
  kaskadierendes endgültiges Löschen
* den Backup-Roundtrip und die Ablehnung fehlerhafter Backups
