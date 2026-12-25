/* /map/ (lib/orbit-map.js): zoom and pan on the orbit map (wheel, drag, pinch, the +/− buttons), a name card for the star under the
   pointer or keyboard focus, "find a tool" (matching stars glow, the rest dim; Enter flies to the first match), and a tap on a
   planet's name flies to that system. Without this script the map is still a plain SVG of links. No network calls. */
(() => {
  const svg = document.getElementById('om-svg'), world = document.getElementById('om-world');
  const view = document.getElementById('om-view'), card = document.getElementById('om-card');
  if (!svg || !world || !view) return;
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VB = svg.viewBox.baseVal, W = VB.width, H = VB.height;
  let s = 1, tx = 0, ty = 0, anim = 0;
  const MIN = 1, MAX = 8;

  const clamp = () => {
    s = Math.min(MAX, Math.max(MIN, s));
    tx = Math.min(0, Math.max(W - W * s, tx));
    ty = Math.min(0, Math.max(H - H * s, ty));
  };
  const apply = () => { clamp(); world.setAttribute('transform', `translate(${tx} ${ty}) scale(${s})`); svg.classList.toggle('zoomed', s > 1.6); };
  // a point on screen -> the same point in viewBox units
  const toVB = (cx, cy) => { const p = svg.createSVGPoint(); p.x = cx; p.y = cy; const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 }; };
  const zoomAt = (vx, vy, k) => { const ns = Math.min(MAX, Math.max(MIN, s * k)); tx = vx - (vx - tx) * (ns / s); ty = vy - (vy - ty) * (ns / s); s = ns; apply(); };
  const flyTo = (x, y, ns) => {
    cancelAnimationFrame(anim);
    const to = { s: ns, tx: W / 2 - x * ns, ty: H / 2 - y * ns }, from = { s, tx, ty };
    if (still) { ({ s, tx, ty } = to); apply(); return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 650), e = 1 - Math.pow(1 - k, 3);
      s = from.s + (to.s - from.s) * e; tx = from.tx + (to.tx - from.tx) * e; ty = from.ty + (to.ty - from.ty) * e; apply();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };

  view.addEventListener('wheel', e => {
    e.preventDefault(); cancelAnimationFrame(anim);
    const p = toVB(e.clientX, e.clientY);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)));
  }, { passive: false });

  // drag with one pointer, pinch with two
  const pts = new Map();
  let last = null, pinch = 0, moved = 0;
  view.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, toVB(e.clientX, e.clientY)); moved = 0; cancelAnimationFrame(anim);
    if (pts.size === 1) last = pts.get(e.pointerId);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  view.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const p = toVB(e.clientX, e.clientY);
    if (pts.size === 1 && last) {
      const dx = p.x - last.x, dy = p.y - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { view.setPointerCapture(e.pointerId); view.classList.add('dragging'); }
      tx += dx; ty += dy; apply(); last = toVB(e.clientX, e.clientY);
    } else if (pts.size === 2) {
      pts.set(e.pointerId, p);
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) { zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch); moved = 99; }
      // the points again, in the new zoom, so the next move compares like with like
      for (const [id] of pts) if (id === e.pointerId) pts.set(id, toVB(e.clientX, e.clientY));
      const [c, f] = [...pts.values()]; pinch = Math.hypot(c.x - f.x, c.y - f.y);
      return;
    }
    pts.set(e.pointerId, toVB(e.clientX, e.clientY));
  });
  const up = e => { pts.delete(e.pointerId); if (!pts.size) { last = null; pinch = 0; view.classList.remove('dragging'); } else last = [...pts.values()][0]; };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  // a drag is not a click on the star it ended over
  view.addEventListener('click', e => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);

  document.querySelectorAll('[data-om]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.om;
    if (k === 'reset') flyTo(W / 2, H / 2, 1);
    else flyTo((W / 2 - tx) / s, (H / 2 - ty) / s, Math.min(MAX, Math.max(MIN, s * (k === 'in' ? 1.6 : 1 / 1.6))));
  }));

  // a planet's name flies to its system
  document.querySelectorAll('.om-sys').forEach(g => {
    const planet = g.querySelector('.om-planet'), label = g.querySelector('.om-label');
    const go = () => flyTo(+planet.getAttribute('cx'), +planet.getAttribute('cy'), 3.2);
    [planet, label].forEach(n => { if (!n) return; n.addEventListener('click', go); });
    if (label) { label.setAttribute('tabindex', '0'); label.setAttribute('role', 'button'); label.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
  });

  // the name card
  const show = a => {
    if (!card) return;
    card.querySelector('b').textContent = a.dataset.name || '';
    card.querySelector('.om-card-sys').textContent = a.dataset.sys || '';
    card.querySelector('.om-card-desc').textContent = a.dataset.desc || '';
    card.hidden = false;
    const r = a.getBoundingClientRect(), v = view.getBoundingClientRect();
    const x = Math.min(v.width - card.offsetWidth - 8, Math.max(8, r.left - v.left + r.width / 2 - card.offsetWidth / 2));
    const above = r.top - v.top - card.offsetHeight - 10;
    card.style.left = `${x}px`; card.style.top = `${above > 8 ? above : r.bottom - v.top + 10}px`;
  };
  const hide = () => { if (card) card.hidden = true; };
  const stars = [...document.querySelectorAll('.om-star')];
  stars.forEach(a => {
    a.addEventListener('pointerenter', () => show(a)); a.addEventListener('pointerleave', hide);
    a.addEventListener('focus', () => show(a)); a.addEventListener('blur', hide);
  });

  // find a tool
  const q = document.getElementById('om-q'), hits = document.getElementById('om-hits');
  const norm = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').trim();
  let found = [];
  if (q) {
    q.addEventListener('input', () => {
      const t = norm(q.value);
      found = t ? stars.filter(a => norm(`${a.dataset.name} ${a.dataset.desc}`).includes(t)) : [];
      svg.classList.toggle('finding', !!t);
      stars.forEach(a => a.classList.toggle('hit', found.includes(a)));
      if (hits) hits.textContent = t ? `${found.length} match${found.length === 1 ? '' : 'es'}${found.length ? ' · Enter to fly there' : ''}` : '';
    });
    q.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !found.length) return;
      e.preventDefault();
      const c = found[0].querySelector('circle');
      flyTo(+c.getAttribute('cx'), +c.getAttribute('cy'), 5);
      setTimeout(() => show(found[0]), still ? 0 : 700);
    });
  }
  window.addEventListener('resize', hide);
  apply();
})();
