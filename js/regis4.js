// Season 4 registration. Settings live in js/config.js:
//   window.REGISTRATION4_OPEN = true;      // false = "not open yet" notice instead of the form
//   window.SHEET_URL_S4 = "https://script.google.com/macros/s/.../exec";   // Season 4 Google Apps Script web app
(function () {
  const $ = id => document.getElementById(id);
  const yr = $('yr'); if (yr) yr.textContent = new Date().getFullYear();

  if (window.REGISTRATION4_OPEN !== true) { $('closed-box').hidden = false; return; }
  $('reg-wrap').hidden = false;

  const URL4 = window.SHEET_URL_S4 || '';
  const ADMIN = window.ADMIN_DISCORD || 'mikulynx';
  const form = $('reg4-form'), status = $('reg-status');
  const notice = $('blocker-notice'), adNotice = $('adblock-notice');
  const typeSel = $('contact_type'), contact = $('contact'), contactLabel = $('contact-label');

  // ---- GET helper (fetch first, JSONP fallback) ----
  function sheetGet(params) {
    const q = new URLSearchParams(params); q.set('_', Date.now());
    const url = URL4 + (URL4.includes('?') ? '&' : '?') + q;
    return fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(() => new Promise((resolve, reject) => {
        const cb = '__reg4_' + Date.now(), s = document.createElement('script');
        const t = setTimeout(() => { done(); reject(new Error('timeout')); }, 15000);
        function done() { clearTimeout(t); delete window[cb]; s.remove(); }
        window[cb] = d => { done(); resolve(d); };
        s.onerror = () => { done(); reject(new Error('load')); };
        s.src = url + '&callback=' + cb; document.head.appendChild(s);
      }));
  }

  // ---- input helpers ----
  const NOT_LETTER = /[^\p{L}\p{M}\s.'’-]/gu;           // country: letters only
  document.querySelectorAll('input[data-letters]').forEach(i => i.addEventListener('input', () => {
    const v = i.value.replace(NOT_LETTER, ''); if (v !== i.value) i.value = v;
  }));
  document.querySelectorAll('input[data-digits]').forEach(i => i.addEventListener('input', () => {
    const v = i.value.replace(/\D/g, ''); if (v !== i.value) i.value = v;   // merit: numbers only
  }));

  // ---- Discord / WhatsApp switch ----
  const CONTACT = {
    Discord:  { label: 'Discord username',        ph: 'Your Discord username, e.g. mikulynx', type: 'text', mode: 'text', ac: 'off' },
    WhatsApp: { label: 'WhatsApp phone number',   ph: 'Phone with country code, e.g. +62 812 3456 7890', type: 'tel', mode: 'tel', ac: 'tel' }
  };
  function syncContact(reset) {
    const c = CONTACT[typeSel.value];
    if (reset) contact.value = '';
    contact.classList.remove('bad');
    if (!c) {
      contactLabel.textContent = 'Contact'; contact.placeholder = 'Choose Discord or WhatsApp first';
      contact.disabled = true; return;
    }
    contactLabel.textContent = c.label; contact.placeholder = c.ph;
    contact.type = c.type; contact.inputMode = c.mode; contact.autocomplete = c.ac;
    contact.disabled = locked;
  }
  let locked = false;
  typeSel.addEventListener('change', () => { syncContact(true); if (!contact.disabled) contact.focus(); });
  function contactOk(type, v) {
    if (type === 'Discord') return /^[\p{L}\p{N}._#-]{2,40}$/u.test(v.replace(/^@/, ''));
    const digits = v.replace(/\D/g, '').length;
    return /^\+?[\d\s().-]{7,25}$/.test(v) && digits >= 7 && digits <= 15;
  }

  // ---- lock the form until the connection / ad-blocker check passes ----
  function setFormEnabled(on) {
    locked = !on;
    form.querySelectorAll('input, select, textarea, button').forEach(el => { el.disabled = !on; });
    form.classList.toggle('locked', !on);
    if (on) syncContact(false);
  }
  async function verifyConnection() {
    notice.hidden = true; adNotice.hidden = true;
    setFormEnabled(false);
    if (window.detectAdBlock && await window.detectAdBlock()) { adNotice.hidden = false; return; }
    if (!URL4) { setFormEnabled(true); return; }
    let ok = true;
    try { ok = !!(await sheetGet({ action: 'check', ign: '' })); } catch { ok = false; }
    if (ok) setFormEnabled(true); else notice.hidden = false;
  }
  $('blocker-recheck').addEventListener('click', verifyConnection);
  $('adblock-reload').addEventListener('click', () => location.reload());
  verifyConnection();

  // ---- submit ----
  const fail = msg => { status.textContent = msg; status.className = 'err'; };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    status.className = '';
    let ok = true;
    form.querySelectorAll('[required]').forEach(f => {
      const bad = !f.value.trim(); f.classList.toggle('bad', bad); if (bad) ok = false;
    });
    if (!ok) return fail('Please fill in all required fields.');

    const el = form.elements, type = el.contact_type.value;
    const country = el.country.value.trim();
    if (country.length < 2 || /[^\p{L}\p{M}\s.'’-]/u.test(country)) { el.country.classList.add('bad'); return fail('Please enter a valid country name (letters only).'); }
    const cv = el.contact.value.trim();
    if (!contactOk(type, cv)) {
      el.contact.classList.add('bad');
      return fail(type === 'Discord'
        ? 'Please enter a valid Discord username (2–40 characters, no spaces).'
        : 'Please enter a valid phone number with country code (7–15 digits, e.g. +62 812 3456 7890).');
    }
    for (const n of ['merit_ss1', 'merit_ss2', 'merit_ss3']) {
      if (!/^\d{1,12}$/.test(el[n].value.trim())) { el[n].classList.add('bad'); return fail('Merit must be a number (digits only).'); }
    }
    if (!URL4) return fail('Form not connected yet — set SHEET_URL_S4 in js/config.js.');

    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    status.textContent = 'Checking…';
    const ign = el.ign.value.trim();
    let dup = false;
    try { const d = await sheetGet({ action: 'check', ign }); dup = !!d && d.exists === true; } catch {}
    if (dup) { fail('This in-game name is already registered. If there is any mistake, please contact the administrator on Discord: ' + ADMIN + '.'); btn.disabled = false; return; }

    try {
      // Apps Script cannot be read after a POST from another site (no-cors), so "no error" is not proof.
      await fetch(URL4, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(new FormData(form)) });
    } catch {
      fail('Could not send. Please try again or contact the administrator on Discord: ' + ADMIN + '.'); btn.disabled = false; return;
    }
    // Proof of delivery: ask the sheet whether the name is there now (ad blockers can fake a successful send).
    status.textContent = 'Confirming…';
    let saved = null;
    try { const d = await sheetGet({ action: 'check', ign }); saved = (d && 'exists' in d) ? d.exists === true : null; } catch { saved = false; }
    if (saved === false) {
      fail('We could not confirm that your registration was saved. If you use an ad blocker or privacy extension, please turn it off for this site and try again, or contact the administrator on Discord: ' + ADMIN + '.');
      btn.disabled = false; return;
    }
    form.reset(); syncContact(true);
    status.textContent = 'Registration saved! An officer will check it, and you will appear on the roster once approved. If there is any mistake, contact the administrator on Discord: ' + ADMIN + '.';
    status.className = 'ok'; btn.disabled = false;
  });
})();
