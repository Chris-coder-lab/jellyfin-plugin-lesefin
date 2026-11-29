# Fremde Bestandteile

Lesefin bettet folgende Open-Source-Bibliotheken unverändert in die Plugin-DLL ein (Ordner `Jellyfin.Plugin.Lesefin/Web/foliate`):

- **foliate-js** von John Factotum, MIT-Lizenz (`Web/foliate/LICENSE.txt`), Stand: Commit aus `Web/foliate/VERSION.txt`. Quelle: https://github.com/johnfactotum/foliate-js
- **PDF.js** von Mozilla, Apache-Lizenz 2.0 (Lizenzhinweis im Kopf von `Web/foliate/vendor/pdfjs/pdf.mjs`), in der Version, die foliate-js mitliefert. Quelle: https://github.com/mozilla/pdf.js
- **zip.js** (https://github.com/gildas-lormeau/zip.js) und **fflate** (https://github.com/101arrowz/fflate), so wie sie foliate-js unter `vendor/` mitliefert. Die mitgelieferten Dateien sind verkleinert und enthalten keinen Lizenzkopf; die Lizenz steht jeweils im Projekt.

Geändert wurde:
- die Verweise auf `.map`-Dateien am Ende von `pdf.mjs` und `pdf.worker.mjs` sind entfernt, weil die Map-Dateien nicht mitgeliefert werden;
- in `view.js` werden die Seiten-Elemente (`foliate-paginator`, `foliate-fxl`) über `customElements.get(...)` erzeugt statt über `document.createElement`, weil der Polyfill von jellyfin-web `document.createElement` ersetzt (Zeilen mit dem Kommentar „Lesefin“).

Nur für den Browser-Test (nicht im Plugin enthalten): `tests/vendor/webcomponents-lite.js` aus webcomponents.js 0.7.24 (https://github.com/webcomponents/webcomponentsjs), dieselbe Version, die jellyfin-web 12.1 lädt. Lizenzhinweis im Dateikopf.
