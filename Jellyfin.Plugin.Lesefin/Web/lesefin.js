/* Lesefin – E-Book-Bibliothek und Reader fuer Jellyfin 12. Uebernimmt nur Buecher-Bibliotheken und Buecher. */
(function () {
  'use strict';
  if (window.Lesefin) return;

  var SCRIPT = document.currentScript && document.currentScript.src;
  var BASE = new URL('./', SCRIPT || (location.origin + '/Lesefin/client.js')).href;   // .../Lesefin/
  var ID_RE = /^[0-9a-f]{32}$/;
  var COLORS = { yellow: '#ffd60a', green: '#5ad15a', blue: '#4da3ff', pink: '#ff6fae', underline: '#0f6fde' };
  var FONTS = {
    original: null,
    serif: 'Georgia, "Times New Roman", "Noto Serif", serif',
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  };
  var DEFAULTS = { fontSize: 19, font: 'original', lineHeight: 1.5, margin: 'normal', justify: true, hyphens: true,
    theme: 'light', brightness: 100, flow: 'paginated', animated: true, columns: 'auto', sort: 'recent', view: 'grid', colors: {} };
  // Eigene Farben (Design "Eigen"); Akzent- und Markierungsfarben gelten in jedem Design. Leere Werte = Standard.
  var COLOR_FIELDS = [
    ['accent', 'Akzentfarbe', '#0f6fde'], ['appBg', 'App-Hintergrund', '#ffffff'], ['appFg', 'App-Text', '#1d1d1f'],
    ['bar', 'Leisten', '#ffffff'], ['readerBg', 'Buch-Hintergrund', '#ffffff'], ['readerFg', 'Buch-Text', '#1d1d1f'],
    ['yellow', 'Markierung 1', COLORS.yellow], ['green', 'Markierung 2', COLORS.green], ['blue', 'Markierung 3', COLORS.blue],
    ['pink', 'Markierung 4', COLORS.pink], ['underline', 'Unterstreichen', COLORS.underline]
  ];
  var ICON = {
    back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z',
    close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    search: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 9.5 16a6.5 6.5 0 0 0 4.2-1.6l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
    toc: 'M3 5h2v2H3zm4 0h14v2H7zM3 11h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7z',
    bookmark: 'M6 3h12v18l-6-4-6 4z',
    more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    grid: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
    list: 'M3 4h18v4H3zm0 6h18v4H3zm0 6h18v4H3z',
    home: 'M12 3 2 12h3v8h6v-6h2v6h6v-8h3z',
    edit: 'M3 17.2V21h3.8L17.8 9.9l-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z',
    trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z'
  };

  var app = null;
  var config = { accentColor: '#0f6fde', replaceLibrary: true };
  var configP = null;
  var state = { settings: Object.assign({}, DEFAULTS), collections: [], progress: {} };
  var statePromise = null;
  var lib = null;          // aktuelle Bibliothek { id, name, items }
  var reader = null;       // aktueller Reader
  var itemCache = {};
  var bookCache = [];      // zuletzt geoeffnete Dateien im Speicher: [{ id, file }]
  var routeSeq = 0;
  var api = window.Lesefin = { reader: null };

  /* ---------- Hilfen ---------- */
  function client() {
    if (window.ApiClient) return window.ApiClient;
    var sc = window.ServerConnections;
    return sc && typeof sc.currentApiClient === 'function' ? sc.currentApiClient() : null;
  }
  function uid() { var c = client(); return c && c.getCurrentUserId ? c.getCurrentUserId() : null; }
  function nid(id) { return String(id || '').replace(/-/g, '').toLowerCase(); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICON[name]);
    s.appendChild(p);
    return s;
  }
  function btn(cls, content, title, act) {
    var b = el('button', cls);
    b.type = 'button';
    if (typeof content === 'string' && ICON[content]) b.appendChild(icon(content));
    else if (content != null) b.textContent = content;
    if (title) { b.title = title; b.setAttribute('aria-label', title); }
    if (act) b.setAttribute('data-act', act);
    return b;
  }
  function on(n, ev, fn) { n.addEventListener(ev, fn); return n; }
  function store(key, value) {
    try {
      if (value === undefined) { var v = localStorage.getItem('lf.' + key); return v ? JSON.parse(v) : null; }
      if (value === null) localStorage.removeItem('lf.' + key); else localStorage.setItem('lf.' + key, JSON.stringify(value));
    } catch (e) { /* Speicher voll oder gesperrt */ }
    return null;
  }
  function call(type, path, params, body) {
    var c = client();
    if (!c) return Promise.reject(new Error('kein ApiClient'));
    var opts = { type: type, url: c.getUrl(path, params || undefined) };
    if (body !== undefined) { opts.data = typeof body === 'string' ? body : JSON.stringify(body); opts.contentType = 'application/json'; }
    return c.ajax(opts).then(function (res) {
      if (!res || typeof res.status !== 'number') return res;
      if (res.status === 204) return null;
      var ct = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
      return ct.indexOf('json') >= 0 ? res.json() : res;
    });
  }
  function toast(msg) {
    var t = el('div', 'lf-toast', msg);
    app.appendChild(t);
    setTimeout(function () { t.remove(); }, 2400);
  }
  function debounce(fn, ms) {
    var t = null;
    var d = function () { clearTimeout(t); t = setTimeout(fn, ms); };
    d.now = function () { clearTimeout(t); fn(); };
    return d;
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function pct(f) { return Math.round((f || 0) * 100) + ' %'; }
  function author(item) {
    var p = (item.People || []).filter(function (x) { return x.Type === 'Author'; })[0];
    return p ? p.Name : (item.AlbumArtist || (item.Artists || [])[0] || '');
  }
  function coverUrl(item, h) {
    var tag = item.ImageTags && item.ImageTags.Primary;
    return tag ? client().getUrl('Items/' + item.Id + '/Images/Primary', { fillHeight: h, quality: 90, tag: tag }) : null;
  }
  function coverEl(item, h) {
    var url = coverUrl(item, h);
    if (url) { var img = el('img'); img.loading = 'lazy'; img.alt = ''; img.src = url; return img; }
    return el('div', 'lf-nocover', item.Name || '');
  }

  /* ---------- Protokoll (Fehlersuche) ----------
     Liegt pro Geraet im Browser-Speicher, hoechstens 400 Zeilen und 14 Tage; es wird nichts gesendet.
     Zeilen werden vor dem Speichern bereinigt: keine Server-Adressen, keine Zugangsschluessel, Kennungen gekuerzt. */
  var VERSION = (/[?&]v=([^&]+)/.exec(SCRIPT || '') || [])[1] || '?';
  var logLines = store('log') || [];
  function logClean(msg) {
    return String(msg == null ? '' : msg)
      .replace(/https?:\/\/[^\/\s"']+/gi, '')
      .replace(/MediaBrowser\s+[^\n]*/g, 'MediaBrowser ***')
      .replace(/([?&;,\s]|^)(api_?key|token|authorization|password)\s*[=:]\s*("[^"]*"|[^\s&,;]+)/gi, '$1$2=***')
      .replace(/\b([0-9a-f]{6})[0-9a-f]{26}\b/g, '$1…')
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .slice(0, 300);
  }
  var logSave = debounce(function () {
    var cut = Date.now() - 14 * 864e5;
    logLines = logLines.filter(function (l) { return l[0] > cut; }).slice(-400);
    store('log', logLines);
  }, 800);
  function log(msg) {
    logLines.push([Date.now(), logClean(msg)]);
    if (logLines.length > 450) logLines = logLines.slice(-400);
    // Fehler sofort sichern: nach einem Fehler wird die Seite oft gleich neu geladen
    if (/FEHLER|Fehler|Abgelehnt|fehlgeschlagen/.test(msg)) logSave.now(); else logSave();
  }
  window.addEventListener('pagehide', function () { logSave.now(); });
  function errText(e) {
    if (e && typeof e.status === 'number') return 'HTTP ' + e.status + (e.statusText ? ' ' + e.statusText : '') + (e.url ? ' ' + e.url.split('?')[0] : '');
    return (e && (e.message || e.name)) || String(e);
  }
  function copyText(text, host) {
    var ok = function () { toast('Kopiert'); };
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(ok, function () {}); return; }
    // Ohne https gibt es keine Zwischenablage-Schnittstelle: Umweg ueber ein Textfeld
    var ta = el('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    (host || app).appendChild(ta);
    ta.select();
    try { if (document.execCommand('copy')) ok(); } catch (e) { /* Kopieren nicht moeglich */ }
    ta.remove();
  }
  function showLog(host) {
    host = host || app;
    var scrim = el('div', 'lf-scrim');
    var d = el('div', 'lf-dialog lf-log');
    d.appendChild(el('h3', null, 'Protokoll (Fehlersuche)'));
    d.appendChild(el('div', 'lf-sub', 'Technische Ereignisse dieses Geräts, höchstens 400 Zeilen und 14 Tage. Gespeichert nur in diesem Browser, ohne Server-Adressen und Zugangsschlüssel.'));
    var pre = el('pre');
    var fmt = function (t) { var x = new Date(t); var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()) + ' ' + p2(x.getHours()) + ':' + p2(x.getMinutes()) + ':' + p2(x.getSeconds()); };
    var text = function () {
      return ['Lesefin ' + VERSION + ' | ' + logClean(navigator.userAgent),
        'Sichere Verbindung (https): ' + (window.isSecureContext ? 'ja' : 'nein') + ' | Fenster ' + window.innerWidth + 'x' + window.innerHeight, '']
        .concat(logLines.map(function (l) { return fmt(l[0]) + '  ' + l[1]; })).join('\n');
    };
    pre.textContent = text();
    d.appendChild(pre);
    var close = function () { scrim.remove(); d.remove(); };
    var actions = el('div', 'lf-actions');
    actions.appendChild(on(btn('lf-btn lf-ghost', 'Löschen'), 'click', function () { logLines = []; store('log', null); pre.textContent = text(); }));
    actions.appendChild(on(btn('lf-btn lf-ghost', 'Kopieren'), 'click', function () { copyText(pre.textContent, d); }));
    actions.appendChild(on(btn('lf-btn', 'Schließen', null, 'close'), 'click', close));
    d.appendChild(actions);
    on(scrim, 'click', close);
    host.appendChild(scrim);
    host.appendChild(d);
    pre.scrollTop = pre.scrollHeight;
  }
  log('Start Lesefin ' + VERSION + ' | ' + location.hash.slice(0, 80) + ' | https: ' + (window.isSecureContext ? 'ja' : 'nein'));
  window.addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== window && (t.src || t.href)) log('Laden fehlgeschlagen: ' + String(t.src || t.href).split('?')[0]);
    else if (e && /lesefin|foliate/i.test(String(e.filename || ''))) log('Fehler: ' + e.message + ' @' + String(e.filename).split('/').pop() + ':' + e.lineno);
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    if (reader || lib) log('Abgelehnt: ' + errText(e && e.reason));
  });

  function themeRow(p, onPick) {
    var st = state.settings;
    var themes = el('div', 'lf-set');
    themes.appendChild(el('span', null, 'Design'));
    var tb = el('div', 'lf-opts');
    [['light', '#ffffff', '#1d1d1f', 'Hell'], ['sepia', '#f4ecd8', '#4a3b2a', 'Sepia'], ['dark', '#121212', '#e8e8ea', 'Dunkel'],
      ['custom', colorOf('appBg'), colorOf('appFg'), 'Eigene Farben']].forEach(function (t) {
      var b = btn('lf-theme' + (st.theme === t[0] ? ' lf-sel' : ''), t[0] === 'custom' ? '✎' : 'Aa', t[3]);
      b.style.background = t[1]; b.style.color = t[2];
      b.setAttribute('data-theme', t[0]);
      if (st.theme === t[0]) b.style.borderColor = 'var(--lf-accent)';
      on(b, 'click', function () { setSetting('theme', t[0]); onPick(); });
      tb.appendChild(b);
    });
    themes.appendChild(tb);
    p.appendChild(themes);
  }
  // Farben einstellen; gespeichert in den Lesefin-Einstellungen des Kontos auf dem Server
  function colorSheet(host, back) {
    host.querySelectorAll('.lf-scrim, .lf-sheet').forEach(function (n) { n.remove(); });
    var scrim = el('div', 'lf-scrim');
    var p = el('div', 'lf-sheet');
    var close = function () { scrim.remove(); p.remove(); };
    on(scrim, 'click', close);
    host.appendChild(scrim);
    host.appendChild(p);
    var render = function () {
      p.textContent = '';
      p.appendChild(el('h3', null, 'Farben'));
      themeRow(p, render);
      p.appendChild(el('div', 'lf-sub', state.settings.theme === 'custom'
        ? 'Hintergrund-, Text- und Leistenfarben gelten im Design „Eigene Farben“. Akzent- und Markierungsfarben gelten in jedem Design.'
        : 'Wähle oben „Eigene Farben“ (✎), damit Hintergrund, Text und Leisten deine Farben bekommen. Akzent- und Markierungsfarben gelten in jedem Design.'));
      COLOR_FIELDS.forEach(function (f) {
        var r = el('div', 'lf-set');
        r.appendChild(el('span', null, f[1]));
        var input = el('input');
        input.type = 'color';
        input.value = colorOf(f[0]);
        input.setAttribute('data-color-key', f[0]);
        input.className = 'lf-color';
        on(input, 'input', function () {
          var c = Object.assign({}, state.settings.colors || {});
          c[f[0]] = input.value;
          setSetting('colors', c);
          // abgeleitete Farben (z. B. Text zu dunklem Hintergrund) sofort mit anzeigen
          p.querySelectorAll('input.lf-color').forEach(function (o) { if (o !== input) o.value = colorOf(o.getAttribute('data-color-key')); });
        });
        r.appendChild(input);
        p.appendChild(r);
      });
      var actions = el('div', 'lf-actions');
      actions.appendChild(on(btn('lf-btn lf-ghost', 'Farben zurücksetzen'), 'click', function () { setSetting('colors', {}); render(); }));
      actions.appendChild(on(btn('lf-btn', back ? 'Zurück' : 'Fertig'), 'click', function () { close(); if (back) back(); }));
      p.appendChild(actions);
    };
    render();
  }

  /* ---------- Einstellungen und Status ---------- */
  function loadConfig() {
    if (!configP) {
      configP = call('GET', 'Lesefin/Config').then(function (c) {
        if (c) config = c;
      }, function () { configP = null; });
    }
    return configP || Promise.resolve();
  }
  function loadState() {
    var cached = store('state.' + uid());
    if (cached) applyState(cached);
    statePromise = call('GET', 'Lesefin/State').then(function (s) {
      if (s) { applyState(s); store('state.' + uid(), s); }
      return state;
    }, function (e) { log('Status laden: FEHLER ' + errText(e)); return state; });
    return statePromise;
  }
  function applyState(s) {
    state.settings = Object.assign({}, DEFAULTS, s.settings || {});
    state.collections = s.collections || [];
    state.progress = s.progress || {};
    applyTheme();
  }
  var saveSettingsSoon = debounce(function () {
    call('POST', 'Lesefin/Settings', null, JSON.stringify(state.settings)).catch(function (e) { log('Einstellungen speichern: FEHLER ' + errText(e)); });
    store('state.' + uid(), state);
  }, 600);
  function setSetting(k, v) {
    state.settings[k] = v;
    saveSettingsSoon();
    applyTheme();
    if (reader) reader.applySettings();
  }
  function isHex(v) { return /^#[0-9a-fA-F]{6}$/.test(v || ''); }
  function colorOf(key) {
    var v = (state.settings.colors || {})[key];
    if (isHex(v)) return v;
    if (key === 'accent') return isHex(config.accentColor) ? config.accentColor : '#0f6fde';
    // Nicht gesetzte Farben folgen den gesetzten: Text passt sich hellem/dunklem Hintergrund an
    if (key === 'appFg') return isDarkColor(colorOf('appBg')) ? '#e8e8ea' : '#1d1d1f';
    if (key === 'bar' || key === 'readerBg') return colorOf('appBg');
    if (key === 'readerFg') return isDarkColor(colorOf('readerBg')) ? '#d8d8da' : colorOf('appFg');
    var f = COLOR_FIELDS.filter(function (x) { return x[0] === key; })[0];
    return f ? f[2] : '#000000';
  }
  function hl(c) { return colorOf(COLORS[c] ? c : 'yellow'); }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function mix(a, b, w) {
    var x = rgb(a), y = rgb(b);
    return '#' + x.map(function (v, i) { return ('0' + Math.round(v * w + y[i] * (1 - w)).toString(16)).slice(-2); }).join('');
  }
  function isDarkColor(h) { var c = rgb(h); return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.45; }
  function applyTheme() {
    if (!app) return;
    var t = state.settings.theme;
    var custom = t === 'custom';
    var bg = colorOf('appBg'), fg = colorOf('appFg');
    app.classList.toggle('lf-dark', t === 'dark' || (custom && isDarkColor(bg)));
    app.classList.toggle('lf-sepia', t === 'sepia');
    var vars = { '--lf-bg': bg, '--lf-fg': fg, '--lf-bar': colorOf('bar'), '--lf-muted': mix(fg, bg, 0.62), '--lf-line': mix(fg, bg, 0.16), '--lf-card': mix(fg, bg, 0.07) };
    Object.keys(vars).forEach(function (k) { if (custom) app.style.setProperty(k, vars[k]); else app.style.removeProperty(k); });
    app.style.setProperty('--lf-accent', colorOf('accent'));
  }
  function saveCollections() {
    store('state.' + uid(), state);
    return call('POST', 'Lesefin/Collections', null, state.collections).catch(function (e) { log('Sammlungen speichern: FEHLER ' + errText(e)); toast('Sammlungen konnten nicht gespeichert werden'); });
  }

  /* ---------- Ansicht und Navigation ---------- */
  function ensureApp() {
    if (app) return app;
    app = el('div');
    app.id = 'lf-app';
    document.body.appendChild(app);
    applyTheme();
    return app;
  }
  function show() {
    ensureApp().classList.add('lf-on');
    document.documentElement.classList.remove('lf-cloak');
    document.documentElement.classList.add('lf-active');
  }
  function hide() {
    if (reader) reader.close();
    if (app) { app.classList.remove('lf-on'); app.textContent = ''; }
    lib = null;
    document.documentElement.classList.remove('lf-cloak', 'lf-active');
  }
  function hashParts() {
    var h = location.hash || '';
    var q = h.indexOf('?');
    var params = {};
    if (q >= 0) {
      new URLSearchParams(h.slice(q + 1)).forEach(function (v, k) { params[k.toLowerCase()] = v; });
    }
    return { path: (q >= 0 ? h.slice(0, q) : h).toLowerCase().replace(/\/+$/, ''), params: params };
  }
  function resolveItem(id) {
    id = nid(id);
    if (itemCache[id]) return Promise.resolve(itemCache[id]);
    return call('GET', 'Items', { Ids: id, UserId: uid(), Fields: 'ParentId,People,DateCreated', EnableUserData: false })
      .then(function (r) {
        var it = r && r.Items && r.Items[0];
        if (it) itemCache[id] = it;
        return it;
      });
  }
  function isBookLibrary(it) { return !!it && it.CollectionType === 'books'; }

  function route() {
    var seq = ++routeSeq;
    if (!client() || !uid()) { hide(); return; }
    var h = hashParts();
    var id = nid(h.params.id || h.params.topparentid || h.params.parentid);
    var known = h.path === '#/books' || h.path === '#/details' || h.path === '#/list';
    if (!known || !ID_RE.test(id)) { hide(); return; }
    loadConfig().then(function () {
      if (seq !== routeSeq) return;
      if (!config.replaceLibrary) { hide(); return; }
      if (h.path === '#/books') { showLibrary(id); return; }
      resolveItem(id).then(function (it) {
        if (seq !== routeSeq) return;
        if (h.path === '#/details' && it && it.Type === 'Book') openReader(it);
        else if (h.path === '#/list' && isBookLibrary(it)) showLibrary(id);
        else hide();
      }, function () { if (seq === routeSeq) hide(); });
    });
  }

  /* ---------- Bibliothek ---------- */
  function showLibrary(libId) {
    if (reader) reader.close();
    show();
    store('lastLib', libId);
    var ui = { filter: 'all', query: '', coll: null };
    lib = { id: libId, name: 'Bibliothek', items: store('items.' + libId) || [], ui: ui };
    var t0 = Date.now();
    log('Bibliothek ' + libId + ' öffnen (' + lib.items.length + ' Bücher aus Zwischenspeicher)');
    renderLibrary();
    // Leser-Module schon jetzt laden: das erste Oeffnen eines Buches geht dann schneller
    import(BASE + 'foliate/view.js').catch(function () { /* wird beim Oeffnen erneut versucht */ });
    resolveItem(libId).then(function (it) { if (lib && lib.id === libId && it) { lib.name = it.Name; renderLibrary(); } }, function () {});
    Promise.all([
      call('GET', 'Items', { ParentId: libId, UserId: uid(), IncludeItemTypes: 'Book', Recursive: true, SortBy: 'SortName',
        Fields: 'DateCreated,People,SortName', EnableImageTypes: 'Primary', ImageTypeLimit: 1, Limit: 10000 }),
      loadState()
    ]).then(function (r) {
      if (!lib || lib.id !== libId) return;
      lib.items = ((r[0] && r[0].Items) || []).map(function (it) {
        return { Id: nid(it.Id), Name: it.Name, SortName: it.SortName || it.Name, DateCreated: it.DateCreated,
          People: (it.People || []).filter(function (p) { return p.Type === 'Author'; }).slice(0, 2), ImageTags: it.ImageTags };
      });
      store('items.' + libId, lib.items);
      log('Bibliothek geladen: ' + lib.items.length + ' Bücher in ' + (Date.now() - t0) + ' ms');
      renderLibrary();
    }, function (e) {
      log('Bibliothek laden: FEHLER ' + errText(e));
      if (lib && !lib.items.length) renderLibrary('Die Bibliothek konnte nicht geladen werden.');
    });
  }

  function progressOf(id) { return state.progress[id] || null; }
  function statusOf(id) {
    var p = progressOf(id);
    if (!p) return 'new';
    return p.fraction >= 0.995 ? 'done' : p.fraction > 0 ? 'reading' : 'new';
  }

  function visibleItems() {
    var ui = lib.ui;
    var q = ui.query.trim().toLowerCase();
    var coll = ui.coll && state.collections.filter(function (c) { return c.id === ui.coll; })[0];
    var list = lib.items.filter(function (it) {
      if (q && (it.Name + ' ' + author(it)).toLowerCase().indexOf(q) < 0) return false;
      if (ui.filter === 'collections') return !!coll && coll.books.indexOf(it.Id) >= 0;
      if (ui.filter === 'new') return statusOf(it.Id) === 'new';
      if (ui.filter === 'reading') return statusOf(it.Id) === 'reading';
      if (ui.filter === 'done') return statusOf(it.Id) === 'done';
      return true;
    });
    var sort = state.settings.sort;
    var cmp = {
      recent: function (a, b) { return ((progressOf(b.Id) || {}).updated || 0) - ((progressOf(a.Id) || {}).updated || 0) || a.SortName.localeCompare(b.SortName); },
      title: function (a, b) { return a.SortName.localeCompare(b.SortName); },
      author: function (a, b) { return author(a).localeCompare(author(b)) || a.SortName.localeCompare(b.SortName); },
      added: function (a, b) { return String(b.DateCreated || '').localeCompare(String(a.DateCreated || '')); }
    }[sort] || null;
    return cmp ? list.sort(cmp) : list;
  }

  function renderLibrary(error) {
    if (!lib) return;
    var ui = lib.ui;
    var keepScroll = app.querySelector('.lf-lib') ? app.querySelector('.lf-lib').scrollTop : 0;
    var focusSearch = document.activeElement && document.activeElement.classList.contains('lf-q');
    app.textContent = '';
    var root = el('div', 'lf-lib' + (state.settings.view === 'list' ? ' lf-list' : ''));
    app.appendChild(root);

    var head = el('div', 'lf-head');
    head.appendChild(on(btn('lf-ic', 'home', 'Zur Startseite'), 'click', function () { location.hash = '#/home'; }));
    if (ui.searching) {
      var box = el('div', 'lf-search');
      var input = el('input', 'lf-q');
      input.type = 'search'; input.placeholder = 'Titel oder Autor suchen'; input.value = ui.query;
      on(input, 'input', function () { ui.query = input.value; renderGrid(); });
      box.appendChild(input);
      head.appendChild(box);
      head.appendChild(on(btn('lf-ic', 'close', 'Suche schließen'), 'click', function () { ui.searching = false; ui.query = ''; renderLibrary(); }));
      setTimeout(function () { input.focus(); }, 0);
    } else {
      head.appendChild(el('h1', null, lib.name));
      head.appendChild(on(btn('lf-ic', 'search', 'Suchen'), 'click', function () { ui.searching = true; renderLibrary(); }));
    }
    var moreBtn = btn('lf-ic', 'more', 'Mehr', 'menu');
    on(moreBtn, 'click', function () { menu(moreBtn, [['Farben anpassen', function () { colorSheet(app); }], ['Protokoll (Fehlersuche)', function () { showLog(app); }]]); });
    head.appendChild(on(btn('lf-ic', state.settings.view === 'list' ? 'grid' : 'list', state.settings.view === 'list' ? 'Rasteransicht' : 'Listenansicht'), 'click', function () {
      setSetting('view', state.settings.view === 'list' ? 'grid' : 'list');
      renderLibrary();
    }));
    head.appendChild(moreBtn);
    root.appendChild(head);

    // Weiterlesen: zuletzt gelesenes, nicht beendetes Buch
    var last = lib.items.filter(function (it) { return statusOf(it.Id) === 'reading'; })
      .sort(function (a, b) { return progressOf(b.Id).updated - progressOf(a.Id).updated; })[0];
    if (last && !ui.query) {
      var cont = el('div', 'lf-continue');
      cont.appendChild(coverEl(last, 260));
      var txt = el('div');
      txt.appendChild(el('div', 'lf-k', 'Weiterlesen'));
      txt.appendChild(el('div', 'lf-t', last.Name));
      txt.appendChild(el('div', 'lf-a', author(last)));
      var bar = el('div', 'lf-bar'); var fill = el('i'); fill.style.width = pct(progressOf(last.Id).fraction).replace(' ', ''); bar.appendChild(fill);
      txt.appendChild(bar);
      txt.appendChild(el('div', 'lf-sub', pct(progressOf(last.Id).fraction) + ' gelesen'));
      txt.appendChild(btn('lf-btn', 'Weiterlesen'));
      cont.appendChild(txt);
      on(cont, 'click', function () { openBook(last.Id); });
      root.appendChild(cont);
    }

    var tools = el('div', 'lf-tools');
    [['all', 'Alle'], ['new', 'Ungelesen'], ['reading', 'Begonnen'], ['done', 'Gelesen'], ['collections', 'Sammlungen']].forEach(function (f) {
      tools.appendChild(on(btn('lf-chip' + (ui.filter === f[0] ? ' lf-sel' : ''), f[1]), 'click', function () {
        ui.filter = f[0];
        if (f[0] === 'collections' && !ui.coll && state.collections[0]) ui.coll = state.collections[0].id;
        renderLibrary();
      }));
    });
    tools.appendChild(el('div', 'lf-grow'));
    var sel = el('select');
    sel.setAttribute('aria-label', 'Sortieren');
    [['recent', 'Zuletzt gelesen'], ['title', 'Titel'], ['author', 'Autor'], ['added', 'Zuletzt hinzugefügt']].forEach(function (o) {
      var opt = el('option', null, o[1]); opt.value = o[0]; if (state.settings.sort === o[0]) opt.selected = true; sel.appendChild(opt);
    });
    on(sel, 'change', function () { setSetting('sort', sel.value); renderGrid(); });
    tools.appendChild(sel);
    root.appendChild(tools);

    if (ui.filter === 'collections') {
      var cl = el('div', 'lf-tools');
      state.collections.forEach(function (c) {
        cl.appendChild(on(btn('lf-chip' + (ui.coll === c.id ? ' lf-sel' : ''), c.name + ' (' + c.books.length + ')'), 'click', function (e) {
          if (ui.coll === c.id) collectionMenu(c, e.currentTarget); else { ui.coll = c.id; renderLibrary(); }
        }));
      });
      cl.appendChild(on(btn('lf-chip', '+ Neue Sammlung'), 'click', function () {
        prompt_('Neue Sammlung', '', function (name) {
          var c = { id: newId(), name: name, books: [] };
          state.collections.push(c); ui.coll = c.id; saveCollections(); renderLibrary();
        });
      }));
      root.appendChild(cl);
    }

    root.appendChild(el('div', 'lf-grid'));
    renderGrid(error);
    root.scrollTop = keepScroll;
    if (focusSearch) { var qi = root.querySelector('.lf-q'); if (qi) qi.focus(); }
  }

  function renderGrid(error) {
    var grid = app.querySelector('.lf-grid');
    if (!grid) return;
    grid.textContent = '';
    var items = visibleItems();
    if (!items.length) {
      var msg = error || (lib.ui.filter === 'collections'
        ? (state.collections.length ? 'Diese Sammlung ist leer. Über ⋮ an einem Buch kannst du Bücher hinzufügen.' : 'Lege eine Sammlung an, um Bücher zu ordnen.')
        : (lib.items.length ? 'Keine passenden Bücher.' : 'Noch keine Bücher in dieser Bibliothek.'));
      grid.appendChild(el('div', 'lf-empty', msg));
      return;
    }
    var month = Date.now() - 30 * 864e5;
    items.forEach(function (it) {
      var card = el('div', 'lf-book');
      var cov = el('div', 'lf-cover');
      cov.appendChild(coverEl(it, 360));
      var st = statusOf(it.Id);
      if (st === 'new' && it.DateCreated && Date.parse(it.DateCreated) > month) cov.appendChild(el('span', 'lf-badge', 'NEU'));
      card.appendChild(cov);
      var meta = el('div', 'lf-meta');
      meta.appendChild(el('div', 'lf-title', it.Name));
      var more = btn('lf-more', 'more', 'Mehr');
      on(more, 'click', function (e) { e.stopPropagation(); bookMenu(it, more); });
      meta.appendChild(more);
      card.appendChild(meta);
      var p = progressOf(it.Id);
      var info = [author(it), st === 'done' ? 'Gelesen' : st === 'reading' ? pct(p.fraction) : ''].filter(Boolean).join(' · ');
      card.appendChild(el('div', 'lf-sub', info || ' '));
      var bar = el('div', 'lf-bar'); var fill = el('i'); fill.style.width = ((p ? p.fraction : 0) * 100) + '%'; bar.appendChild(fill);
      card.appendChild(bar);
      on(card, 'click', function () { openBook(it.Id); });
      grid.appendChild(card);
    });
  }

  function openBook(id) { api.fromLib = id; location.hash = '#/details?id=' + id; }

  function menu(anchor, entries) {
    closeMenus();
    var scrim = el('div', 'lf-scrim');
    scrim.style.background = 'transparent';
    var m = el('div', 'lf-menu');
    entries.forEach(function (e) {
      m.appendChild(on(btn(null, e[0]), 'click', function () { closeMenus(); e[1](); }));
    });
    on(scrim, 'click', closeMenus);
    app.appendChild(scrim);
    app.appendChild(m);
    var r = anchor.getBoundingClientRect();
    var top = Math.min(r.bottom + 4, window.innerHeight - m.offsetHeight - 8);
    m.style.top = Math.max(8, top) + 'px';
    m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8)) + 'px';
  }
  function closeMenus() { app.querySelectorAll('.lf-menu, .lf-scrim').forEach(function (n) { if (!n.closest('.lf-reader')) n.remove(); }); }

  function bookMenu(it, anchor) {
    var st = statusOf(it.Id);
    var entries = [['Lesen', function () { openBook(it.Id); }]];
    state.collections.forEach(function (c) {
      var inside = c.books.indexOf(it.Id) >= 0;
      entries.push([(inside ? 'Aus „' : 'Zu „') + c.name + (inside ? '“ entfernen' : '“ hinzufügen'), function () {
        if (inside) c.books.splice(c.books.indexOf(it.Id), 1); else c.books.push(it.Id);
        saveCollections(); renderLibrary();
      }]);
    });
    entries.push(['Neue Sammlung mit diesem Buch …', function () {
      prompt_('Neue Sammlung', '', function (name) { state.collections.push({ id: newId(), name: name, books: [it.Id] }); saveCollections(); renderLibrary(); });
    }]);
    entries.push([st === 'done' ? 'Als ungelesen markieren' : 'Als gelesen markieren', function () {
      var p = progressOf(it.Id);
      var prog = { cfi: (p && p.cfi) || 'epubcfi(/6/2)', fraction: st === 'done' ? 0 : 1, updated: Date.now() };
      state.progress[it.Id] = { fraction: prog.fraction, updated: prog.updated };
      var local = store('book.' + it.Id);
      if (local) { local.progress = prog; store('book.' + it.Id, local); }
      call('POST', 'Lesefin/Book/' + it.Id + '/Data', null, { progress: prog, bookmarks: [], annotations: [] }).catch(function (e) { log('Gelesen-Status speichern: FEHLER ' + errText(e)); toast('Nicht gespeichert'); });
      renderLibrary();
    }]);
    menu(anchor, entries);
  }

  function collectionMenu(c, anchor) {
    menu(anchor, [
      ['Umbenennen', function () { prompt_('Sammlung umbenennen', c.name, function (n) { c.name = n; saveCollections(); renderLibrary(); }); }],
      ['Löschen', function () {
        state.collections = state.collections.filter(function (x) { return x !== c; });
        lib.ui.coll = state.collections[0] ? state.collections[0].id : null;
        saveCollections(); renderLibrary();
      }]
    ]);
  }

  function dialog(title, field, value, onOk, host) {
    host = host || app;
    var scrim = el('div', 'lf-scrim');
    var d = el('div', 'lf-dialog');
    d.appendChild(el('h3', null, title));
    var input = el(field);
    input.value = value || '';
    d.appendChild(input);
    var actions = el('div', 'lf-actions');
    var close = function () { scrim.remove(); d.remove(); };
    actions.appendChild(on(btn('lf-btn lf-ghost', 'Abbrechen'), 'click', close));
    actions.appendChild(on(btn('lf-btn', 'Speichern'), 'click', function () { close(); onOk(input.value); }));
    d.appendChild(actions);
    on(scrim, 'click', close);
    on(input, 'keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') close();
      if (e.key === 'Enter' && field === 'input') { close(); onOk(input.value); }
    });
    host.appendChild(scrim);
    host.appendChild(d);
    setTimeout(function () { input.focus(); }, 0);
  }
  function prompt_(title, value, onOk) {
    dialog(title, 'input', value, function (v) { v = v.trim(); if (v) onOk(v.slice(0, 100)); });
  }

  /* ---------- Buchinhalt absichern ---------- */
  // Buecher duerfen kein JavaScript ausfuehren: es liefe mit den Rechten der Jellyfin-Seite.
  function cleanMarkup(str, type) {
    try {
      var doc = new DOMParser().parseFromString(str, type);
      if (doc.querySelector('parsererror')) doc = new DOMParser().parseFromString(str, 'text/html');
      doc.querySelectorAll('script, iframe, object, embed, frame, frameset, meta[http-equiv]').forEach(function (n) { n.remove(); });
      doc.querySelectorAll('*').forEach(function (n) {
        Array.prototype.slice.call(n.attributes).forEach(function (a) {
          var name = a.name.toLowerCase();
          if (name.indexOf('on') === 0 || (/(^|:)(href|src|action|formaction|xlink:href)$/.test(name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
        });
      });
      return new XMLSerializer().serializeToString(doc);
    } catch (e) {
      return '';
    }
  }

  /* ---------- Reader ---------- */
  function fetchBook(id, name) {
    var hit = bookCache.filter(function (b) { return b.id === id; })[0];
    if (hit) return Promise.resolve(hit.file);
    return call('GET', 'Lesefin/Book/' + id + '/File').then(function (res) { return res.blob(); }).then(function (blob) {
      var ext = /pdf/.test(blob.type) ? '.pdf' : '.epub';
      var file = new File([blob], (name || 'buch').replace(/[\\/:*?"<>|]/g, '') + ext, { type: blob.type });
      bookCache = [{ id: id, file: file }].concat(bookCache.filter(function (b) { return b.id !== id; })).slice(0, 2);
      log('Datei: ' + (blob.size / 1048576).toFixed(2) + ' MB, Typ ' + (blob.type || 'unbekannt'));
      return file;
    });
  }

  function mergeMarks(a, b) {
    var map = {};
    (a || []).concat(b || []).forEach(function (m) { if (!map[m.id] || m.updated > map[m.id].updated) map[m.id] = m; });
    return Object.keys(map).map(function (k) { return map[k]; });
  }
  function mergeData(local, server) {
    local = local || {}; server = server || {};
    var lp = local.progress, sp = server.progress;
    return {
      progress: lp && (!sp || lp.updated > sp.updated) ? lp : (sp || null),
      bookmarks: mergeMarks(server.bookmarks, local.bookmarks),
      annotations: mergeMarks(server.annotations, local.annotations)
    };
  }

  function openReader(item) {
    var id = nid(item.Id);
    show();
    if (reader && reader.id === id) return;
    if (reader) reader.close();
    lib = null;
    reader = new Reader(item);
    api.reader = reader;
  }

  function Reader(item) {
    var self = this;
    var id = this.id = nid(item.Id);
    var s = function () { return state.settings; };
    var data = mergeData(store('book.' + id), null);
    var dirty = !!store('dirty.' + id);
    var closed = false;
    var docs = new WeakMap();       // Dokument -> Abschnitt
    var selection = null;           // { index, range, doc }
    var lastAnnotationTap = 0;
    var view = null;
    this.ready = false;
    this.annotationCount = function () { return live(data.annotations).length; };

    app.textContent = '';
    var root = el('div', 'lf-reader lf-chrome-off');
    var filterStyle = el('style');
    root.appendChild(filterStyle);
    var loading = el('div', 'lf-loading');
    var cov = coverUrl(item, 420);
    if (cov) { var ci = el('img'); ci.src = cov; ci.alt = ''; loading.appendChild(ci); }
    loading.appendChild(el('div', 'lf-spin'));
    root.appendChild(loading);
    var flag = el('div', 'lf-bm-flag lf-hidden');
    root.appendChild(flag);
    var foot = el('div', 'lf-foot');
    root.appendChild(foot);

    // Kopfzeile
    var top = el('div', 'lf-top');
    top.appendChild(on(btn('lf-ic', 'back', 'Zurück zur Bibliothek'), 'click', function () { self.leave(); }));
    top.appendChild(on(btn('lf-ic', 'toc', 'Inhalte', 'contents'), 'click', function () { openContents('toc'); }));
    var title = el('div', 'lf-rt', item.Name);
    top.appendChild(title);
    top.appendChild(on(btn('lf-ic', 'search', 'Im Buch suchen', 'search'), 'click', function () { openSearch(); }));
    var bmBtn = on(btn('lf-ic', 'bookmark', 'Lesezeichen', 'bookmark'), 'click', function () { toggleBookmark(); });
    top.appendChild(bmBtn);
    top.appendChild(on(btn('lf-ic', 'Aa', 'Darstellung', 'settings'), 'click', function () { openSettings(); }));
    root.appendChild(top);

    // Fusszeile mit Fortschritt
    var bottom = el('div', 'lf-bottom');
    var chap = el('div', 'lf-chap', ' ');
    bottom.appendChild(chap);
    var row = el('div', 'lf-row');
    var slider = el('input');
    slider.type = 'range'; slider.min = 0; slider.max = 1; slider.step = 'any'; slider.value = 0;
    slider.setAttribute('aria-label', 'Position im Buch');
    var pos = el('div', 'lf-pos', '');
    on(slider, 'change', function () { if (view) view.goToFraction(parseFloat(slider.value)); });
    on(slider, 'input', function () { pos.textContent = pct(parseFloat(slider.value)); });
    row.appendChild(slider);
    row.appendChild(pos);
    bottom.appendChild(row);
    root.appendChild(bottom);
    app.appendChild(root);

    function live(list) { return (list || []).filter(function (m) { return !m.deleted; }); }
    function chrome(showIt) {
      root.classList.toggle('lf-chrome-off', showIt === undefined ? !root.classList.contains('lf-chrome-off') : !showIt);
    }

    /* Speichern: lokal sofort, Server gebuendelt */
    function persist() {
      store('book.' + id, data);
      store('dirty.' + id, true);
      dirty = true;
      saveSoon();
    }
    var saving = false;
    var saveSoon = debounce(function () {
      if (saving) { saveSoon(); return; }
      saving = true;
      var sent = JSON.parse(JSON.stringify(data));
      call('POST', 'Lesefin/Book/' + id + '/Data', null, sent).then(function (srv) {
        saving = false;
        data = mergeData(data, srv);
        store('book.' + id, data);
        if (JSON.stringify(mergeData(sent, srv)) === JSON.stringify(data)) { store('dirty.' + id, null); dirty = false; }
      }, function (e) { saving = false; log('Lesedaten speichern: FEHLER ' + errText(e)); });
    }, 1500);
    function flushOnExit() {
      if (!dirty) return;
      var c = client();
      try {
        fetch(c.getUrl('Lesefin/Book/' + id + '/Data'), {
          method: 'POST', keepalive: true, body: JSON.stringify(data),
          headers: { 'Content-Type': 'application/json', 'Authorization': 'MediaBrowser Token="' + c.accessToken() + '"' }
        });
      } catch (e) { /* bleibt lokal als "dirty" und wird beim naechsten Oeffnen gesendet */ }
    }
    var onHide = function () { if (document.visibilityState === 'hidden') flushOnExit(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushOnExit);

    /* Darstellung */
    function bookCss() {
      var st = s();
      var custom = st.theme === 'custom';
      var bg = custom ? colorOf('readerBg') : st.theme === 'dark' ? '#121212' : st.theme === 'sepia' ? '#f4ecd8' : '#ffffff';
      var fg = custom ? colorOf('readerFg') : st.theme === 'dark' ? '#d8d8da' : st.theme === 'sepia' ? '#4a3b2a' : '#1d1d1f';
      var dark = isDarkColor(bg);
      var font = FONTS[st.font];
      return '@namespace epub "http://www.idpf.org/2007/ops";'
        + 'html { color-scheme: ' + (dark ? 'dark' : 'light') + '; background: ' + bg + ' !important; font-size: ' + st.fontSize + 'px !important; }'
        + 'body { font-size: ' + st.fontSize + 'px !important; }'
        + (st.theme !== 'light' ? 'html, body, p, div, span, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, dd, dt { color: ' + fg + ' !important; background-color: transparent !important; } a:link, a:visited { color: ' + (custom ? colorOf('accent') : dark ? '#7fb6ff' : '#7a4b14') + ' !important; }' : '')
        + (font ? 'body, p, div, span, li, blockquote, td, dd, h1, h2, h3, h4, h5, h6 { font-family: ' + font + ' !important; }' : '')
        + 'p, li, blockquote, dd, div { line-height: ' + st.lineHeight + ' !important; }'
        + 'p, li, blockquote, dd { text-align: ' + (st.justify ? 'justify' : 'start') + '; -webkit-hyphens: ' + (st.hyphens ? 'auto' : 'manual') + '; hyphens: ' + (st.hyphens ? 'auto' : 'manual') + '; widows: 2; orphans: 2; }'
        + '[align="center"] { text-align: center; } [align="right"] { text-align: right; } pre { white-space: pre-wrap !important; }'
        + 'aside[epub|type~="footnote"], aside[epub|type~="endnote"], aside[epub|type~="note"], aside[epub|type~="rearnote"] { display: none; }'
        + 'img, svg { max-width: 100%; }';
    }
    this.applySettings = function () {
      if (!view || !view.renderer) return;
      var st = s();
      var r = view.renderer;
      if (!view.isFixedLayout) {
        var gap = { narrow: '4%', normal: '7%', wide: '11%' }[st.margin] || '7%';
        r.setAttribute('flow', st.flow === 'scrolled' ? 'scrolled' : 'paginated');
        r.setAttribute('gap', gap);
        r.setAttribute('margin', '44px');
        r.setAttribute('max-inline-size', st.margin === 'wide' ? '620px' : '760px');
        r.setAttribute('max-column-count', st.columns === 'one' ? '1' : '2');
        if (st.animated) r.setAttribute('animated', ''); else r.removeAttribute('animated');
        if (r.setStyles) r.setStyles(bookCss());
      }
      var darkPages = view.isFixedLayout && (st.theme === 'dark' || (st.theme === 'custom' && isDarkColor(colorOf('readerBg'))));
      root.classList.toggle('lf-pdf-dark', darkPages);
      root.style.background = st.theme === 'custom' ? colorOf('readerBg') : '';
      var b = Math.max(40, Math.min(100, st.brightness || 100)) / 100;
      var inv = darkPages ? ' invert(1) hue-rotate(180deg)' : '';
      var sep = view.isFixedLayout && st.theme === 'sepia' ? ' sepia(.35)' : '';
      filterStyle.textContent = '#lf-app .lf-reader foliate-view::part(filter) { filter: brightness(' + b + ')' + inv + sep + '; }';
      redrawMarks();
    };
    // Markierungen neu zeichnen (z. B. nach dem Aendern der Markierungsfarben)
    var lastColors = '';
    function redrawMarks() {
      var key = JSON.stringify(s().colors || {});
      if (key === lastColors) return;
      lastColors = key;
      if (view.isFixedLayout) { Object.keys(pageDocs).forEach(function (i) { drawPdf(+i); }); return; }
      view.renderer.getContents().forEach(function (c) {
        live(data.annotations).forEach(function (a) { if (indexOf(a.cfi) === c.index) view.addAnnotation({ value: a.cfi, color: a.color }); });
      });
    }

    /* PDF: foliate zeichnet dort keine Markierungen und durchsucht den Text nicht; das uebernimmt Lesefin.
       Eine PDF-Markierung merkt sich Seite und Zeichenposition in der Textebene der Seite. */
    var PDF_RE = /^epubcfi\(\/6\/(\d+)!\/0:(\d+)~(\d+)\)$/;
    var pageDocs = {};
    var bookFile = null;
    var pdfDocP = null;
    function isPdfMark(cfi) { return PDF_RE.test(cfi || ''); }
    function markIndex(cfi) { var m = PDF_RE.exec(cfi || ''); return m ? m[1] / 2 - 1 : indexOf(cfi); }
    function layerOf(doc) { return doc && doc.querySelector('.textLayer'); }
    function layerLen(doc) {
      var layer = layerOf(doc);
      var copies = Math.max(1, doc.querySelectorAll('.textLayer .endOfContent').length);   // jede Neuberechnung haengt die Textebene erneut an
      return Math.floor(layer.textContent.length / copies);
    }
    function offsetIn(doc, node, off) {
      var r = doc.createRange();
      r.setStart(layerOf(doc), 0);
      r.setEnd(node, off);
      return r.toString().length;
    }
    function pdfCfi(index, range) {
      var doc = range.startContainer.ownerDocument;
      var len = layerLen(doc) || 1;
      var a = offsetIn(doc, range.startContainer, range.startOffset), b = offsetIn(doc, range.endContainer, range.endOffset);
      var k = Math.floor(a / len);
      return 'epubcfi(/6/' + (index + 1) * 2 + '!/0:' + (a - k * len) + '~' + (b - k * len) + ')';
    }
    function pdfRange(doc, a, b) {
      var layer = layerOf(doc);
      if (!layer) return null;
      var len = layerLen(doc);
      var base = layer.textContent.length - len - (layer.textContent.length - len * Math.max(1, doc.querySelectorAll('.textLayer .endOfContent').length));
      base = Math.max(0, base);
      var walker = doc.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
      var pos = 0, n, r = doc.createRange(), started = false;
      while ((n = walker.nextNode())) {
        var end = pos + n.length;
        if (!started && base + a < end) { r.setStart(n, base + a - pos); started = true; }
        if (started && base + b <= end) { r.setEnd(n, base + b - pos); return r; }
        pos = end;
      }
      return null;
    }
    function drawPdf(index) {
      var doc = pageDocs[index];
      if (!doc || !doc.defaultView || !layerOf(doc)) return;
      var old = doc.querySelector('svg.lf-pdf-hl');
      if (old) old.remove();
      doc.__lfHits = [];
      var marks = live(data.annotations).filter(function (a) { return isPdfMark(a.cfi) && markIndex(a.cfi) === index; });
      if (!marks.length) return;
      var NS = 'http://www.w3.org/2000/svg';
      var svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'lf-pdf-hl');
      svg.setAttribute('style', 'position:absolute;left:0;top:0;width:100px;height:100px;overflow:visible;pointer-events:none;mix-blend-mode:multiply');
      layerOf(doc).before(svg);
      var box = svg.getBoundingClientRect();
      var k = box.width / 100 || 1;
      marks.forEach(function (a) {
        var m = PDF_RE.exec(a.cfi);
        var range = pdfRange(doc, +m[2], +m[3]);
        if (!range) return;
        var rects = Array.prototype.slice.call(range.getClientRects());
        doc.__lfHits.push({ a: a, range: range, rects: rects });
        rects.forEach(function (r) {
          var e = doc.createElementNS(NS, 'rect');
          var under = a.color === 'underline';
          e.setAttribute('x', (r.left - box.left) / k);
          e.setAttribute('y', (under ? r.bottom - 2 * k - box.top : r.top - box.top) / k);
          e.setAttribute('width', r.width / k);
          e.setAttribute('height', under ? 2 : r.height / k);
          e.setAttribute('fill', hl(a.color));
          e.setAttribute('fill-opacity', under ? '1' : '0.4');
          svg.appendChild(e);
        });
      });
    }
    function pdfHit(doc, x, y) {
      var hits = doc.__lfHits || [];
      for (var i = hits.length - 1; i >= 0; i--) {
        for (var j = 0; j < hits[i].rects.length; j++) {
          var r = hits[i].rects[j];
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return hits[i];
        }
      }
      return null;
    }
    // PDF-Lesezeichen aus Verlagen enthalten oft Eintraege ohne Ziel (Web-Links) oder mit Zielen, die PDF.js nicht aufloest.
    // foliate liest beim Oeffnen alle Eintraege; ein einziger kaputter liess das ganze Buch scheitern. Jetzt wird er uebersprungen.
    function hardenPdfToc(book) {
      var bad = 0, stuck = false;
      var strip = function (items) {
        (items || []).forEach(function (t) {
          if (t.href === undefined || t.href === 'null') { delete t.href; bad++; }
          strip(t.subitems);
        });
      };
      strip(book.toc);
      var guard = function (fn, fallback) {
        return function (href) {
          if (href === undefined || href === null) return Promise.resolve(fallback);
          if (stuck && fn === origSplit) { bad++; return Promise.resolve(fallback); }   // haengt PDF.js einmal, nicht 4 s pro Eintrag warten
          var timer;
          return Promise.race([
            Promise.resolve().then(function () { return fn.call(book, href); }),
            new Promise(function (res) { timer = setTimeout(function () { bad++; stuck = true; res(fallback); }, 4000); })
          ]).then(function (v) { clearTimeout(timer); return v; }, function () { clearTimeout(timer); bad++; return fallback; });
        };
      };
      var origSplit = book.splitTOCHref;
      if (book.splitTOCHref) book.splitTOCHref = guard(book.splitTOCHref, [null, null]);
      if (book.resolveHref) book.resolveHref = guard(book.resolveHref, null);
      setTimeout(function () { if (bad) log('Inhaltsverzeichnis: ' + bad + ' Einträge ohne gültiges Ziel übersprungen'); }, 0);
    }
    function isPdfBook() { return !!bookFile && /pdf/i.test(bookFile.type || bookFile.name); }
    async function* pdfSearch(q) {
      if (!pdfDocP) {
        pdfDocP = bookFile.arrayBuffer().then(function (buf) {
          return globalThis.pdfjsLib.getDocument({ data: buf, isEvalSupported: false,
            cMapUrl: BASE + 'foliate/vendor/pdfjs/cmaps/', standardFontDataUrl: BASE + 'foliate/vendor/pdfjs/standard_fonts/' }).promise;
        });
      }
      var pdf = await pdfDocP;
      var needle = q.toLocaleLowerCase();
      for (var i = 1; i <= pdf.numPages; i++) {
        var tc = await (await pdf.getPage(i)).getTextContent();
        var text = tc.items.map(function (it) { return it.str + (it.hasEOL ? ' ' : ''); }).join('').replace(/\s+/g, ' ');
        var low = text.toLocaleLowerCase(), subitems = [], at = low.indexOf(needle);
        while (at >= 0 && subitems.length < 50) {
          subitems.push({ cfi: i - 1, excerpt: { pre: text.slice(Math.max(0, at - 40), at), match: text.substr(at, q.length), post: text.substr(at + q.length, 40) } });
          at = low.indexOf(needle, at + needle.length);
        }
        if (subitems.length) yield { label: 'Seite ' + i, subitems: subitems };
      }
      yield 'done';
    }

    /* Seiten und Tippen */
    function zoneTap(x) {
      if (Date.now() - lastAnnotationTap < 400) return;
      var w = root.clientWidth;
      hidePop();
      if (x < w * 0.28) { chrome(false); view.goLeft(); }
      else if (x > w * 0.72) { chrome(false); view.goRight(); }
      else chrome();
    }
    function frameOffset(doc) {
      var fr = doc.defaultView && doc.defaultView.frameElement;
      var r = fr ? fr.getBoundingClientRect() : { left: 0, top: 0, width: 1 };
      var base = root.getBoundingClientRect();
      var k = fr && fr.offsetWidth ? r.width / fr.offsetWidth : 1;   // feste Seiten koennen skaliert dargestellt werden
      return { x: r.left - base.left, y: r.top - base.top, k: k };
    }
    var wheelAt = 0;
    function onWheel(e) {
      if (s().flow === 'scrolled' && !view.isFixedLayout) return;
      if (Math.abs(e.deltaY) < 25 || Date.now() - wheelAt < 350) return;
      wheelAt = Date.now();
      if (e.deltaY > 0) view.next(); else view.prev();
    }
    function onKey(e) {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape') {
        if (root.querySelector('.lf-scrim')) closePanels(); else if (pop) hidePop(); else self.leave();
        e.preventDefault();
        return;
      }
      if (!view || root.querySelector('.lf-scrim')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { view.goLeft(); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { view.goRight(); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    on(root, 'click', function (e) {
      if (e.target.tagName === 'FOLIATE-VIEW') zoneTap(e.clientX - root.getBoundingClientRect().left);
    });
    on(root, 'wheel', function (e) { if (e.target.tagName === 'FOLIATE-VIEW') onWheel(e); });

    /* Auswahlmenue */
    var pop = null;
    function hidePop() { if (pop) { pop.remove(); pop = null; } }
    function placePop(p, rect, doc) {
      var off = frameOffset(doc);
      root.appendChild(p);
      var w = p.offsetWidth, h = p.offsetHeight;
      var x = off.x + (rect.left + rect.width / 2) * off.k - w / 2;
      var y = off.y + rect.top * off.k - h - 12;
      if (y < 56) y = off.y + rect.bottom * off.k + 12;
      p.style.left = Math.max(8, Math.min(x, root.clientWidth - w - 8)) + 'px';
      p.style.top = Math.max(8, Math.min(y, root.clientHeight - h - 8)) + 'px';
    }
    function colorDots(p, current, pick) {
      Object.keys(COLORS).forEach(function (c) {
        var d = btn('lf-dot' + (current === c ? ' lf-sel' : ''), c === 'underline' ? 'U' : '', c === 'underline' ? 'Unterstreichen' : 'Markieren');
        d.setAttribute('data-color', c);
        if (c === 'underline') { d.style.textDecoration = 'underline'; d.style.background = 'transparent'; d.style.fontWeight = '700'; }
        else d.style.background = hl(c);
        on(d, 'click', function () { pick(c); });
        p.appendChild(d);
      });
      p.appendChild(el('span', 'lf-sep'));
    }
    function showSelectionPop(doc, index, range) {
      hidePop();
      var text = range.toString().trim();
      if (!text) return;
      selection = { doc: doc, index: index, range: range.cloneRange(), text: text };
      pop = el('div', 'lf-pop');
      colorDots(pop, null, function (c) { addHighlight(c); });
      pop.appendChild(on(btn(null, 'Notiz'), 'click', function () {
        var a = addHighlight('yellow');
        if (a) editNote(a);
      }));
      pop.appendChild(on(btn(null, 'Kopieren'), 'click', function () { copy(text); hidePop(); deselect(); }));
      pop.appendChild(on(btn(null, 'Suchen'), 'click', function () { hidePop(); deselect(); openSearch(text.slice(0, 80)); }));
      placePop(pop, range.getBoundingClientRect(), doc);
    }
    function deselect() { try { view.deselect(); } catch (e) { /* nichts ausgewaehlt */ } selection = null; }
    function copy(text) { copyText(text, root); }
    function addHighlight(color) {
      if (!selection) return null;
      var sel = selection;
      var loc = view.getProgressOf(sel.index, sel.range);
      var now = Date.now();
      var pdfText = view.isFixedLayout && layerOf(sel.doc);
      var a = {
        id: newId(), cfi: pdfText ? pdfCfi(sel.index, sel.range) : view.getCFI(sel.index, sel.range), text: sel.text.slice(0, 2000), color: color, note: null,
        label: (loc.tocItem && loc.tocItem.label) || (view.isFixedLayout ? 'Seite ' + (sel.index + 1) : ''),
        fraction: (view.lastLocation && view.lastLocation.fraction) || 0, created: now, updated: now, deleted: false
      };
      data.annotations.push(a);
      showMark(a);
      persist();
      hidePop();
      deselect();
      return a;
    }
    function findAnnotation(cfi) { return live(data.annotations).filter(function (a) { return a.cfi === cfi; })[0]; }
    function showAnnotationPop(a, doc, range) {
      hidePop();
      pop = el('div', 'lf-pop');
      colorDots(pop, a.color, function (c) {
        a.color = c; a.updated = Date.now();
        showMark(a);
        persist(); hidePop();
      });
      pop.appendChild(on(btn(null, a.note ? 'Notiz ändern' : 'Notiz'), 'click', function () { hidePop(); editNote(a); }));
      pop.appendChild(on(btn(null, 'Kopieren'), 'click', function () { copy(a.text || ''); hidePop(); }));
      pop.appendChild(on(btn(null, 'Löschen'), 'click', function () { removeAnnotation(a); hidePop(); }));
      placePop(pop, range.getBoundingClientRect(), doc);
    }
    function removeAnnotation(a) {
      a.deleted = true; a.updated = Date.now();
      if (isPdfMark(a.cfi)) drawPdf(markIndex(a.cfi)); else view.deleteAnnotation({ value: a.cfi });
      persist();
    }
    function showMark(a) {
      if (isPdfMark(a.cfi)) drawPdf(markIndex(a.cfi)); else view.addAnnotation({ value: a.cfi, color: a.color });
    }
    function editNote(a, after) {
      dialog('Notiz', 'textarea', a.note || '', function (v) {
        a.note = v.trim() ? v.slice(0, 10000) : null;
        a.updated = Date.now();
        persist();
        if (after) after();
      }, root);
    }

    /* Lesezeichen */
    function indexOf(cfi) {
      try { var r = view.resolveNavigation(cfi); return r ? r.index : -1; } catch (e) { return -1; }
    }
    function bookmarksHere() {
      var loc = view && view.lastLocation;
      if (!loc || !loc.cfi) return [];
      var cur = indexOf(loc.cfi);
      return live(data.bookmarks).filter(function (b) {
        try {
          var res = view.resolveNavigation(b.cfi);
          if (!res || res.index !== cur) return false;
          if (view.isFixedLayout || !loc.range) return true;
          var contents = view.renderer.getContents().filter(function (c) { return c.index === res.index; })[0];
          var target = contents && res.anchor(contents.doc);
          if (!target) return false;
          var point = target.startContainer ? target : (function () { var r = contents.doc.createRange(); r.selectNode(target); return r; })();
          return loc.range.isPointInRange(point.startContainer, point.startOffset);
        } catch (e) { return false; }
      });
    }
    function updateBookmarkFlag() {
      var has = bookmarksHere().length > 0;
      flag.classList.toggle('lf-hidden', !has);
      bmBtn.classList.toggle('lf-active', has);
    }
    function toggleBookmark() {
      var here = bookmarksHere();
      var now = Date.now();
      if (here.length) {
        here.forEach(function (b) { b.deleted = true; b.updated = now; });
        toast('Lesezeichen entfernt');
      } else {
        var loc = view.lastLocation;
        if (!loc) return;
        var text = loc.range ? loc.range.toString().replace(/\s+/g, ' ').trim().slice(0, 140) : '';
        data.bookmarks.push({ id: newId(), cfi: loc.cfi, text: text, label: (loc.tocItem && loc.tocItem.label) || (view.isFixedLayout ? 'Seite ' + (indexOf(loc.cfi) + 1) : ''),
          fraction: loc.fraction || 0, created: now, updated: now, deleted: false });
        toast('Lesezeichen gesetzt');
      }
      persist();
      updateBookmarkFlag();
    }

    /* Panels */
    function closePanels() {
      root.querySelectorAll('.lf-scrim, .lf-side, .lf-sheet, .lf-dialog').forEach(function (n) { n.remove(); });
      if (view && root.getAttribute('data-searching')) { view.clearSearch(); root.removeAttribute('data-searching'); }
    }
    function panel(cls) {
      closePanels();
      hidePop();
      var scrim = on(el('div', 'lf-scrim'), 'click', closePanels);
      var p = el('div', cls);
      root.appendChild(scrim);
      root.appendChild(p);
      return p;
    }
    function jump(target) {
      closePanels(); chrome(false);
      view.goTo(typeof target === 'string' && isPdfMark(target) ? markIndex(target) : target);
    }

    function openContents(tab) {
      var p = panel('lf-side');
      var tabs = el('div', 'lf-tabs');
      var body = el('div', 'lf-scroll');
      [['toc', 'Inhalt'], ['bookmarks', 'Lesezeichen'], ['notes', 'Notizen']].forEach(function (t) {
        var b = btn(tab === t[0] ? 'lf-sel' : null, t[1]);
        b.setAttribute('data-tab', t[0]);
        on(b, 'click', function () { openContents(t[0]); });
        tabs.appendChild(b);
      });
      p.appendChild(tabs);
      p.appendChild(body);
      if (tab === 'toc') renderToc(body);
      else if (tab === 'bookmarks') renderMarks(body, live(data.bookmarks), 'Noch keine Lesezeichen. Tippe oben auf das Lesezeichen-Symbol, um die aktuelle Seite zu merken.', false);
      else renderMarks(body, live(data.annotations), 'Noch keine Markierungen. Wähle im Text eine Stelle aus, um sie zu markieren oder eine Notiz anzulegen.', true);
    }
    function renderToc(body) {
      var toc = (view.book && view.book.toc) || [];
      var cur = view.lastLocation && view.lastLocation.tocItem && view.lastLocation.tocItem.href;
      var box = el('div', 'lf-toc');
      var walk = function (items, depth) {
        items.forEach(function (t) {
          var b = btn('lf-item' + (t.href && t.href === cur ? ' lf-cur' : ''), t.label || '–');
          b.style.setProperty('--lf-depth', depth);
          if (t.href) on(b, 'click', function () { jump(t.href); });
          box.appendChild(b);
          if (t.subitems && t.subitems.length) walk(t.subitems, depth + 1);
        });
      };
      walk(toc, 0);
      if (!toc.length) box.appendChild(el('div', 'lf-empty', 'Dieses Buch hat kein Inhaltsverzeichnis.'));
      body.appendChild(box);
      var curEl = box.querySelector('.lf-cur');
      if (curEl) setTimeout(function () { curEl.scrollIntoView({ block: 'center' }); }, 0);
    }
    function renderMarks(body, list, empty, isNote) {
      if (!list.length) { body.appendChild(el('div', 'lf-empty', empty)); return; }
      list.slice().sort(function (a, b) { return (a.fraction || 0) - (b.fraction || 0); }).forEach(function (m) {
        var row = el('div', 'lf-note');
        var sw = el('div', 'lf-swatch');
        sw.style.background = isNote ? hl(m.color) : 'var(--lf-accent)';
        row.appendChild(sw);
        var b = el('div', 'lf-body');
        b.appendChild(el('div', 'lf-sub', [m.label, pct(m.fraction)].filter(Boolean).join(' · ')));
        b.appendChild(el('div', 'lf-q', m.text || ''));
        if (m.note) b.appendChild(el('div', 'lf-n', m.note));
        row.appendChild(b);
        on(b, 'click', function () { jump(m.cfi); });
        if (isNote) {
          row.appendChild(on(btn('lf-ic lf-x', 'edit', 'Notiz bearbeiten', 'edit'), 'click', function () {
            editNote(m, function () { openContents('notes'); });
          }));
        }
        row.appendChild(on(btn('lf-ic lf-x', 'trash', 'Löschen', 'del'), 'click', function () {
          if (isNote) removeAnnotation(m); else { m.deleted = true; m.updated = Date.now(); persist(); updateBookmarkFlag(); }
          row.remove();
        }));
        body.appendChild(row);
      });
    }

    function openSearch(initial) {
      var p = panel('lf-side lf-right');
      var head = el('div', 'lf-head');
      var input = el('input');
      input.type = 'search'; input.placeholder = 'Im Buch suchen'; input.style.flex = '1';
      head.appendChild(input);
      head.appendChild(on(btn('lf-ic', 'close', 'Schließen'), 'click', closePanels));
      p.appendChild(head);
      var body = el('div', 'lf-scroll');
      p.appendChild(body);
      var runId = 0;
      var run = function () {
        var q = input.value.trim();
        var my = ++runId;
        body.textContent = '';
        view.clearSearch();
        if (q.length < 2) return;
        root.setAttribute('data-searching', '1');
        var status = el('div', 'lf-empty', 'Suche läuft …');
        body.appendChild(status);
        var count = 0;
        (async function () {
          for await (var r of (isPdfBook() ? pdfSearch(q) : view.search({ query: q }))) {
            if (my !== runId || !root.isConnected) return;
            if (r === 'done') break;
            if (!r.subitems) continue;
            body.insertBefore(el('div', 'lf-section', r.label || ''), status);
            r.subitems.forEach(function (it) {
              count++;
              var b = btn('lf-item');
              var ex = it.excerpt || {};
              b.appendChild(document.createTextNode('… ' + (ex.pre || '')));
              b.appendChild(el('b', null, ex.match || q));
              b.appendChild(document.createTextNode((ex.post || '') + ' …'));
              on(b, 'click', function () { closePanelsKeepSearch(); chrome(false); view.goTo(it.cfi); });
              body.insertBefore(b, status);
            });
          }
          if (my === runId) status.textContent = count ? count + ' Treffer' : 'Keine Treffer';
        })().catch(function () { status.textContent = 'Die Suche ist fehlgeschlagen.'; });
      };
      on(input, 'keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') run(); if (e.key === 'Escape') closePanels(); });
      if (initial) { input.value = initial; run(); }
      setTimeout(function () { input.focus(); }, 0);
    }
    // Beim Springen zu einem Treffer bleiben die Treffer im Text markiert
    function closePanelsKeepSearch() {
      root.querySelectorAll('.lf-scrim, .lf-side').forEach(function (n) { n.remove(); });
    }

    function openSettings() {
      var p = panel('lf-sheet');
      var render = function () {
        p.textContent = '';
        var st = s();
        p.appendChild(el('h3', null, 'Darstellung'));
        var opt = function (label, key, values) {
          var r = el('div', 'lf-set');
          r.appendChild(el('span', null, label));
          var box = el('div', 'lf-opts');
          values.forEach(function (v) {
            var b = btn(st[key] === v[0] ? 'lf-sel' : null, v[1]);
            b.setAttribute('data-' + key, String(v[0]));
            on(b, 'click', function () { setSetting(key, v[0]); render(); });
            box.appendChild(b);
          });
          r.appendChild(box);
          p.appendChild(r);
        };
        themeRow(p, render);
        p.appendChild(on(btn('lf-btn lf-ghost', 'Farben anpassen …', null, 'colors'), 'click', function () { colorSheet(root, openSettings); }));
        p.lastChild.style.margin = '6px 0 4px';

        if (!view.isFixedLayout) {
          var size = el('div', 'lf-set');
          size.appendChild(el('span', null, 'Schriftgröße'));
          var sb = el('div', 'lf-opts');
          var down = btn(null, 'A−', 'Kleiner'); down.setAttribute('data-size', 'down');
          var up = btn(null, 'A+', 'Größer'); up.setAttribute('data-size', 'up'); up.style.fontSize = '18px';
          on(down, 'click', function () { setSetting('fontSize', Math.max(12, st.fontSize - 1)); render(); });
          on(up, 'click', function () { setSetting('fontSize', Math.min(40, st.fontSize + 1)); render(); });
          sb.appendChild(down);
          sb.appendChild(el('div', 'lf-sub', st.fontSize + ' px'));
          sb.appendChild(up);
          sb.lastChild.previousSibling.style.alignSelf = 'center';
          size.appendChild(sb);
          p.appendChild(size);
          opt('Schriftart', 'font', [['original', 'Verlag'], ['serif', 'Serif'], ['sans', 'Sans']]);
          opt('Zeilenabstand', 'lineHeight', [[1.25, 'Eng'], [1.5, 'Normal'], [1.8, 'Weit']]);
          opt('Ränder', 'margin', [['narrow', 'Schmal'], ['normal', 'Normal'], ['wide', 'Breit']]);
          opt('Blocksatz', 'justify', [[true, 'An'], [false, 'Aus']]);
          opt('Silbentrennung', 'hyphens', [[true, 'An'], [false, 'Aus']]);
          opt('Lesemodus', 'flow', [['paginated', 'Blättern'], ['scrolled', 'Scrollen']]);
          opt('Blätter-Effekt', 'animated', [[true, 'An'], [false, 'Aus']]);
          opt('Spalten', 'columns', [['auto', 'Automatisch'], ['one', 'Eine']]);
        }
        var br = el('div', 'lf-set');
        br.appendChild(el('span', null, 'Helligkeit'));
        var range = el('input');
        range.type = 'range'; range.min = 40; range.max = 100; range.value = st.brightness;
        on(range, 'input', function () { setSetting('brightness', parseInt(range.value, 10)); });
        br.appendChild(range);
        p.appendChild(br);
        p.appendChild(on(btn('lf-btn lf-ghost', 'Protokoll (Fehlersuche)', null, 'log'), 'click', function () { closePanels(); showLog(root); }));
        p.lastChild.style.marginTop = '14px';
      };
      render();
    }

    /* Ereignisse von foliate */
    function onRelocate(e) {
      var d = e.detail;
      if (!d) return;
      slider.value = d.fraction || 0;
      chap.textContent = (d.tocItem && d.tocItem.label) || ' ';
      var where;
      if (view.isFixedLayout) where = 'Seite ' + (indexOf(d.cfi) + 1) + ' von ' + view.book.sections.length;
      else if (d.pageItem) where = 'Seite ' + d.pageItem.label;
      else if (d.location) where = 'Position ' + (d.location.current + 1) + ' von ' + d.location.total;
      else where = '';
      pos.textContent = pct(d.fraction);
      foot.textContent = [where, pct(d.fraction)].filter(Boolean).join(' · ');
      updateBookmarkFlag();
      if (!self.ready || !d.cfi) return;
      if (data.progress && data.progress.cfi === d.cfi) return;
      data.progress = { cfi: d.cfi, fraction: d.fraction || 0, updated: Date.now() };
      state.progress[id] = { fraction: data.progress.fraction, updated: data.progress.updated };
      persist();
    }
    function onLoad(e) {
      var doc = e.detail.doc, index = e.detail.index;
      docs.set(doc, index);
      if (view.isFixedLayout) {
        pageDocs[index] = doc;
        var layer = layerOf(doc);
        // Die Textebene entsteht erst nach dem Laden (und bei jeder Groessenaenderung neu): danach zeichnen
        if (layer) new MutationObserver(debounce(function () { drawPdf(index); }, 150)).observe(layer, { childList: true });
      }
      doc.addEventListener('keydown', onKey);
      doc.addEventListener('wheel', onWheel, { passive: true });
      doc.addEventListener('click', function (ev) {
        if (ev.defaultPrevented) return;   // Link im Buch
        var sel = doc.getSelection();
        if (sel && !sel.isCollapsed) return;
        var off = frameOffset(doc);
        var x = off.x + ev.clientX * off.k;
        var hit = view.isFixedLayout && pdfHit(doc, ev.clientX, ev.clientY);
        if (hit) { lastAnnotationTap = Date.now(); showAnnotationPop(hit.a, doc, hit.range); return; }
        setTimeout(function () { zoneTap(x); }, 30);
      });
      var check = function () {
        var sel = doc.getSelection();
        if (!sel || !sel.rangeCount || sel.isCollapsed) { if (pop && selection && selection.doc === doc) { hidePop(); selection = null; } return; }
        showSelectionPop(doc, index, sel.getRangeAt(0));
      };
      doc.addEventListener('pointerup', function () { setTimeout(check, 10); });
      doc.addEventListener('keyup', function (ev) { if (ev.shiftKey) check(); });
      var t = null;
      doc.addEventListener('selectionchange', function () { clearTimeout(t); t = setTimeout(check, 450); });
    }
    function onCreateOverlay(e) {
      var index = e.detail.index;
      live(data.annotations).forEach(function (a) {
        var res = null;
        try { res = view.resolveNavigation(a.cfi); } catch (x) { /* Stelle passt nicht mehr zum Buch */ }
        if (res && res.index === index) view.addAnnotation({ value: a.cfi, color: a.color });
      });
    }
    function onDrawAnnotation(e) {
      var d = e.detail;
      var color = d.annotation.color;
      if (color === 'underline') d.draw(Overlayer.underline, { color: hl('underline'), width: 2 });
      else d.draw(Overlayer.highlight, { color: hl(color) });
    }
    function onShowAnnotation(e) {
      lastAnnotationTap = Date.now();
      var a = findAnnotation(e.detail.value);
      if (!a) return;
      var contents = view.renderer.getContents().filter(function (c) { return c.index === e.detail.index; })[0];
      if (contents) showAnnotationPop(a, contents.doc, e.detail.range);
    }

    var Overlayer = null;
    var transform = function (ev) {
      var d = ev.detail;
      if (!/html|xml|svg/.test(d.type || '')) return;
      d.data = Promise.resolve(d.data).then(function (x) { return typeof x === 'string' ? cleanMarkup(x, d.type) : x; });
    };

    // Jeder Schritt landet mit Dauer oder Fehlergrund im Protokoll; die Fehlermeldung nennt den Schritt.
    var t0 = Date.now();
    var step = function (name, p) {
      var s0 = Date.now();
      var slow = setTimeout(function () { log(name + ': läuft seit 15 s …'); }, 15000);
      return Promise.resolve(p).then(function (v) { clearTimeout(slow); log(name + ': ok (' + (Date.now() - s0) + ' ms)'); return v; }, function (e) {
        clearTimeout(slow);
        var msg = name + ': ' + errText(e);
        log(msg.replace(': ', ': FEHLER '));
        throw new Error(msg);
      });
    };
    log('Buch öffnen: ' + id + ' „' + (item.Name || '') + '“');
    Promise.all([
      step('Lese-Modul laden', import(BASE + 'foliate/view.js')),
      step('Markierungs-Modul laden', import(BASE + 'foliate/overlayer.js')),
      step('Datei laden', fetchBook(id, item.Name)),
      step('Lesedaten laden', call('GET', 'Lesefin/Book/' + id + '/Data')).catch(function () { return null; }),
      statePromise || loadState()
    ]).then(function (r) {
      if (closed) return;
      Overlayer = r[1].Overlayer;
      bookFile = r[2];
      data = mergeData(data, r[3]);
      if (dirty) saveSoon();
      view = self.view = document.createElement('foliate-view');
      view.addEventListener('load', onLoad);
      view.addEventListener('relocate', onRelocate);
      view.addEventListener('create-overlay', onCreateOverlay);
      view.addEventListener('draw-annotation', onDrawAnnotation);
      view.addEventListener('show-annotation', onShowAnnotation);
      view.addEventListener('external-link', function (ev) {
        ev.preventDefault();
        var href = ev.detail.href_;
        if (/^https?:/i.test(href)) window.open(href, '_blank', 'noopener');
      });
      root.insertBefore(view, loading);
      return step('Buch erkennen', makeBook(r[2])).then(function (book) {
        log('Format: ' + (book.rendition && book.rendition.layout === 'pre-paginated' ? 'feste Seiten (PDF/Comic)' : 'umbrechend (EPUB)') + ', ' + book.sections.length + ' Abschnitte');
        if (book.transformTarget) book.transformTarget.addEventListener('data', transform);
        if (isPdfBook()) hardenPdfToc(book);
        return step('Buch anzeigen', view.open(book));
      });
    }).then(function () {
      if (closed || !view) return;
      self.applySettings();
      if (view.book.metadata && view.book.metadata.title && !item.Name) title.textContent = view.book.metadata.title;
      var last = data.progress && data.progress.cfi;
      return step('Leseposition setzen', view.init({ lastLocation: last || null })).catch(function () {
        log('Leseposition passt nicht zum Buch, Start am Anfang');
        return view.init({ lastLocation: null });
      });
    }).then(function () {
      if (closed || !view) return;
      self.ready = true;
      log('Buch bereit nach ' + (Date.now() - t0) + ' ms');
      loading.remove();
    }).catch(function (err) {
      if (closed) return;
      if (window.console) console.error('Lesefin', err);
      log('Öffnen abgebrochen: ' + errText(err));
      loading.textContent = '';
      loading.appendChild(el('div', null, 'Das Buch konnte nicht geöffnet werden.'));
      loading.appendChild(el('div', 'lf-err', logClean(errText(err))));
      loading.appendChild(on(btn('lf-btn lf-ghost', 'Protokoll anzeigen', null, 'log'), 'click', function () { showLog(root); }));
      loading.appendChild(on(btn('lf-btn', 'Zurück'), 'click', function () { self.leave(); }));
    });

    // Buchobjekt selbst erzeugen, damit der Inhalt vor dem Anzeigen gesaeubert werden kann
    function makeBook(file) {
      return import(BASE + 'foliate/view.js').then(function (m) { return m.makeBook(file); });
    }

    this.close = function () {
      if (closed) return;
      closed = true;
      flushOnExit();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushOnExit);
      try { if (view) view.close(); } catch (e) { /* schon geschlossen */ }
      root.remove();
      if (reader === self) { reader = null; api.reader = null; }
    };
    this.leave = function () {
      var libId = store('lastLib');
      self.close();
      if (api.fromLib === id) { api.fromLib = null; history.back(); }
      else location.hash = libId ? '#/books?topParentId=' + libId + '&collectionType=books' : '#/home';
    };
  }

  /* jellyfin-web laedt fuer seine emby-Elemente den alten Polyfill webcomponents.js 0.7. Der ersetzt document.createElement,
     und so erzeugte foliate-Elemente bleiben leere HTMLElemente ("view.open is not a function"). foliate-Elemente werden
     deshalb direkt ueber ihre Klasse erzeugt; alle anderen Elemente laufen unveraendert ueber die bisherige Funktion. */
  (function () {
    var orig = document.createElement;
    document.createElement = function (name) {
      if (typeof name === 'string' && name.lastIndexOf('foliate-', 0) === 0 && window.customElements) {
        var C = customElements.get(name);
        if (C) return new C();
      }
      return orig.apply(this, arguments);
    };
  })();

  /* ---------- Start ---------- */
  function start() {
    var tries = 0;
    var wait = function () {
      if (client() && uid()) { loadState(); route(); return; }
      if (++tries < 120) setTimeout(wait, 250);
    };
    wait();
    window.addEventListener('hashchange', route);
    document.addEventListener('viewshow', function () { if (!(reader || lib)) route(); });
    window.addEventListener('storage', function () { /* andere Tabs: Daten werden beim naechsten Oeffnen geladen */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
