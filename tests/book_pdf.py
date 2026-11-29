"""Testbuch als PDF wie aus einem Verlag: viele Seiten, verschachtelte Lesezeichen, benanntes Ziel, Web-Link, Seitenzahl statt Verweis."""
def make(N=131):
    return _make(N)


def _make(N):
    objs = {}
    def add(n, body): objs[n] = body
    # 1 Catalog, 2 Pages, 3 Font, 4 Outlines, 5 Names-Dests, pages from 10
    page_ids = [10 + 2*i for i in range(N)]
    for i, pid in enumerate(page_ids):
        stream = f'BT /F1 18 Tf 72 700 Td (Kapitel Seite {i+1} Text hier) Tj ET'.encode()
        add(pid, f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents {pid+1} 0 R >>'.encode())
        add(pid+1, b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream')
    add(2, f'<< /Type /Pages /Kids [{" ".join(f"{p} 0 R" for p in page_ids)}] /Count {N} >>'.encode())
    add(3, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    # Outline items 400..
    items = []
    counter = [400]

    def item(title, extra):
        n = counter[0]; counter[0] += 1; items.append((n, title, extra)); return n
    a = item('Titel', f'/Dest [{page_ids[0]} 0 R /Fit]')
    b = item('Kapitel 1', '/Dest (kap1)')
    c = item('Webseite', '/A << /S /URI /URI (https://example.org) >>')
    d = item('Kapitel 2', f'/A << /S /GoTo /D [{page_ids[40]} 0 R /XYZ 0 595 0] >>')
    e = item('Unterkapitel', f'/Dest [{page_ids[60]} 0 R /XYZ null null null]')
    f = item('Seite als Zahl', '/Dest [70 /Fit]')
    top = [a, b, c, d, f]
    for i, (n, t, extra) in enumerate(items):
        parent = '4 0 R' if n != e else f'{d} 0 R'
        sib = top if n != e else [e]
        idx = sib.index(n)
        prev = f'/Prev {sib[idx-1]} 0 R' if idx > 0 else ''
        nxt = f'/Next {sib[idx+1]} 0 R' if idx < len(sib)-1 else ''
        kids = f'/First {e} 0 R /Last {e} 0 R /Count 1' if n == d else ''
        add(n, f'<< /Title ({t}) /Parent {parent} {prev} {nxt} {kids} {extra} >>'.encode())
    add(4, f'<< /Type /Outlines /First {top[0]} 0 R /Last {top[-1]} 0 R /Count {len(items)} >>'.encode())
    add(5, f'<< /Names [(kap1) [{page_ids[10]} 0 R /Fit]] >>'.encode())
    add(1, b'<< /Type /Catalog /Pages 2 0 R /Outlines 4 0 R /Names << /Dests 5 0 R >> /PageMode /UseOutlines >>')
    out = bytearray(b'%PDF-1.7\n')
    mx = max(objs); offs = {}
    for n in sorted(objs):
        offs[n] = len(out); out += f'{n} 0 obj\n'.encode() + objs[n] + b'\nendobj\n'
    x = len(out)
    out += f'xref\n0 {mx+1}\n'.encode() + b'0000000000 65535 f \n'
    for n in range(1, mx+1):
        out += (f'{offs[n]:010d} 00000 n \n' if n in offs else '0000000000 65535 f \n').encode()
    out += f'trailer\n<< /Size {mx+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
    return bytes(out)
