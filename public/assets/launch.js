/* OpenOrbia launch pages: countdowns, upvotes, and the homepage "This week's launches" section. No cookies, no storage. */
(() => {
  'use strict';
  const pad = n => String(n).padStart(2, '0');

  // ---- copy buttons: <button data-copy="text" data-copied="Copied"> ----
  // One visually hidden status line, shared by every copy button on the page, tells screen readers what happened: a changed button
  // label is not reliably read out. It exists before any click, so the first message is announced too.
  let copyStatus = null;
  if (document.querySelector('[data-copy]')) {
    copyStatus = document.createElement('p');
    copyStatus.id = 'copy-status';
    copyStatus.setAttribute('role', 'status');
    Object.assign(copyStatus.style, { position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: '0', border: '0', overflow: 'hidden', clip: 'rect(0 0 0 0)', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    document.body.append(copyStatus);
  }
  const announce = text => {
    if (!copyStatus) return;
    copyStatus.textContent = '';
    setTimeout(() => { copyStatus.textContent = text; }, 50); // emptied first, so the same message twice is read twice
  };
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    const was = b.dataset.label || (b.dataset.label = b.textContent);
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = b.dataset.copied || 'Copied'; announce('Copied to clipboard'); }
    catch { const code = b.parentElement.querySelector('code'); if (code) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } b.textContent = 'Selected'; announce('Selected'); }
    clearTimeout(b._reset);
    b._reset = setTimeout(() => { b.textContent = was; }, 2000);
  });

  // ---- countdowns: [data-countdown="<ISO time>"] with <b data-unit="d|h|m|s"> inside; data-now is the server's clock ----
  const timers = new WeakMap();
  function startCountdown(el) {
    clearInterval(timers.get(el)); // restarting (new target time) replaces the old timer
    const target = Date.parse(el.dataset.countdown);
    if (Number.isNaN(target)) return;
    const serverNow = Number(el.dataset.now);
    const offset = Number.isFinite(serverNow) ? serverNow - Date.now() : 0; // follow the server's clock, not the visitor's
    const unit = u => el.querySelector(`[data-unit="${u}"]`);
    const timer = setInterval(tick, 1000);
    timers.set(el, timer);
    function tick() {
      const left = target - (Date.now() + offset);
      if (left <= 0) {
        clearInterval(timer);
        // The launch is open: the server-rendered pages reload to show the leaderboard; the homepage refreshes its own section
        if (el.dataset.onZero === 'reload') setTimeout(() => location.reload(), 1500);
        else document.dispatchEvent(new Event('launch:opened'));
        return;
      }
      const s = Math.floor(left / 1000);
      const set = (u, v) => { const n = unit(u); if (n) n.textContent = v; };
      set('d', String(Math.floor(s / 86400)));
      set('h', pad(Math.floor((s % 86400) / 3600)));
      set('m', pad(Math.floor((s % 3600) / 60)));
      set('s', pad(s % 60));
    }
    tick();
  }
  document.querySelectorAll('[data-countdown]').forEach(startCountdown);

  // ---- upvotes ----
  const say = msg => { const status = document.getElementById('vote-status'); if (status) status.textContent = msg; };

  function markVoted(slug, count) {
    document.querySelectorAll('button.vote').forEach(b => {
      if (b.dataset.slug !== slug) return;
      b.dataset.state = 'voted';
      b.disabled = false;
      b.setAttribute('aria-pressed', 'true');
      const n = b.querySelector('[data-count]');
      if (n && Number.isFinite(count)) n.textContent = new Intl.NumberFormat('en-US').format(count);
      const sr = b.querySelector('[data-sr]');
      if (sr) sr.textContent = `You have upvoted. ${count} upvotes`;
    });
  }

  // ---- the leaderboard after an upvote: rows move to their new place (sliding there unless reduced motion is on), ranks and
  // medal colors follow the server's rules (lib/results.js rankInfo: equal upvotes share a rank, shown "=2"; medal colours and the
  // podium only for a tie group that fits inside places 1 to 3), and the podium is rebuilt ----
  const board = document.querySelector('ol.lboard');
  const rowVotes = r => { const n = r.querySelector('[data-count]'); return n ? Number(n.textContent.replace(/\D/g, '')) || 0 : 0; };
  const rankText = ({ rank, tied }) => `${rank}${tied ? ' (tie)' : ''}`;   // the same as lib/results.js
  function rebuildPodium(rows, info) {
    const list = document.querySelector('.podium-steps');
    if (!list) return;
    const top = rows.map((r, i) => ({ r, ...info[i], v: rowVotes(r) })).filter(t => t.v > 0 && t.podium).slice(0, 3);
    const head = document.getElementById('podium-h');
    if (head) head.textContent = top.length === 1 ? 'In the lead' : top.length === 2 ? 'Top two so far' : 'Top three so far';
    if (list.parentElement) list.parentElement.hidden = !top.length;
    list.replaceChildren(...top.map(({ r, rank, tied, v }, i) => {
      const li = document.createElement('li');
      li.className = `pstep place-${i + 1} p-${rank}`;
      const link = r.querySelector('.lrow-main'), who = document.createElement('a');
      who.className = 'pwho'; who.href = link.getAttribute('href');
      const mark = r.querySelector('.logo').cloneNode(true);
      mark.style.setProperty('--s', '64px'); if (mark.tagName === 'IMG') { mark.width = 64; mark.height = 64; }
      const name = document.createElement('b'); name.textContent = r.querySelector('.lrow-text b').textContent;
      const count = document.createElement('span'); count.className = 'pvotes'; count.textContent = `${new Intl.NumberFormat('en-US').format(v)} upvote${v === 1 ? '' : 's'}`;
      who.append(mark, name, count);
      const block = document.createElement('span'); block.className = 'pblock'; block.setAttribute('aria-hidden', 'true');
      const num = document.createElement('span'); num.className = 'pnum'; num.textContent = rankText({ rank, tied });
      block.append(num); li.append(who, block);
      return li;
    }));
  }
  function reorderBoard() {
    if (!board) return;
    const rows = [...board.children].filter(r => r.classList.contains('lrow') && r.querySelector('.rank'));
    if (rows.length < 2) return rebuildPodium(rows, rows.map(() => ({ rank: 1, tied: false, podium: true })));
    const before = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
    // most upvotes first; equal upvotes by name, case-insensitive, as the server orders them (ORDER BY votes DESC, name COLLATE NOCASE)
    const rowName = r => r.querySelector('.lrow-text b').textContent.toLowerCase();
    const sorted = [...rows].sort((a, b) => rowVotes(b) - rowVotes(a) || (rowName(a) < rowName(b) ? -1 : rowName(a) > rowName(b) ? 1 : 0));
    board.append(...sorted);
    let rank = 0, prev = null;
    const ranks = sorted.map((r, i) => { const v = rowVotes(r); if (v !== prev) { rank = i + 1; prev = v; } return rank; });
    const size = new Map();
    for (const k of ranks) size.set(k, (size.get(k) || 0) + 1);
    const info = ranks.map(k => ({ rank: k, tied: size.get(k) > 1, podium: k + size.get(k) - 1 <= 3 }));
    sorted.forEach((r, i) => {
      const { rank: k, tied, podium } = info[i];
      const n = r.querySelector('.rank'); n.textContent = rankText(info[i]); n.setAttribute('aria-label', `${tied ? 'Tied for rank' : 'Rank'} ${k}`);
      r.classList.remove('top', 'top-1', 'top-2', 'top-3');
      if (rowVotes(r) > 0 && podium) r.classList.add('top', `top-${k}`);
    });
    rebuildPodium(sorted, info);
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return;
    for (const r of sorted) {
      const dy = before.get(r) - r.getBoundingClientRect().top;
      if (dy && r.animate) r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }

  // ---- live vote pulse on /launches/ while voting is open (lib/pulse.js) ----
  const PULSE_EVERY_MS = 60000, PULSE_MAX_CHECKS = 20;
  // About once a minute while the tab is visible, for at most 20 minutes a page view (each check is a server request, and the
  // free plan has a daily limit; reloading starts it again): new upvotes light a trail across their row and float a "+N" off the button, the
  // board re-sorts, and up to 3 launches with the most upvotes in the last hour wear "Trending". Counts only ever go up here, so an
  // upvote just made on this page is never taken back by a slightly older cached answer.
  if (board && typeof board.querySelectorAll === 'function' && typeof fetch === 'function' && [...board.querySelectorAll('button.vote')].some(b => b.dataset.state === 'ready' || b.dataset.state === 'voted')) {
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fmtN = n => new Intl.NumberFormat('en-US').format(n);
    const rowOf = slug => [...board.querySelectorAll('.lrow')].find(r => { const b = r.querySelector('button.vote'); return b && b.dataset.slug === slug; });
    let timer = 0, last = 0, left = PULSE_MAX_CHECKS;
    const pulseStart = Date.now();
    const tick = async () => {
      if (document.hidden || Date.now() - last < 30000) return;
      // a screen left open for hours (the control room on a TV) stops asking after 4 hours, to stay inside the free plan
      if (Date.now() - pulseStart > 4 * 3600e3) { clearInterval(timer); return; }
      // an ordinary page view stops after PULSE_MAX_CHECKS; the control room (html.cr, below) keeps going until the 4-hour stop
      if (!document.documentElement.classList.contains('cr') && left-- <= 0) { clearInterval(timer); return; }
      last = Date.now();
      let d;
      try { d = await (await fetch('/api/pulse', { headers: { accept: 'application/json' } })).json(); } catch { return; }
      if (!d || !d.ok) return;
      if (!d.live) { clearInterval(timer); return; }
      let moved = false;
      for (const [slug, n] of Object.entries(d.counts || {})) {
        const row = rowOf(slug);
        if (!row || !Number.isFinite(n)) continue;
        const gain = n - rowVotes(row);
        if (gain <= 0) continue;
        moved = true;
        document.querySelectorAll('button.vote').forEach(b => {
          if (b.dataset.slug !== slug) return;
          const c = b.querySelector('[data-count]');
          if (c) c.textContent = fmtN(n);
          if (still) return;
          const plus = document.createElement('span');
          plus.className = 'pulse-plus'; plus.setAttribute('aria-hidden', 'true'); plus.textContent = `+${fmtN(gain)}`;
          b.append(plus); setTimeout(() => plus.remove(), 1700);
        });
        if (!still) { row.classList.remove('pulse'); void row.offsetWidth; row.classList.add('pulse'); }
      }
      const hot = new Set(Array.isArray(d.trending) ? d.trending : []);
      board.querySelectorAll('.lrow').forEach(r => {
        const b = r.querySelector('button.vote'), on = !!b && hot.has(b.dataset.slug);
        r.classList.toggle('trending', on);
        let tag = r.querySelector('.trend-tag');
        if (on && !tag) {
          tag = document.createElement('span'); tag.className = 'trend-tag'; tag.textContent = 'Trending';
          const text = r.querySelector('.lrow-text b'); if (text) text.after(tag);
        } else if (!on && tag) tag.remove();
      });
      if (moved) reorderBoard();
    };
    timer = setInterval(tick, PULSE_EVERY_MS);
    setTimeout(tick, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  }

  // A short star burst from the button the moment an upvote is given (public/assets/launch.css "Liftoff"; hidden with motion turned down).
  // Decoration only, so any failure is ignored and the upvote goes on.
  const burst = btn => { try {
    const fx = document.createElement('span');
    fx.className = 'vote-burst'; fx.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('i');
      s.style.setProperty('--a', `${i * 36 + Math.round(Math.random() * 14)}deg`);
      s.style.setProperty('--d', `${38 + Math.round(Math.random() * 22)}px`);
      fx.appendChild(s);
    }
    btn.appendChild(fx);
    setTimeout(() => fx.remove(), 1200);
  } catch { /* decoration only: never in the way of the upvote */ } };

  document.addEventListener('click', async e => {
    const btn = e.target.closest && e.target.closest('button.vote');
    if (!btn || btn.disabled || btn.dataset.state !== 'ready') return;
    btn.disabled = true; // one request at a time
    // Show the upvote at once (a slow phone connection otherwise leaves the button dead for seconds), then correct it from the
    // server's answer, or put it back if the request fails.
    const slug = btn.dataset.slug;
    const countEl = btn.querySelector('[data-count]');
    const before = countEl ? Number(countEl.textContent.replace(/\D/g, '')) : NaN;
    const srBefore = (btn.querySelector('[data-sr]') || {}).textContent;
    markVoted(slug, Number.isFinite(before) ? before + 1 : NaN);
    burst(btn);
    say('Counting your upvote…');
    const undo = msg => {
      document.querySelectorAll('button.vote').forEach(b => {
        if (b.dataset.slug !== slug) return;
        b.dataset.state = 'ready'; b.disabled = false; b.setAttribute('aria-pressed', 'false');
        const n = b.querySelector('[data-count]');
        if (n && Number.isFinite(before)) n.textContent = new Intl.NumberFormat('en-US').format(before);
        const sr = b.querySelector('[data-sr]');
        if (sr && srBefore) sr.textContent = srBefore;
      });
      say(msg);
    };
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        markVoted(slug, data.count);
        if (!data.already) reorderBoard();
        say(data.already ? 'You had already upvoted this launch.' : 'Thanks, your upvote is counted.');
      } else {
        undo(data.error || 'Could not record your upvote. Please try again.');
      }
    } catch {
      undo('Could not reach the server. Check your connection and try again.');
    }
  });

  // ---- homepage: #week-live shows the countdown before launch day and the top launches after ----
  const root = document.getElementById('week-live');
  if (root) {
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

    // "Next week's launches" (#nextwk): the next week's opening day, and its lineup once the server names one (the Wednesday before)
    const nextBox = document.getElementById('nextwk');
    const showUpcoming = up => {
      if (!nextBox || !up || typeof up !== 'object') return;
      const when = nextBox.querySelector('[data-nextwk-when]'), list = nextBox.querySelector('[data-nextwk-list]');
      if (when && up.label) when.textContent = up.announced ? `Opens ${up.label}${up.opens_text ? `, ${up.opens_text}` : ''}.` : `Opens ${up.label}${up.opens_text ? `, ${up.opens_text}` : ''}. The lineup is announced ${up.lineup_label || 'the Wednesday before'}.`;
      if (list && up.announced && Array.isArray(up.launches) && up.launches.length) {
        const rows = up.launches.map(l => { const { mark, link } = launchBits(l); const li = el('li'); const row = el('div', 'mini-row'); row.append(mark, link); li.append(row); return li; });
        list.replaceChildren(...rows);
        list.hidden = false;
      }
    };

    // The heading reads "Launch Week 1 is coming" until the week opens, then "This week's launches"
    const heading = document.getElementById('week-h');
    const setHeading = text => { if (heading) heading.textContent = text; };

    // One launch for the homepage lists: its logo (an address the server checked) or first letter, and a link with the name,
    // tagline, category chip and "Runs free · <setup>" / "Needs paid service" when its facts have been checked
    const launchBits = l => {
      const link = el('a', 'mini-text');
      link.href = `/launch/${encodeURIComponent(l.slug)}/`;
      link.append(el('b', '', l.name), el('span', '', l.tagline));
      const parts = [];
      if (l.category_name) parts.push(el('span', 'mini-cat', l.category_name));
      if (l.signal) parts.push(el('span', `mini-signal${l.signal === 'Needs paid service' ? ' paid' : ''}`, l.signal));
      if (parts.length) { const meta = el('span', 'mini-meta'); meta.append(...parts); link.append(meta); }
      let mark;
      if (l.logo_url) { mark = el('img', 'mini-logo'); mark.src = l.logo_url; mark.alt = ''; mark.width = 40; mark.height = 40; mark.decoding = 'async'; }
      else { mark = el('span', 'mini-logo mini-initial', (l.name || '?').trim().charAt(0).toUpperCase()); mark.setAttribute('aria-hidden', 'true'); }
      return { mark, link };
    };

    // The hero planet's moons (#o3, in public/index.html) carry the logos of this week's top launches, in leaderboard order. A
    // logo shows only once it has loaded; without one (or without JavaScript) a moon keeps its plain color.
    const orbitLogos = launches => {
      const moons = document.querySelectorAll('#o3 .o3-moon');
      launches.filter(l => l.logo_url).slice(0, moons.length).forEach((l, i) => {
        const img = el('img'); img.src = l.logo_url; img.alt = ''; img.width = 40; img.height = 40; img.decoding = 'async';
        img.addEventListener('load', () => moons[i].classList.add('has-logo'), { once: true });
        moons[i].replaceChildren(img);
      });
    };

    // How many launches the homepage shows as cards (the API is asked for this many)
    const WEEK_CARDS = 6;

    // A countdown like the server-rendered one (lib/pages.js countdown()): <div data-countdown> with days, hours, min and sec
    const countdownEl = (at, now, label) => {
      const box = el('div', 'countdown');
      box.dataset.countdown = at;
      if (Number.isFinite(now)) box.dataset.now = String(now);
      box.setAttribute('role', 'timer');
      box.setAttribute('aria-label', label);
      for (const [u, text, start] of [['d', 'days', '0'], ['h', 'hours', '00'], ['m', 'min', '00'], ['s', 'sec', '00']]) {
        const cell = el('div');
        const b = el('b', '', start);
        b.dataset.unit = u;
        cell.append(b, el('span', '', text));
        box.append(cell);
      }
      return box;
    };

    // The two week badges (hero and signup box) and the line under the signup badge: the static HTML says something that is always
    // true, and this puts in where the current launch week really is, so "is live" never outlasts the week.
    // -> { hero, join, link: [href, text], tail } or null (keep the static text)
    const weekState = data => {
      if (!data || !data.ok || !Number.isInteger(data.week)) return null;
      const n = data.week;
      if (data.closed) return { hero: `Launch Week ${n} · results`, join: `Launch Week ${n} results`, link: [`/launches/week-${n}/results/`, `See the Launch Week ${n} results`], tail: '.' };
      if (data.open) return { hero: `Launch Week ${n} · live now`, join: `Launch Week ${n} is live`, link: ['/launches/', "Vote for this week's free AI tools"], tail: ' now.' };
      const when = data.label ? String(data.label).replace(/, \d{4}$/, '').replace(/^[A-Za-z]+, /, '') : '';   // "Nov 30" (short: both badges stay one line at 320px)
      if (!when) return null;
      return { hero: `Launch Week ${n} · ${when}`, join: `Launch Week ${n} · ${when}`, link: data.total > 0 ? ['/launches/', `See the Launch Week ${n} lineup`] : null, tail: '.' };
    };
    const showWeekState = data => {
      const s = weekState(data);
      if (!s) return;
      const set = (sel, text) => { const n = document.querySelector(sel); if (n) n.textContent = text; };
      set('#hero-week [data-week-text]', s.hero);
      set('#join-week [data-week-text]', s.join);
      const line = document.getElementById('join-week-line');
      if (line && s.link) {
        const a = el('a', '', s.link[1]);
        a.href = s.link[0];
        line.replaceChildren(a, document.createTextNode(s.tail));
      }
    };

    const show = data => {
      if (!data || !data.ok) return;
      showWeekState(data);
      showUpcoming(data.upcoming);
      if (!data.week) {
        // Nothing scheduled yet: keep the static "Coming Monday, Nov 23, 2026" and countdown, unless that time has already passed
        const cd = root.querySelector('[data-countdown]');
        if (cd && Number.isFinite(data.now) && data.now >= Date.parse(cd.dataset.countdown)) {
          setHeading("This week's launches");
          const intro = root.querySelector('[data-week-intro]');
          if (intro) intro.textContent = 'Launch Week 1 is open. The first launches are being added, so check back soon.';
          const coming = root.querySelector('[data-week-coming]');
          if (coming) coming.remove();
          cd.remove();
        }
        return;
      }
      if (Array.isArray(data.launches)) orbitLogos(data.launches);
      const head = document.getElementById('week-badge');
      if (head) head.lastChild.textContent = `Launch Week ${data.week}`;
      if (!data.open) {
        setHeading(`Launch Week ${data.week} is coming`);
        const coming = root.querySelector('[data-week-coming]');
        if (coming && data.label) coming.textContent = `Coming ${data.label}`;
        const intro = root.querySelector('[data-week-intro]');
        if (intro && data.total > 0) intro.textContent = `${data.total} free AI tool${data.total === 1 ? ' launches' : 's launch'} on ${data.label}.${data.opens_text ? ` Voting opens at ${data.opens_text}.` : ''}`;
        const cd = root.querySelector('[data-countdown]');
        if (cd && data.opens_at) { cd.dataset.countdown = data.opens_at; cd.dataset.now = String(data.now); startCountdown(cd); }
        // the lineup is announced (the server sends launches only from the Wednesday before launch day): list next Monday's
        // launches, up to 6, instead of offering the lineup by email
        if (data.total > 0) {
          const shown = data.launches.slice(0, 6);
          const lineup = el('ol', 'mini mini-lineup');
          lineup.setAttribute('aria-label', `Launching ${data.label || 'next Monday'}`);
          for (const l of shown) {
            const { mark, link } = launchBits(l);
            const li = el('li');
            const row = el('div', 'mini-row');
            row.append(mark, link);
            li.append(row);
            lineup.append(li);
          }
          const cta = root.querySelector('[data-lineup-cta]');
          if (cta) {
            cta.href = '/launches/';
            cta.textContent = data.total > shown.length ? `See all ${data.total} launches →` : 'See the lineup →';
            if (cta.parentElement && cta.parentElement.before) cta.parentElement.before(lineup);
          }
          const when = root.querySelector('[data-lineup-date]');
          if (when) when.remove();
        }
        return;
      }
      const ended = !!data.closed;
      // only real launches, never padded: with none yet, the static "next lineup" text stays as it is
      const items = Array.isArray(data.launches) ? data.launches.slice(0, WEEK_CARDS) : [];
      if (!items.length) return;
      setHeading(ended ? `Launch Week ${data.week} results` : "This week's launches");
      const voted = new Set(Array.isArray(data.voted) ? data.voted : []);
      const num = n => new Intl.NumberFormat('en-US').format(n || 0);
      const list = el('ol', 'mini');
      items.forEach((l, i) => {   // up to WEEK_CARDS, in leaderboard order
        const li = el('li');
        const row = el('div', 'mini-row');
        const { mark, link } = launchBits(l);
        const state = ended ? 'ended' : voted.has(l.slug) ? 'voted' : 'ready';
        const btn = el('button', 'vote');
        btn.type = 'button';
        btn.dataset.slug = l.slug;
        btn.dataset.state = state;
        btn.setAttribute('aria-pressed', state === 'voted' ? 'true' : 'false');
        btn.disabled = ended;
        const sr = el('span', 'sr', ended ? `Voting for ${l.name} is closed. Final result: ${num(l.votes)} upvotes` : `Upvote ${l.name}. ${num(l.votes)} upvotes${state === 'voted' ? ', you have upvoted' : ''}`);
        sr.dataset.sr = '';
        const n = el('span', 'n', num(l.votes));
        n.dataset.count = '';
        btn.append(el('span', 'arrow', '▲'), n, sr);
        // ties share a rank (1, 1, 3), worked out by the server over the whole week
        const rank = Number.isInteger(l.rank) ? l.rank : i + 1;
        // "=2" when another launch shares the rank (the server says so over the whole week)
        const rankEl = el('span', 'mini-rank', `${l.tied ? '=' : ''}${rank}`);
        rankEl.setAttribute('aria-label', `${l.tied ? 'Tied for rank' : 'Rank'} ${rank}`);
        row.append(rankEl, mark, link, btn);
        li.append(row);
        list.append(li);
      });
      const note = el('p', 'week-note', ended ? 'Voting closed. Final results.' : (data.closes_text ? `Voting closes ${data.closes_text}` : ''));
      const more = el('a', 'btn ghost', ended ? 'See the final results →' : `See all ${data.total} launch${data.total === 1 ? '' : 'es'} →`);
      more.href = ended ? `/launches/week-${data.week}/results/` : '/launches/';
      const status = el('p', 'vote-note', '');
      status.id = 'vote-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const how = el('p', 'vote-note vote-how');
      const howLink = el('a', '', 'How voting works');
      howLink.href = '/how-voting-works/';
      how.append(howLink);
      // while voting runs: "Voting closes in" as a countdown to the closing instant (lib/voting-window.js, through the API). At zero
      // it fires launch:opened, which reloads this section, and the API then says the week is closed.
      const clock = !ended && data.closes_at ? countdownEl(data.closes_at, data.now, 'Time until voting closes') : null;
      root.replaceChildren(note, ...(clock ? [clock] : []), list, status, how, more);
      if (clock) startCountdown(clock);
    };

    const load = () => fetch(`/api/launches?limit=${WEEK_CARDS}`, { headers: { accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : null)).then(show).catch(() => {});
    load();
    document.addEventListener('launch:opened', load);
  }
})();

// The control room (/launches/ while voting is open): the countdown, the orbit, the podium and the live board, full screen and large,
// for a maker to put on a big screen or share live. It is the same page with html.cr on: no extra requests, and the live pulse above
// keeps its pace (every 30 seconds, stopping after 4 hours).
{
  const btn = typeof document !== 'undefined' && document.getElementById && document.getElementById('cr-btn');
  if (btn) {
    btn.hidden = false;
    const root = document.documentElement;
    const exit = document.createElement('button');
    exit.type = 'button'; exit.className = 'btn ghost cr-exit'; exit.textContent = 'Exit the control room'; exit.hidden = true;
    document.body.append(exit);
    const set = on => {
      root.classList.toggle('cr', on); exit.hidden = !on;
      if (on && root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      if (on) window.scrollTo(0, 0); else btn.focus();
    };
    btn.addEventListener('click', () => set(true));
    exit.addEventListener('click', () => set(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('cr')) set(false); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('cr')) set(false); });
  }
}
