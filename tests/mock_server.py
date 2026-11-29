"""Kleiner Ersatz-Server fuer den Browser-Test: liefert die Lesefin-Dateien und ahmt die noetigen Jellyfin-/Lesefin-Endpunkte nach."""
import io
import json
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import book_pdf  # noqa: E402
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Jellyfin.Plugin.Lesefin', 'Web')
LIB = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
EPUB_ID = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
PDF_ID = 'cccccccccccccccccccccccccccccccc'
BROKEN_ID = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'   # Datei fehlt auf dem Server (404)
OUTLINE_ID = 'ffffffffffffffffffffffffffffffff'   # PDF mit Lesezeichen wie aus einem Verlag
STATE = {'settings': '{}', 'collections': [], 'books': {}, 'log': []}


def make_epub():
    words = ('Der Wal schwamm langsam durch das dunkle Meer und dachte an die Kueste. ' * 30).strip()
    chapters = ''.join(
        f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(1, 4))
    spine = ''.join(f'<itemref idref="c{i}"/>' for i in range(1, 4))
    nav = ''.join(f'<li><a href="c{i}.xhtml">Kapitel {i}</a></li>' for i in range(1, 4))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        z.writestr('mimetype', 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
                   '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('OEBPS/content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">'
                   '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Der Wal</dc:title>'
                   '<dc:creator>Testautor</dc:creator><dc:language>de</dc:language></metadata><manifest>'
                   '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' + chapters +
                   '</manifest><spine>' + spine + '</spine></package>')
        z.writestr('OEBPS/nav.xhtml', '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">'
                   '<body><nav epub:type="toc"><ol>' + nav + '</ol></nav></body></html>')
        for i in range(1, 4):
            paras = ''.join(f'<p>{words}</p>' for _ in range(6))
            # Script im Buch: darf nie ausgefuehrt werden
            z.writestr(f'OEBPS/c{i}.xhtml', '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>K</title></head>'
                       f'<body><h1>Kapitel {i}</h1><script>parent.parent.__lfEvil = 1</script><p onclick="parent.parent.__lfEvil=2">Start {i}</p>{paras}</body></html>')
    return buf.getvalue()


