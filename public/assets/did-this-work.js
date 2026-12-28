// "Did this work for you?" on a tool page (lib/feedback.js draws the card, hidden until this script runs). One tap sends the answer
// to /api/feedback; the note form then opens. The answer is remembered in this browser (localStorage), only to show it again.
// Everything from the server is put on the page with textContent, never as HTML.

(() => {
  const card = document.querySelector('[data-feedback]');
  if (!card || !window.fetch) return;
  const slug = card.dataset.feedback;
  const MIN_SHOWN = 3;
  const countEl = card.querySelector('[data-feedback-count]');
  const msg = card.querySelector('[data-feedback-msg]');
  const noteForm = card.querySelector('[data-feedback-note]');
  const notesEl = card.querySelector('[data-feedback-notes]');
  const buttons = [...card.querySelectorAll('[data-outcome]')];
  const store = `oo-didwork-${slug}`;
  let busy = false;

  const remembered = () => { try { return localStorage.getItem(store); } catch { return null; } };
  const remember = v => { try { localStorage.setItem(store, v); } catch { /* storage blocked */ } };
  const mark = outcome => buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.outcome === outcome)));

  function showCount(worked) {
    if (worked >= MIN_SHOWN) {
      countEl.textContent = `${new Intl.NumberFormat('en-US').format(worked)} people got it working.`;
      countEl.hidden = false;
    }
  }

  async function send(body) {
    const res = await fetch('/api/feedback', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ slug, ...body }),
    });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || 'That did not go through. Please try again.');
    return data;
  }

  buttons.forEach(b => b.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const outcome = b.dataset.outcome;
    mark(outcome);
    msg.textContent = 'Sending…';
    try {
      const data = await send({ outcome });
      remember(outcome);
      if (typeof data.worked === 'number') showCount(data.worked);
      msg.textContent = outcome === 'worked' ? 'Thanks! Glad it worked.' : 'Thanks for telling us. The “Stuck?” card on this page gets you a real reply.';
      noteForm.hidden = false;
    } catch (err) {
      mark(remembered());
      msg.textContent = err.message;
    } finally {
      busy = false;
    }
  }));

  noteForm.addEventListener('submit', async e => {
    e.preventDefault();
    const outcome = remembered();
    const note = noteForm.elements.note.value.trim();
    if (!outcome || !note || busy) return;
    busy = true;
    msg.textContent = 'Sending…';
    try {
      await send({ outcome, note, company: noteForm.elements.company.value });
      noteForm.hidden = true;
      msg.textContent = 'Thanks! We read every note before it appears here.';
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      busy = false;
    }
  });

  card.hidden = false;
  mark(remembered());

  // The counts and notes are fetched only when the card is about to come into view: most visitors never scroll this far, and every
  // fetch is a Functions request on the free plan's daily limit.
  const load = () => fetch(`/api/feedback?slug=${encodeURIComponent(slug)}`, { headers: { accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (!data || !data.ok) return;
      showCount(data.worked);
      const notes = Array.isArray(data.notes) ? data.notes : [];
      notes.forEach(n => {
        const li = document.createElement('li');
        const tag = document.createElement('b');
        tag.textContent = n.outcome === 'worked' ? 'Got it working' : 'Got stuck';
        const text = document.createElement('span');
        text.textContent = String(n.note || '');
        const date = document.createElement('time');
        date.textContent = String(n.date || '');
        if (n.date) date.dateTime = String(n.date);
        li.append(tag, ' ', text, ' ', date);
        notesEl.append(li);
      });
      notesEl.hidden = notes.length === 0;
    })
    .catch(() => { /* the buttons still work without the counts */ });

  if (!('IntersectionObserver' in window)) { load(); return; }
  const seen = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    seen.disconnect();
    load();
  }, { rootMargin: '600px 0px' });
  seen.observe(card);
})();
