# Änderungen

## 1.0.5.0
- **Android-App bekommt nach einem Update die neuen Reader-Dateien („this.renderer.open is not a function“):** Die Reader-Dateien wurden einen Tag lang zwischengespeichert, und ihre Adresse enthielt keine Version. Die App hat deshalb nach dem Update auf 1.0.4.0 noch die alte `view.js` benutzt. Die Adresse enthält jetzt die Plugin-Version (`/Lesefin/foliate/v1.0.5.0/…`), jedes Update lädt also automatisch die passenden Dateien.

## 1.0.4.0
- **Bücher öffnen auch in der Android-App:** Die Korrektur aus 1.0.3.0 griff nur, wenn jellyfin-web seinen alten Polyfill webcomponents.js 0.7 vor Lesefin lädt (so im Browser). In der Android-App kommt er erst danach und machte den Reader wieder zu einem leeren Element („view.open is not a function“). Reader- und Seiten-Elemente werden jetzt ohne document.createElement erzeugt, unabhängig von der Reihenfolge. Der Browser-Test prüft beide Reihenfolgen.

## 1.0.3.0
- **Bücher öffnen in Jellyfin wieder („view.open is not a function“):** jellyfin-web lädt für seine eigenen Eingabefelder den alten Polyfill webcomponents.js 0.7, und der ersetzt document.createElement. Dadurch blieb der Reader ein leeres Element, und jedes Buch (EPUB und PDF) brach nach „Buch erkennen“ ab. Die Reader-Elemente werden jetzt direkt über ihre Klasse erzeugt. Der Browser-Test lädt denselben Polyfill wie Jellyfin, damit das nicht wieder passiert.
- **Protokoll:** Bricht das Öffnen ab, steht der Grund jetzt auch im Protokoll („Öffnen abgebrochen: …“), nicht nur auf der Fehlerseite.

## 1.0.2.0
- **PDFs aus Verlagen öffnen wieder:** Viele PDFs enthalten Lesezeichen ohne gültiges Ziel, z. B. Web-Links oder Verweise, die PDF.js nicht auflösen kann. Beim Öffnen liest der Reader alle Lesezeichen ein, und schon ein einziger solcher Eintrag ließ das Buch nach „Buch erkennen“ scheitern oder hängen. Solche Einträge werden jetzt übersprungen (höchstens 4 s Wartezeit, danach ohne weiteres Warten) und im Protokoll gezählt. Das Inhaltsverzeichnis zeigt sie weiter an, nur ohne Sprungziel.
- **Protokoll:** Dauert ein Schritt beim Öffnen länger als 15 s, steht das im Protokoll („läuft seit 15 s …“).

## 1.0.1.0
- **Protokoll zur Fehlersuche:** Neu im Drei-Punkte-Menü der Bibliothek, in „Darstellung“ im Reader und auf der Fehlerseite. Es zeichnet jeden Schritt beim Öffnen eines Buches mit Dauer oder Fehlergrund auf (Lese-Modul, Datei mit Größe und Typ, Lesedaten, Format, Anzeige, Leseposition), außerdem Fehler beim Laden der Bibliothek und beim Speichern. Gespeichert wird nur im Browser des Geräts, höchstens 400 Zeilen und 14 Tage, ohne Server-Adressen und Zugangsschlüssel. Fehler werden sofort gesichert und sind auch nach dem Neuladen noch da. Kopieren und Löschen sind möglich.
- **Fehlerseite nennt den Grund:** Statt nur „Das Buch konnte nicht geöffnet werden“ steht dort jetzt, welcher Schritt gescheitert ist und warum (z. B. „Datei laden: HTTP 404“).
- **PDF vollständig:** In PDFs lassen sich jetzt Textstellen markieren (Farben, Unterstreichen, Notiz), die Markierungen werden auf der Seite gezeichnet und nach dem Neuladen wieder angezeigt. Antippen öffnet Farbe ändern, Notiz und Löschen. Die Volltextsuche durchsucht auch PDFs, ein Treffer springt zur Seite. Lesezeichen und Notizen zeigen bei PDFs die Seitenzahl. Voraussetzung ist eine PDF mit Textebene; reine Bild-Scans haben keinen markierbaren Text.
- **Eigene Farben pro Konto:** Neues Design „Eigene Farben“ mit frei wählbarer Akzentfarbe, App-Hintergrund, App-Text, Leisten, Buch-Hintergrund, Buch-Text und den fünf Markierungsfarben. Akzent- und Markierungsfarben gelten in jedem Design. Nicht gesetzte Farben passen sich an (z. B. heller Text auf dunklem Hintergrund). Erreichbar im Reader unter „Aa“ → „Farben anpassen …“ und in der Bibliothek im Drei-Punkte-Menü. Gespeichert wird auf dem Server im Konto, also auf allen Geräten gleich.
- **Kopieren auch ohne https:** Text kopieren funktioniert jetzt auch, wenn Jellyfin über http aufgerufen wird.

## 1.0.0.0
- Erste Version: Bücher-Bibliothek mit Weiterlesen, Filtern, Sortierung, Suche und Sammlungen.
- Reader für EPUB und PDF: Blättern per Tippen, Wischen, Pfeiltasten und Mausrad, Inhaltsverzeichnis, Volltextsuche.
- Markierungen in vier Farben und Unterstreichen, Notizen, Lesezeichen.
- Darstellung: Hintergrund Hell/Sepia/Dunkel, Schriftgröße, Schriftart, Zeilenabstand, Ränder, Blocksatz, Silbentrennung, Blättern oder Scrollen, Helligkeit.
- Fortschritt, Markierungen, Notizen, Lesezeichen, Sammlungen und Einstellungen werden pro Benutzer auf dem Server gespeichert und auf allen Geräten zusammengeführt.
