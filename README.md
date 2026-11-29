# Lesefin

Lesefin macht aus der Bücher-Bibliothek von Jellyfin 12 eine Lese-App im Stil eines E-Book-Readers. Das Plugin übernimmt nur Bücher-Bibliotheken und Bücher. Alle anderen Bereiche von Jellyfin bleiben unverändert.

## Funktionen

- **Bibliothek:** Cover-Raster oder Liste, Karte „Weiterlesen“, Filter (Alle, Ungelesen, Begonnen, Gelesen), Sortierung (zuletzt gelesen, Titel, Autor, zuletzt hinzugefügt), Suche, Sammlungen, Markierung „NEU“, als gelesen/ungelesen markieren
- **Reader für EPUB und PDF:** Blättern per Tippen am Rand, Wischen, Pfeiltasten und Mausrad. Ein Tipp in die Mitte blendet die Leisten ein und aus.
- **Inhalte:** Inhaltsverzeichnis, Lesezeichen, Notizen. Ein Tipp auf einen Eintrag springt zur Stelle.
- **Markieren:** Text auswählen, dann aus vier Farben oder Unterstreichen wählen, eine Notiz anlegen, Text kopieren oder im Buch suchen. Ein Tipp auf eine Markierung öffnet: Farbe ändern, Notiz, Löschen.
- **Volltextsuche** im ganzen Buch
- **PDF:** Markieren, Notizen, Lesezeichen und Suche funktionieren auch in PDFs mit Textebene (nicht bei reinen Bild-Scans).
- **Eigene Farben:** Design „Eigene Farben“ mit Akzent-, Hintergrund-, Text-, Leisten- und Markierungsfarben, gespeichert pro Konto auf dem Server
- **Darstellung:** Hintergrund Hell, Sepia oder Dunkel, Schriftgröße, Schriftart, Zeilenabstand, Ränder, Blocksatz, Silbentrennung, Blättern oder Scrollen, Blätter-Effekt, Spalten, Helligkeit
- **Speichern auf dem Server:** Fortschritt, Markierungen, Notizen, Lesezeichen, Sammlungen und Einstellungen werden pro Benutzer gespeichert. Auf jedem Gerät geht es an derselben Stelle weiter. Wird auf zwei Geräten markiert, bleiben beide Markierungen erhalten. Bei einem Eintrag gewinnt jeweils die neuere Änderung.

## Installation

1. Unter Dashboard → Plugins → Repositories dieses Repository hinzufügen:
   `https://raw.githubusercontent.com/Chris-coder-lab/jellyfin-plugin-lesefin/main/manifest.json`
2. Im Katalog **Lesefin** installieren und Jellyfin neu starten.
3. Die Bibliothek muss in Jellyfin den Inhaltstyp „Bücher“ haben.

Lesefin hängt sein Script selbst an die Startseite des Web-Clients. Ein zusätzliches Plugin ist dafür nicht nötig.

## Daten

Die Lesedaten liegen als JSON-Datei pro Benutzer im Datenordner des Plugins, im Unterordner `users`. Die Bücher selbst werden nicht verändert.

Die Buchdatei liefert Lesefin über einen eigenen Endpunkt aus. Dafür muss das Konto die Bibliothek sehen dürfen. Die Jellyfin-Berechtigung „Herunterladen“ ist nicht nötig.

## Sicherheit

EPUB-Dateien dürfen JavaScript enthalten. Lesefin entfernt vor dem Anzeigen Scripte, `on…`-Attribute, `javascript:`-Links sowie `iframe`, `object` und `embed` aus dem Buchinhalt. Im Browser-Test wird geprüft, dass ein Script in einem Testbuch nicht ausgeführt wird.

## Grenzen

- Kein Shop, kein Buchhändler-Konto, keine Cloud eines Anbieters, keine Übersetzung über externe Dienste, keine Hörbücher
- Getestet mit einem nachgebauten Jellyfin-Server im Browser (`tests/e2e_test.py`), nicht mit einer laufenden Jellyfin-12-Installation

## Entwicklung

- C#-Tests: `dotnet test Jellyfin.Plugin.Lesefin.Tests/Jellyfin.Plugin.Lesefin.Tests.csproj` (laufen auch im Release-Workflow)
- Browser-Test: `python3 tests/e2e_test.py` (braucht Python-Playwright und Chrome unter `/usr/bin/google-chrome`)
- Release: Tag mit vier Zahlen pushen, z.B. `v1.0.0.0`. Der Workflow testet, baut, legt das Release an und trägt die Version in `manifest.json` ein.

## Lizenz

GPL-3.0. Eingebettete Bibliotheken: siehe [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
