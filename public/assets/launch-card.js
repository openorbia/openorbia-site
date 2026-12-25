/* The launch card on the maker kit (/launch/<slug>/kit/, lib/launch-kit.js): a 1200x630 image a maker can post on X or LinkedIn,
   drawn on a <canvas> from the launch's own data (data-* attributes) and its logo, which is on openorbia.com, so the canvas stays
   exportable. The preview's orbit turns slowly; "Download PNG" saves a still frame. With reduced motion, nothing moves.
   No third-party code, no network calls beyond the logo already on the page. */
(() => {
  const canvas = document.getElementById('lcard');
  const btn = document.getElementById('lcard-dl');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const W = 1200, H = 630;
  const d = canvas.dataset;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // a small seeded random, so each tool always gets the same sky
  let seed = 0;
  for (const ch of d.slug || 'openorbia') seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const stars = Array.from({ length: 140 }, () => ({ x: rand() * W, y: rand() * H, r: rand() * 1.4 + 0.3, a: rand() * 0.7 + 0.2 }));
  const SANS = '"Sora", "Sora Fallback", Arial, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace', BODY = '"IBM Plex Sans", Arial, sans-serif';

  const logo = new Image();
  let logoOk = false;
  if (d.logo && d.logo.startsWith('/')) { logo.onload = () => { logoOk = true; }; logo.src = d.logo; }

  // text wrapped to a width, at most `lines` lines, the last one ending in "…" when cut
  function wrap(text, font, width, lines) {
    ctx.font = font;
    const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width <= width) { line = t; continue; }
      out.push(line); line = w;
      if (out.length === lines) break;
    }
    if (out.length < lines && line) out.push(line);
    if (out.length === lines && words.join(' ') !== out.join(' ')) {
      let last = out[lines - 1];
      while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
      out[lines - 1] = `${last.trim()}…`;
    }
    return out.filter(Boolean);
  }

  function draw(t) {
    // space: a deep gradient, two soft nebulae and the stars
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#05070f'); bg.addColorStop(1, '#0b1030');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    for (const [x, y, r, c] of [[960, 140, 420, 'rgba(160,123,255,.28)'], [820, 560, 360, 'rgba(127,231,255,.16)'], [120, 80, 300, 'rgba(91,124,255,.18)']]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    for (const s of stars) {
      ctx.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(t / 900 + s.x));
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // the planet with the logo, two tilted orbits and their moons
    const cx = 900, cy = 315, R = 120;
    for (const [rx, ry, rot, speed, color] of [[250, 84, -0.32, 1, '#7fe7ff'], [200, 140, 0.5, -0.7, '#a07bff']]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.strokeStyle = 'rgba(159,178,255,.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 8]);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      const a = (t / 4000) * speed * Math.PI * 2;
      ctx.shadowColor = color; ctx.shadowBlur = 18; ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(Math.cos(a) * rx, Math.sin(a) * ry, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const glow = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.7);
    glow.addColorStop(0, 'rgba(127,231,255,.35)'); glow.addColorStop(1, 'rgba(127,231,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.clip();
    if (logoOk) {
      const s = Math.min((R * 1.5) / logo.naturalWidth, (R * 1.5) / logo.naturalHeight);
      ctx.drawImage(logo, cx - (logo.naturalWidth * s) / 2, cy - (logo.naturalHeight * s) / 2, logo.naturalWidth * s, logo.naturalHeight * s);
    } else {
      ctx.fillStyle = '#5b7cff'; ctx.font = `800 110px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((d.name || '?').trim().charAt(0).toUpperCase(), cx, cy + 6);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(127,231,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R + 2, 0, Math.PI * 2); ctx.stroke();

    // the words
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7fe7ff'; ctx.font = `500 22px ${MONO}`;
    ctx.fillText('LAUNCHING ON OPENORBIA', 72, 118);
    const nameLines = wrap(d.name, `800 76px ${SANS}`, 600, 2);
    ctx.fillStyle = '#eef2ff';
    nameLines.forEach((l, i) => ctx.fillText(l, 72, 210 + i * 84));
    const tagTop = 210 + nameLines.length * 84 - 10;
    ctx.fillStyle = '#b8c3e6';
    wrap(d.tagline, `400 30px ${BODY}`, 600, 3).forEach((l, i) => ctx.fillText(l, 72, tagTop + i * 42));

    // the week pill
    const pill = d.week ? `Launch Week ${d.week}${d.day ? ` · ${d.day}` : ''}` : 'Launch Week';
    ctx.font = `500 24px ${MONO}`;
    const pw = ctx.measureText(pill).width + 44;
    const pg = ctx.createLinearGradient(72, 0, 72 + pw, 0);
    pg.addColorStop(0, '#5b7cff'); pg.addColorStop(1, '#a07bff');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(72, 500, pw, 52, 26); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(pill, 94, 534);
    ctx.fillStyle = '#9aa6c8'; ctx.font = `400 22px ${BODY}`;
    ctx.fillText(`openorbia.com/launch/${d.slug || ''}`, 72, 594);
  }

  let frame = 0;
  const loop = t => { draw(t); frame = requestAnimationFrame(loop); };
  const start = () => { if (still) draw(0); else frame = requestAnimationFrame(loop); };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
    if (logo.src && !logo.complete) { logo.addEventListener('load', start, { once: true }); logo.addEventListener('error', start, { once: true }); } else start();
  });

  if (btn) btn.addEventListener('click', () => {
    cancelAnimationFrame(frame);
    draw(1200);   // a still frame with the moons apart
    canvas.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${d.slug || 'launch'}-openorbia-launch-card.png`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (!still) frame = requestAnimationFrame(loop);
    }, 'image/png');
  });
})();
