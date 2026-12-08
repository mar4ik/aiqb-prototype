/* NEW YEAR · the festive layer (see newyear.css): a garland of brand-coloured lights in every [data-ny-garland] and
   snow in every [data-ny-snow] canvas. No dependencies. With reduced motion the lights hold still and the snow lies
   where it is (one still frame) */
(function newYear() {
  const NS = 'http://www.w3.org/2000/svg';
  const COLOURS = ['#1E66EE', '#FF5E16', '#FFCA53', '#00C4B1', '#FFB0E8'];   // Blue, Orange, Yellow, Teal, Pink (BRAND.md)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The garland: pinned every ~150px, the wire sags between pins; a bulb every ~30px hangs off the wire
  function garland(host) {
    const draw = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w) return;
      const spans = Math.max(2, Math.round(w / 150)), span = w / spans, sag = h * .42, top = 4;
      const y = (x) => { const t = (x % span) / span; return top + sag * 4 * t * (1 - t); };   // a parabola per span
      let d = `M0 ${top}`;
      for (let i = 0; i < spans; i++) d += ` Q${(i + .5) * span} ${top + sag * 2} ${(i + 1) * span} ${top}`;
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('aria-hidden', 'true');
      const wire = document.createElementNS(NS, 'path'); wire.setAttribute('class', 'ny-garland__wire'); wire.setAttribute('d', d);
      svg.append(wire);
      const n = Math.max(6, Math.round(w / 30));
      for (let i = 0; i < n; i++) {
        const x = (i + .5) * (w / n), yy = y(x);
        const g = document.createElementNS(NS, 'g');
        const cap = document.createElementNS(NS, 'rect');
        cap.setAttribute('class', 'ny-garland__cap'); cap.setAttribute('x', x - 2.5); cap.setAttribute('y', yy - 1); cap.setAttribute('width', 5); cap.setAttribute('height', 4); cap.setAttribute('rx', 1);
        const bulb = document.createElementNS(NS, 'ellipse');
        bulb.setAttribute('class', 'ny-garland__bulb'); bulb.setAttribute('cx', x); bulb.setAttribute('cy', yy + 8.5); bulb.setAttribute('rx', 4.2); bulb.setAttribute('ry', 6);
        bulb.style.setProperty('--c', COLOURS[i % COLOURS.length]);
        bulb.style.setProperty('--d', `${(-Math.random() * 3).toFixed(2)}s`);
        bulb.style.setProperty('--t', `${(1.8 + Math.random() * 1.6).toFixed(2)}s`);
        g.append(cap, bulb); svg.append(g);
      }
      host.replaceChildren(svg);
    };
    draw();
    new ResizeObserver(draw).observe(host);
  }

  // The snow: soft white flakes, three sizes, falling slowly with a sway; the count follows the area
  const canvases = [];
  function snow(canvas) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, flakes = [];
    const clumps = [];   // snow shaken off the gift: thrown up and out, falling faster than the flakes, gone at the frame's foot
    canvas.nyBurst = (x, y, spread, n) => {
      for (let i = 0; i < n && clumps.length < 120; i++) {
        clumps.push({ x: x + (Math.random() - .5) * spread, y: y + Math.random() * 6, vx: (Math.random() - .5) * 3.2, vy: -1.2 - Math.random() * 2.2, r: 1.2 + Math.random() * 2.4, a: 1 });
      }
    };
    canvases.push(canvas);
    const dpr = Math.min(2, devicePixelRatio || 1);
    const make = (anywhere) => {
      const r = Math.random() < .15 ? 2.6 + Math.random() * 1.4 : .8 + Math.random() * 1.6;
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -6, r, vy: .25 + r * .22, a: .45 + Math.random() * .5, ph: Math.random() * 6.28, sw: .3 + Math.random() * .6 };
    };
    const size = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(w * h / 6500);
      while (flakes.length < target) flakes.push(make(true));
      flakes.length = target;
    };
    const paint = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        ctx.globalAlpha = f.a; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }
      for (const c of clumps) {
        ctx.globalAlpha = c.a; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.283); ctx.fill();
      }
    };
    size(); new ResizeObserver(() => { size(); if (still) paint(); }).observe(canvas);
    if (still) return paint();
    let last = performance.now();
    const tick = (now) => {
      const k = Math.min(3, (now - last) / 16.7); last = now;
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.ph += .012 * k; f.y += f.vy * k; f.x += Math.sin(f.ph) * f.sw * .5 * k;
        if (f.y > h + 6) flakes[i] = make(false);
        if (f.x < -6) f.x = w + 6; else if (f.x > w + 6) f.x = -6;
      }
      for (let i = clumps.length - 1; i >= 0; i--) {
        const c = clumps[i];
        c.vy += .14 * k; c.vx *= .985; c.x += c.vx * k; c.y += c.vy * k;
        if (c.y > h * .82) c.a -= .03 * k;   // melts into the foot of the frame
        if (c.a <= 0 || c.y > h + 8) clumps.splice(i, 1);
      }
      paint(); requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  document.querySelectorAll('[data-ny-garland]').forEach(garland);
  document.querySelectorAll('[data-ny-snow]').forEach(snow);

  // The snow globe (new-year-create.html, giveaway off): ~30 flakes inside the glass. Step 1's globe is shaken by the story's
  // own animation (tailwind.css · story-shake, a 12 s loop): at each swing the snow whirls up, then drifts down and settles
  // on the floor. The loading globe (the picture being made) keeps stirring while it shakes. Synced to the CSS animation's
  // clock; only moving flakes are redrawn. With reduced motion the snow lies still, a few flakes hanging in the air
  const SVGNS = 'http://www.w3.org/2000/svg';
  const CX = 150, CY = 135, R = 92;
  const floor = (x) => 181 + ((x - CX) / 120) ** 2 * 15;   // the snowy floor's curve
  const HITS = [240, 480, 720, 960, 1740, 4260, 4440, 6780, 6960, 8880, 9120];   // the swings' peaks, ms into the loop
  document.querySelectorAll('[data-ny-globe]').forEach((g) => {
    const group = g.querySelector('[data-ny-flakes]');
    const flakes = Array.from({ length: 30 }, (_, i) => {
      const x = 70 + Math.random() * 160, air = still ? i % 3 === 0 : i % 6 === 0;
      const el = document.createElementNS(SVGNS, 'circle');
      el.setAttribute('r', (1.6 + Math.random() * 2.4).toFixed(1)); group.append(el);
      return { el, x, y: air ? 60 + Math.random() * 110 : floor(x) - Math.random() * 3, vx: 0, vy: 0, w: .5 + Math.random() };
    });
    const draw = (f) => { f.el.setAttribute('cx', f.x.toFixed(1)); f.el.setAttribute('cy', f.y.toFixed(1)); };
    flakes.forEach(draw);
    if (still) return;
    const kick = (s) => flakes.forEach((f) => {
      const dx = f.x - CX;   // a swirl: up, and round the glass
      f.vx += (Math.random() - .5) * 7 * s - Math.sign(dx || 1) * 1.5 * s; f.vy -= (2 + Math.random() * 5) * s;
    });
    const loading = g.classList.contains('mystery-box__gift');
    let last = -1, lastKick = 0;
    const tick = (now) => {
      if (g.getBoundingClientRect().width) {
        if (loading) {
          if (g.getAnimations().length && now - lastKick > 420) { kick(.45); lastKick = now; }
        } else {
          const anim = g.getAnimations().find((a) => a.animationName === 'story-shake');
          const t = anim && typeof anim.currentTime === 'number' ? anim.currentTime % 12000 : -1;
          if (t >= 0) { for (const hit of HITS) if (last < hit && t >= hit) kick(hit < 1000 ? .7 : 1); last = t; }
        }
        for (const f of flakes) {
          const fl = floor(f.x);
          if (f.y >= fl - .5 && Math.abs(f.vy) < .05 && Math.abs(f.vx) < .05) continue;   // resting
          f.vy += .035 * f.w; f.vx *= .965; f.vy *= .965;   // water: slow fall, a lot of drag
          f.x += f.vx; f.y += f.vy;
          const dx = f.x - CX, dy = f.y - CY, d = Math.hypot(dx, dy);
          if (d > R) { f.x = CX + dx / d * R; f.y = CY + dy / d * R; f.vx *= -.4; f.vy *= -.4; }   // the glass
          if (f.y > fl) { f.y = fl; f.vy = 0; f.vx *= .6; }   // lands on the snow
          draw(f);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // The eyes in a hat (new-year-create.html): the brand's logo tile wearing a New Year hat. Calm, it blinks and glances; when
  // step 1's story shakes it (tailwind.css · story-shake, a 12 s loop) it turns happy (^ ^), hops, and snow flies off its
  // hat into the frame's snow; then it calms down again. The loading one (the picture being made, ~45 s) cycles its moods
  // (owner, 8 Dec 2026: not always ^ ^): happy for a moment, then eyes open, looking around the brand's directions, at
  // rest at you, blinking, then happy again (LOAD_HAPPY, an 8 s loop), shedding a little snow now and then.
  // Synced to the CSS animation's clock. Reduced motion: still, calm, no snow thrown
  const HAPPY = [[0, 1300], [1650, 1950], [4150, 4750], [6650, 7250], [8780, 9500]];
  const LOOKS = [[0, 0], [-9, 0], [9, 0], [-6, -7], [6, -7], [0, 9], [0, 0], 'you', 'you'];   // 'you': at rest, both pupils lean in (BRAND.md → Eyes: 3.78 of the 96 × 50 drawing ≈ 4.6 here)
  const LOAD_HAPPY = [[0, 1400], [4200, 5000]], LOAD_LOOP = 8000;   // the loading mascot's happy moments in its 8 s loop
  document.querySelectorAll('[data-ny-mascot]').forEach((m) => {
    const pupils = m.querySelectorAll('.ny-mascot__pupil'), hat = m.querySelector('[data-ny-hat]');
    const loading = m.classList.contains('mystery-box__gift');
    if (still) return;
    const canvas = m.closest('.ugc__frame')?.querySelector('[data-ny-snow]');
    const shed = (n) => {
      if (!canvas?.nyBurst || !hat) return;
      const r = hat.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      canvas.nyBurst(r.left - cr.left + r.width / 2, r.top - cr.top + r.height * .55, r.width * .8, n);
    };
    (function blink() {   // blinks now and then, unless happy
      setTimeout(() => {
        if (!m.classList.contains('is-happy')) { m.classList.add('is-blink'); setTimeout(() => m.classList.remove('is-blink'), 140); }
        blink();
      }, 1600 + Math.random() * 2400);
    })();
    (function glance() {
      setTimeout(() => {
        const look = LOOKS[Math.floor(Math.random() * LOOKS.length)];
        pupils.forEach((p, i) => {   // the first pupil is the right eye's, the second the left's
          const [x, y] = look === 'you' ? [i ? 4.6 : -4.6, 0] : look;
          p.style.setProperty('--px', `${x}px`); p.style.setProperty('--py', `${y}px`);
        });
        glance();
      }, 1200 + Math.random() * 1800);
    })();
    let last = -1, lastShed = 0, start = 0;
    const tick = (now) => {
      if (!m.getBoundingClientRect().width) start = 0;   // hidden: the next wait starts happy again
      else {
        if (loading) {
          if (!start) start = now;
          const t = (now - start) % LOAD_LOOP;
          m.classList.toggle('is-happy', LOAD_HAPPY.some(([a, b]) => t >= a && t < b));
          if (now - lastShed > 900) { shed(5); lastShed = now; }
        } else {
          const anim = m.getAnimations().find((a) => a.animationName === 'story-shake');
          const t = anim && typeof anim.currentTime === 'number' ? anim.currentTime % 12000 : -1;
          if (t >= 0) {
            m.classList.toggle('is-happy', HAPPY.some(([a, b]) => t >= a && t < b));
            for (const hit of HITS) if (last < hit && t >= hit) shed(hit < 1000 ? 8 : 12);
            last = t;
          }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
})();
