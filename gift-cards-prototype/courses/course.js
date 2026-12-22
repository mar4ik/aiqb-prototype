// The course pages' hero: the course's own tools (White discs) and a few plain snowballs fall and pile up on the gift card.
// The same physics as the gift page's left panel; <canvas data-drop="logo,logo,…"> names the logos.
(function () {
  const cv = document.querySelector('canvas[data-drop]');
  const shelf = document.querySelector('[data-shelf]');
  if (!cv || !shelf) return;
  const ctx = cv.getContext('2d');
  const logos = cv.dataset.drop.split(',').map((src) => { const i = new Image(); i.src = src; i.onload = () => { if (!raf) draw(); }; return i; });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = 1700, E = 0.38, ROUGH = 0.985, TAU = Math.PI * 2;
  const rnd = Math.random, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let W = 0, H = 0, box = null, balls = [], queue = [], spawnAt = 0, raf = 0, last = 0, rest = 0;

  function measure() {
    const c = cv.getBoundingClientRect(), s = shelf.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = c.width; H = c.height;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    box = { x: s.left - c.left, y: s.top - c.top, w: s.width, h: s.height };
  }
  // Balls start over the card, so most of them land on it; the ones that roll off fall to the hero's floor
  function spawn(it, y) {
    const big = W >= 1024, r = it >= 0 ? (big ? 31 : W >= 640 ? 21 : 18) : (big ? 14 : 10) + rnd() * (big ? 14 : 8);
    balls.push({ i: it, r, m: r * r, x: box.x + r + rnd() * (box.w - 2 * r), y: y ?? -r - rnd() * 40, vx: (rnd() - 0.5) * 60, vy: 60 + rnd() * 120, a: (rnd() - 0.5) * 0.8, av: (rnd() - 0.5) * 2, hit: false });
  }
  function bounce(b, nx, ny) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { const e = -vn < 110 ? 0 : E; b.vx = (b.vx - (1 + e) * vn * nx) * ROUGH; b.vy = (b.vy - (1 + e) * vn * ny) * ROUGH; }
    b.hit = true;
  }
  function step(dt) {
    for (const b of balls) { b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.hit = false; }
    const [x0, x1] = W >= 1024 ? [0, W] : [Math.max(0, box.x), Math.min(W, box.x + box.w)];   // stacked: the words are under the card, so nothing rolls off it
    for (let n = 0; n < 6; n++) {
      for (const b of balls) {
        if (b.x < x0 + b.r) { b.x = x0 + b.r; bounce(b, 1, 0); }
        if (b.x > x1 - b.r) { b.x = x1 - b.r; bounce(b, -1, 0); }
        if (b.y > H - b.r) { b.y = H - b.r; bounce(b, 0, -1); }
        const cx = clamp(b.x, box.x, box.x + box.w), cy = clamp(b.y, box.y, box.y + box.h), dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
        if (d >= b.r) continue;
        if (d === 0) { b.y = box.y - b.r; bounce(b, 0, -1); continue; }   // inside the card: out through its top
        b.x += (dx / d) * (b.r - d); b.y += (dy / d) * (b.r - d); bounce(b, dx / d, dy / d);
      }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], c = balls[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), pen = a.r + c.r - d;
        if (pen <= 0 || d === 0) continue;
        const nx = dx / d, ny = dy / d, tm = a.m + c.m, rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        a.x -= nx * pen * (c.m / tm); a.y -= ny * pen * (c.m / tm); c.x += nx * pen * (a.m / tm); c.y += ny * pen * (a.m / tm);
        a.hit = c.hit = true;
        if (rv < 0) {
          const k = (-(1 + (-rv < 110 ? 0 : E)) * rv) / (1 / a.m + 1 / c.m);
          a.vx -= (k / a.m) * nx; a.vy -= (k / a.m) * ny; c.vx += (k / c.m) * nx; c.vy += (k / c.m) * ny;
        }
      }
    }
    for (const b of balls) b.a += (b.hit ? (b.vx / b.r) * 0.7 : b.av) * dt;
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const b of balls) {
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      const img = logos[b.i];
      if (img && img.complete && img.naturalWidth) {   // the logo, 62% of its disc
        const s = b.r * 1.24, k = Math.min(s / img.naturalWidth, s / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
        ctx.rotate(b.a); ctx.drawImage(img, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
  }
  function frame(now) {
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (queue.length && now >= spawnAt) { spawn(queue.pop()); spawnAt = now + 110; }
    step(dt / 2); step(dt / 2); draw();
    rest = !queue.length && balls.every((b) => Math.abs(b.vx) + Math.abs(b.vy) < 14) ? rest + 1 : 0;
    raf = rest < 45 ? requestAnimationFrame(frame) : 0;
  }
  function start() {
    measure();
    const want = W >= 1024 ? 12 : 10, all = [], snow = [];
    for (let n = 0; n < Math.max(logos.length, logos.length < 7 ? want : 0); n++) all.push(n % logos.length);
    for (let n = 0; n < (W >= 640 ? 7 : Math.max(0, 16 - all.length)); n++) snow.push(-1);   // phones: 16 in all, clear of the back link
    all.push(...snow);
    queue = all.sort(() => rnd() - 0.5); balls = []; rest = 0; last = 0; spawnAt = performance.now() + 250;
    if (reduced) { while (queue.length) spawn(queue.pop(), -40 - rnd() * 400); for (let i = 0; i < 900; i++) step(1 / 60); draw(); return; }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  if (shelf.complete) start(); else shelf.addEventListener('load', start, { once: true });
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; start(); } });   // width only: a phone's address bar also resizes
})();

// Prototype only: the same Desktop / Phone switch as the gift page, on a computer. #phone shows this page in a 390 x 844 phone,
// and its links lead to the gift page's phone view. On a real phone none of this runs.
(function () {
  if (window.self !== window.top) {
    if (window.name !== 'aqb-phone') return;
    document.documentElement.style.scrollbarWidth = 'none';
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="/gift-cards"]');
      if (a) { e.preventDefault(); window.top.location.href = a.getAttribute('href') + '#phone'; }
    });
    return;
  }
  if (window.innerWidth <= 900) return;
  const main = document.querySelector('main'), bar = document.createElement('div');
  bar.className = 'view-bar';
  bar.innerHTML = '<div class="view-tabs" role="group" aria-label="Preview"><button type="button" data-view="desktop">Desktop</button><button type="button" data-view="phone">Phone</button></div>';
  document.body.prepend(bar);
  let phone = null;
  function show() {
    const on = location.hash === '#phone';
    if (on && !phone) {
      phone = document.createElement('div');
      phone.className = 'view-phone';
      const f = document.createElement('iframe');
      f.name = 'aqb-phone'; f.title = document.title; f.src = location.pathname;
      phone.append(f);
      bar.after(phone);
    }
    main.hidden = on;
    if (phone) phone.hidden = !on;
    document.body.classList.toggle('is-phone-view', on);
    bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.view === 'phone') === on)));
    window.scrollTo(0, 0);
    if (!on) window.dispatchEvent(new Event('resize'));
  }
  bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) location.hash = b.dataset.view; });
  window.addEventListener('hashchange', show);
  show();
})();