def make_pdf():
    parts = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(3):
        stream = f'BT /F1 24 Tf 72 700 Td (Seite {i + 1} PDF Wal) Tj ET'.encode()
        page_no = len(parts) + 1
        kids.append(f'{page_no} 0 R')
        parts.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {page_no + 1} 0 R >>'.encode())
        parts.append(b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream')
    parts[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count 3 >>'.encode()
    out = io.BytesIO()
    out.write(b'%PDF-1.4\n')
    offsets = []
    for n, body in enumerate(parts, 1):
        offsets.append(out.tell())
        out.write(f'{n} 0 obj\n'.encode() + body + b'\nendobj\n')
    xref = out.tell()
    out.write(f'xref\n0 {len(parts) + 1}\n0000000000 65535 f \n'.encode())
    for o in offsets:
        out.write(f'{o:010d} 00000 n \n'.encode())
    out.write(f'trailer\n<< /Size {len(parts) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
    return out.getvalue()


EPUB = make_epub()
PDF = make_pdf()
BOOK_PDF = book_pdf.make()

INDEX = '''<!DOCTYPE html><html><head><meta charset="utf-8"><title>Jellyfin</title></head><body>
<div class="skinHeader">Jellyfin-Kopfzeile</div>
<script src="/web/webcomponents-lite.js"></script><!-- wie jellyfin-web 12.1 (emby-Elemente) -->
<script>
window.ApiClient = {
  getCurrentUserId: function () { return 'dddddddddddddddddddddddddddddddd'; },
  accessToken: function () { return 'tok'; },
  serverAddress: function () { return location.origin; },
  getUrl: function (p, q) { var u = location.origin + '/' + p.replace(/^\\//, ''); if (q) { var s = new URLSearchParams();
    Object.keys(q).forEach(function (k) { if (q[k] != null) s.set(k, q[k]); }); var t = s.toString(); if (t) u += '?' + t; } return u; },
  ajax: function (o) { return fetch(o.url, { method: o.type, body: o.data, headers: Object.assign({ 'Authorization': 'MediaBrowser Token="tok"' },
    o.contentType ? { 'Content-Type': o.contentType } : {}) }).then(function (r) { if (!r.ok) throw r; return r; }); }
};
</script>
<link rel="stylesheet" href="../Lesefin/client.css?v=1.0.0.0"><script defer src="../Lesefin/client.js?v=1.0.0.0"></script>
</body></html>'''


def merge(stored, inc):
    p = inc.get('progress')
    if p and (not stored.get('progress') or p.get('updated', 0) > stored['progress'].get('updated', 0)):
        stored['progress'] = p
    for key in ('bookmarks', 'annotations'):
        m = {x['id']: x for x in stored.get(key, [])}
        for x in inc.get(key) or []:
            if x['id'] not in m or x.get('updated', 0) > m[x['id']].get('updated', 0):
                m[x['id']] = x
        stored[key] = list(m.values())
    return stored


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body=b'', ctype='application/json'):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authed(self):
        return 'Token="tok"' in (self.headers.get('Authorization') or '')

    def do_GET(self):
        path = self.path.split('?')[0]
        q = dict(x.split('=', 1) for x in self.path.split('?', 1)[1].split('&')) if '?' in self.path else {}
        if path in ('/web/', '/web/index.html'):
            return self.send(200, INDEX, 'text/html')
        if path == '/web/late.html':
            # wie in der Android-App: der Polyfill kommt erst nach Lesefin und legt sich ueber dessen Funktionen
            late = INDEX.replace('<script src="/web/webcomponents-lite.js"></script>', '')
            return self.send(200, late.replace('</body>', '<script defer src="/web/webcomponents-lite.js"></script></body>'), 'text/html')
        if path == '/web/webcomponents-lite.js':
            return self.send(200, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'webcomponents-lite.js'), 'rb').read(), 'application/javascript')
        if path == '/Lesefin/client.js':
            return self.send(200, open(os.path.join(ROOT, 'lesefin.js'), 'rb').read(), 'application/javascript')
        if path == '/Lesefin/client.css':
            return self.send(200, open(os.path.join(ROOT, 'lesefin.css'), 'rb').read(), 'text/css')
        if path.startswith('/Lesefin/foliate/'):
            rel = re.sub(r'^v\d+(\.\d+)*/', '', path[len('/Lesefin/foliate/'):])   # Versions-Abschnitt wie im Plugin
            f = os.path.normpath(os.path.join(ROOT, 'foliate', rel))
            if not os.path.isfile(f):
                return self.send(404)
            t = 'application/javascript' if f.endswith(('.js', '.mjs')) else 'text/css' if f.endswith('.css') else 'application/octet-stream'
            return self.send(200, open(f, 'rb').read(), t)
        if path.endswith('/Images/Primary'):
            return self.send(404)
        if not self.authed():
            return self.send(401)
        if path == '/Lesefin/Config':
            return self.send(200, json.dumps({'accentColor': '#0f6fde', 'replaceLibrary': True}))
        if path == '/Lesefin/State':
            prog = {k: {'fraction': v['progress']['fraction'], 'updated': v['progress']['updated']}
                    for k, v in STATE['books'].items() if v.get('progress')}
            return self.send(200, '{"settings":%s,"collections":%s,"progress":%s}' % (STATE['settings'], json.dumps(STATE['collections']), json.dumps(prog)))
        if path == '/Items':
            ids = q.get('Ids')
            if ids == LIB:
                return self.send(200, json.dumps({'Items': [{'Id': LIB, 'Name': 'Bücher', 'Type': 'CollectionFolder', 'CollectionType': 'books'}]}))
            if ids == OUTLINE_ID:
                return self.send(200, json.dumps({'Items': [{'Id': ids, 'Name': 'Buch-PDF', 'Type': 'Book', 'ParentId': LIB}]}))
            if ids == BROKEN_ID:
                return self.send(200, json.dumps({'Items': [{'Id': ids, 'Name': 'Kaputt', 'Type': 'Book', 'ParentId': LIB}]}))
            if ids in (EPUB_ID, PDF_ID):
                return self.send(200, json.dumps({'Items': [{'Id': ids, 'Name': 'Der Wal' if ids == EPUB_ID else 'PDF-Test', 'Type': 'Book', 'ParentId': LIB}]}))
            return self.send(200, json.dumps({'Items': [
                {'Id': EPUB_ID, 'Name': 'Der Wal', 'Type': 'Book', 'DateCreated': '2026-01-01T00:00:00Z', 'People': [{'Name': 'Testautor', 'Type': 'Author'}]},
                {'Id': PDF_ID, 'Name': 'PDF-Test', 'Type': 'Book', 'DateCreated': '2026-02-01T00:00:00Z'}], 'TotalRecordCount': 2}))
        m = re.match(r'^/Lesefin/Book/([0-9a-f]{32})/(Data|File)$', path)
        if m:
            if m.group(2) == 'File' and m.group(1) == BROKEN_ID:
                return self.send(404)
            if m.group(2) == 'File' and m.group(1) == OUTLINE_ID:
                return self.send(200, BOOK_PDF, 'application/pdf')
            if m.group(2) == 'File':
                return self.send(200, EPUB if m.group(1) == EPUB_ID else PDF, 'application/epub+zip' if m.group(1) == EPUB_ID else 'application/pdf')
            return self.send(200, json.dumps(STATE['books'].get(m.group(1), {'progress': None, 'bookmarks': [], 'annotations': []})))
        self.send(404)

    def do_POST(self):
        if not self.authed():
            return self.send(401)
        body = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        path = self.path.split('?')[0]
        STATE['log'].append(path)
        if path == '/Lesefin/Settings':
            STATE['settings'] = body
            return self.send(204)
        if path == '/Lesefin/Collections':
            STATE['collections'] = json.loads(body)
            return self.send(200, body)
        m = re.match(r'^/Lesefin/Book/([0-9a-f]{32})/Data$', path)
        if m:
            stored = STATE['books'].setdefault(m.group(1), {'progress': None, 'bookmarks': [], 'annotations': []})
            return self.send(200, json.dumps(merge(stored, json.loads(body))))
        if path == '/__state':
            return self.send(200, json.dumps(STATE))
        self.send(404)


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
