// Season 4 roster. Reads the Season 4 Google Sheet (window.SHEET_URL_S4). The script only returns rows marked Check = OK,
// and only the in-game name + server (never contact / player ID / merit).
(function () {
  const SERVERS = ['SS3-001', 'SS3-002', 'SS3-003', 'SS3-004', 'SS3-005'];
  const SHOW_NAMES = window.ROSTER_SHOW_NAMES !== false;
  const $ = id => document.getElementById(id);
  const yr = $('yr'); if (yr) yr.textContent = new Date().getFullYear();
  const state = { members: [], server: 'all', q: '', updated: null, loaded: false };
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const normServer = v => { v = String(v || '').trim().toUpperCase(); const m = v.match(/^(?:SS3[-\s]?)?(\d{1,3})$/); return m ? 'SS3-' + m[1].padStart(3, '0') : v; };

  const withParam = (url, k, v) => url + (url.includes('?') ? '&' : '?') + k + '=' + encodeURIComponent(v);
  function jsonp(url) {
    return new Promise((resolve, reject) => {
      const cb = '__roster4_' + Date.now(), s = document.createElement('script');
      const t = setTimeout(() => { done(); reject(new Error('timeout')); }, 15000);
      function done() { clearTimeout(t); delete window[cb]; s.remove(); }
      window[cb] = d => { done(); resolve(d); };
      s.onerror = () => { done(); reject(new Error('load')); };
      s.src = withParam(url, 'callback', cb); document.head.appendChild(s);
    });
  }
  const load = url => { const u = withParam(url, '_', Date.now()); return fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(() => jsonp(u)); };

  function setStatus(msg, err) {
    const s = $('r-status'); s.textContent = msg; s.className = 'r-status' + (err ? ' err' : '');
    if (err && !state.loaded) $('r-updated').textContent = 'not available';
  }
  function refresh() {
    const url = window.SHEET_URL_S4;
    if (!url) { setStatus('Roster not connected yet — set SHEET_URL_S4 in js/config.js.', true); return Promise.resolve(); }
    return load(url).then(data => {
      if (!data || !Array.isArray(data.members)) throw new Error('bad data');
      state.members = data.members.map(m => ({ ign: String(m.ign || '').trim().slice(0, 40), server: normServer(m.server) })).filter(m => m.ign);
      state.updated = data.updated ? new Date(data.updated) : new Date();
      state.loaded = true; setStatus('', false); render();
    }).catch(() => {
      if (!state.loaded) setStatus('Could not load the roster. If you use an ad blocker or privacy extension, turn it off for this site and reload; otherwise try again later.', true);
    });
  }

  function render() {
    const all = state.members, total = all.length, by = {};
    all.forEach(m => { by[m.server] = (by[m.server] || 0) + 1; });
    $('r-updated').textContent = 'updated ' + (isNaN(state.updated) ? '–' : fmt.format(state.updated));
    $('r-total-n').textContent = total;

    const cards = $('r-cards'); cards.replaceChildren();
    const keys = SERVERS.concat(Object.keys(by).filter(s => !SERVERS.includes(s)).sort());
    keys.slice().sort((a, b) => (by[b] || 0) - (by[a] || 0)).forEach((s, i) => {
      const n = by[s] || 0, pct = total ? Math.round(n * 100 / total) : 0;
      const c = el('button', 'r-card r-none' + (state.server === s ? ' on' : '')); c.type = 'button';
      c.setAttribute('aria-pressed', String(state.server === s));
      c.addEventListener('click', () => { state.server = state.server === s ? 'all' : s; render(); });
      const top = el('div', 'r-card-top'); top.append(el('span', 'r-rank', String(i + 1)), el('span', 'r-card-name', s || 'Other'));
      const bar = el('div', 'r-bar'), fill = el('span'); fill.style.width = pct + '%'; bar.appendChild(fill);
      c.append(top, el('div', 'r-card-n', String(n)), bar, el('div', 'r-card-sub', pct + '% of roster'));
      cards.appendChild(c);
    });

    const f = $('r-filter'); f.replaceChildren();
    if (state.server !== 'all') {
      const b = el('button', 'r-tab on', state.server + ' · ' + (by[state.server] || 0) + '  ✕'); b.type = 'button';
      b.addEventListener('click', () => { state.server = 'all'; render(); }); f.appendChild(b);
    } else f.appendChild(el('span', 'r-card-sub', 'Click a server to filter'));
    renderList();
  }
  function renderList() {
    const list = $('r-list'); list.replaceChildren();
    if (!SHOW_NAMES) { list.appendChild(el('p', 'r-empty', 'Member names are hidden. Totals are shown above.')); return; }
    const q = state.q.toLowerCase();
    const rows = state.members.filter(m => (state.server === 'all' || m.server === state.server) && (!q || m.ign.toLowerCase().includes(q)))
      .sort((a, b) => a.ign.localeCompare(b.ign));
    if (!rows.length) { list.appendChild(el('p', 'r-empty', state.loaded ? 'No members match.' : '')); return; }
    rows.forEach(m => {
      const row = el('div', 'r-member r-none');
      row.append(el('span', 'r-dot'), el('span', 'r-name', m.ign), el('span', 'r-srv', m.server || '—'));
      list.appendChild(row);
    });
  }
  $('r-search').addEventListener('input', e => { state.q = e.target.value.trim(); renderList(); });
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
})();
