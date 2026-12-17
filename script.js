const between = (min, max) => Math.round(min + Math.random() * (max - min));

/* ============================================================
   LETTER SHUFFLE — used by the wordmark (09b)
   Each letter sits in a fixed-width slot (as wide as its widest style) inside
   a no-wrap word, so switching fonts never pushes its neighbours and lines only
   break between words. data-f="0…5" picks the style (CSS: .shuffle [data-f]): Adelle Sans ARM only.
   ============================================================ */
const SHUFFLE_STYLES = 6;
const SHUFFLE_TIMING = {
  frame: 140,          // ms between flips — all letters flip together
  revealStart: 450,    // ms before the first letter settles
  revealStep: 130,     // ms between letters settling, left → right (+ random jitter)
  revealJitter: 350,
  settle: 250,         // ms the letters keep flipping after the last one settles
};

// Random letter from the same alphabet and case as ch (Armenian or Latin)
const LETTER_RANGES = [[0x531, 0x556], [0x561, 0x586], [0x41, 0x5a], [0x61, 0x7a]];
function lookalike(ch) {
  const code = ch.codePointAt(0);
  const r = LETTER_RANGES.find(([a, b]) => code >= a && code <= b);
  return r ? String.fromCodePoint(between(r[0], r[1])) : ch;
}
function restyle(el) {
  let f;
  do f = String(between(0, SHUFFLE_STYLES - 1)); while (f === el.dataset.f);
  el.dataset.f = f;
}

// spell(el, text) fills el with slotted letters and returns [{ glyph, ch }] for every non-space letter.
// Slot widths are measured once per character (in em of host's font size), so they survive resizes.
// { styles: false } → letters keep the host's own font, so a slot is just that letter's width.
function makeSpeller(host, { styles = true } = {}) {
  const probe = document.createElement('span');
  probe.className = 'shuffle__probe';
  probe.setAttribute('aria-hidden', 'true');
  host.append(probe);
  const widths = new Map();
  const slotWidth = (ch) => {
    if (!widths.has(ch)) {
      const size = parseFloat(getComputedStyle(host).fontSize);
      let max = 0;
      for (let f = 0; f < (styles ? SHUFFLE_STYLES : 1); f++) {
        probe.innerHTML = styles ? `<span data-f="${f}">${ch}</span>` : `<span>${ch}</span>`;
        max = Math.max(max, probe.firstChild.getBoundingClientRect().width);
      }
      widths.set(ch, max / size);
    }
    return widths.get(ch);
  };
  return function spell(el, text) {
    el.textContent = '';
    const letters = [];
    text.split(' ').forEach((word, i) => {
      if (i) el.append(' ');
      const wordEl = document.createElement('span');
      wordEl.className = 'shuffle__word';
      for (const ch of word) {
        const slot = document.createElement('span');
        slot.className = 'shuffle__slot';
        slot.style.width = `${slotWidth(ch).toFixed(3)}em`;
        const glyph = document.createElement('span');
        glyph.textContent = ch;
        slot.append(glyph);
        wordEl.append(slot);
        letters.push({ glyph, ch });
      }
      el.append(wordEl);
    });
    return letters;
  };
}

// Letters flip through random letters (+ random styles unless styles: false) and settle left → right;
// `also` glyphs just flip styles. onAlmostDone fires `almost` ms before the end (to start something
// that should land together with the last letters). Returns a cancel function.
function shuffleIn(letters, { also = [], styles = true, timing = {}, almost = 0, onAlmostDone, onDone } = {}) {
  const T = { ...SHUFFLE_TIMING, ...timing };
  const revealAt = letters.map((_, i) => T.revealStart + i * T.revealStep + Math.random() * T.revealJitter);
  const end = Math.max(0, ...revealAt) + T.settle;
  const start = performance.now();
  let last = -Infinity, raf = 0, almostFired = !onAlmostDone;
  (function frame(now) {
    const t = now - start;
    if (!almostFired && t >= end - almost) { almostFired = true; onAlmostDone(); }
    if (now - last >= T.frame) {
      last = now;
      letters.forEach(({ glyph, ch }, i) => {
        glyph.textContent = t < revealAt[i] ? lookalike(ch) : ch;
        if (styles) restyle(glyph);
      });
      also.forEach(restyle);
    }
    if (t < end) { raf = requestAnimationFrame(frame); return; }
    letters.forEach(({ glyph, ch }) => { glyph.textContent = ch; });
    onDone?.();
  })(start);
  return () => cancelAnimationFrame(raf);
}

/* ============================================================
   03 · HERO — watching eyes: one line tells a tiny story and writes «AI քեզ բան», with Yerevan behind it
   A pair of eyes rides the tip of the line and the line is revealed behind them (stroke-dasharray) while a
   camera (the SVG's viewBox) follows them scene by scene; the pupils glance around and blink now and then.
   It never stops: the end of «բան» swoops straight into the next «AI» (see ENDLESS WALK).
   Story: AI → a developer walks by with a laptop → a photographer takes a photo → քեզ
          → a teacher points at a board and draws a rising chart → բան
   Each scene has its colour: it opens from the eyes as a circle (.hero__reveal), then becomes the hero's
   (data-bg on .hero and .hero__bg; the colours live in tailwind.css). Behind it all, a line-art Yerevan drifts
   by slower than the line (.walk__city). Needs GSAP (loaded before this file); without it, or with reduced
   motion, the whole drawing shows still. Prototyped in archive/hero-eyes/.
   ============================================================ */
(function heroWalk() {
  const hero = document.querySelector('.hero');
  const svg = hero?.querySelector('.walk');
  if (!svg) return;
  const html = document.documentElement;
  if (html.dataset.hero === 'b') {   // Hero B is on show (03 B): no walk. If the A/B tool switches to Hero A after the page has loaded, the walk starts then
    const watch = new MutationObserver(() => { if (html.dataset.hero !== 'b') { watch.disconnect(); walk(); } });
    watch.observe(html, { attributes: true, attributeFilter: ['data-hero'] });
    return;
  }
  walk();

  function walk() {


  /* ------------------------------------------------------------------
     THE THREAD — one path, split into pieces so each letter / scene is easy to tweak.
     Every piece starts where the previous one ends (only the first has "M").
     Guide lines (viewBox units): baseline y=400 · x-height y=300 ·
     capitals / ascenders y≈228 · descenders y≈470 · the figures stand on the ground y=440.
     ------------------------------------------------------------------ */
  const THREAD = [
    // lead-in: out from under the eyes, one lazy loop, then a long swash under the A up to its right foot
    ['lead-in', 'M 50 468 C 85 490, 130 482, 140 458 C 148 438, 130 424, 116 436 C 102 448, 114 472, 142 470' +
                ' C 200 468, 300 440, 324 402'],

    // A: up the right leg, down the left, curl at the foot, crossbar left → right
    ['A', 'C 314 360, 290 285, 273 231 C 270 223, 265 223, 262 231 C 245 285, 222 350, 206 398' +
          ' C 202 410, 188 414, 185 398 C 182 372, 200 344, 228 340 C 252 339, 282 339, 306 340'],

    // I: the crossbar sweeps up into the stem
    ['I', 'C 330 341, 356 300, 371 232 C 373 290, 372 350, 372 400'],

    // scene 1 · developer: walks along carrying an open laptop in front of them
    ['developer', 'C 372 425, 386 440, 412 440 C 436 440, 460 440, 480 440' +          // ground
                  ' C 474 437, 469 434, 467 430' +                                      // back foot, heel up
                  ' C 472 418, 480 408, 485 398 C 490 385, 495 368, 500 352' +          // back leg
                  ' C 502 330, 503 305, 507 288' +                                      // back
                  ' C 500 284, 497 272, 499 262 C 501 250, 511 246, 518 247' +          // head
                  ' C 528 249, 534 258, 532 268 C 530 277, 523 282, 514 286' +
                  ' C 506 298, 496 310, 490 322 C 487 328, 484 334, 482 340' +          // back arm swings…
                  ' C 484 334, 487 328, 490 322 C 496 310, 506 298, 514 290' +          // …and back
                  ' C 517 302, 519 314, 522 322 C 532 326, 542 324, 550 322' +          // front arm to the hand
                  ' L 548 326 L 551 290 L 589 290 L 592 326' +                          // laptop: screen
                  ' L 598 336 L 542 336 L 548 326 L 592 326 L 550 326 L 550 322' +      // keyboard, back to the hand
                  ' C 542 324, 532 326, 522 322 C 519 314, 517 306, 515 300' +          // forearm back to the chest
                  ' C 516 318, 514 336, 511 352' +                                      // chest
                  ' C 514 368, 519 382, 522 395 C 525 410, 528 425, 532 437' +          // front leg
                  ' C 536 440, 542 440, 550 440 C 575 440, 595 440, 612 432'],          // foot, ground

    // scene 2 · photographer: a firm stance, camera up to the eye… and the photo they took stands next to them
    ['photographer', 'C 628 438, 640 440, 660 440 C 680 440, 700 440, 716 440' +       // ground
                     ' C 722 420, 730 390, 736 370 C 738 362, 740 356, 742 352' +       // back leg
                     ' C 744 330, 745 306, 747 288' +                                   // back
                     ' C 740 284, 737 272, 739 262 C 741 250, 751 246, 758 247' +       // head
                     ' C 768 249, 774 258, 772 268 C 770 277, 763 282, 754 286' +
                     ' C 758 296, 766 304, 774 300 C 778 292, 780 282, 780 274' +       // arm up to the camera
                     ' L 808 274 L 808 270 L 818 270 L 818 256 L 808 256 L 808 252' +  // camera: bottom, lens
                     ' L 798 252 L 796 246 L 788 246 L 786 252 L 780 252 L 780 274' +  // top, viewfinder, back
                     ' C 780 282, 778 292, 774 300 C 766 304, 758 298, 754 294' +       // arm back down
                     ' C 755 316, 756 336, 757 354' +                                   // chest
                     ' C 764 380, 778 410, 788 438 C 794 440, 800 440, 808 440' +       // front leg, lunging
                     ' C 830 440, 846 440, 860 440' +                                   // ground
                     ' L 860 376 L 920 376 L 920 420 L 910 420 L 898 398 L 890 410' +   // the photo: frame,
                     ' L 878 390 L 864 420 L 860 420 L 860 440 L 920 440' +             // mountains, back down
                     ' C 950 440, 972 432, 985 420 C 995 410, 1000 400, 1005 392'],     // and up into ք

    // ք: up the stem, bowl, down the descender, loop into the crossbar
    ['ք', 'C 1007 360, 1006 330, 1006 300 C 1012 293, 1074 288, 1076 345 C 1078 398, 1026 402, 1006 394' +
          ' C 1004 420, 1006 450, 1006 472 C 1006 488, 986 490, 985 468 C 984 450, 992 441, 1008 440' +
          ' C 1030 439, 1054 440, 1072 438'],

    // ե: tall stem, bowl, right stem, bar (out and back)
    ['ե', 'C 1090 437, 1101 405, 1105 340 C 1108 290, 1109 250, 1111 229 C 1112 223, 1117 223, 1117 232' +
          ' C 1117 290, 1116 345, 1119 376 C 1123 402, 1168 404, 1174 374 C 1176 350, 1176 322, 1176 305' +
          ' C 1176 300, 1164 298, 1150 298 C 1135 298, 1122 298, 1118 301 C 1125 306, 1160 307, 1194 305'],

    // զ: over the bowl top, bowl anticlockwise, stem down, foot right
    ['զ', 'C 1222 306, 1260 304, 1287 302 C 1272 292, 1224 292, 1222 348 C 1220 402, 1278 406, 1286 368' +
          ' C 1288 345, 1287 320, 1287 303 C 1288 340, 1287 420, 1286 466 C 1286 472, 1292 472, 1300 472' +
          ' C 1310 472, 1312 471, 1318 470'],

    // scene 3 · teacher: points at a board, and the pointer draws a rising chart on it
    ['teacher', 'C 1330 470, 1340 452, 1352 444 C 1358 440, 1364 440, 1370 440' +     // ground
                ' C 1374 410, 1380 380, 1384 356' +                                     // back leg
                ' C 1384 330, 1384 306, 1388 288' +                                     // back
                ' C 1381 284, 1378 272, 1380 262 C 1382 250, 1392 246, 1399 247' +      // head
                ' C 1409 249, 1415 258, 1413 268 C 1411 277, 1404 282, 1395 286' +
                ' C 1402 300, 1412 310, 1422 306 L 1456 296' +                          // arm, pointer
                ' L 1472 280 L 1486 290 L 1502 262 L 1514 270 L 1524 236' +             // the chart rises…
                ' L 1514 270 L 1502 262 L 1486 290 L 1472 280 L 1456 296' +             // …back to the tip
                ' L 1422 306 C 1412 310, 1402 304, 1395 296' +                          // pointer, arm back
                ' C 1392 320, 1390 340, 1388 356' +                                     // chest
                ' C 1392 380, 1398 410, 1402 438 C 1406 440, 1414 440, 1422 440' +      // front leg, foot
                ' L 1438 440 L 1456 324' +                                              // easel leg
                ' L 1444 324 L 1444 224 L 1530 224 L 1530 324 L 1456 324' +             // the board
                ' L 1518 324 L 1532 440 L 1540 440'],                                   // easel leg, ground

    // բ: in along the bar, up the right leg, arch, stem down, swoop out
    ['բ', 'C 1558 440, 1568 401, 1590 400 C 1610 399, 1634 400, 1662 400 C 1656 396, 1655 388, 1655 376' +
          ' C 1655 350, 1655 330, 1655 318 C 1654 306, 1642 298, 1626 298 C 1610 298, 1598 306, 1597 322' +
          ' C 1596 360, 1597 420, 1597 470 C 1597 488, 1630 490, 1658 470 C 1674 456, 1680 400, 1684 302'],

    // ա: three stems joined by two cups
    ['ա', 'C 1686 330, 1686 355, 1687 372 C 1690 406, 1733 408, 1736 372 C 1738 350, 1738 325, 1738 302' +
          ' C 1740 330, 1741 355, 1741 372 C 1744 406, 1786 408, 1789 372 C 1791 350, 1791 325, 1791 302' +
          ' C 1793 340, 1794 380, 1794 400 C 1794 410, 1802 414, 1814 410'],

    // ն: looped head, S down into the bowl, right stem
    ['ն', 'C 1824 404, 1836 350, 1844 292 C 1847 276, 1844 264, 1836 265 C 1827 266, 1826 280, 1833 292' +
          ' C 1839 305, 1838 340, 1840 372 C 1844 406, 1886 408, 1890 372 C 1892 350, 1892 325, 1892 302' +
          ' C 1894 340, 1895 380, 1895 400'],

    // tail: out of the word and away
    ['tail', 'C 1896 418, 1918 424, 1940 410 C 1962 396, 1972 366, 1990 350'],

    // loop: swoops down into the start of the next drawing (the lead-in's first point, one TILE to the right)
    ['loop', 'C 2010 330, 2036 332, 2050 370 C 2060 400, 2064 438, 2110 468'],
  ];

  /* ------------------------------------------------------------------
     STORY BEATS — each beat (up to the end of its piece) has its own background colour (brand colours,
     BRAND.md; the hero's data-bg colours live in tailwind.css). The eyes walk one lap in LAP_TIME seconds
     at one steady pace, never stopping: the colour changes as they pass the end of a beat.
     One lap draws the whole drawing once; then the next copy follows straight on, forever.
     ------------------------------------------------------------------ */
  const BEATS = [
    ['I', 'sky'],               // AI — the page opens on calm Sky
    ['developer', 'yellow'],    // someone walks with a laptop…
    ['photographer', 'teal'],   // …takes a photo
    ['զ', 'pink'],              // քեզ
    ['teacher', 'tan'],         // someone teaches at a board
    ['loop', 'yellow'],         // բան, and the swoop into the next «AI» (back to Sky)
  ];
  const LAP_TIME = 18.8;

  /* ENDLESS WALK — the drawing repeats every TILE units to the right (the 'loop' piece ends exactly one TILE
     after the lead-in starts). The path holds three copies; the eyes walk the second one, and when they reach
     its end they jump back to its start: the view is identical there, so the jump can't be seen. */
  const TILE = 2060;
  const APPEAR = 0.4;        // eyes pop in once, when the page opens

  /* CAMERA — shows a window VIEW_H units tall (as wide as the screen allows) around the eyes */
  const VIEW_TOP = 130;      // top edge of the camera window
  const VIEW_H = 380;        // height of the camera window (sky above the figures → below the descenders)
  const SMOOTH = 450;        // camera glides on the average position of ±450 units of line around the eyes

  /* LOOK */
  const THREAD_WIDTH = 3;    // SVG units…
  const MIN_THREAD_PX = 1.2; // …but never thinner than this on screen (the zoomed-out view)
  const EYES_H = 42;         // height of the eyes in SVG units (index.html scales the brand's 50-unit eyes down to it)
  const MIN_EYES_PX = 21;    // …never smaller than this on screen
  /* Pupils, in the brand eyes' own units (Figma «Eyes» directions): they move on an oval, 9 sideways and 10.54 up or
     down from the centre of the eye; «at rest» (looking at you) both lean in by 3.78 */
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };
  const PUPIL_REST = 3.78;

  /* EYES — every GLANCE seconds (random within the range) the eyes pick somewhere new to look.
     'ahead' follows the direction the line is travelling; the rest are fixed directions (x right, y down). */
  const GLANCE = [0.7, 1.8];
  const LOOKS = [
    'ahead', 'ahead', 'ahead',           // mostly: where the line is going
    { x: 0, y: 0 },                      // at you (the brand's «at rest»)
    { x: -0.9, y: 0.35 },                // back at what was just drawn
    { x: 0.75, y: -0.7 },                // up and ahead
    { x: -0.7, y: -0.7 },                // up and behind
    { x: 0.2, y: 0.95 },                 // down at the ground
  ];
  const BLINK = [2.2, 5];    // seconds between blinks (random within the range)

  /* CIRCLE — the next colour grows from the eyes to the farthest corner of the hero in REVEAL seconds:
     it opens at once and slows down as it sweeps off screen */
  const REVEAL = 0.9;

  /* CITY — Yerevan behind the drawing (index.html: #walk-city-tile, drawn in its own pixels: x 55 → 1740, ground y 400).
     It moves at CITY_SPEED of the camera's speed, so it drifts past slower than the line and the landmarks change as
     the eyes walk. One stretch of city is TILE × CITY_SPEED units wide, so the endless-walk jump lands on the same
     view of the city too. */
  const CITY_SPEED = 0.5;
  const CITY_GROUND = 440;   // the city stands on the figures' ground
  const CITY_SHIFT = 50;     // slides the city along: Republic Square behind the photographer, Matenadaran behind the teacher
  const CITY_TILE = { x0: 55, x1: 1740, ground: 400 };


  /* ------------------------------------------------------------------ */

  const bgTargets = [hero, hero.querySelector('.hero__bg')];
  const reveal = hero.querySelector('.hero__reveal');
  const city = svg.querySelector('.walk__city');
  const thread = svg.querySelector('.walk__thread');
  const eyes = svg.querySelector('.walk__eyes');
  const eyesBlink = svg.querySelector('.walk__blink');
  const pupils = [...svg.querySelectorAll('.walk__pupil')];
  const PUPIL_HOME = pupils.map((p) => ({ x: +p.getAttribute('cx'), y: +p.getAttribute('cy') }));

  // Where each piece ends along one copy of the drawing (for the story beats)
  const pieceEnd = {};
  THREAD.forEach(([name], i) => {
    thread.setAttribute('d', THREAD.slice(0, i + 1).map(([, d]) => d).join(' '));
    pieceEnd[name] = thread.getTotalLength();
  });
  const LAP = pieceEnd.loop;   // length of one copy
  const BEAT_ENDS = BEATS.map(([piece]) => pieceEnd[piece]);

  // One copy without the loop piece, with a margin — the still view for reduced motion
  thread.setAttribute('d', THREAD.slice(0, -1).map(([, d]) => d).join(' '));
  const bbox = thread.getBBox();
  const FULL = { x: bbox.x - 40, y: bbox.y - 40, w: bbox.width + 80, h: bbox.height + 80 };

  // Three copies in a row: shift every x by TILE, and drop the "M x y" so each copy carries on from the last
  const ONE = THREAD.map(([, d]) => d).join(' ');
  const shift = (d, dx) => d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, x, y) => `${+x + dx} ${y}`);
  const NEXT = ONE.replace(/^M [\d. ]+/, '');
  thread.setAttribute('d', [ONE, shift(NEXT, TILE), shift(NEXT, 2 * TILE)].join(' '));
  const LENGTH = thread.getTotalLength();

  // The city: copies of one stretch side by side (enough for the whole walk and the still view), each scaled so a
  // stretch is TILE × CITY_SPEED wide and its ground sits on CITY_GROUND. render() slides the lot with the camera.
  const cityWidth = TILE * CITY_SPEED;
  const cityScale = cityWidth / (CITY_TILE.x1 - CITY_TILE.x0);
  for (let n = -1; n <= 4; n++) {
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#walk-city-tile');
    use.setAttribute('transform',
      `translate(${n * cityWidth} ${CITY_GROUND - CITY_TILE.ground * cityScale}) scale(${cityScale}) translate(${-CITY_TILE.x0} 0)`);
    city.append(use);
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = ([a, b]) => a + Math.random() * (b - a);

  // Points along one copy of the line, every LUT_STEP units, measured once — render() looks them up instead of
  // asking the path. (Asking the long three-copy path is slow: it measures from its start every time, so the
  // camera below took seconds and blocked the page.) Each piece is measured on its own short path; the other
  // copies are the same points TILE further right.
  const LUT_STEP = 2;
  const lut = { xs: [], ys: [] };
  {
    const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.append(probe);
    const ends = THREAD.map(([name]) => pieceEnd[name]);
    const endPoint = (d) => d.trim().split(/[ ,]+/).slice(-2).join(' ');   // a piece ends on its last x y
    let i = -1, from = 0;
    for (let s = 0; s <= LAP; s += LUT_STEP) {
      while (i < 0 || (s > ends[i] && i < ends.length - 1)) {   // on to the piece that holds this length
        i++;
        from = i ? ends[i - 1] : 0;
        probe.setAttribute('d', i ? `M ${endPoint(THREAD[i - 1][1])} ${THREAD[i][1]}` : THREAD[0][1]);
      }
      const p = probe.getPointAtLength(Math.min(s, ends[i]) - from);
      lut.xs.push(p.x);
      lut.ys.push(p.y);
    }
    probe.remove();
  }
  function pointAt(len) {
    const copy = Math.floor(len / LAP);
    const i = (len - copy * LAP) / LUT_STEP, i0 = Math.floor(i), last = lut.xs.length - 1;
    const a = Math.min(i0, last), b = Math.min(i0 + 1, last);
    return { x: lerp(lut.xs[a], lut.xs[b], i - i0) + copy * TILE, y: lerp(lut.ys[a], lut.ys[b], i - i0) };
  }

  // Camera x for every point of the line, averaged so it glides instead of jiggling with each stroke
  const STEP = 10;
  const camX = (() => {
    const xs = [];
    for (let l = 0; l <= LENGTH + STEP; l += STEP) xs.push(pointAt(Math.min(l, LENGTH)).x);
    const r = Math.round(SMOOTH / STEP);
    return xs.map((_, i) => {
      const part = xs.slice(Math.max(0, i - r), i + r + 1);
      return part.reduce((a, b) => a + b, 0) / part.length;
    });
  })();

  // Animated values: `pos` = how far the eyes are through the current lap (0 → 1), `lapped` = whether a lap is
  // already behind them (then they walk the second copy, with the first one drawn behind),
  // `size` = eye size, `still` = show the whole drawing instead of following, `blink` = 1 open → 0 shut
  const state = { pos: 0, lapped: false, size: 0, still: false, blink: 1 };

  // Where the pupils point: `target` is chosen by the glances, `look` eases towards it every frame
  let target = 'ahead';
  const look = { x: 1, y: 0 };
  let lastHead = 0;
  let travel = { x: 1, y: 0 };

  let loopTl = null;   // the lap timeline, once it exists

  let screen = { w: 1, h: 1 };
  function measure() { screen = { w: svg.clientWidth || 1, h: svg.clientHeight || 1 }; }
  measure();

  function camera(len) {
    if (state.still) return FULL;
    // Follow view: fixed height, as wide as the SVG's shape allows, centred on the smoothed eye position
    const w = VIEW_H * (screen.w / screen.h);
    const i = len / STEP, i0 = Math.floor(i);
    const x = lerp(camX[i0], camX[i0 + 1] ?? camX[i0], i - i0);
    return { x: x - w / 2, y: VIEW_TOP, w, h: VIEW_H };
  }

  // Direction the line is heading at the eyes (a short look back along the path), or the last one if it isn't moving
  function heading(head) {
    const back = pointAt(Math.max(0, head - 14));
    const here = pointAt(head);
    const dx = here.x - back.x, dy = here.y - back.y, d = Math.hypot(dx, dy);
    if (Math.abs(head - lastHead) > 0.2 && d > 1) travel = { x: dx / d, y: dy / d };
    lastHead = head;
    return travel;
  }

  // Circle: `shown` is the hero's colour; a change grows .hero__reveal (already in the new colour) from the eyes,
  // then hands the colour to the hero and hides the circle again. `eyesInSvg` is where the eyes are inside the SVG
  // (render() keeps it up to date); the circle is placed on the reveal layer, which scrolls with the hero.
  let shown = null, eyesInSvg = { x: 0, y: 0 };
  const circle = { r: 0, tween: null };
  function drawCircle() {
    const box = reveal.getBoundingClientRect(), frame = svg.getBoundingClientRect();
    const x = frame.left - box.left + eyesInSvg.x, y = frame.top - box.top + eyesInSvg.y;
    const far = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
    reveal.style.clipPath = `circle(${circle.r * far}px at ${x}px ${y}px)`;
  }
  function setColour(color, grow) {
    if (color === shown) return;
    if (circle.tween) circle.tween.progress(1);   // finish a circle still growing
    shown = color;
    const toHero = () => bgTargets.forEach((el) => { el.dataset.bg = color; });
    if (!grow) { toHero(); return; }
    reveal.dataset.bg = color;
    circle.r = 0;
    circle.tween = gsap.to(circle, {
      r: 1, duration: REVEAL, ease: 'power2.out', onUpdate: drawCircle,
      onComplete: () => { toHero(); circle.r = 0; circle.tween = null; drawCircle(); },
    });
  }

  function render() {
    const lapPos = state.pos * LAP;
    const lapped = state.lapped || (loopTl && loopTl.iteration() > 1);
    const head = (lapped ? LAP : 0) + lapPos;

    // Camera
    const view = camera(head);
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);

    // The city moves CITY_SPEED as fast as the camera: shifted along by the rest of the camera's move
    city.setAttribute('transform', `translate(${view.x * (1 - CITY_SPEED) + CITY_SHIFT} 0)`);
    const pxPerUnit = Math.min(screen.w / view.w, screen.h / view.h);

    // Where the eyes are inside the SVG (the viewBox is centred when its shape doesn't match, as in the still
    // view) — the circle opens from there
    const p = pointAt(head);
    eyesInSvg = {
      x: (screen.w - view.w * pxPerUnit) / 2 + (p.x - view.x) * pxPerUnit,
      y: (screen.h - view.h * pxPerUnit) / 2 + (p.y - view.y) * pxPerUnit,
    };

    // Backdrop: the colour of the beat the eyes are in — grown from the eyes (a plain switch when there's no
    // animation or before the first frame)
    const beat = BEAT_ENDS.findIndex((end) => lapPos <= end + 0.5);
    setColour(BEATS[beat < 0 ? BEATS.length - 1 : beat][1], shown !== null && !state.still && !!window.gsap);
    if (circle.tween) drawCircle();   // the circle's centre follows the eyes while it grows

    // Show the path up to the eyes
    thread.style.strokeDasharray = `${head} ${LENGTH + 1}`;
    thread.style.strokeWidth = Math.max(THREAD_WIDTH, MIN_THREAD_PX / pxPerUnit);
    thread.style.visibility = head > 0.5 ? 'visible' : 'hidden';

    // Eyes sit on the tip of the line and stay upright; they keep a readable size when zoomed out
    const scale = state.size * Math.max(1, MIN_EYES_PX / (EYES_H * pxPerUnit));
    eyes.setAttribute('transform', `translate(${p.x} ${p.y}) scale(${scale})`);
    eyesBlink.setAttribute('transform', `scale(1 ${Math.max(0.08, state.blink)})`);

    // Pupils ease towards where the eyes want to look
    const dir = heading(head);
    const want = target === 'ahead' ? dir : target;
    look.x = lerp(look.x, want.x, 0.25);
    look.y = lerp(look.y, want.y, 0.25);
    const m = Math.hypot(look.x, look.y), k = m > 1 ? 1 / m : 1;
    const rest = PUPIL_REST * (1 - Math.min(1, m));   // the nearer to «at rest», the more the pupils lean in
    pupils.forEach((pupil, i) => {
      const inward = i === 0 ? 1 : -1;                 // left eye leans right, right eye leans left
      pupil.setAttribute('cx', PUPIL_HOME[i].x + look.x * k * PUPIL_TRAVEL.x + inward * rest);
      pupil.setAttribute('cy', PUPIL_HOME[i].y + look.y * k * PUPIL_TRAVEL.y);
    });
  }

  window.addEventListener('resize', () => { measure(); render(); });
  render();   // start hidden (no line, no eyes) until the first frame

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduceMotion || !window.gsap) {
    // No animation: show one whole drawing with the eyes resting at the end of «բան», looking at you
    Object.assign(state, { pos: pieceEnd.tail / LAP, size: 1, still: true });
    target = { x: 0, y: 0 };   // at rest
    Object.assign(look, target);
    render();
    svg.classList.add('is-ready');
    return;
  }

  // The walk starts once the page has loaded (images, fonts, the city), so its first frames run smoothly instead
  // of competing with the rest of the page — or after START_WAIT at the latest, so a slow connection doesn't
  // leave the hero empty. Until then the eyes and the city are hidden (.walk:not(.is-ready) in tailwind.css).
  const START_WAIT = 3000;   // ms
  let started = false;
  const begin = () => { if (!started) { started = true; start(); } };
  if (document.readyState === 'complete') begin();
  else {
    window.addEventListener('load', begin, { once: true });
    setTimeout(begin, START_WAIT);
  }

  function start() {
    svg.classList.add('is-ready');
    gsap.to(state, { size: 1, duration: APPEAR, ease: 'back.out(2)', onUpdate: render });
    gsap.from(city, { opacity: 0, duration: 1.2, ease: 'power1.out' });   // the city fades up once

    // One lap at one steady pace, repeated forever (so the walk never stops, even from one lap into the next).
    // From the second lap on the eyes walk the second copy (see ENDLESS WALK).
    const tl = loopTl = gsap.timeline({ repeat: -1, onUpdate: render, onRepeat: () => { state.lapped = true; } });
    tl.fromTo(state, { pos: 0 }, { pos: 1, duration: LAP_TIME, ease: 'none', immediateRender: false });

    // Glances and blinks run on their own clocks, independent of the drawing
    const glance = gsap.delayedCall(rand(GLANCE), function next() {
      target = LOOKS[Math.floor(Math.random() * LOOKS.length)];
      glance.delay(rand(GLANCE)).restart(true);
    });
    const blink = gsap.delayedCall(rand(BLINK), function next() {
      gsap.timeline({ onUpdate: render })
        .to(state, { blink: 0, duration: 0.07, ease: 'power1.in' })
        .to(state, { blink: 1, duration: 0.12, ease: 'power1.out' });
      blink.delay(rand(BLINK)).restart(true);
    });

    // Pause everything while the hero is scrolled away
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        const on = entry.isIntersecting;
        [tl, glance, blink].forEach((a) => (on ? a.resume() : a.pause()));
      }).observe(svg);
    }
  }
  }   // walk()
})();

/* ============================================================
   03 B · HERO B — the falling tools (A/B test with Hero A; prototyped in archive/hero-gravity/)
   The AI tools fall into the dark stage as balls and pile up, the brand's eyes last, on top. Then the balls are a
   toy: one hops when the pointer comes over it (the hint that they can be played with; touch screens have no hover,
   so there a ball hops by itself now and then until the first touch), picks up and throws, and kicks when clicked.
   The eyes stay upright as their ball rolls, blink now and then and watch the pointer (mouse screens). Physics by Matter.js, loaded for this hero only; the balls are the page's own elements,
   moved every frame, and the loop sleeps once everything is at rest or off screen. With reduced motion the pile is
   there from the start and nothing moves unless it's played with; without the library the balls sit in rows at the
   bottom (.is-still, tailwind.css).
   ============================================================ */
(function dropHero() {
  const stage = document.querySelector('.drop');
  if (!stage || document.documentElement.dataset.hero !== 'b') return;
  // The home page's phones show a card in place of the stage (display: none): load the physics once the stage shows
  const shown = () => stage.getClientRects().length > 0;
  if (!shown()) {
    const wide = matchMedia('(width >= 48rem)');
    const wait = () => { if (shown()) { wide.removeEventListener('change', wait); load(); } };
    wide.addEventListener('change', wait);
    return;
  }
  load();

  function load() {
  const lib = document.createElement('script');
  lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js';
  lib.onload = () => {
    try { start(); } catch (err) { stage.classList.remove('is-live'); stage.classList.add('is-still'); throw err; }
  };
  lib.onerror = () => stage.classList.add('is-still');
  document.head.append(lib);
  }

  function start() {
    const { Engine, Composite, Bodies, Body, Constraint } = Matter;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const FILL = 0.6;                // how much of the room above the draw's bubble the pile covers (the huge gifts take most)…
    const RADIUS = { min: 14, max: 48 };   // …with every tool ball the same size, within these radii (px); a ball with
                                     // data-size (the gifts) is that many times bigger
    const HOP = 0.9, KICK = 3.2;     // how high a hover hop and a click kick go, in the ball's radii
    const HOP_AGAIN = 600;           // ms before the same ball hops for the pointer again
    const NUDGE = 3500;              // touch screens: ms between the hint hops
    const WALL = 400;                // px: walls thick enough that a hard throw never gets through
    const BALL = { restitution: 0.5, friction: 0.05, frictionAir: 0.012, density: 0.001 };
    const PUPIL_TRAVEL = { x: 9, y: 10.54 };   // the brand's pupil oval (BRAND.md → Eyes)
    const STEP = 1000 / 60;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    const engine = Engine.create({ gravity: { x: 0, y: 1 } });
    const fall = engine.gravity.y * engine.gravity.scale * STEP ** 2;   // what gravity adds to the speed each step (px)
    const balls = [], byEl = new Map();
    const shelf = stage.parentElement.querySelector('.story-hero__bubble');
    let W = 0, H = 0, unit = 0, walls = [];

    // The balls' radius: together they cover FILL of the stage, whatever its shape (a ball of data-size s counts s² times)
    const sizeOf = (el) => parseFloat(el.dataset.size) || 1;
    const els = [...stage.querySelectorAll('.drop__ball')];
    const area = els.reduce((sum, el) => sum + sizeOf(el) ** 2, 0);
    function measure() {
      W = stage.clientWidth;
      H = stage.clientHeight;
      // the room the pile has: above the draw's bubble (the shelf along the bottom), if it's there
      const below = shelf?.offsetHeight ? H - (shelf.offsetTop - stage.offsetTop) : 0;
      unit = clamp(Math.sqrt((FILL * W * (H - below)) / (Math.PI * area)), RADIUS.min, RADIUS.max);
    }
    // The floor is the stage's bottom edge; the side walls reach far above it, so a ball thrown up comes back down inside
    function fence() {
      Composite.remove(engine.world, walls);
      const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.1, restitution: 0.4 });
      walls = [
        wall(W / 2, H + WALL / 2, W + 2 * WALL, WALL),
        wall(-WALL / 2, -2 * H, WALL, 6 * H),
        wall(W + WALL / 2, -2 * H, WALL, 6 * H)
      ];
      // The draw's bubble along the bottom is a shelf: its box, less the tail, is a wall the balls land on. Measured from
      // the layout (offset*), not the screen: while it falls in (.is-dropping) it is still up above the stage
      if (shelf?.offsetWidth) {
        const cs = getComputedStyle(shelf);
        const x = shelf.offsetLeft - stage.offsetLeft, y = shelf.offsetTop - stage.offsetTop;
        const w = shelf.offsetWidth, h = shelf.offsetHeight - (parseFloat(cs.paddingBottom) - parseFloat(cs.paddingTop));
        walls.push(wall(x + w / 2, y + h / 2, w, h));
      }
      Composite.add(engine.world, walls);
    }
    function addBall(el, x, y) {
      el.addEventListener('animationend', (e) => { if (e.animationName === 'drop-hop') el.classList.remove('is-hop'); });
      // On phones a course word's ball hugs its text (its width, most of it), not a tool's share of the pile
      const word = el.classList.contains('drop__ball--word') && matchMedia('(width < 48rem)').matches;
      const text = el.firstElementChild;
      const r = word ? Math.max(text.offsetWidth, text.offsetHeight) / 2 : unit * sizeOf(el);
      const body = Bodies.circle(x, y, Math.min(r, word ? W / 2 : W * 0.21), BALL);   // no ball wider than 42% of the stage (the gifts on a phone); a word's ball is its text
      const eyes = el.classList.contains('drop__ball--eyes');
      // the eyes, the gifts and the avatars never turn (the eyes stay level, the laptops and the faces stand)
      const ball = { el, body, r: body.circleRadius, eyes, upright: eyes || el.matches('.drop__ball--gift, .drop__ball--word, .drop__ball--avatar'), hopAt: 0, last: null };
      el.style.setProperty('--ball', `${2 * ball.r}px`);
      Composite.add(engine.world, body);
      balls.push(ball);
      byEl.set(el, ball);
      return ball;
    }

    // The balls, in loose rows above the stage (each row in a shuffled order, each ball a little higher or lower), and
    // already falling, so they rain in one after another. Then the gifts, side by side in a row of their own above the
    // tools; the eyes come last, near the middle, and land on top
    measure();
    fence();
    stage.classList.add('is-live');
    const gifts = els.filter((el) => el.classList.contains('drop__ball--gift'));   // the big ones, a row of their own
    const tools = els.filter((el) => !gifts.includes(el) && !el.classList.contains('drop__ball--eyes'));
    const perRow = Math.max(2, Math.floor(W / (2.4 * unit)));
    const slots = [];
    while (slots.length < tools.length) slots.push(...[...Array(perRow).keys()].sort(() => Math.random() - 0.5));
    const speed = Math.sqrt(2 * fall * unit * 1.5);   // as if they had already fallen a little way
    const toolsTop = unit * (1.2 + Math.ceil(tools.length / perRow) * 2.6);   // how far above the stage the tools' rows reach
    let giftsTop = toolsTop;
    els.forEach((el) => {
      let x, y;
      if (el.classList.contains('drop__ball--eyes')) {
        x = W * (0.4 + Math.random() * 0.2);
        y = -(giftsTop + unit * sizeOf(el) * 2);
      } else if (gifts.includes(el)) {
        const k = gifts.indexOf(el), r = unit * sizeOf(el);
        x = clamp(((k + 0.5) * W) / gifts.length + (Math.random() - 0.5) * r * 0.4, r, W - r);
        y = -(toolsTop + r * (1.2 + k * 1.1));   // one above the other a little, so they never start overlapping
        giftsTop = Math.max(giftsTop, -y + r);
      } else {
        const i = tools.indexOf(el);
        x = ((slots[i] + 0.5 + (Math.random() - 0.5) * 0.5) * W) / perRow;
        y = -unit * (1.2 + Math.floor(i / perRow) * 2.6 + Math.random() * 1.2);
      }
      Body.setVelocity(addBall(el, x, y).body, { x: 0, y: speed });
    });
    if (reduced) for (let i = 0; i < 900; i++) Engine.update(engine, STEP);   // reduced motion: the pile, already settled

    // Each frame: a step of the physics, then every ball moved to its body (the eyes never turn). A ball that got out
    // somehow drops back in from the top. Once nothing has moved for half a second the loop sleeps until it's woken
    let raf = 0, last = 0, rest = 0, onScreen = true, held = null, following = false;
    function render() {
      let moved = !!held;
      for (const b of balls) {
        const { x, y } = b.body.position, a = b.upright ? 0 : b.body.angle;
        if (b.last && Math.abs(x - b.last.x) < 0.1 && Math.abs(y - b.last.y) < 0.1 && Math.abs(a - b.last.a) < 0.002) continue;
        moved = true;
        b.last = { x, y, a };
        b.el.style.transform = `translate(${(x - b.r).toFixed(1)}px, ${(y - b.r).toFixed(1)}px)${a ? ` rotate(${a.toFixed(3)}rad)` : ''}`;
      }
      if (moved && following) look();
      return moved;
    }
    function keepIn() {
      for (const b of balls) {
        const { x, y } = b.body.position;
        if (x > -b.r && x < W + b.r && y < H + b.r && y > -5 * H) continue;
        Body.setPosition(b.body, { x: clamp(x, b.r, W - b.r), y: -b.r });
        Body.setVelocity(b.body, { x: 0, y: 0 });
      }
    }
    function frame(now) {
      raf = 0;
      Engine.update(engine, last ? clamp(now - last, 1, 2 * STEP) : STEP);
      last = now;
      keepIn();
      rest = render() ? 0 : rest + 1;
      if (onScreen && rest < 30) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    // The draw's bubble falls in first (.is-dropping, tailwind.css, 0.9s); the balls wait above the stage until it's down
    const hold = shelf && !reduced ? performance.now() + 900 : 0;
    if (hold) stage.parentElement.classList.add('is-dropping');
    function wake() {
      rest = 0;
      const wait = hold - performance.now();
      if (wait > 0) { setTimeout(wake, wait); return; }
      if (!raf && onScreen) raf = requestAnimationFrame(frame);
    }
    render();
    wake();
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
    }).observe(stage);

    // A hop straight up, high enough to clear `height` of the ball's own radii, with a little sideways and spin
    // A ball with others resting on it can't jump out from under them, so it jumps on its own, in front of them and
    // back into its place (.is-hop, tailwind.css: --hop is the height in its radii); one in the open really jumps
    const covered = (ball) => engine.pairs.list.some(({ isActive, bodyA, bodyB }) => {
      const other = bodyA === ball.body ? bodyB : bodyB === ball.body ? bodyA : null;
      return isActive && other && !other.isStatic && other.position.y < ball.body.position.y - ball.r / 2;
    });
    function hop(ball, height, spin) {
      ball.hopAt = performance.now();
      if (covered(ball)) {
        ball.el.style.setProperty('--hop', height);
        ball.el.classList.remove('is-hop');
        void ball.el.offsetWidth;   // so the jump starts over if it's still going
        ball.el.classList.add('is-hop');
        return;
      }
      const v = Math.sqrt(2 * fall * height * ball.r);
      Body.setVelocity(ball.body, { x: ball.body.velocity.x * 0.5 + (Math.random() - 0.5) * v * 0.3, y: -v });
      Body.setAngularVelocity(ball.body, (Math.random() - 0.5) * spin);
      wake();
    }

    // Playing. A press on a ball picks it up: a spring from the pointer to the spot it was taken by, so it swings,
    // drags and flies off when let go. A press let go quickly where it started is a click: a kick. Fingers on the
    // empty stage still scroll the page (tailwind.css: touch-action on the balls only).
    let played = false, moveAt = 0, mx = 0, my = 0;
    const at = (e) => {
      const s = stage.getBoundingClientRect();
      return { x: e.clientX - s.left, y: e.clientY - s.top };
    };
    stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const p = at(e), ball = byEl.get(e.target.closest('.drop__ball'));
      if (!ball) return;
      e.preventDefault();
      const { body } = ball;
      const spring = Constraint.create({
        pointA: p, bodyB: body, pointB: { x: p.x - body.position.x, y: p.y - body.position.y },
        length: 0, stiffness: 0.2, damping: 0.1
      });
      Composite.add(engine.world, spring);
      held = { ball, spring, id: e.pointerId, ...p, t: performance.now(), moved: false };
      played = true;
      stage.classList.add('is-holding');
      stage.setPointerCapture(e.pointerId);
      wake();
    });
    stage.addEventListener('pointermove', (e) => {
      if (e.clientX !== mx || e.clientY !== my) { moveAt = performance.now(); mx = e.clientX; my = e.clientY; }
      if (!held || e.pointerId !== held.id) return;
      const p = at(e);
      held.spring.pointA = p;
      if (Math.hypot(p.x - held.x, p.y - held.y) > 6) held.moved = true;
      wake();
    });
    function release(e) {
      if (held?.id !== e.pointerId) return;
      Composite.remove(engine.world, held.spring);
      stage.classList.remove('is-holding');
      if (e.type === 'pointerup' && !held.moved && performance.now() - held.t < 400) kick(held.ball);
      held = null;
      wake();
    }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);

    function kick(ball) {
      hop(ball, KICK, 0.4);
      if (ball.eyes) blink();
    }

    // The hint: a ball hops when the pointer comes over it (a mouse that's really moving, not a ball rolling under a
    // resting one); with reduced motion, only playing moves them
    stage.addEventListener('pointerover', (e) => {
      if (reduced || held || e.pointerType !== 'mouse' || performance.now() - moveAt > 100) return;
      const el = e.target.closest('.drop__ball');
      const ball = byEl.get(el);
      if (!ball || el.contains(e.relatedTarget) || performance.now() - ball.hopAt < HOP_AGAIN) return;
      hop(ball, HOP, 0.12);
    });
    // Touch screens have no hover: a ball hops by itself now and then, while the stage is on screen, until it's played with
    if (!reduced && !matchMedia('(hover: hover)').matches) {
      (function nudge() {
        setTimeout(() => {
          if (played) return;
          if (onScreen && !held) hop(balls[Math.floor(Math.random() * balls.length)], HOP, 0.12);
          nudge();
        }, NUDGE);
      })();
    }

    // When the stage changes size: the walls move, every ball scales with it and keeps its place, the pile on the floor
    new ResizeObserver(() => {
      const w0 = W, h0 = H, u0 = unit;
      measure();
      if (W === w0 && H === h0) return;
      fence();
      const k = unit / u0;
      for (const b of balls) {
        const { x, y } = b.body.position;
        if (k !== 1) Body.scale(b.body, k, k);
        b.r = b.body.circleRadius;
        b.el.style.setProperty('--ball', `${2 * b.r}px`);
        Body.setPosition(b.body, { x: clamp((x * W) / w0, b.r, W - b.r), y: Math.min(H - (h0 - y) * k, H - b.r) });
        b.last = null;
      }
      render();
      wake();
    }).observe(stage);
    if (shelf) new ResizeObserver(() => { fence(); wake(); }).observe(shelf);   // the words rewrap (fonts, width): the shelf follows

    // The eyes: they blink now and then and, on mouse screens, watch the pointer while it's over the hero
    const eyesBall = balls.find((b) => b.eyes);
    const eyes = eyesBall?.el.querySelector('.eyes');
    function blink() {
      eyes?.classList.add('is-blink');
      setTimeout(() => eyes?.classList.remove('is-blink'), 140);
    }
    if (!eyes || reduced) return;
    (function blinks() {
      setTimeout(() => {
        if (onScreen && !document.hidden) blink();
        blinks();
      }, 2000 + Math.random() * 3000);
    })();
    const hero = stage.closest('section');
    if (!hero || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let px = 0, py = 0, lookRaf = 0;
    function look() {
      lookRaf = 0;
      const box = eyes.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2), dy = py - (box.top + box.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;   // nearer than 160px: less far off-centre
      eyes.style.setProperty('--look-x', (dx * k * PUPIL_TRAVEL.x).toFixed(2));
      eyes.style.setProperty('--look-y', (dy * k * PUPIL_TRAVEL.y).toFixed(2));
    }
    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!following) { following = true; delete eyes.dataset.look; }   // «at you» sets each pupil itself, so it goes while they follow
      px = e.clientX; py = e.clientY;
      lookRaf ||= requestAnimationFrame(look);
    });
    hero.addEventListener('pointerleave', () => {
      following = false;
      eyes.dataset.look = 'you';
      eyes.style.removeProperty('--look-x');
      eyes.style.removeProperty('--look-y');
    });
  }
})();

/* ============================================================
   02 · Sub nav («Դասընթացներ»)
   CSS opens it on hover / focus. Here: click pins it open (touch),
   and picking a link, Escape or an outside click closes it — .is-closed
   overrides hover/focus until the pointer or focus leaves the item.
   ============================================================ */
(function subnav() {
  const item = document.querySelector('.nav__item');
  if (!item) return;
  const trigger = item.querySelector('.nav__trigger');
  const desktop = matchMedia('(width >= 64rem)');   // = Tailwind lg; below it the sub nav is an accordion in the mobile menu

  const isShown = () => !item.classList.contains('is-closed') && item.matches(':hover, :focus-within, .is-open');
  const sync = () => trigger.setAttribute('aria-expanded', String(isShown()));
  const close = () => { item.classList.remove('is-open'); item.classList.add('is-closed'); sync(); };
  const reset = () => { item.classList.remove('is-closed'); sync(); };

  trigger.addEventListener('click', () => {
    if (item.classList.contains('is-open')) return close();
    item.classList.remove('is-closed');
    item.classList.add('is-open');
    sync();
  });
  item.querySelectorAll('.subnav a').forEach((a) => a.addEventListener('click', () => { close(); a.blur(); }));
  item.addEventListener('mouseenter', sync);
  item.addEventListener('mouseleave', () => { if (!item.contains(document.activeElement)) reset(); else sync(); });
  item.addEventListener('focusin', sync);
  // Focus leaving un-pins the menu; .is-closed is only lifted if the pointer isn't still on it
  // (after a link click it is, and hover would reopen it; mouseleave lifts it later).
  item.addEventListener('focusout', (e) => {
    if (!desktop.matches || item.contains(e.relatedTarget)) return;
    item.classList.remove('is-open');
    if (!item.matches(':hover')) reset(); else sync();
  });
  document.addEventListener('keydown', (e) => {
    if (desktop.matches && e.key === 'Escape' && isShown()) { close(); trigger.focus(); }
  });
  document.addEventListener('click', (e) => {
    if (desktop.matches && !item.contains(e.target) && item.classList.contains('is-open')) { item.classList.remove('is-open'); sync(); }
  });
})();

/* ============================================================
   02 · Mobile menu (below lg)
   The burger opens .nav__links as a panel under the pill. Picking a link,
   Escape, tapping the scrim or growing to desktop width closes it.
   ============================================================ */
(function mobileMenu() {
  const wrap = document.querySelector('.nav-wrap');
  const burger = wrap?.querySelector('.nav__burger');
  if (!burger) return;
  const scrim = document.querySelector('.nav-scrim');
  const courses = wrap.querySelector('.nav__item');

  function setOpen(open) {
    if (!open && !wrap.classList.contains('is-menu-open')) return;   // not open (e.g. desktop): leave the sub nav's state alone
    wrap.classList.toggle('is-menu-open', open);
    document.body.classList.toggle('is-menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    if (!open && courses) {   // fold the courses accordion back up for next time
      courses.classList.remove('is-open', 'is-closed');
      courses.querySelector('.nav__trigger').setAttribute('aria-expanded', 'false');
    }
  }

  burger.addEventListener('click', () => setOpen(!wrap.classList.contains('is-menu-open')));
  scrim?.addEventListener('click', () => setOpen(false));
  wrap.querySelectorAll('.nav__links a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.classList.contains('is-menu-open')) { setOpen(false); burger.focus(); }
  });
  matchMedia('(width >= 64rem)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
})();

/* ============================================================
   01b · RAFFLE BAR — --bar-h follows the band's height, so the page, the
   nav and anchor jumps sit under it
   ============================================================ */
(function raffleBar() {
  const bar = document.querySelector('.raffle-bar');
  if (!bar) return;
  const measure = () => document.documentElement.style.setProperty('--bar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  new ResizeObserver(measure).observe(bar);
  measure();
})();

/* ============================================================
   01 / 04 · Scroll state
   After the page is scrolled: the orange announcement bar slides down out
   of view and the webinar bar appears in its place at the bottom, and the
   floating buttons (12) come in with it.
   ============================================================ */
(function scrollState() {
  const promo = document.querySelector('.promo');
  const topbar = document.querySelector('.topbar');
  const raffle = document.querySelector('.raffle-bar');
  const fabs = document.querySelector('.fabs');
  const THRESHOLD = 80;
  const NUDGE = 6;   // px of scroll in one direction before the nav goes or comes back (no flicker on a wobble)
  let scrolled = null, lastY = window.scrollY;
  // A nav link's own jump (#packages etc.) is not the reader scrolling down, so the nav stays put until it lands
  // The jump ends once the page has stopped moving (a long smooth scroll can take over a second)
  let anchorJump = false, anchorIdle = 0;
  const endAnchorJump = () => { anchorJump = false; clearTimeout(anchorIdle); };
  const idleAfter = (ms) => { clearTimeout(anchorIdle); anchorIdle = setTimeout(endAnchorJump, ms); };
  document.querySelectorAll('.nav__links a[href^="#"]').forEach((a) => a.addEventListener('click', () => {
    anchorJump = true;
    idleAfter(8000);   // safety net if the page never moves
  }));
  window.addEventListener('scroll', () => { if (anchorJump) idleAfter(250); }, { passive: true });
  window.addEventListener('scrollend', endAnchorJump);

  function update() {
    const y = window.scrollY;
    // Desktop nav (tailwind.css · 02): away while scrolling down, back when scrolling up
    if (anchorJump || y <= THRESHOLD || y < lastY - NUDGE) document.body.classList.remove('is-nav-away');
    else if (y > lastY + NUDGE) document.body.classList.add('is-nav-away');
    if (Math.abs(y - lastY) > NUDGE || y <= THRESHOLD) lastY = y;

    const next = y > THRESHOLD;
    if (next === scrolled) return;
    scrolled = next;
    document.body.classList.toggle('is-scrolled', scrolled);
    if (promo) promo.inert = !scrolled;
    if (raffle) raffle.inert = !scrolled;
    if (fabs) fabs.inert = !scrolled;
    if (topbar) topbar.inert = scrolled;   // hidden bars can't be tabbed to
  }

  update();
  window.addEventListener('scroll', update, { passive: true });
})();

/* ============================================================
   02 · Nav call to action — comes in beside the pill once the hero's own «Ընտրել դասընթաց» is scrolled past, so the
   first screen asks once (body.is-past-hero-cta). It starts hidden (tailwind.css), so it never shows at load
   ============================================================ */
(function navCta() {
  const html = document.documentElement;
  const navCta = document.querySelector('.nav-cta');
  if (!navCta) return;
  const past = (yes) => {
    document.body.classList.toggle('is-past-hero-cta', yes);
    navCta.inert = !yes;   // hidden, so not tabbable
  };
  let watch = null;
  const setup = () => {
    watch?.disconnect();
    const heroCta = document.querySelector(html.dataset.hero === 'b' ? '.story-hero__actions .btn' : '.hero__actions .btn, .course-hero__actions .btn, .promo-hero__actions .btn');   // the hero on show (A/B test; a course page's own hero; the 28-day page's)
    if (!heroCta || !('IntersectionObserver' in window)) { past(true); return; }
    // Past = above the screen; below it (a short screen at load) still counts as not reached
    watch = new IntersectionObserver(([entry]) => past(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    watch.observe(heroCta);
  };
  setup();
  new MutationObserver(setup).observe(html, { attributes: true, attributeFilter: ['data-hero'] });   // kept from the A/B test (off since Oct 2026): a hero switched after load still sets up
})();

/* ============================================================
   02 · Nav gift button — «Նվեր քարտեր» is Primary (Blue). Over the Blue hero (aigraget.html) that would vanish into the
   ground, so while the hero is behind it the button takes the page's own white call-to-action look (.btn--white, as the
   hero's «Ավելին»), and goes back to Primary once the hero has scrolled past the nav
   ============================================================ */
(function navGift() {
  const btn = document.querySelector('.nav-gift');
  const hero = document.querySelector('.story-hero--blue');
  const wrap = document.querySelector('.nav-wrap');
  const pill = document.querySelector('.nav-wrap .nav');
  if (!btn || !hero || !wrap || !pill) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    // the bar's resting middle line (not the button's own position: the bar slides away on scroll)
    const y = parseFloat(getComputedStyle(wrap).top) + pill.offsetHeight / 2;
    const { top, bottom } = hero.getBoundingClientRect();
    const onBlue = top < y && bottom > y;
    btn.classList.toggle('btn--white', onBlue);
    btn.classList.toggle('btn--primary', !onBlue);
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  update();
})();

/* ============================================================
   03c · Hero CTA — a click on the hero's call to action goes to window.dataLayer with the hero the visitor saw (Hero B
   for everyone since the A/B test ended; the <head> script pushes which); a team preview of Hero A (?hero=a) is
   marked hero_preview, to leave out of the results
   ============================================================ */
(function heroTest() {
  const preview = new URLSearchParams(location.search).has('hero');
  // Both heroes are listened to; only the one on show can be clicked (the A/B tool may switch the hero after load)
  [['b', '.story-hero__actions .btn'], ['a', '.hero__actions .btn']].forEach(([variant, selector]) => {
    document.querySelector(selector)?.addEventListener('click', () => {
      (window.dataLayer = window.dataLayer || []).push({ event: 'hero_cta_click', hero_variant: variant, hero_preview: preview });
    });
  });
})();

/* ============================================================
   03e · FALLING TOOLS IN THE CARDS (.fall, 28-day-landing.html) — each card's tools drop in as white discs once, the
   first time the card is on screen, and pile up at the top of the card. Then they're a toy, as Hero B's balls (03 B):
   a drag picks one up and throws it, a tap or a click kicks it up, the mouse coming over it makes it hop; touch screens
   get a hop now and then until the first touch. If the card changes size (a rotated phone, a resized window) the discs
   scale to the new room and stay inside it. Matter.js, as 03 B; the loop sleeps once everything is still or off screen.
   Reduced motion: already landed. Without the library they sit side by side at the stage's foot (.is-still)
   ============================================================ */
(function fallCards() {
  const stages = [...document.querySelectorAll('.fall')];
  if (!stages.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let touched = false;
  const lib = document.createElement('script');
  lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js';
  lib.onload = () => stages.forEach((stage) => {
    try { setup(stage); } catch (err) { stage.classList.remove('is-live'); stage.classList.add('is-still'); throw err; }
  });
  lib.onerror = () => stages.forEach((stage) => stage.classList.add('is-still'));
  document.head.append(lib);

  function setup(stage) {
    const { Engine, Composite, Bodies, Body } = Matter;
    const STEP = 1000 / 60;
    const HOP = 0.9, KICK = 3.2;     // how high a hover hop and a tap kick go, in the disc's radii
    const HOP_AGAIN = 600;           // ms before the same disc hops for the pointer again
    const NUDGE = 3500;              // touch screens: ms between the hint hops
    const FEEL = { restitution: 0.5, friction: 0.05, frictionAir: 0.012, density: 0.001 };
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const els = [...stage.querySelectorAll('.fall__ball')];
    const card = stage.closest('.can28__card') || stage.parentElement;
    const engine = Engine.create({ gravity: { x: 0, y: 1 } });
    const fall = engine.gravity.y * engine.gravity.scale * STEP ** 2;   // what gravity adds to the speed each step (px)
    let W = 0, H = 0, R = 0, items = [], walls = [], raf = 0, rest = 0, last = 0, held = null, onScreen = false, dropped = false;
    const hopAt = els.map(() => 0);
    stage.classList.add('is-live');
    els.forEach((el) => { el.style.transform = 'translate(0, -999px)'; });

    // big discs, side by side across the card, never taller than its room
    const sizeR = () => Math.min(W / (els.length * 2 + 0.6), H * 0.45, 76);
    // the floor is the stage's foot; the side walls reach far above it, so the discs fall in over the card's top edge
    function fence() {
      Composite.remove(engine.world, walls);
      const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.1, restitution: 0.4 });
      walls = [wall(W / 2, H + 100, W + 400, 200), wall(-100, -2 * H, 200, 6 * H), wall(W + 100, -2 * H, 200, 6 * H)];
      Composite.add(engine.world, walls);
    }
    function measure() { W = stage.clientWidth; H = stage.clientHeight; }
    // the card changed size: new walls, the discs scaled to the new room and kept inside it
    function refit() {
      if (!items.length) return;
      measure();
      const r = sizeR(), k = r / R;
      fence();
      for (const it of items) {
        if (Math.abs(k - 1) > 0.01) Body.scale(it.b, k, k);
        it.r = r;
        it.el.style.setProperty('--ball', `${2 * r}px`);
        Body.setPosition(it.b, { x: clamp(it.b.position.x, r, W - r), y: Math.min(it.b.position.y, H - r) });
      }
      R = r;
      render();
      wake();
    }
    function drop() {
      measure();
      R = sizeR();
      fence();
      const top = stage.offsetTop - card.offsetTop;   // the room above the stage, up to the card's top edge
      items = els.map((el, i) => {
        el.style.setProperty('--ball', `${2 * R}px`);
        const x = clamp(W * ((i + 0.5) / els.length) + (Math.random() - 0.5) * R * 0.6, R, W - R);
        const b = Bodies.circle(x, -top - R * (1.2 + i * 1.6), R, FEEL);
        Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.08);
        Composite.add(engine.world, b);
        return { el, b, r: R };
      });
      if (reduced) for (let i = 0; i < 600; i++) Engine.update(engine, STEP);
      render();
      wake();
      els.forEach(play);
    }
    function render() {
      let moved = !!held;
      for (const { el, b, r } of items) {
        const t = `translate(${(b.position.x - r).toFixed(1)}px, ${(b.position.y - r).toFixed(1)}px) rotate(${b.angle.toFixed(3)}rad)`;
        if (el.style.transform !== t) { moved = true; el.style.transform = t; }
      }
      return moved;
    }
    function keepIn() {   // a disc thrown out somehow drops back in from the top
      for (const { b, r } of items) {
        const { x, y } = b.position;
        if (x > -r && x < W + r && y < H + r) continue;
        Body.setPosition(b, { x: clamp(x, r, W - r), y: -r });
        Body.setVelocity(b, { x: 0, y: 0 });
      }
    }
    function frame(now) {
      raf = 0;
      Engine.update(engine, last ? clamp(now - last, 1, 2 * STEP) : STEP);
      last = now;
      keepIn();
      rest = render() ? 0 : rest + 1;
      if (onScreen && rest < 30) raf = requestAnimationFrame(frame); else last = 0;
    }
    function wake() { rest = 0; if (!raf && onScreen) raf = requestAnimationFrame(frame); }
    // straight up, high enough to clear k of its own radii, with a little sideways and spin
    function jump(i, k) {
      const { b, r } = items[i];
      hopAt[i] = performance.now();
      Body.setVelocity(b, { x: (Math.random() - 0.5) * 3, y: -Math.sqrt(2 * fall * Math.max(r, 40) * k) });
      Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.25);
      wake();
    }
    function play(el, i) {
      let prev = null;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        touched = true;
        el.setPointerCapture(e.pointerId);
        held = { i, x: e.clientX, y: e.clientY, moved: false };
        prev = { x: e.clientX, y: e.clientY, t: performance.now() };
        el.classList.add('is-held');
        wake();
      });
      el.addEventListener('pointermove', (e) => {
        if (!held || held.i !== i) return;
        if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 6) held.moved = true;
        if (!held.moved) return;
        const box = stage.getBoundingClientRect(), now = performance.now(), dt = Math.max(now - prev.t, 1), { b, r } = items[i];
        Body.setPosition(b, { x: clamp(e.clientX - box.left, r, W - r), y: Math.min(e.clientY - box.top, H - r) });
        Body.setVelocity(b, { x: ((e.clientX - prev.x) / dt) * STEP, y: ((e.clientY - prev.y) / dt) * STEP });   // let go, it keeps this speed: a throw
        prev = { x: e.clientX, y: e.clientY, t: now };
        wake();
      });
      const up = () => {
        if (!held || held.i !== i) return;
        if (!held.moved) jump(i, KICK);   // a tap or a click: a kick
        held = null;
        el.classList.remove('is-held');
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      if (mouse) el.addEventListener('pointerenter', () => { if (!held && performance.now() - hopAt[i] > HOP_AGAIN) jump(i, HOP); });
    }
    new ResizeObserver(refit).observe(stage);
    new IntersectionObserver(([e]) => {
      onScreen = e.intersectionRatio >= 0.6;
      if (onScreen && !dropped) { dropped = true; drop(); }
      else if (onScreen) wake();
    }, { threshold: [0, 0.6] }).observe(card);
    if (!mouse && !reduced) setInterval(() => {
      if (!touched && dropped && onScreen && !held) jump(Math.floor(Math.random() * items.length), HOP);
    }, NUDGE);
  }
})();

/* ============================================================
   03d · CAROUSEL (.carousel, 28-day.html) — one slide at a time, ‹ › and the dots, a swipe on touch (the slides follow
   the finger and snap; ‹ › and the dots slide too), the arrow keys when it has focus; it loops round both ways. The
   slides sit side by side as a track (--slide-x on each); below lg the ones either side peek in past the frame's edge
   (tailwind.css · --peek-out), a hint to swipe. A clip plays once while it's the slide on show, holds its last frame
   and then moves on to the next slide; swiped away, it pauses, and picks up where it stopped when it comes back
   ============================================================ */
(function carousels() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const HOLD = 800;   // ms a finished clip holds its last frame before the next slide comes in
  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const slides = [...root.querySelectorAll('.carousel__slide')];
    const dots = [...root.querySelectorAll('.carousel__dot')];
    const n = slides.length;
    if (n < 2) return;
    let index = 0;
    let busy = false;   // a move is animating: input waits for it
    let dragging = false;
    const wrap = (k) => (k + n) % n;
    const step = () => root.clientWidth + (parseFloat(getComputedStyle(root).columnGap) || 0);
    // Lays the track out with the current slide `dx` px off centre; `dir` says which way the far slide sits (n even)
    const layout = (dx = 0, dir = 1) => {
      const w = step();
      slides.forEach((slide, k) => {
        let d = wrap(k - index);
        if (d > n / 2 || (d === n / 2 && dir < 0)) d -= n;
        const x = d * w + dx;
        const sliding = root.classList.contains('is-sliding');
        slide.hidden = Math.abs(x) >= 2 * w && !(sliding && !slide.hidden);   // the current one, its neighbours, the next-but-one during a move; one sliding out stays till the end
        slide.classList.toggle('is-peer', Math.abs(x) > w / 2);   // the one nearest the centre is on show (full strength), the rest peek
        slide.toggleAttribute('inert', d !== 0);   // the peeking ones are a hint, not content
        slide.style.setProperty('--slide-x', `${x}px`);
      });
    };
    // Play / pause, as in Instagram / Facebook clips: a clip plays by itself; a tap on it pauses it, and a big see-through
    // play button shows in its middle (.carousel__play.is-shown) until a tap plays it again. A paused clip doesn't move on.
    // The button stays in the tab order on a clip's slide (keyboard: it shows when focused)
    const playBtn = root.querySelector('[data-play]');
    let pending = false;   // a play() on its way: no play button flashing up meanwhile
    const seen = new Set();   // clips that have been on show once
    const syncPlay = () => {
      if (!playBtn) return;
      const clip = slides[index];
      playBtn.hidden = !(clip instanceof HTMLVideoElement);
      if (playBtn.hidden) return;
      const paused = (clip.paused || clip.ended) && !pending;
      playBtn.classList.toggle('is-shown', paused);
      playBtn.setAttribute('aria-label', paused ? 'Միացնել' : 'Դադարեցնել');
    };
    const play = (clip) => {
      pending = true;
      clip.play().catch(() => {}).finally(() => { pending = false; syncPlay(); });
    };
    const toggleClip = () => {
      const clip = slides[index];
      if (!(clip instanceof HTMLVideoElement)) return;
      clearTimeout(holdTimer);
      if (clip.paused || clip.ended) play(clip);
      else clip.pause();
    };
    playBtn?.addEventListener('click', toggleClip);
    const playCurrent = () => {
      slides.forEach((slide, k) => {
        if (!(slide instanceof HTMLVideoElement)) return;
        if (k !== index) { slide.pause(); return; }
        if (!seen.has(slide)) { seen.add(slide); play(slide); }   // the first time on show it plays by itself;
        // back again after a swipe it waits, paused where it stopped, with the play button up: a tap plays it
      });
    };
    let holdTimer = null;
    const show = (k) => {
      clearTimeout(holdTimer);
      index = wrap(k);
      layout();
      dots.forEach((dot, j) => dot.setAttribute('aria-current', j === index ? 'true' : 'false'));
      playCurrent();
      syncPlay();
    };
    // Ends a move: `dir` 1 = to the next slide, −1 = to the previous; commit false = back to where it was
    const settle = (dir, commit) => {
      if (reduceMotion.matches) { show(commit ? index + dir : index); return; }
      if (playBtn) playBtn.hidden = true;   // the play button belongs to the clip on show: gone the moment a move starts
      busy = true;
      root.classList.add('is-sliding');
      requestAnimationFrame(() => layout(commit ? -dir * step() : 0, dir));
      const current = slides[index];
      const done = () => {
        clearTimeout(timer);
        current.removeEventListener('transitionend', done);
        root.classList.remove('is-sliding');
        busy = false;
        show(commit ? index + dir : index);
      };
      const timer = setTimeout(done, 500);
      current.addEventListener('transitionend', done);
    };
    const go = (k) => {
      if (busy) return;
      const target = wrap(k);
      if (target === index) return;
      const dir = k > index ? 1 : -1;   // ‹ and a left swipe come in from the left, the rest from the right
      if (reduceMotion.matches || target !== wrap(index + dir)) { show(target); return; }   // a dot further away: straight there
      settle(dir, true);
    };
    root.querySelectorAll('[data-prev]').forEach((btn) => btn.addEventListener('click', () => go(index - 1)));   // in the pill, and beside the frame on desktop
    root.querySelectorAll('[data-next]').forEach((btn) => btn.addEventListener('click', () => go(index + 1)));
    dots.forEach((dot, k) => dot.addEventListener('click', () => {
      if (busy || k === index) return;
      const fwd = wrap(k - index);
      if (fwd === 1) go(index + 1);
      else if (fwd === n - 1) go(index - 1);
      else show(k);
    }));
    // A clip that ends holds its last frame, then the next slide comes in (not while a finger is on the screen; not after the last slide)
    slides.forEach((slide, k) => {
      if (!(slide instanceof HTMLVideoElement)) return;
      slide.loop = false;
      if (slide.poster) slide.style.setProperty('--poster', `url("${slide.poster}")`);
      ['play', 'pause', 'ended'].forEach((type) => slide.addEventListener(type, () => { if (k === index) syncPlay(); }));
      slide.addEventListener('click', () => { if (k === index) toggleClip(); });   // a tap on the clip (a swipe fires no click)
      slide.addEventListener('ended', () => {
        if (k !== index) return;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => { if (k === index && !dragging && index < n - 1) go(index + 1); }, HOLD);   // the last slide's clip stays on its last frame: no jump back to the start
      });
    });
    // Touch: the slides follow the finger and snap. On the 28-day page the whole first screen takes the swipe (people
    // swipe the screen, not just the picture); an up / down move stays the page's scroll (touch-action: pan-y)
    const area = root.closest('.promo-hero') || root;
    let start = null;   // { x, y, axis: null | 'x' | 'y', dx, t }
    const EDGE = 24;   // px at each screen edge where iOS Safari starts its own back / forward swipe
    let dragEnded = 0;   // when the last sideways drag ended: the click that follows it is not a tap
    area.addEventListener('touchstart', (e) => {
      if (busy || e.touches.length > 1) { start = null; return; }
      const x = e.touches[0].clientX;
      // A swipe from the very edge would page the browser back or forward (to /aigraget, say) instead of the slides
      if ((x < EDGE || x > window.innerWidth - EDGE) && !e.target.closest('a, button') && e.cancelable) e.preventDefault();
      start = { x, y: e.touches[0].clientY, axis: null, dx: 0, t: performance.now() };
    }, { passive: false });
    // A swipe that starts or ends on «Ուզում եմ» (or any link) never opens it
    area.addEventListener('click', (e) => {
      if (performance.now() - dragEnded < 400) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    area.addEventListener('touchmove', (e) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!start.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (start.axis === 'x') { dragging = true; clearTimeout(holdTimer); if (playBtn) playBtn.hidden = true; }
      }
      if (start.axis !== 'x') return;
      if (e.cancelable) e.preventDefault();
      start.dx = dx;
      layout(dx, dx < 0 ? 1 : -1);
    }, { passive: false });
    const end = () => {
      if (!start) return;
      const { axis, dx, t } = start;
      start = null;
      dragging = false;
      if (axis !== 'x' || !dx) return;
      dragEnded = performance.now();
      const fast = Math.abs(dx) / (performance.now() - t) > 0.4;   // a flick counts however short
      settle(dx < 0 ? 1 : -1, Math.abs(dx) > root.clientWidth / 4 || (fast && Math.abs(dx) > 20));
    };
    area.addEventListener('touchend', end);
    area.addEventListener('touchcancel', end);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'ArrowRight') go(index + 1);
    });
    window.addEventListener('resize', () => { if (!busy && !dragging) layout(); });
    show(0);
  });
})();

/* 28-day page: the call to action keeps the ad's utm_* params on its way to the course page, and its click goes to
   window.dataLayer (promo28_cta_click), as the heroes' do */
(function promo28Cta() {
  const cta = document.querySelector('.promo-hero__actions .btn');
  if (!cta) return;
  const utm = [...new URLSearchParams(location.search)].filter(([key]) => key.startsWith('utm_'));
  if (utm.length) {
    const url = new URL(cta.getAttribute('href'), location.href);
    utm.forEach(([key, value]) => url.searchParams.set(key, value));
    cta.href = url.pathname + url.search + url.hash;
  }
  cta.addEventListener('click', () => { (window.dataLayer = window.dataLayer || []).push({ event: 'promo28_cta_click' }); });
})();

/* ============================================================
   12 · Back to top
   The last floating button shows once the first screen is scrolled
   past (body.is-past-fold) and scrolls back up; focus goes to the logo
   so keyboard users aren't left on a button that just hid itself.
   ============================================================ */
(function backToTop() {
  const btn = document.querySelector('.fab--top');
  if (!btn) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let past = null;

  function update() {
    const next = window.scrollY > window.innerHeight;
    if (next === past) return;
    past = next;
    document.body.classList.toggle('is-past-fold', past);
  }

  update();
  window.addEventListener('scroll', update, { passive: true });
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    document.querySelector('.nav__logo')?.focus({ preventScroll: true });
  });
})();

/* ============================================================
   12b · Contact group
   Phone / Telegram / WhatsApp sit behind one contact button, which
   opens them as one group and stays outside it as the ✕ that closes it.
   Below 1280px the webinar bar folds into an icon-only CTA at the start
   of the row while the group is open (body.is-contact-open).
   ============================================================ */
(function contactGroup() {
  const trigger = document.querySelector('.fab--contact');
  const actions = [...document.querySelectorAll('.fab-group .fab')];
  const promoBtn = document.querySelector('.promo__btn');
  if (!trigger || !actions.length) return;

  function setOpen(open) {
    document.body.classList.toggle('is-contact-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Փակել կապի կոճակները' : 'Կապ');
  }

  trigger.addEventListener('click', () => setOpen(!document.body.classList.contains('is-contact-open')));
  actions.forEach((action) => action.addEventListener('click', () => setOpen(false)));
  promoBtn?.addEventListener('click', () => setOpen(false));
  window.addEventListener('scroll', () => {
    if (!document.body.classList.contains('is-scrolled')) setOpen(false);
  }, { passive: true });

  setOpen(false);
})();

/* ============================================================
   05 / 06 · Slider arrows for the learn tiles and teacher cards
   ============================================================ */
(function cardSliders() {
  const sliders = [
    { row: '.teachers__row', arrows: '.teachers .teachers__arrow', item: '.teacher' },
    { row: '.quotes__row', arrows: '.quotes .teachers__arrow', item: '.quote' },   // the reviews (05f), same arrows
    // the home page's courses (05b): two blocks, each its own row and arrows; the arrows hide when the row has nothing to scroll
    { scope: '.pricing__group', row: '.packages--row', arrows: '.teachers__arrow', item: ':scope > :not([hidden])', hideIdle: true, dots: '.packages__dots' },
  ];

  const found = sliders.flatMap(({ scope, row, arrows, ...rest }) => scope
    ? [...document.querySelectorAll(scope)].map((el) => ({ row: el.querySelector(row), arrows: el.querySelectorAll(arrows), ...rest, dots: rest.dots && el.querySelector(rest.dots) }))
    : [{ row: document.querySelector(row), arrows: document.querySelectorAll(arrows), ...rest }]);

  found.forEach(({ row, arrows, item, hideIdle, dots }) => {
    if (!row || !arrows.length) return;

    // Phones: a dot a card, the one whose left edge is nearest the row's start is on (no dots when all fit)
    const cards = [...row.querySelectorAll(item)];
    const marks = dots ? cards.map(() => dots.appendChild(Object.assign(document.createElement('span'), { className: 'packages__dot' }))) : [];
    function mark() {
      if (!marks.length) return;
      const start = row.getBoundingClientRect().left + parseFloat(getComputedStyle(row).scrollPaddingLeft || 0);
      let on = 0, best = Infinity;
      cards.forEach((c, i) => { const d = Math.abs(c.getBoundingClientRect().left - start); if (d < best) { best = d; on = i; } });
      if (row.scrollLeft >= row.scrollWidth - row.clientWidth - 2) on = cards.length - 1;   // the end: the last one, even if it can't reach the start
      marks.forEach((m, i) => m.classList.toggle('is-on', i === on));
    }

    const step = () => {
      const card = row.querySelector(item);
      if (!card) return row.clientWidth * 0.8;
      const gap = parseFloat(getComputedStyle(row).columnGap || getComputedStyle(row).gap) || 0;
      return card.getBoundingClientRect().width + gap;
    };

    function update() {
      const max = row.scrollWidth - row.clientWidth - 2;
      arrows[0].disabled = row.scrollLeft <= 2;
      arrows[1].disabled = row.scrollLeft >= max;
      if (hideIdle) arrows[0].parentElement.hidden = max <= 0;   // everything in view: no arrows
      if (dots) dots.hidden = max <= 0;
      mark();
    }

    arrows.forEach((btn) => {
      btn.addEventListener('click', () => {
        row.scrollBy({ left: step() * Number(btn.dataset.dir), behavior: 'smooth' });
      });
    });
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
})();

/* ============================================================
   05b · PRO cards: the video plays only while the pointer (or the keyboard's focus) is on its card, and stops
   where it was when it leaves; at rest the card shows the poster. Touch screens and reduced motion keep the still.
   ============================================================ */
(function proHover() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.pro-card').forEach((card) => {
    const video = card.querySelector('video');
    if (!video) return;
    const play = () => { video.play().catch(() => {}); };
    const stop = () => { if (!card.matches(':hover, :focus-within')) video.pause(); };
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') play(); });
    card.addEventListener('pointerleave', stop);
    card.addEventListener('focusin', play);
    card.addEventListener('focusout', () => setTimeout(stop));
  });
})();

/* ============================================================
   05d · «Ի՞նչ սովորել» slider — the arrows step one view: forward to the first tile that isn't fully in view,
   back by as much. Arrows switch off at the ends.
   ============================================================ */
(function learnSlider() {
  const row = document.querySelector('.learn-grid');
  const arrows = [...document.querySelectorAll('.courses__arrow')];
  if (!row || !arrows.length) return;
  const cols = [...row.querySelectorAll('.learn-col')];
  const stops = () => cols.map((c) => row.scrollLeft + c.getBoundingClientRect().left - row.getBoundingClientRect().left);

  function update() {
    const max = row.scrollWidth - row.clientWidth - 2;
    arrows[0].disabled = row.scrollLeft <= 2;
    arrows[1].disabled = row.scrollLeft >= max;
  }
  arrows.forEach((btn) => btn.addEventListener('click', () => {
    const dir = Number(btn.dataset.dir), x = row.scrollLeft, all = stops();
    const colW = cols[0].getBoundingClientRect().width;
    const view = Math.max(colW, row.getBoundingClientRect().width - parseFloat(getComputedStyle(row).paddingRight));   // the page column
    const next = dir > 0
      ? all.find((p) => p + colW > x + view + 4)                        // the first tile not fully in view
      : [...all].reverse().find((p) => p <= Math.max(0, x - view) + 4) ?? 0;
    row.scrollTo({ left: next ?? row.scrollWidth });
  }));
  row.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

/* ============================================================
   08 · MISSION — the crowd: the brand's eyes drifting under «1,000,000 AI գրագետ հայ», each pair someone who
   learned. The row is built twice (the CSS drift moves it by half, so it loops seamlessly). Now and then a pair
   blinks or glances somewhere new; while the pointer is over the band, they all look at it (mouse screens only).
   It only works while the band is on screen, and stands still for reduced motion.
   ============================================================ */
(function missionCrowd() {
  const track = document.querySelector('.crowd__track');
  if (!track) return;
  const COUNT = 16;
  const LOOKS = ['left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right', null];   // null: at you
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };   // the brand's pupil oval (BRAND.md → Eyes)
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const look = (eyes, dir) => { if (dir) eyes.dataset.look = dir; else delete eyes.dataset.look; };

  for (let i = 0; i < COUNT; i++) { const eyes = makeEyes(); look(eyes, pick(LOOKS)); track.append(eyes); }
  [...track.children].forEach((eyes) => track.append(eyes.cloneNode(true)));
  const crowd = [...track.children];
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let onScreen = false, following = false;
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }).observe(track);

  (function blink() {
    setTimeout(() => {
      if (onScreen) {
        const eyes = pick(crowd);
        eyes.classList.add('is-blink');
        setTimeout(() => eyes.classList.remove('is-blink'), 140);
      }
      blink();
    }, 300 + Math.random() * 700);
  })();
  (function glance() {
    setTimeout(() => {
      if (onScreen && !following) look(pick(crowd), pick(LOOKS));
      glance();
    }, 400 + Math.random() * 900);
  })();

  const band = track.closest('section');
  if (!band || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let px = 0, py = 0, raf = 0;
  const follow = () => {
    raf = 0;
    crowd.forEach((eyes) => {
      const box = eyes.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2), dy = py - (box.top + box.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;
      eyes.style.setProperty('--look-x', (dx * k * PUPIL_TRAVEL.x).toFixed(2));
      eyes.style.setProperty('--look-y', (dy * k * PUPIL_TRAVEL.y).toFixed(2));
    });
  };
  band.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    following = true; px = e.clientX; py = e.clientY;
    raf ||= requestAnimationFrame(follow);
  });
  band.addEventListener('pointerleave', () => {
    following = false;
    crowd.forEach((eyes) => { eyes.style.removeProperty('--look-x'); eyes.style.removeProperty('--look-y'); });
  });
})();

/* ============================================================
   09 · REFERRAL — «Ստեղծել պրոմոկոդ» stays disabled until
   the email is valid and a code (2+ chars) follows AI_qez_
   ============================================================ */
(function promoForm() {
  const form = document.querySelector('.promo-form');
  if (!form) return;
  const email = form.elements.email;
  const code = form.elements.code;
  const submit = form.querySelector('button[type="submit"]');

  function update() {
    const cleaned = code.value.replace(/\s+/g, '');   // promo codes can't contain spaces
    if (cleaned !== code.value) code.value = cleaned;
    const ok = email.value.trim() !== '' && email.checkValidity() && cleaned.length >= 2;
    submit.disabled = !ok;
  }

  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();               // no backend yet
    if (submit.disabled) return;
  });
  update();
})();

// The 8 digits after +374, however people type them: «091 12 34 56» (the leading 0) and «+374 91 123456» count too.
// Shared by the 3-friends form (05d) and the contact form (12)
function armPhoneDigits(value) {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('374')) digits = digits.slice(3);
  if (digits.length === 9 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

/* ============================================================
   Modals · the pinned foot's edge — while more of the form is below (the dialog scrolls), the foot shows a soft
   shadow on its top edge (.modal__foot.is-more, tailwind.css), so it's clear the fields go on under it
   ============================================================ */
(function modalEdge() {
  document.querySelectorAll('dialog.modal').forEach((dialog) => {
    const check = () => dialog.querySelectorAll('.modal__foot').forEach((foot) => {
      foot.classList.toggle('is-more', dialog.scrollTop + dialog.clientHeight < dialog.scrollHeight - 1);
    });
    dialog.addEventListener('scroll', check, { passive: true });
    new ResizeObserver(check).observe(dialog);   // opened (0 → its size), the screen turned, a field grew
  });
})();

/* ============================================================
   05d · 3-FRIENDS FORM — «Գրանցվել ընկերներով» opens the popup
   (.modal, a native <dialog>: Escape closes it, focus stays inside).
   «Գրանցվել ընկերներով» stays disabled until every field is filled in:
   valid emails and 8 digits after +374 (a leading 0 or +374 typed again is fine). Front end only: the submit is
   the developer's (TODO: send it, then payment).
   ============================================================ */
(function friendsForm() {
  const dialog = document.getElementById('friends-form');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const submit = form.querySelector('button[type="submit"]');
  const phone = form.elements.phone1;

  const phoneDigits = () => armPhoneDigits(phone.value);

  function update() {
    const ok = Array.from(form.querySelectorAll('input')).every((input) => input.value.trim() !== '' && input.checkValidity());
    submit.disabled = !(ok && phoneDigits().length === 8);
  }

  const done = dialog.querySelector('[data-done]');

  // Sent: the confirmation takes the form's place. Closed (✕, «Փակել», Escape, backdrop): the empty form comes back
  function showDone(on) {
    form.hidden = on;
    done.hidden = !on;
    dialog.setAttribute('aria-labelledby', on ? 'friends-done-title' : 'friends-form-title');
    if (on) done.querySelector('.btn').focus();
  }
  dialog.addEventListener('close', () => {
    if (done.hidden) return;
    form.reset();
    showDone(false);
    update();
  });

  document.querySelectorAll('[data-open="friends-form"]').forEach((btn) => btn.addEventListener('click', () => dialog.showModal()));
  dialog.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });   // a click on the dimmed page around it

  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();               // no backend yet
    if (submit.disabled) return;
    // TODO (developer): send the three people (new FormData(form)) and their emails, and show the confirmation only once
    // that worked. Until then it shows straight away: nothing is sent yet.
    showDone(true);
  });
  update();
})();

/* ============================================================
   12 · CONTACT FORM (aigraget.html) — «Ունե՞ս հարցեր»: «Ուղարկել» stays disabled until every field is filled in (a name,
   8 digits after +374, a valid email). Sent, the confirmation takes the form's place (the card keeps its height) and
   the eyes by the title look at you. Front end only (TODO, developer: send new FormData(form), and show the confirmation once
   that worked; until then it shows straight away and nothing is sent)
   ============================================================ */
(function contactForm() {
  const form = document.querySelector('.contact__form');
  if (!form) return;
  const card = form.closest('.contact__card');
  const done = card.querySelector('[data-done]');
  const eyes = form.closest('.contact').querySelector('.contact__eyes .eyes');
  const submit = form.querySelector('button[type="submit"]');
  const { name, phone, email } = form.elements;

  function update() {
    submit.disabled = !(name.value.trim() !== '' && armPhoneDigits(phone.value).length === 8 && email.value.trim() !== '' && email.checkValidity());
  }

  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();               // no backend yet
    if (submit.disabled) return;
    card.style.minHeight = `${card.offsetHeight}px`;   // the card keeps its size: the page doesn't jump
    form.hidden = true;
    done.hidden = false;
    done.focus();
    if (eyes) eyes.dataset.look = 'you';
  });
  update();
})();

/* ============================================================
   12b · OFFER CALCULATOR (aigraget/team/) — how many people: the number, the slider (1–500) and the offer form's
   stepper (− number +) follow each other (a number over 500 keeps the slider at its end, «500+»); every [data-calc] shows the count and the estimate (count ×
   data-price, ֏). «Ստանալ կորպորատիվ առաջարկ» opens the offer form (#offer-form, a native <dialog>) with the estimate
   in its foot and hidden fields; its button stays disabled until every field is filled in (8 digits after +374, a
   valid email). Sent, the confirmation takes its place; closed, the empty form comes back. Front end only (TODO,
   developer: send new FormData(form) — name, position, phone, email, program, people — and show the confirmation once
   that worked; until then it shows straight away and nothing is sent)
   ============================================================ */
(function offerCalc() {
  const calc = document.querySelector('.calc');
  const dialog = document.getElementById('offer-form');
  if (!calc || !dialog) return;
  const number = calc.querySelector('.calc__number');
  const range = calc.querySelector('.calc__range');
  const price = Number(calc.dataset.price);
  const form = dialog.querySelector('form');
  const done = dialog.querySelector('[data-done]');
  const submit = form.querySelector('button[type="submit"]');
  const { name, position, phone, email, people } = form.elements;
  const money = (n) => `֏ ${n.toLocaleString('en-US')}`;
  const MAX = Number(number.max);

  // One count for the whole page: the calculator's box and slider, the offer form's stepper (− box +); each control sets
  // it, every [data-count] box, the slider, the − / + and every [data-calc] follow (the box being typed in is left alone)
  const counts = [...document.querySelectorAll('[data-count]')];
  const steps = [...document.querySelectorAll('[data-step]')];
  let count = 1;
  const clean = (v) => Math.min(MAX, Math.max(1, Math.round(Number(v)) || 1));
  function set(n, from = null) {
    count = n;
    counts.forEach((box) => { if (box !== from) box.value = n; });
    if (range !== from) range.value = Math.min(n, Number(range.max));   // over 500: the slider at its end, «500+»
    steps.forEach((btn) => { btn.disabled = Number(btn.dataset.step) < 0 ? n <= 1 : n >= MAX; });
    document.querySelectorAll('[data-calc="people"]').forEach((el) => { el.textContent = n; });
    document.querySelectorAll('[data-calc="total"]').forEach((el) => { el.textContent = money(n * price); });
    people.value = n;
  }

  range.addEventListener('input', () => set(Number(range.value), range));
  counts.forEach((box) => {
    box.addEventListener('input', () => { if (box.value !== '') set(clean(box.value), box); });   // mid-typing an empty box: wait for a number
    box.addEventListener('change', () => set(clean(box.value)));   // left empty or out of range: back to a real count
  });
  steps.forEach((btn) => btn.addEventListener('click', () => set(clean(count + Number(btn.dataset.step)))));
  set(clean(number.value));

  function update() {
    submit.disabled = !(name.value.trim() !== '' && position.value.trim() !== '' && armPhoneDigits(phone.value).length === 8 && email.value.trim() !== '' && email.checkValidity());
  }
  function showDone(on) {
    form.hidden = on;
    done.hidden = !on;
    dialog.setAttribute('aria-labelledby', on ? 'offer-done-title' : 'offer-form-title');
    if (on) done.querySelector('.btn').focus();
  }
  dialog.addEventListener('close', () => {
    if (done.hidden) return;
    form.reset();
    set(count);   // reset() put the stepper and the hidden count back to 1: the calculator's again
    showDone(false);
    update();
  });
  document.querySelectorAll('[data-open="offer-form"]').forEach((btn) => btn.addEventListener('click', () => dialog.showModal()));
  dialog.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });   // a click on the dimmed page around it
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();               // no backend yet
    if (submit.disabled) return;
    showDone(true);
  });
  update();
})();

/* ============================================================
   05 · «Ի՞նչ սովորել» tiles → the course card
   Each tile names the card that teaches it (data-pkg="master": the AI գրագետ
   card, the whole course). Wide screens: scroll to the card, name the topic
   in a banner inside it (.pkg-spot), and once the scroll lands spotlight it
   (.packages[data-spotlight]): it lifts. The spotlight ends when the card
   leaves the screen, or at once via the banner's ✕ (which also hides it).
   Stacked (below lg): just scroll to the card. (The fade / hover-back below
   is for a card that steps back; no card does at the moment.)
   ============================================================ */
(function learnSpotlight() {
  const tiles = document.querySelectorAll('a.learn-tile[data-pkg]');
  const packages = document.querySelector('.packages');
  if (!tiles.length || !packages) return;
  const notes = packages.querySelectorAll('.pkg-spot');
  const wide = matchMedia('(width >= 68.75rem)');   // = --breakpoint-lg: the three cards sit side by side
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const end = () => {
    delete packages.dataset.spotlight;
    packages.classList.remove('is-hover-ready');
  };
  const unlift = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) return;
    end();
    unlift.disconnect();
  });
  // The faded card comes back on hover only after a real mouse move (the cursor may have landed on it)
  const hoverReady = (e) => {
    if (!e.movementX && !e.movementY) return;
    packages.classList.add('is-hover-ready');
    removeEventListener('pointermove', hoverReady);
  };
  let landing = 0;

  tiles.forEach((tile) => tile.addEventListener('click', (e) => {
    const pkg = tile.dataset.pkg;
    const card = packages.querySelector(`.pkg--${pkg}`);
    if (!card) return;   // unknown package: let the link jump to #packages
    e.preventDefault();
    const heading = card.querySelector('.pkg__name');
    heading.tabIndex = -1;   // keyboard focus follows the scroll, so Tab continues at that card's «Գնել»
    heading.focus({ preventScroll: true });
    const behavior = reduceMotion.matches ? 'instant' : 'smooth';
    if (!wide.matches) { card.scrollIntoView({ behavior }); return; }

    const title = tile.querySelector('.learn-tile__title');
    card.querySelector('.pkg-spot__topic').textContent = title.dataset.topic || title.textContent;   // the full wording reads as a sentence
    notes.forEach((note) => { note.hidden = !card.contains(note); });   // one banner at a time
    end();   // replay the lift for a second tile
    packages.scrollIntoView({ behavior });

    const id = ++landing;
    const land = () => {
      if (id !== landing || packages.dataset.spotlight) return;
      packages.dataset.spotlight = pkg;
      unlift.observe(packages);
      addEventListener('pointermove', hoverReady);
    };
    addEventListener('scrollend', land, { once: true });
    setTimeout(land, 1000);   // no scrollend (older Safari, or nothing to scroll)
  }));

  // ✕ on a banner: hide it and end the spotlight, so every package is back at full strength
  notes.forEach((note) => note.querySelector('.dismiss')?.addEventListener('click', () => {
    landing++;   // a scroll that is still landing mustn't bring the spotlight back
    note.hidden = true;
    end();
    unlift.disconnect();
    removeEventListener('pointermove', hoverReady);
    note.closest('.pkg').querySelector('.pkg__name').focus({ preventScroll: true });   // the ✕ is gone; keep keyboard focus in its card
  }));
})();

/* ============================================================
   Brand shapes — shared by the bubble-shaped tiles (05c) and the hero's bubble button (03b)
   roundedOutline: a closed path through [x, y, radius] points, each corner rounded with a circle-like curve
   (radius 0 = sharp). shapeElement: cuts an element to that outline (clip-path) and adds a ring along it for
   keyboard focus (.shape-ring), since the clipped element loses its outline.
   ============================================================ */
function roundedOutline(pts) {
  const K = 0.5523, n = pts.length, parts = [];
  const f = (v) => v.map((c) => c.toFixed(1)).join(' ');
  pts.forEach(([x, y, rad], i) => {
    const [px, py] = pts[(i + n - 1) % n], [nx, ny] = pts[(i + 1) % n];
    const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y);
    const u1 = [(x - px) / l1, (y - py) / l1], u2 = [(nx - x) / l2, (ny - y) / l2];
    const k = Math.min(rad, l1 / 2, l2 / 2);
    const s = [x - u1[0] * k, y - u1[1] * k], e = [x + u2[0] * k, y + u2[1] * k];
    const c1 = [s[0] + u1[0] * k * K, s[1] + u1[1] * k * K], c2 = [e[0] - u2[0] * k * K, e[1] - u2[1] * k * K];
    parts.push(`${i ? 'L' : 'M'} ${f(s)} C ${f(c1)} ${f(c2)} ${f(e)}`);
  });
  return parts.join(' ') + ' Z';
}
function shapeElement(el, pts) {
  const d = roundedOutline(pts);
  el.style.clipPath = `path('${d}')`;
  let ring = el.querySelector(':scope > .shape-ring');
  if (!ring) {
    ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('class', 'shape-ring');
    ring.setAttribute('aria-hidden', 'true');
    ring.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    el.append(ring);
  }
  ring.firstChild.setAttribute('d', d);
  el.classList.add('is-shaped');
}
const canClip = 'clipPath' in document.documentElement.style;

// The brand bubble's outline (BRAND.md → Bubble construction) for a box W × H: rounded rectangles merged (outer
// corners 24, inner 12: the brand's 20 / 10 ratio at the site's card rounding), with, from `spec`, a straight angled
// tail or a stepped corner at a top corner ('tail-left' · 'step-left' · 'tail-right' · 'step-right') and a slit in the
// right side ('slit') where there's room. p: how far the cut is in (0 a plain rectangle, 1 the bubble, more = deeper);
// safe: the line every cut stays above (where the text starts). Shared by the learn tiles (05c) and the format cards (05k)
const BUBBLE = { R: 24, r: 12, TAIL: 22, SLIT: 12, INSET: 16 };
function bubblePoints(W, H, spec, { p = 1, safe = H } = {}) {
  const { R, r, TAIL, SLIT, INSET } = BUBBLE;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const has = (f) => (spec || '').split(' ').includes(f);
  const a = clamp(W * 0.3, 56, 150);
  const tFull = Math.min(clamp(H * 0.12, 28, 52), safe - 8);     // the cut's depth when the bubble is whole
  const t = Math.max(2, Math.min(tFull * p, safe - 8));           // …and right now (crop-in, hover)
  const tail = TAIL * Math.min(1, p);                             // the tail leans out as the cut goes in
  const s = Math.round(H * 0.38);
  const left = tFull >= 20 && (has('tail-left') ? 'tail' : has('step-left') ? 'step' : null);
  const right = tFull >= 20 && (has('tail-right') ? 'tail' : has('step-right') ? 'step' : null);
  const slit = has('slit') && s >= tFull + 2 * R && s + SLIT + 2 * R < safe;

  const pts = [];
  if (left) pts.push([0, t, R], [a, t, r], left === 'tail' ? [a - tail, 0, 0] : [a, 0, R]);
  else pts.push([0, 0, R]);
  if (right) pts.push(right === 'tail' ? [W - a + tail, 0, 0] : [W - a, 0, R], [W - a, t, r], [W, t, R]);
  else pts.push([W, 0, R]);
  if (slit) {
    const d = Math.round(INSET + 2 + (W * 0.38 - INSET - 2) * Math.min(1, p));   // the slit opens with the cut
    pts.push([W, s, R], [W - d, s, SLIT / 2], [W - d, s + SLIT, SLIT / 2], [W - INSET, s + SLIT, R], [W - INSET, H, R]);
  } else pts.push([W, H, R]);
  pts.push([0, H, R]);
  return { pts, left, right, a, t, tFull };
}

// The brand's eyes as an inline 96 × 50 SVG (.eyes: white ovals, black pupils; data-look / --look-x, --look-y turn the
// pupils) — the learn tiles' peeking eyes (05c) and the mission's crowd (08). { tm: true } adds the eye logo's ™
// (trademark.svg's paths, scaled to these eyes) beside the right eye's top, and widens the drawing to 112.6 × 50 to hold it
const EYES_TM_W = 112.6;
function makeEyes({ tm = false } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', tm ? 'eyes eyes--tm' : 'eyes');
  svg.setAttribute('viewBox', `0 0 ${tm ? EYES_TM_W : 96} 50`);
  svg.setAttribute('aria-hidden', 'true');
  [23.05, 72.94].forEach((cx) => {              // the brand's eyes (index.html, the hero's walk), no ™ as a character
    const white = document.createElementNS(NS, 'ellipse');
    Object.entries({ class: 'eyes__white', cx, cy: 24.98, rx: 23.05, ry: 24.98 }).forEach(([k, v]) => white.setAttribute(k, v));
    svg.append(white);
  });
  [23.05, 72.94].forEach((cx) => {
    const pupil = document.createElementNS(NS, 'circle');
    Object.entries({ class: 'eyes__pupil', cx, cy: 24.98, r: 10.93 }).forEach(([k, v]) => pupil.setAttribute(k, v));
    svg.append(pupil);
  });
  if (tm) {
    const mark = document.createElementNS(NS, 'path');
    mark.setAttribute('class', 'eyes__tm');
    mark.setAttribute('transform', 'matrix(0.81531 0 0 0.81531 -49.837 -52.879)');
    mark.setAttribute('d', 'M186.51 65.7559V68.0741H183.971V75.072H181.4V68.0741H178.873V65.7559H186.51Z M199.153 75.072H196.57L195.839 69.7098L193.379 75.0843H192.623L190.145 69.7098L189.425 75.072H186.83L188.238 65.7559H190.796L192.992 70.8228L195.199 65.7559H197.77L199.153 75.072Z');
    svg.append(mark);
  }
  return svg;
}

/* ============================================================
   03b · The hero's bubble button («Սովորի՛ր», .btn--inline)
   Cut to the brand's chat bubble at its real size: straight sides with small corners (8), the right side
   stepping in a little at the bottom, then an angled tail at the bottom-right pointing down; from the tail the
   bottom edge falls away to the bottom-left corner. The tail takes the button's extra bottom padding (T);
   proportions are the brand bubble's (240 × 302 drawing), measured in T so the tail keeps its shape at any width.
   ============================================================ */
(function heroBubble() {
  // also the reviews' bubbles (05f · .quote__bubble), Hero B's draw bubble (03 B) and its lead in a bubble (aigraget/team/ · .story-hero__lead--bubble), the why blocks (05 · .why__bubble), the about lead (05b · .about__lead) and the audience boxes (05i · .audience__bubble) and the mission's words (08 · .mission__body--bubble): those two the shape without its tail; whose corners scale up 1.5× for their size
  const buttons = [...document.querySelectorAll('.btn--inline, .quote__bubble, .story-hero__bubble, .story-hero__lead--bubble, .rivals__bubble, .why__bubble, .about__lead, .audience__bubble, .mission__body--bubble')];
  if (!buttons.length || !canClip) return;
  function shape(el) {
    const W = el.offsetWidth, H = el.offsetHeight;
    const cs = getComputedStyle(el);
    const T = parseFloat(cs.paddingBottom) - parseFloat(cs.paddingTop);   // the tail's room at the bottom
    if (!W || !H || T <= 0) return;
    const Hb = H - T, e = 0.17 * T;
    const r = el.matches('.quote__bubble, .story-hero__bubble, .story-hero__lead--bubble, .rivals__bubble, .why__bubble, .about__lead, .audience__bubble, .mission__body--bubble') ? 1.5 : 1;   // corner scale
    // The tip: the brand's, a little in from the right side; when the bubble speaks for the eyes on a circle under
    // it (05b · .about__eyes, 05a · .rivals__eyes), right over their middle, so it points at them (layout offsets, not the on-screen box,
    // which an entrance may still be scaling)
    const who = el.nextElementSibling?.matches('.about__eyes, .rivals__eyes') ? el.nextElementSibling : null;
    const tip = who ? Math.min(W - e, who.offsetLeft + who.offsetWidth / 2 - el.offsetLeft) : W - e;
    // 05i · .audience__bubble and 08 · .mission__body--bubble: the bubble without its tail, only the bottom edge falling
    // away from the side to the other corner (so no two sit level)
    const pts = el.matches('.audience__bubble, .mission__body--bubble') ? [
      [0, 0, 8 * r], [W, 0, 8 * r],
      [W, Hb, 8 * r],                           // the right side ends higher…
      [0, H, 8 * r],                            // …and the bottom edge falls away to the bottom-left corner
    ] : [
      [0, 0, 8 * r], [W, 0, 8 * r],
      [W, Hb, 4 * r],                           // the right side ends…
      [tip, Hb + 0.13 * T, 6 * r],              // …stepping in (a little, or to the eyes)
      [tip, H, 3 * r],                          // the tail's straight side, down to its tip
      [tip - 0.6 * T, Hb + 0.34 * T, 8 * r],    // the tail's angled side, back up to the bottom edge
      [0, H, 8 * r],                            // the bottom edge falls away to the bottom-left corner
    ];
    // .why__bubble--tail-left: the same bubble mirrored, its tail at the bottom-left (the second why block's points
    // down to the answer between them; the audience's left column, 05i); the points run backwards so the outline keeps its direction
    shapeElement(el, el.matches('.why__bubble--tail-left, .audience__col--left .audience__bubble') ? pts.map(([x, y, rad]) => [W - x, y, rad]).reverse() : pts);
  }
  const all = () => buttons.forEach(shape);
  all();
  const resizer = new ResizeObserver((entries) => entries.forEach((en) => shape(en.target)));
  buttons.forEach((b) => resizer.observe(b));
  document.fonts?.ready.then(all);
})();

/* ============================================================
   05 / 05b / 05i · PEEKING EYES (aigraget.html) — the eyes under the why answer's tail, under the about lead's, by the audience sum, in the last format card's corner (05k) and by the needs note (05n): each
   pair blinks now and then and glances around while on screen, and while the pointer is over its section it looks
   at it (mouse screens only), within the brand's pupil oval; at rest, at you. The mission's flying eye logo (08 ·
   .flight) only blinks: it keeps looking ahead, where it flies
   ============================================================ */
(function peekEyes() {
  const all = [...document.querySelectorAll('.why__answer > .eyes, .rivals__eyes > .eyes, .about__eyes > .eyes, .audience__eyes > .eyes, .format__eyes > .eyes, .needs__eyes > .eyes, .certificate__eyes > .eyes, .kept__eyes > .eyes, .contact__eyes > .eyes, .callback__eyes > .eyes, .promo-hero__eyes > .eyes, .can28__eyes > .eyes, .poster28 > .eyes, .flight__ship .eyes')];
  if (!all.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };   // the brand's pupil oval, in the eyes' 96 × 50 units (BRAND.md → Eyes)
  const LOOKS = ['left', 'right', 'up-left', 'up-right', 'you', 'you'];   // mostly at you
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  all.forEach((eyes) => {
    let onScreen = false, following = false;
    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }).observe(eyes);

    (function blink() {
      setTimeout(() => {
        if (onScreen) { eyes.classList.add('is-blink'); setTimeout(() => eyes.classList.remove('is-blink'), 140); }
        blink();
      }, 1200 + Math.random() * 2400);
    })();
    if (eyes.closest('.flight')) return;   // the flight: a blink, no glances
    (function glance() {
      setTimeout(() => {
        if (onScreen && !following) eyes.dataset.look = LOOKS[Math.floor(Math.random() * LOOKS.length)];
        glance();
      }, 1500 + Math.random() * 2500);
    })();

    const band = eyes.closest('section');
    if (!band || !mouse) return;
    let px = 0, py = 0, raf = 0;
    const follow = () => {
      raf = 0;
      const box = eyes.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2), dy = py - (box.top + box.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;   // nearer than 160px: less far off-centre
      eyes.style.setProperty('--look-x', (dx * k * PUPIL_TRAVEL.x).toFixed(2));
      eyes.style.setProperty('--look-y', (dy * k * PUPIL_TRAVEL.y).toFixed(2));
    };
    band.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      following = true; delete eyes.dataset.look;   // data-look's own values would win over the pointer's
      px = e.clientX; py = e.clientY;
      raf ||= requestAnimationFrame(follow);
    });
    band.addEventListener('pointerleave', () => {
      following = false; eyes.dataset.look = 'you';
      eyes.style.removeProperty('--look-x'); eyes.style.removeProperty('--look-y');
    });
  });
})();

/* ============================================================
   Entrances (aigraget.html) — revealOnce(el, onIn): .is-armed hides el's parts (only with script and motion
   allowed; without them everything simply shows), and once el is far enough into view (threshold) .is-in plays the
   entrance in tailwind.css; onIn runs then. Returns false when nothing will play
   ============================================================ */
function revealOnce(el, onIn, threshold = 0.4) {
  if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  el.classList.add('is-armed');
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    el.classList.add('is-in');
    onIn?.();
  }, { threshold });
  io.observe(el);
  return true;
}

/* 05 · WHY — the bubbles pop in one after another like messages, each growing out of its tail, then the eyes under
   the answer come up (tailwind.css · .why.is-in) */
revealOnce(document.querySelector('.why'), null, 0.3);

/* 05i · AUDIENCE — the bubbles pop in like messages, left and right in turn, then the eyes by the sum come up
   (tailwind.css · .audience.is-in) */
revealOnce(document.querySelector('.audience'), null, 0.1);   // 0.1: on phones the section is several screens tall

/* 05o · CERTIFICATE — the paper rises into place, then the eyes rise from behind it
   (tailwind.css · .certificate.is-in) */
revealOnce(document.querySelector('.certificate'), null, 0.3);

/* 05p · KEPT — the progress bar fills, then its ✓ pops; the second ticket slides out (tailwind.css · .kept.is-in) */
revealOnce(document.querySelector('.kept'), null, 0.3);

/* 05b · ABOUT TIMELINE — the line draws, the markers pop, the years rise (tailwind.css · .timeline.is-in). When AI
   has landed, the eyes under the lead turn to it and blink, then look back at you */
(function aboutTimeline() {
  const line = document.querySelector('.timeline');
  const LANDED = 1700;                         // ms: AI's step (--d 1.25s) and its pop
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };     // the brand's pupil oval (BRAND.md → Eyes)
  revealOnce(line, () => {
    const eyes = document.querySelector('.about__eyes > .eyes'), ai = line.querySelector('.timeline__dot--ai');
    if (!eyes || !ai) return;
    setTimeout(() => {
      const a = ai.getBoundingClientRect(), e = eyes.getBoundingClientRect();
      const dx = a.left + a.width / 2 - (e.left + e.width / 2), dy = a.top + a.height / 2 - (e.top + e.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      delete eyes.dataset.look;                // data-look's own values would win
      eyes.style.setProperty('--look-x', (dx / d * PUPIL_TRAVEL.x).toFixed(2));
      eyes.style.setProperty('--look-y', (dy / d * PUPIL_TRAVEL.y).toFixed(2));
      setTimeout(() => { eyes.classList.add('is-blink'); setTimeout(() => eyes.classList.remove('is-blink'), 140); }, 500);
      setTimeout(() => {
        eyes.style.removeProperty('--look-x'); eyes.style.removeProperty('--look-y');
        eyes.dataset.look = 'you';
      }, 2200);
    }, LANDED);
  });
})();

/* 05g · COURSE VIDEOS — a lesson picked in the list moves into the player (its poster, number, name and teacher, a
   quick fade between them) and is marked aria-current; play swaps the poster for the lesson's video: a file on the
   site (data-video: assets/videos/lessons/*.mp4, the browser's player) or a YouTube id (an embed) */
(function courseVideos() {
  const reel = document.querySelector('.reel');
  if (!reel) return;
  const player = reel.querySelector('.reel__player');
  const poster = player.querySelector('.reel__poster');
  const now = { num: '.reel__now-num', name: '.reel__now-name', who: '.reel__now-who' };
  for (const k in now) now[k] = player.querySelector(now[k]);
  let current = reel.querySelector('.reel__item[aria-current="true"]');
  const stop = () => player.querySelector('.reel__frame')?.remove();

  reel.querySelectorAll('.reel__item').forEach((item) => item.addEventListener('click', () => {
    if (item === current) return;
    current?.removeAttribute('aria-current');
    item.setAttribute('aria-current', 'true');
    current = item;
    stop();
    player.classList.add('is-swapping');
    setTimeout(() => {
      poster.src = item.querySelector('.reel__thumb img').src;
      now.num.textContent = item.querySelector('.reel__num').textContent;
      now.name.textContent = item.querySelector('.reel__name').textContent;
      now.who.textContent = item.querySelector('.reel__who').textContent;
      player.classList.remove('is-swapping');
    }, 200);
    if (window.matchMedia('(width < 68.75rem)').matches) player.scrollIntoView({ behavior: 'smooth', block: 'center' });   // stacked: the player is above the list
  }));

  player.querySelector('.reel__play').addEventListener('click', () => {
    const src = current?.dataset.video;
    if (!src) return;
    stop();
    let frame;
    if (src.includes('/')) {   // a file on the site (assets/videos/lessons/*.mp4): the browser's own player, with its controls
      frame = document.createElement('video');
      frame.src = src;
      frame.poster = poster.src;
      frame.controls = true; frame.autoplay = true; frame.playsInline = true; frame.preload = 'metadata';
      frame.setAttribute('aria-label', now.name.textContent);
    } else {   // a YouTube id
      frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(src)}?autoplay=1&rel=0`;
      frame.title = now.name.textContent;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    }
    frame.className = 'reel__frame';
    player.append(frame);
  });
})();

/* ============================================================
   05k / 05n · BUBBLE CARDS (aigraget.html) — each «Ինչպես են անցնում դասերը» card (and «Սովորելու համար…», 05n) cut into
   the brand bubble (bubblePoints, as the learn tiles): its top-right corner, clear of the icon, a tail and a step in
   turn; nothing cut where the title starts. When the row scrolls into view the corners cut in one card after another.
   The eye logo (.format__eyes) peeks from the last format card's step, on its shoulder, sized to it (as the learn
   tiles' eyes; it blinks: 05 peekEyes), and the kept tiles' eyes from theirs (05p: { bigEyes }, as wide as the step,
   standing on its shoulder and rising above the tile). Without script: rounded cards, no eyes
   ============================================================ */
bubbleCards('.format__card', '.format__title', document.querySelector('.format__eyes'));
bubbleCards('.needs__card', '.needs__title');
bubbleCards('.kept__card', '.kept__title', document.querySelector('.kept__eyes'), { bigEyes: true });
bubbleCards('.loss', '.loss__title', null, { shapes: ['tail-right', 'step-right', 'step-right', 'tail-right'] });   // aigraget/team/ · 05 losses: the format cards' look; two by two, so the cuts go crosswise (no neighbours alike)
function bubbleCards(cardSel, titleSel, eyes = null, { bigEyes = false, shapes = ['tail-right', 'step-right', 'tail-right', 'step-right'] } = {}) {
  const cards = [...document.querySelectorAll(cardSel)];
  if (!cards.length || !canClip) return;
  const SHAPES = shapes;   // the cut of each card in turn (a row: tail, step, tail, step)
  const GAP = 4;                // air between the eyes and the shape
  const progress = new Map();   // card → its cut: 0 a plain rectangle · 1 the bubble
  const animating = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;

  function shape(card, i) {
    const W = card.clientWidth, H = card.clientHeight;
    if (!W || !H) return;
    const title = card.querySelector(titleSel);
    const safe = title ? title.offsetTop - 12 : H;   // keep the cut above the text
    const { pts, right, a, t, tFull } = bubblePoints(W, H, SHAPES[i % SHAPES.length], { p: progress.get(card) ?? 1, safe });
    shapeElement(card, pts);
    if (eyes && i === cards.length - 1) placeEyes(card, { right, a, t, tFull, W });
  }
  // In the last card's step: right of the raised part, sitting on the shoulder (its height t), clear of both by GAP
  function placeEyes(card, { right, a, t, tFull, W }) {
    if (right !== 'step') { eyes.classList.remove('is-placed'); return; }
    const ar = EYES_TM_W / 50;
    const w = bigEyes ? a - 2 * GAP : Math.min(a - 2 * GAP, (tFull - 2 * GAP) * ar), h = w / ar;   // sized by the full cut (the same as it cuts in), or the step's width
    Object.assign(eyes.style, {
      left: `${(card.offsetLeft + W - a + GAP).toFixed(1)}px`,
      top: `${(card.offsetTop + t - GAP - h).toFixed(1)}px`,
      width: `${w.toFixed(1)}px`,
    });
    eyes.classList.add('is-placed');
  }
  if (animating) cards.forEach((card) => progress.set(card, 0));
  const all = () => cards.forEach(shape);
  all();
  const resizer = new ResizeObserver((entries) => entries.forEach((en) => shape(en.target, cards.indexOf(en.target))));
  cards.forEach((card) => resizer.observe(card));
  document.fonts?.ready.then(all);
  if (!animating) return;

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    cards.forEach((card, i) => {
      const start = performance.now() + i * 90;
      (function frame(now) {
        const k = Math.min(1, Math.max(0, (now - start) / 650));
        progress.set(card, ease(k));
        shape(card, i);
        if (k < 1) requestAnimationFrame(frame);
      })(performance.now());
    });
  }, { threshold: 0.35 });
  io.observe(cards[0].parentElement);
}

/* ============================================================
   15 · Course page (ai-grager.html) — the week's eyes: they rise from behind the card's top-right corner while the pointer is
   on the card (or a lesson link in it has keyboard focus), follow the pointer over the hero and blink now and then,
   as the «Ի՞նչ սովորել» tiles' eyes (05c). The rise is in tailwind.css (.course-week > .eyes)
   ============================================================ */
(function courseWeekEyes() {
  const card = document.querySelector('.course-week');
  const eyes = card?.querySelector(':scope > .eyes');
  if (!eyes) return;
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };   // the brand's pupil oval, in the eyes' 96 × 50 units (BRAND.md → Eyes)
  const show = () => eyes.classList.add('is-up');
  const hide = () => eyes.classList.remove('is-up');
  card.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') show(); });
  card.addEventListener('pointerleave', hide);
  card.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) show(); });   // keyboard focus, not a tap
  card.addEventListener('focusout', (e) => { if (!card.contains(e.relatedTarget)) hide(); });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const hero = card.closest('section');
  if (hero && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let px = 0, py = 0, raf = 0;
    const follow = () => {
      raf = 0;
      const box = eyes.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2), dy = py - (box.top + box.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;   // nearer than 160px: less far off-centre
      eyes.style.setProperty('--look-x', (dx * k * PUPIL_TRAVEL.x).toFixed(2));
      eyes.style.setProperty('--look-y', (dy * k * PUPIL_TRAVEL.y).toFixed(2));
    };
    hero.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; raf ||= requestAnimationFrame(follow); });
    hero.addEventListener('pointerleave', () => { eyes.style.removeProperty('--look-x'); eyes.style.removeProperty('--look-y'); });
  }

  (function blink() {
    setTimeout(() => {
      if (eyes.classList.contains('is-up')) { eyes.classList.add('is-blink'); setTimeout(() => eyes.classList.remove('is-blink'), 140); }
      blink();
    }, 1200 + Math.random() * 2400);
  })();
})();

/* ============================================================
   05c · Bubble-shaped tiles (BRAND.md → Bubble construction)
   Each «Ի՞նչ սովորել» tile is cut into the brand bubble: rounded rectangles merged (outer corners 24, inner
   12: the brand's 20 / 10 ratio, at the site's tile rounding), with one straight, angled tail at a top corner, a
   stepped corner, and on some a slit in the right side where there's room. Every tile gets its own mix (SHAPES, in page order),
   computed for its real size, and nothing is cut where the text sits. Without script the tiles stay rounded
   rectangles.
   The eyes peek from just outside each bubble (BRAND.md → Bubble construction: Peek; Figma slide 41, «The eyes as a
   character»: never on top of the shape): they sit on the shoulder of the cut-out top corner (the tail's if there is
   one), beside the raised part. They only come out on hover (or keyboard focus): they rise from behind the shoulder,
   follow the pointer and blink now and then, and sink back when the pointer leaves.
   Shape and crop: when the row scrolls into view each tile starts as a plain rounded rectangle and its corner is cut
   in, one tile after another. On hover the cut goes a little deeper as the eyes come up.
   ============================================================ */
(function learnShapes() {
  const tiles = [...document.querySelectorAll('.learn-tile')];
  if (!tiles.length || !canClip) return;
  const SHAPES = [               // page order
    'tail-left',                  // AI հիմունքներ
    'step-right',                 // Նկարներ
    'step-left tail-right slit',  // Հետազոտություն
    'tail-right',                 // Կյանքի 10 իրավիճակ
    'step-left',                  // Վիդեոներ
    'tail-left slit',             // Կայքէջեր — the bubble as drawn in the brandbook
    'step-right',                 // Առաջին նախագիծ
    'step-left tail-right',       // Ավտոմատացում
    'tail-right slit',            // Ագենտներ
  ];
  const { TAIL } = BUBBLE;
  const EYES_GAP = 4;                             // air between the eyes and the shape
  const PUPIL_TRAVEL = { x: 9, y: 10.54 };        // the brand's pupil oval, in the eyes' 96 × 50 units (BRAND.md → Eyes)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const eyesOf = new Map();                       // tile → its eyes (an <svg class="eyes"> in the tile's column)
  const HOVER = 1.3;                              // how much deeper the cut goes on hover
  const progress = new Map();                     // tile → its cut: 0 a plain rectangle · 1 the bubble · HOVER on hover
  const animating = !reduced && 'IntersectionObserver' in window;


  // On the shoulder of the cut-out corner (height t), clear of the raised part by EYES_GAP; outside the tile's clip
  function placeEyes(tile, { left, right, a, t, tFull, W }) {
    const side = left === 'tail' ? 'left' : right === 'tail' ? 'right' : left ? 'left' : right ? 'right' : null;
    let eyes = eyesOf.get(tile);
    if (!side) { eyes?.remove(); eyesOf.delete(tile); return; }
    if (!eyes) {
      eyes = makeEyes({ tm: true });   // with the ™; hidden (below the shoulder) until the tile is hovered: .is-up
      tile.before(eyes);
      eyesOf.set(tile, eyes);
    }
    const kind = side === 'left' ? left : right;
    const room = (kind === 'tail' ? a - TAIL : a) - 2 * EYES_GAP;   // the cut-out's width (a tail leans out at the top)
    const ar = EYES_TM_W / 50;                                       // the drawing holds the ™ too, so it fits the cut-out as well
    const w = Math.min(room, (tFull - 2 * EYES_GAP) * ar), h = w / ar;   // sized by the full cut: same size on hover
    const x = side === 'left'
      ? room + EYES_GAP - w                                 // left of the raised part
      : W - room - EYES_GAP;                                // right of it
    Object.assign(eyes.style, {
      left: `${(tile.offsetLeft + x).toFixed(1)}px`,
      top: `${(tile.offsetTop + t - EYES_GAP - h).toFixed(1)}px`,
      width: `${w.toFixed(1)}px`,
    });
    eyes.dataset.look = side === 'left' ? 'down-right' : 'down-left';   // at rest: looking into their bubble
  }

  function shape(tile, i) {
    const W = tile.clientWidth, H = tile.clientHeight;
    if (!W || !H) return;
    const title = tile.querySelector('.learn-tile__pkg, .learn-tile__title');   // the course line sits above the title
    const safe = title ? title.offsetTop - 12 : H;   // keep every cut above the text
    const { pts, left, right, a, t, tFull } = bubblePoints(W, H, SHAPES[i % SHAPES.length], { p: progress.get(tile) ?? 1, safe });
    shapeElement(tile, pts);
    placeEyes(tile, { left, right, a, t, tFull, W });
  }

  // Eases one tile's cut from where it is to `to` (ms long, after `delay`); `done` runs at the end
  const tweens = new Map();
  function cutTo(tile, to, ms, delay = 0, done) {
    cancelAnimationFrame(tweens.get(tile));
    const from = progress.get(tile) ?? 1, i = tiles.indexOf(tile);
    const start = performance.now() + delay;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    (function frame(now) {
      const k = Math.min(1, Math.max(0, (now - start) / ms));
      progress.set(tile, from + (to - from) * ease(k));
      shape(tile, i);
      if (k < 1) tweens.set(tile, requestAnimationFrame(frame));
      else done?.();
    })(performance.now());
  }

  if (animating) tiles.forEach((tile) => progress.set(tile, 0));   // plain rectangles until the row comes into view

  const all = () => tiles.forEach(shape);
  all();
  const resizer = new ResizeObserver((entries) => entries.forEach((en) => shape(en.target, tiles.indexOf(en.target))));
  tiles.forEach((tile) => resizer.observe(tile));   // reshape when a tile changes size (screen width, layout)
  document.fonts?.ready.then(all);   // titles settle once the font is in, which can move the safe line

  // Crop-in: once the row is in view, the corners are cut one tile after another
  const ready = new Set(animating ? [] : tiles);   // tiles whose bubble is whole
  if (animating) {
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      tiles.forEach((tile, i) => cutTo(tile, 1, 650, i * 90, () => ready.add(tile)));
    }, { threshold: 0.35 });
    io.observe(tiles[0].closest('.learn-grid'));
  }

  // Hover / keyboard focus: the eyes come up from behind the shoulder (and the cut goes a little deeper)
  tiles.forEach((tile) => {
    const show = () => {
      if (!ready.has(tile)) return;
      eyesOf.get(tile)?.classList.add('is-up');
      if (animating) cutTo(tile, HOVER, 320);
    };
    const hide = () => {
      eyesOf.get(tile)?.classList.remove('is-up');
      if (animating && ready.has(tile)) cutTo(tile, 1, 420);
    };
    const mouse = (fn) => (e) => { if (e.pointerType !== 'touch') fn(); };   // a tap goes to the packages; no eyes left up behind
    tile.addEventListener('pointerenter', mouse(show));
    tile.addEventListener('pointerleave', mouse(hide));
    tile.addEventListener('focus', () => { if (tile.matches(':focus-visible')) show(); });   // keyboard focus, not a tap
    tile.addEventListener('blur', hide);
  });
  if (reduced) return;

  // The eyes follow the pointer while it's over the section (mouse screens only), within the brand's pupil oval
  const section = tiles[0].closest('section');
  if (section && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let px = 0, py = 0, raf = 0;
    const follow = () => {
      raf = 0;
      eyesOf.forEach((eyes) => {
        const box = eyes.getBoundingClientRect();
        const dx = px - (box.left + box.width / 2), dy = py - (box.top + box.height / 2);
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;   // nearer than 160px: less far off-centre
        eyes.style.setProperty('--look-x', (dx * k * PUPIL_TRAVEL.x).toFixed(2));
        eyes.style.setProperty('--look-y', (dy * k * PUPIL_TRAVEL.y).toFixed(2));
      });
    };
    section.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; raf ||= requestAnimationFrame(follow); });
    section.addEventListener('pointerleave', () => eyesOf.forEach((eyes) => {
      eyes.style.removeProperty('--look-x');
      eyes.style.removeProperty('--look-y');
    }));
  }

  // Now and then the eyes that are out blink (.eyes.is-blink)
  (function blink() {
    setTimeout(() => {
      const all = [...eyesOf.values()].filter((e) => e.classList.contains('is-up'));
      const eyes = all[Math.floor(Math.random() * all.length)];
      if (eyes) { eyes.classList.add('is-blink'); setTimeout(() => eyes.classList.remove('is-blink'), 140); }
      blink();
    }, 1200 + Math.random() * 2400);
  })();
})();


/* ============================================================
   09b · WEBINAR WORDMARK — «AI քեզ» + the role word from data-words
   on .wordmark__role (now just «վեբինար»; with several words, e.g.
   "վեբինար|բժիշկ", it rotates through them). Every few seconds every letter
   of both lines flips through random font styles and the role's letters
   scramble and settle left-to-right (LETTER SHUFFLE helpers, top of this
   file), then all of them land in the headline cut (ExtraBold Italic) and
   hold, so at rest the wordmark reads. Pauses while off screen.
   ============================================================ */
(function wordmarkShuffle() {
  const box = document.querySelector('.wordmark__type');
  const fixed = document.querySelector('.wordmark__fixed');
  const role = document.querySelector('.wordmark__role');
  if (!box || !fixed || !role) return;

  const WORDS = role.dataset.words.split('|');
  const HOLD = 6000;   // ms the settled wordmark stays still on screen
  const calm = (glyphs) => glyphs.forEach((g) => { g.dataset.f = '0'; });   // at rest: data-f 0, ExtraBold Italic
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.fonts.ready.then(() => {   // slot widths need the real fonts
    const spell = makeSpeller(box);
    const fixedGlyphs = spell(fixed, fixed.textContent.trim()).map(({ glyph }) => glyph);
    calm(fixedGlyphs);
    let index = WORDS.indexOf(role.textContent.trim());
    calm(spell(role, WORDS[index]).map(({ glyph }) => glyph));

    if (reduced) {   // no flicker: just swap the role word
      setInterval(() => {
        index = (index + 1) % WORDS.length;
        calm(spell(role, WORDS[index]).map(({ glyph }) => glyph));
      }, HOLD + 1000);
      return;
    }

    let cancel = () => {}, timer = 0, running = false;
    function play() {
      index = (index + 1) % WORDS.length;
      const letters = spell(role, WORDS[index]);
      cancel = shuffleIn(letters, { also: fixedGlyphs, onDone: () => {
        calm(fixedGlyphs);
        calm(letters.map(({ glyph }) => glyph));
        timer = setTimeout(play, HOLD);
      } });
    }
    const stop = () => { cancel(); clearTimeout(timer); running = false; };
    const start = () => { running = true; timer = setTimeout(play, 600); };

    if (!('IntersectionObserver' in window)) { start(); return; }
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) start();
      else if (!entry.isIntersecting && running) stop();
    }).observe(role.closest('.wordmark'));
  });
})();

/* ============================================================
   16 · STYLE PORTRAIT (promo.html) — the visitor's selfie in a style, three steps in one page (main[data-step]):
   upload → style → result. The photo is downscaled here (longest side 1536, JPEG) and kept as an object URL, so it
   survives between the steps; only the photo and the style's id go to POST /api/stylize (api/stylize.js builds the
   prompt). ?mock=1 never calls the server: the style's example comes back after 2.8 s (npm run serve has no functions).
   The contest is a tab at the screen's foot that opens a sheet (dialog.modal--sheet): a tap, Enter / Space or a swipe
   up opens it; ✕, Escape, the dimmed page or a swipe down on its head closes it
   ============================================================ */
(function stylePortrait() {
  const root = document.querySelector('[data-portrait]');
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);
  const STYLES = {
    pop: { name: 'Pop art', example: 'assets/style-portrait/ex-pop.jpg' },
    mini: { name: 'Mini-me', example: 'assets/style-portrait/ex-mini.jpg' },
    anime: { name: 'Anime', example: 'assets/style-portrait/ex-anime.jpg' },
  };
  const COPY = {
    style: { title: 'Ընտրիր ոճը', sub: 'Քո նկարից AI-ը կսարքի կերպար այս ոճերից մեկով։' },
    busy: { title: 'Մի պահ…', sub: (name) => `AI-ը սարքում է քո ${name} կերպարը։` },
    done: { title: 'Ա՜յ քեզ բան, էս դո՞ւ ես' },   // non-breaking spaces: it breaks after the comma
  };
  const FAILED = 'Չստացվեց։ Փորձիր նորից։';   // the client's own fallback when the server sends no message
  const MOCK = new URLSearchParams(location.search).get('mock') === '1';
  const MAX_SIDE = 1536;

  const title = $('[data-portrait-title]'), sub = $('[data-portrait-sub]');
  const img = $('[data-portrait-img]');
  const logo = root.querySelector('.portrait__title .eyes');
  const error = $('[data-portrait-error]');
  const thumb = $('[data-portrait-thumb]');
  const generate = $('[data-portrait-generate]');
  const radios = [...root.querySelectorAll('input[name="portrait-style"]')];
  const docks = Object.fromEntries([...root.querySelectorAll('[data-dock]')].map((d) => [d.dataset.dock, d]));
  const state = { photo: null, photoUrl: '', style: '', result: '', resultUrl: '', file: null, run: 0 };

  function show(dock) {
    Object.entries(docks).forEach(([k, d]) => { d.hidden = k !== dock; });
    root.dataset.step = { busy: 'style', share: 'result' }[dock] || dock;   // busy keeps step 2's layout; the picture grows once, when the result comes
  }
  function frame(src, alt, { wipe = false } = {}) {
    img.classList.remove('is-wipe');
    img.src = src; img.alt = alt;
    if (wipe) { void img.offsetWidth; img.classList.add('is-wipe'); }   // restart the wipe
  }
  function setStyle(id) {
    state.style = id;
    radios.forEach((r) => { r.checked = r.value === id; });
    generate.disabled = !id;
    generate.querySelector('.dock__circle').classList.toggle('dock__circle--accent', !!id);
    if (!id && state.photoUrl) frame(state.photoUrl, 'Քո նկարը');   // the frame keeps the visitor's photo while a style is picked (owner's call, Nov 2026: the style's example in its place made the result look like someone else's)
  }

  // While the picture is made, the eye logo looks around and blinks now and then (as the brand's eyes do elsewhere,
  // 05 peekEyes); back at rest, looking at you, once it's done. Not with reduced motion
  const LOOKS = ['left', 'right', 'up-left', 'up-right', 'down-left', 'down-right', 'you'];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let thinkTimer = 0;
  function think(on) {
    clearTimeout(thinkTimer);
    logo.classList.remove('is-blink');
    logo.dataset.look = 'you';
    if (!on || still.matches) return;
    (function tick() {
      thinkTimer = setTimeout(() => {
        if (Math.random() < 0.3) {
          logo.classList.add('is-blink');
          setTimeout(() => logo.classList.remove('is-blink'), 140);
        } else logo.dataset.look = LOOKS[Math.floor(Math.random() * LOOKS.length)];
        tick();
      }, 450 + Math.random() * 650);
    })();
  }

  function toStyle() {
    state.run++;
    think(false);   // a late answer from an earlier «Ստեղծել» is dropped
    show('style');
    title.textContent = COPY.style.title; sub.textContent = COPY.style.sub; sub.hidden = false;
    error.hidden = true;
    setStyle('');
  }

  // The photo, downscaled to MAX_SIDE on its longest side as a JPEG (EXIF rotation applied); the original if that fails
  async function downscale(file) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      return blob || file;
    } catch { return file; }
  }

  async function usePhoto(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const photo = await downscale(file);
    if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
    state.photo = photo; state.photoUrl = URL.createObjectURL(photo);
    thumb.src = state.photoUrl;
    const picked = state.style;   // a new photo from «Փոխել» keeps the style already picked
    toStyle();
    if (picked) setStyle(picked);
  }
  root.querySelectorAll('[data-portrait-file]').forEach((input) => {
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';   // the same photo can be picked again
      usePhoto(file);
    });
  });

  // Desktop: a photo dropped anywhere on the page on step 1 is taken as the upload; while one is dragged over, the frame
  // gets a Blue ring (.is-drop). On the other steps a drop does nothing (and never opens the file in the tab)
  const frameEl = $('.portrait__frame');
  let dragDepth = 0;
  const dragged = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const dropOn = (on) => frameEl.classList.toggle('is-drop', on);
  document.addEventListener('dragenter', (e) => {
    if (!dragged(e)) return;
    dragDepth++;
    if (root.dataset.step === 'upload') dropOn(true);
  });
  document.addEventListener('dragleave', (e) => {
    if (!dragged(e)) return;
    if (--dragDepth <= 0) { dragDepth = 0; dropOn(false); }
  });
  document.addEventListener('dragover', (e) => {
    if (!dragged(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = root.dataset.step === 'upload' ? 'copy' : 'none';
  });
  document.addEventListener('drop', (e) => {
    if (!dragged(e)) return;
    e.preventDefault();
    dragDepth = 0; dropOn(false);
    if (root.dataset.step === 'upload') usePhoto([...e.dataTransfer.files].find((f) => f.type.startsWith('image/')));
  });
  radios.forEach((r) => r.addEventListener('change', () => { if (r.checked) { error.hidden = true; setStyle(r.value); } }));

  async function stylize(style) {
    if (MOCK) {
      await new Promise((resolve) => setTimeout(resolve, 2800));
      return { image: STYLES[style].example };
    }
    const body = new FormData();
    body.append('photo', state.photo, 'photo.jpg');
    body.append('style', style);
    let res, data = {};
    try {
      res = await fetch('/api/stylize', { method: 'POST', body });
      data = await res.json();
    } catch { throw new Error(FAILED); }
    if (!res.ok || !data.image) throw new Error(data.error || FAILED);
    return data;
  }

  generate.addEventListener('click', async () => {
    const style = state.style;
    if (!style || !state.photo) return;
    const run = ++state.run;
    show('busy');
    think(true);
    title.textContent = COPY.busy.title; sub.textContent = COPY.busy.sub(STYLES[style].name); sub.hidden = false;
    error.hidden = true;
    frame(state.photoUrl, 'Քո նկարը');
    try {
      const data = await stylize(style);
      if (run !== state.run) return;
      think(false);
      state.result = data.image;   // the file to share and download (the logo baked in by the server)
      state.file = null;
      resultFile().then((file) => { if (run === state.run) state.file = file; });
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      state.resultUrl = '';
      show('result');
      title.textContent = COPY.done.title; sub.hidden = true;   // the head keeps its height (tailwind.css · .portrait__head)
      frame(data.preview || data.image, `Քո կերպարը՝ ${STYLES[style].name} ոճով`, { wipe: true });
      docks.result.classList.remove('is-pop'); void docks.result.offsetWidth; docks.result.classList.add('is-pop');
      docks.result.querySelector('button')?.focus({ preventScroll: true });
    } catch (err) {
      if (run !== state.run) return;
      toStyle();
      setStyle(style);
      error.textContent = err.message || FAILED;
      error.hidden = false;
    }
  });

  async function resultFile() {
    const blob = await (await fetch(state.result)).blob();
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `ay-qez-ban.${ext}`, { type: blob.type || 'image/jpeg' });
  }
  // «Կիսվել» opens the share row. The picture's file is made as soon as the result is in (state.file), so each choice
  // runs straight from the tap: a phone's share sheet and a new tab both need it to come from the tap itself
  const SITES = { instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/upload', facebook: 'https://www.facebook.com/' };
  const shareStatus = $('[data-share-status]');
  const linkIcon = $('[data-share-link] .ic');
  function save(file) {
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('[data-portrait-share]').addEventListener('click', () => {
    show('share');
    linkIcon.classList.replace('ic--check', 'ic--link'); shareStatus.textContent = '';
    docks.share.querySelector('button')?.focus({ preventScroll: true });
  });
  $('[data-share-close]').addEventListener('click', () => {
    show('result');
    $('[data-portrait-share]').focus({ preventScroll: true });
  });
  // Instagram, TikTok, Facebook: a web page can't post into those apps, so a phone gets its share sheet with the picture
  // (the visitor picks the app there), a computer saves the picture and opens the site to post it from
  root.querySelectorAll('[data-share-to]').forEach((btn) => btn.addEventListener('click', () => {
    const file = state.file;
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(() => {});   // closed without sharing: nothing to do
      return;
    }
    save(file);
    window.open(SITES[btn.dataset.shareTo], '_blank', 'noopener');
  }));
  // The page's link to the clipboard; the icon turns to a check, a screen reader hears «Պատճենված է»
  $('[data-share-link]').addEventListener('click', async () => {
    const link = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(link);
      linkIcon.classList.replace('ic--link', 'ic--check');
      shareStatus.textContent = 'Պատճենված է';
    } catch { window.prompt('', link); }
  });
  $('[data-portrait-download]').addEventListener('click', async () => save(state.file || await resultFile()));
  $('[data-portrait-again]').addEventListener('click', toStyle);

  // The contest: the tab opens the sheet on a click (tap, Enter, Space) or as soon as a finger or the mouse moves 24px up on it
  const sheet = document.getElementById('contest-sheet');
  const tab = $('[data-contest-tab]');
  if (sheet && tab) {
    const open = () => { if (!sheet.open) sheet.showModal(); };
    let y0 = null;
    tab.addEventListener('click', open);
    tab.addEventListener('pointerdown', (e) => { y0 = e.clientY; tab.setPointerCapture(e.pointerId); });   // a fast flick leaves the tab: keep its moves
    tab.addEventListener('pointermove', (e) => { if (y0 !== null && y0 - e.clientY > 24) { y0 = null; open(); } });
    ['pointerup', 'pointercancel'].forEach((type) => tab.addEventListener(type, () => { y0 = null; }));

    // Closing: ✕, Escape (the dialog's own), a click on the dimmed page, or a swipe down on the head: the sheet follows
    // the finger and closes past 80px, or slides back
    sheet.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => sheet.close()));
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
    sheet.addEventListener('close', () => sheet.style.removeProperty('--sheet-drag'));
    const head = sheet.querySelector('[data-sheet-drag]');
    let start = null;
    let dy = 0;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      start = e.clientY; dy = 0;
      head.setPointerCapture(e.pointerId);
      sheet.classList.add('is-dragging');
    });
    head.addEventListener('pointermove', (e) => {
      if (start === null) return;
      dy = Math.max(0, e.clientY - start);
      sheet.style.setProperty('--sheet-drag', `${dy}px`);
    });
    const release = () => {
      if (start === null) return;
      start = null;
      sheet.classList.remove('is-dragging');
      if (dy > 80) sheet.close();
      else sheet.style.removeProperty('--sheet-drag');
    };
    head.addEventListener('pointerup', release);
    head.addEventListener('pointercancel', release);
  }
})();

/* ============================================================
   17 · UGC STORY (ugc.html) — photo → about you → what takes your time → a picture card (4:5), four steps in one page (main[data-step]), so
   the photo survives between them. The frame never moves: the step bar at its top, back always bottom left, forward always
   bottom right (a dimmed forward says why on a tap). generate() asks api/ugc.js for the picture and the question and
   draws the card; the gift box shakes until the answer comes, with no fixed loading time, and the
   card fades in once it has loaded. The contest tab opens its sheet, as on promo.html
   ============================================================ */
(function ugcStory() {
  const root = document.querySelector('[data-ugc]');
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);
  const $$ = (sel) => [...root.querySelectorAll(sel)];
  const STEPS = root.dataset.ugcSteps ? root.dataset.ugcSteps.split(' ') : ['photo', 'about', 'time', 'result'];   // a page can drop a step: new-year-create.html has data-ugc-steps="photo about result" (owner, 8 Dec 2026: no «what takes your time»)
  const LAST_ASK = STEPS[STEPS.length - 2];   // the step with «Ստեղծել»   // who you are and what takes your time: two steps (owner, 3 Dec 2026)   // one style for the MVP: the style step is hidden (add 'style' back for more)
  const STYLE = 'pop';   // Retro Pop Art Comic
  const COPY = {
    photo: { title: 'Դիր քո նկարը, որ պատմության հերոսը դու լինես', sub: '' },   // no sub (owner, 3 Dec 2026)
    about: { title: 'Ինչո՞վ ես զբաղվում', sub: '' },
    time: { title: 'Ի՞նչն է ամենաշատը խլում\nժամանակդ', sub: '' },
    busy: { title: 'Մի պահ, նկարում ենք քո պատմությունը…', sub: '' },
    failed: { title: 'Ինչ-որ բան սխալ գնաց, կրկին փորձիր', sub: '' },
    saved: { title: 'Նկարը պահված է', sub: '' },   // a phone's download went through: a few seconds in the head bubble, then back (owner, 5 Dec 2026)   // the request failed: back to step 3, answers kept, «create» tries again (owner, 5 Dec 2026)
    // While it's made (up to a minute with the real model): a line under the gift box, over the running bar, moves on so the
    // wait reads as progress; the header bubble keeps «busy» (owner, 3 Dec 2026)
    busyMore: [[0, 'Նկարը պատրաստվում է…'], [8, 'Մոտ մեկ րոպե կտևի…'], [18, 'Քեզ դարձնում ենք հերոս…'], [32, 'Համարյա պատրաստ է…'], [50, 'Վերջին շտրիխներն ենք անում…']],   // one line each, even at 320px
    done: { title: 'AI քեզ բան, էս\u00a0դո՞ւ\u00a0ես', sub: '' },   // non-breaking spaces: it breaks after the comma
  };
  if (root.dataset.ugcAboutTitle) COPY.about.title = root.dataset.ugcAboutTitle;   // new-year-create.html: «Պատմի՛ր քո մասին» (owner, 8 Dec 2026)
  const HINTS = { photo: 'Նախ ընտրիր նկարդ', about: 'Ընտրիր, թե ինչով ես զբաղվում', aboutOther: 'Գրիր, թե ինչով ես զբաղվում', time: 'Գրիր, թե ինչն է խլում ժամանակդ' };
  if (root.dataset.ugcAboutHint) HINTS.about = root.dataset.ugcAboutHint;   // new-year-create.html: the 2027 wish (owner, 8 Dec 2026)
  if (root.dataset.ugcAboutOtherHint) HINTS.aboutOther = root.dataset.ugcAboutOtherHint;
  // Lines said outside the bubble: the unreadable file, the share caption
  const TEXT = { badFile: 'Այս նկարը չի բացվում։ Ընտրիր JPG կամ PNG նկար։', shareText: '#AIՔեզԲան', left: '{left}/{cap}', leftLabel: 'մնաց {left}', limit: 'Նկարներդ պատրաստ են' };   // left / limit: the picture limit (quota, below)
  // A page's own words override the ones above: <script type="application/json" data-ugc-copy> with { copy, hints, text }
  // (new-year-create.html: the Santa copy, owner's PDF of 8 Dec 2026)
  try {
    const own = JSON.parse(root.querySelector('[data-ugc-copy]')?.textContent || '{}');
    Object.entries(own.copy || {}).forEach(([k, v]) => { COPY[k] = Array.isArray(v) ? v : { ...COPY[k], ...v }; });
    Object.assign(HINTS, own.hints); Object.assign(TEXT, own.text);
  } catch (e) { console.warn('ugc: page copy unreadable', e); }
  // Step 3's guesses at what takes the time, per role (until the AI can make them from the role: owner, 3 Dec 2026)
  const SUGGEST = {
    'Ուսուցիչ': ['Դասի պլաններ ու նյութեր պատրաստելը', 'Տնայիններն ու թեստերը ստուգելը', 'Ծնողներին նամակներ ու հաշվետվություններ գրելը'],
    'Մարքեթոլոգ': ['Սոցցանցերի պոստեր գրելը', 'Նկարներ ու վիդեոներ սարքելը', 'Հաշվետվություններ պատրաստելը'],
    'Հաշվապահ': ['Excel-ում թվեր հավաքելն ու ստուգելը', 'Հաշվետվություններ պատրաստելը', 'Փաստաթղթեր ու նամակներ գրելը'],
    'Ուսանող': ['Ռեֆերատներ ու շարադրություններ գրելը', 'Քննություններին պատրաստվելը', 'Երկար նյութեր կարդալն ու ամփոփելը'],
    'Ծնող': ['Ընտանիքի օրը պլանավորելը', 'Երեխայի դասերին օգնելը', 'Որոշելը՝ ինչ եփել ու ինչ գնել'],
    'Դիզայներ': ['Գաղափարներ ու տարբերակներ գտնելը', 'Նկարների մանր խմբագրումները', 'Հաճախորդի փոփոխությունները քննարկելը'],
    'Վաճառող': ['Հաճախորդների հարցերին պատասխանելը', 'Ապրանքների նկարագրություններ գրելը', 'Պատվերներն ու մնացորդները հաշվելը'],
    'Բժիշկ': ['Բժշկական գրառումներ ու փաստաթղթեր լրացնելը', 'Հիվանդների հարցերին պատասխանելը', 'Նոր հետազոտություններ կարդալը'],
    other: ['Նամակներ ու հաղորդագրություններ գրելը', 'Փաստաթղթեր ու հաշվետվություններ պատրաստելը', 'Տեղեկություն փնտրելն ու ամփոփելը'],
  };
  const SAMPLE = 'assets/ugc/comic.jpg';   // left from the comic: nothing uses it now (api/ugc.js sends its own sample on ?mock=1)

  const title = $('[data-ugc-title]'), sub = $('[data-ugc-sub]');
  const box = $('[data-ugc-box]'), photo = $('[data-ugc-photo]'), remove = $('[data-ugc-remove]');
  const result = $('[data-ugc-result]'), run = $('[data-ugc-run]'), status = $('[data-ugc-status]'), hint = $('[data-ugc-hint]');
  const bar = $('[data-ugc-progress]');
  const navs = Object.fromEntries($$('[data-ugc-nav]').map((n) => [n.dataset.ugcNav, n]));
  const panels = Object.fromEntries($$('[data-ugc-panel]').map((p) => [p.dataset.ugcPanel, p]));
  const other = $('[data-ugc-other]'), about = $('[data-ugc-about]'), time = $('[data-ugc-time]'), suggest = $('[data-ugc-suggest]');
  const state = { question: '', step: 'photo', photoUrl: '', photoFile: null, who: '', text: '', time: '', picks: [], style: STYLE, resultUrl: '', storyUrl: '', file: null, run: 0 };
  if (new URLSearchParams(location.search).get('from')) root.dataset.from = 'duo';   // from a start page (?from=start on happy-new-year.html, ?from=duo on iphone-duo.html): step 1 without the story (tailwind.css)

  const tip = $('[data-ugc-tip]');   // new-year-create.html: the sub as a second bubble under the title («Դիր Story-ում…», owner's copy, 8 Dec 2026)
  function setCopy(c) {
    title.textContent = c.title;
    if (tip) { tip.textContent = c.sub || ''; tip.hidden = !c.sub; root.classList.toggle('has-tip', !!c.sub); sub.hidden = true; return; }
    sub.textContent = c.sub; sub.hidden = !c.sub;
  }
  function ready(step) {
    if (dayLimit.left() > 0) return step !== LAST_ASK;   // the day's picture is made: look back freely, «Ստեղծել» stays off
    if (step === 'photo') return !!state.photoUrl && quota.left !== 0;
    if (step === 'about') return !!state.who && (state.who !== 'other' || !!state.text.trim());
    if (step === 'time') return !!state.time.trim() || state.picks.length > 0;
    return true;
  }
  function refresh() {
    const s = state.step;
    $$('[data-ugc-next]').forEach((b) => b.setAttribute('aria-disabled', String(!ready(b.closest('[data-ugc-nav]').dataset.ugcNav))));
    const i = STEPS.indexOf(s);
    [...bar.children].forEach((seg, k) => { seg.classList.toggle('is-done', k < i); seg.classList.toggle('is-now', k === i); });
    bar.setAttribute('aria-valuenow', String(i + 1));
    box.classList.toggle('is-out', (s === 'photo' && !!state.photoUrl && !root.classList.contains('is-spent')) || s === 'about' || s === 'time' || (s === 'result' && !root.classList.contains('is-busy')));
    box.hidden = s === 'about' || s === 'time';
    photo.hidden = remove.hidden = !(s === 'photo' && state.photoUrl);
    if (navs.photo) navs.photo.classList.toggle('has-photo', !!state.photoUrl);   // new-year-create.html: «Ստեղծել» shows once there's a photo (tailwind.css .ugc__nav--photo)
  }
  function go(step) {
    state.step = step;
    root.dataset.step = step;
    Object.entries(navs).forEach(([k, n]) => { n.hidden = k !== step; });
    Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== step; });
    hint.hidden = true;
    if (step !== 'result') { result.hidden = true; result.classList.remove('is-in'); run.hidden = true; status.hidden = true; root.classList.remove('is-busy'); }
    if (COPY[step]) setCopy(COPY[step]);
    if (step === 'time') fillSuggest();
    refresh();
    if (step === 'result') { if (dayLimit.left() > 0) showSaved(dayLimit.saved() || state.resultUrl); else generate(); }
  }

  // A dimmed forward says why for a moment; a ready one moves on
  let hintTimer = 0;
  $$('[data-ugc-next]').forEach((b) => b.addEventListener('click', () => {
    const step = b.closest('[data-ugc-nav]').dataset.ugcNav;
    if (!ready(step)) {
      hint.textContent = dayLimit.left() > 0 ? 'Այսօրվա նկարդ արդեն պատրաստ է, նորը՝ վաղը' : step === 'about' && state.who === 'other' ? HINTS.aboutOther : HINTS[step];
      hint.hidden = false;
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { hint.hidden = true; }, 2200);
      return;
    }
    go(STEPS[STEPS.indexOf(step) + 1]);
  }));
  $$('[data-ugc-back]').forEach((b) => b.addEventListener('click', () => go(STEPS[STEPS.indexOf(state.step) - 1])));

  // 1 · Photo: one input, the phone's own menu; the photo fills the frame, ✕ on its corner takes it away
  $$('[data-ugc-file]').forEach((input) => input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    // A photo the browser can't open (HEIC on a computer's Chrome, a non-image) is refused with a clear word, not taken
    // silently (owner, 8 Dec 2026). An iPhone turns HEIC into JPEG by itself, as the page asks for JPG/PNG/WebP
    const url = URL.createObjectURL(file);
    const test = new Image();
    test.onload = () => {
      if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
      state.photoFile = file;
      state.photoUrl = url;
      photo.src = url;
      hint.hidden = true;
      refresh();
    };
    test.onerror = () => {
      URL.revokeObjectURL(url);
      hint.textContent = TEXT.badFile;
      hint.hidden = false;
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { hint.hidden = true; }, 4500);
    };
    test.src = url;
  }));
  remove.addEventListener('click', () => {
    if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
    state.photoUrl = ''; state.photoFile = null;
    photo.removeAttribute('src');
    refresh();
  });

  // 2 · About you: a chip, or «+ Այլ» and a few words (or the voice button)
  $$('input[name="ugc-who"]').forEach((r) => r.addEventListener('change', () => {
    state.who = r.value;
    other.hidden = r.value !== 'other';
    if (r.value === 'other') about.focus();
    hint.hidden = true;
    refresh();
  }));
  about.addEventListener('input', () => { state.text = about.value; refresh(); });

  // 3 · What takes your time: a few words, and/or AI's guesses for the role, ticked (one or more)
  // Either / or (owner, 3 Dec 2026): their own words or AI's guesses, the last one tapped is the answer. Nothing is ever
  // disabled: the side not in use dims, and a tap on it switches. Tapping the box unticks the guesses (its words count
  // again); ticking a guess dims the box (its words are kept but don't count)
  let answer = '';   // 'text' | 'ai' | ''
  const timeBox = time.closest('.ugc__other');
  function toText() {
    if (answer !== 'text') {
      answer = 'text';
      suggest.querySelectorAll('input:checked').forEach((i) => { i.checked = false; });
      state.picks = [];
    }
    state.time = time.value;
    either(); refresh();
  }
  time.addEventListener('focus', toText);
  time.addEventListener('input', toText);
  function either() {
    if (!answer) answer = state.picks.length ? 'ai' : time.value.trim() ? 'text' : '';
    if (answer === 'ai') state.time = '';
    timeBox.classList.toggle('is-off', answer === 'ai');
    suggest.classList.toggle('is-off', answer === 'text' && !!time.value.trim());
  }


  let suggestFor = null, pendingPicks = [];
  // A typed profession («Այլ») asks the server for its three (api/suggest-pains.js, docs/ugc-ai-suggestions.md): three
  // grey bars pulse while it thinks, the answer comes in like the others; no answer in 10 s, or no server (a static
  // preview), and the generic three for «Այլ» show instead. Each typed text is asked once per visit
  const asked = new Map();
  function askAI(text) {
    if (!asked.has(text)) {
      asked.set(text, fetch(`/api/suggest-pains?p=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(10_000) })
        .then((r) => r.json()).then((d) => (Array.isArray(d.items) && d.items.length === 3 ? d.items : SUGGEST.other))
        .catch(() => { asked.delete(text); return SUGGEST.other; }));
    }
    return asked.get(text);
  }
  function fillSuggest() {
    const role = state.who in SUGGEST ? state.who : 'other';
    const typed = role === 'other' ? state.text.replace(/\s+/g, ' ').trim() : '';
    const key = typed ? `other:${typed.toLowerCase()}` : role;
    if (key === suggestFor) return;   // back and forth keeps the ticks; a new role (or new words) brings new guesses
    suggestFor = key; state.picks = []; answer = ''; refresh();
    if (!typed) { renderSuggest(SUGGEST[role]); return; }
    suggest.setAttribute('aria-busy', 'true');
    suggest.replaceChildren(...[0, 1, 2].map(() => Object.assign(document.createElement('span'), { className: 'ugc__suggest-skel' })));
    askAI(typed).then((items) => { if (suggestFor === key) renderSuggest(items); });
  }
  function renderSuggest(items) {
    suggest.removeAttribute('aria-busy');
    suggest.replaceChildren(...items.map((text, n) => {
      const label = document.createElement('label');
      label.className = 'chip chip--dark chip--wrap';
      label.style.setProperty('--n', n);
      const input = Object.assign(document.createElement('input'), { type: 'checkbox', className: 'dock__input', value: text, checked: pendingPicks.includes(text) });
      const check = Object.assign(document.createElement('i'), { className: 'ic ic--check' });
      check.setAttribute('aria-hidden', 'true');
      label.append(input, text, check);
      input.addEventListener('change', () => {
        state.picks = [...suggest.querySelectorAll('input:checked')].map((i) => i.value);
        answer = state.picks.length ? 'ai' : time.value.trim() ? 'text' : '';
        if (answer === 'text') state.time = time.value;
        if (answer === 'ai' && document.activeElement === time) time.blur();
        hint.hidden = true;
        either();
        refresh();
      });
      return label;
    }));
    if (pendingPicks.length) { state.picks = [...suggest.querySelectorAll('input:checked')].map((i) => i.value); pendingPicks = []; refresh(); }
    either();
  }


  // 3 · Result. The request carries everything the master prompt needs; for now it answers with the sample
  function generate() {
    if (quota.cap && quota.left === 0) { go(STEPS[0]); return; }   // none left: the photo step says so
    const run_ = ++state.run;
    root.classList.add('is-busy');
    setCopy(COPY.busy);
    COPY.busyMore.forEach(([sec, text]) => setTimeout(() => { if (run_ === state.run && state.step === 'result' && root.classList.contains('is-busy')) status.textContent = text; }, sec * 1000));
    navs.result.hidden = true;   // nothing to cancel with while it's made (owner's call, Dec 2026)
    run.hidden = false; status.hidden = false; status.textContent = '';
    result.hidden = true; result.classList.remove('is-in');
    refresh();
    request({ photo: state.photoFile, who: state.who === 'other' ? state.text.trim() : state.who, time: [state.time.trim(), ...state.picks].filter(Boolean).join('; '), style: state.style })
      .then((url) => watermark(url).catch((e) => { console.error('ugc card failed', e); return url; }))   // the logo and the site drawn on in code: the image model spoils a logo it draws itself
      .then((url) => new Promise((resolve) => { const img = new Image(); img.onload = img.onerror = () => resolve(url); img.src = url; }))
      .then((url) => {
        if (run_ !== state.run || state.step !== 'result') return;
        if (state.resultUrl.startsWith('blob:')) URL.revokeObjectURL(state.resultUrl);
        state.resultUrl = url;
        result.src = url;
        result.hidden = false;
        root.classList.remove('is-busy');
        run.hidden = true; status.hidden = true;
        navs.result.hidden = false;
        setCopy(COPY.done);
        refresh();
        requestAnimationFrame(() => result.classList.add('is-in'));
        if (state.storyUrl) URL.revokeObjectURL(state.storyUrl);
        state.storyUrl = '';
        state.file = null; dayLimit.start(null); makeFile(url).then((f) => { if (state.resultUrl === url) state.file = f; dayLimit.start(f); });   // ready before the tap: a share sheet must open from the tap itself
        // the 9:16 story (storyImage) is off: the file is the 4:5 picture itself (owner, 3 Dec 2026)
      })
      .catch((err) => {   // never wait for ever: say so in the head bubble and go back where a tap tries again
        if (run_ !== state.run || state.step !== 'result') return;
        console.warn('ugc: failed', err && err.message);
        go(err && err.photo ? 'photo' : LAST_ASK);
        setCopy(err && err.limit ? COPY.photo : err && err.photo && err.message !== 'failed' ? { title: err.message, sub: '' } : COPY.failed);   // 429: none left (setLeft put the page's words in COPY.photo)   // the photo: the server's own words (too big, unreadable)
      });
  }
  // The file (owner, 5 Dec 2026, claude/ugc-footer-copy.md): 4:5, 1080 × 1350. The picture fills the top 900, the text
  // the bottom 450 on Black. Left: one sentence — «AI քեզ բա՜ն,» (ExtraBold Italic, Orange) + the question (Regular, white,
  // made per person by /api/ugc, starts lower-case) and, as its own paragraph, «Դրա համար AI կա։» (ExtraBold Italic,
  // Orange); 62px, line height 1.22, stepping down to 44 for long questions; the block is centred vertically. Top right,
  // inside the black: the brand eyes with ™, alone. Under the eyes, after a gap: #AIՔեզԲան and aiqezban.ai on two small lines. All drawn in code: the image model spoils text
  // The brand eyes (trademark.svg): white eyes, black pupils; TM_MARK (the ™) is declared further down
  const EYES = 'M150.598 126.142C166.214 126.142 178.873 112.423 178.873 95.5001C178.873 78.5772 166.214 64.8584 150.598 64.8584C134.983 64.8584 122.324 78.5772 122.324 95.5001C122.324 112.423 134.983 126.142 150.598 126.142Z M89.4012 126.142C105.017 126.142 117.675 112.423 117.675 95.5001C117.675 78.5772 105.017 64.8584 89.4012 64.8584C73.7858 64.8584 61.127 78.5772 61.127 95.5001C61.127 112.423 73.7858 126.142 89.4012 126.142Z';
  const PUPILS = 'M145.962 108.905C153.366 108.905 159.367 102.904 159.367 95.5001C159.367 88.0965 153.366 82.0947 145.962 82.0947C138.558 82.0947 132.557 88.0965 132.557 95.5001C132.557 102.904 138.558 108.905 145.962 108.905Z M94.0382 108.905C101.442 108.905 107.444 102.904 107.444 95.5001C107.444 88.0965 101.442 82.0947 94.0382 82.0947C86.6346 82.0947 80.6328 88.0965 80.6328 95.5001C80.6328 102.904 86.6346 108.905 94.0382 108.905Z';
  async function watermark(src) {
    const load = (u) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = u; });
    const img = await load(src);
    // every word on the card is italic (owner): the orange runs ExtraBold Italic, the question Italic, the signature Bold Italic
    await Promise.all(['italic 800 62px "Adelle Sans ARM"', 'italic 400 62px "Adelle Sans ARM Card"', 'italic 700 34px "Adelle Sans ARM Card"'].map((f) => document.fonts.load(f).catch(() => {})));
    if (root.dataset.ugcFrame === 'polaroid') return polaroid(img);
    const W = 1080, H = 1350, IH = 900, m = 60, textW = 790, LH = 1.22, GAP = 0;   // the slogan follows on the next line, no extra gap (owner)
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    // the picture: cover the top 900 (the server sends 6:5, the same shape, so nothing is cut)
    const iw = img.naturalWidth, ih = img.naturalHeight;
    let sw = iw, sh = Math.round(iw * IH / W);
    if (sh > ih) { sh = ih; sw = Math.round(ih * W / IH); }
    g.drawImage(img, (iw - sw) / 2, Math.round((ih - sh) / 2), sw, sh, 0, 0, W, IH);
    // the sentence: words wrapped, each in its run's weight and colour; a size that fits, then centred vertically
    const q = (state.question || '').trim();
    const BOLD = (z) => `italic 800 ${z}px "Adelle Sans ARM", sans-serif`, REG = (z) => `italic 400 ${z}px "Adelle Sans ARM Card", sans-serif`;
    // new-year-create.html: one fixed line, «AI քեզ բա՜ն, սա ես եմ», in place of the question and the slogan (owner, 8 Dec 2026)
    const fixed = root.dataset.ugcLine;
    const paras = fixed ? [[['AI քեզ բան,', '#FF5E16', BOLD, true]], [[fixed, '#fff', REG]]]   // two lines, big (owner, 8 Dec 2026)
      : [[['AI քեզ բան,', '#FF5E16', BOLD, true], [q, '#fff', REG]], [['Դրա համար AI կա։', '#FF5E16', BOLD]]];
    // Lay out at a size and a column width; a fit is checked for height, and a lone word on the question's last line
    // (a widow like «ես։») is avoided by trying a narrower column first, then a smaller size
    function layout(size, colW) {
      const out = []; let y = 0, widow = false;
      paras.forEach((runs, pi) => {
        if (pi) y += GAP;
        let x = 0, row = y;
        for (const [text, color, font, mark] of runs) {
          g.font = font(size);
          const space = g.measureText(' ').width;
          for (const word of text.split(/\s+/).filter(Boolean)) {
            const w = g.measureText(word).width;
            if (x > 0 && x + w > colW) { x = 0; row += size * LH; }
            out.push({ word, color, font, x, y: row, mark: mark && word === 'բան,', pi });
            x += w + space;
          }
        }
        if (pi === 0) {
          const last = out.filter((l) => l.pi === 0 && l.y === row);
          const first = out.filter((l) => l.pi === 0 && l.y === 0);
          // a lone last word, or «AI քեզ բա՜ն,» left alone on the first line, both read badly
          widow = (row > 0 && last.length === 1) || (row > 0 && first.length <= 3);
        }
        y = row + size * LH;
      });
      return { lines: out, height: y - size * LH + size * 1.1, widow };
    }
    const MAX = fixed ? 150 : 62, MIN = fixed ? 100 : 44;
    let size = MAX, lines, height;
    search: for (; size >= MIN; size -= 2) {
      let fallback = null;
      for (let colW = textW; colW >= textW - 200; colW -= 40) {
        const r = layout(size, colW);
        if (r.height > H - IH - 90) continue;
        if (!fallback) fallback = r;
        if (!r.widow) { ({ lines, height } = r); break search; }
      }
      if (fallback && size <= 50) { ({ lines, height } = fallback); break; }
      if (size === MIN) { const r = fallback || layout(size, textW); ({ lines, height } = r); }
    }
    const top = IH + (H - IH - 20 - height) / 2 + size * 0.85;   // centred, nudged up a little from the signature
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    for (const { word, color, font, x, y, mark } of lines) {
      g.font = font(size); g.fillStyle = color; g.fillText(word, m + x, top + y);
      if (mark) {   // ՜ over the ա of բան, not after it
        const pre = g.measureText('բա').width, aw = g.measureText('ա').width;
        g.fillText('՜', m + x + pre - aw * 0.62, top + y - size * 0.04);
      }
    }
    // top right, inside the black: the eyes (trademark.svg, eyes and ™) and the site under them
    const k = 0.9, ew = 138 * k, ex = W - m - ew;
    // the fixed big line (owner, 8 Dec 2026: «logo position is off»): the block lines up with the two lines of text, the
    // eyes level with the first line (their middle on its middle), the site on the second line's baseline, both on the
    // right margin (m, as the text's left)
    const y1 = top + Math.min(...lines.map((l) => l.y)), y2 = top + Math.max(...lines.map((l) => l.y));
    const ey = fixed ? y1 - size * 0.36 - 31 * k : IH + (H - IH - 20 - height) / 2;
    g.save(); g.translate(ex, ey); g.scale(k, k); g.translate(-61, -64);
    g.fillStyle = '#fff'; g.fill(new Path2D(EYES)); g.fill(new Path2D(TM_MARK));
    g.fillStyle = '#000'; g.fill(new Path2D(PUPILS));
    // New Year pages (data-ugc-hat): the mascot's hat on the eyes, so the saved and shared card wears it too (owner,
    // 8 Dec 2026); the same drawing as new-year-create.html's hat, a little smaller to sit on the eyes alone
    if (root.dataset.ugcHat !== undefined) {
      g.translate(122, 47); g.rotate(-8 * Math.PI / 180); g.scale(0.72, 0.72); g.translate(-129, -95);
      g.fillStyle = '#FF5E16'; g.fill(new Path2D('M52 92 C62 36 124 10 204 30 C180 44 184 68 206 92 Z'));
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(38, 80, 182, 30, 15); g.fill();
      g.beginPath(); g.arc(210, 30, 15, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // under the eyes, after a clear gap: aiqezban.ai, right-aligned (owner, 8 Dec 2026: no #AIՔեզԲան, the site bigger)
    g.font = 'italic 700 34px "Adelle Sans ARM Card", sans-serif'; g.textAlign = 'right';
    g.fillStyle = '#fff';
    const site = g.measureText('aiqezban.ai'), lean = Math.max(0, site.actualBoundingBoxRight - site.width);   // the italic's lean past its box: kept inside the margin
    g.fillText('aiqezban.ai', W - m - lean, fixed ? y2 : ey + 62 * k + 72);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.85));
    return URL.createObjectURL(blob);
  }

  // The New Year card, a 9:16 Instagram story (owner, 8 Dec 2026), assets/ugc/story-frame.webp, 1080 × 1920, locked
  // (no dynamic text): the picture fills the whole card; the frame is transparent but for, with no box (owner, 8 Dec 2026:
  // «leave the text only», with a dark shadow so it reads on any picture), «AI Քեզ Ամանո՜ր» in Orange with a white outline, the owner's own
  // handwritten «Շնորհավո՜ր 2027 թ.» in white and the round logo in its red hat over aiqezban.ai. The text sits clear of Instagram's top bar (~250px) and
  // reply bar (~340px). The same file is the on-screen preview and the download. Source (layout script, handwriting): kept outside the site
  const POLAROID = { src: 'assets/ugc/story-frame.webp?v=8', x: 0, y: 0, w: 1080, h: 1920 };
  async function polaroid(img) {
    const frame = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = POLAROID.src; });
    const { x, y, w: PW, h: PH } = POLAROID, W = frame.naturalWidth, H = frame.naturalHeight;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(PW / iw, PH / ih), sw = PW / k, sh = PH / k;
    g.drawImage(img, (iw - sw) / 2, (ih - sh) * 0.38, sw, sh, x, y, PW, PH);   // the picture filling the whole 9:16 card; a taller one keeps its upper part (the faces)
    g.drawImage(frame, 0, 0);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.9));
    return URL.createObjectURL(blob);
  }

  // The file to share and download: a 9:16 story (1080 × 1920) on Black, the eye logo with its ™ on top, the picture, then
  // #AIՔեզԲան on a tilted Feed Yellow band and the site, so a story carries the brand and the contest's tag
  const TM_MARK = 'M186.51 65.7559V68.0741H183.971V75.072H181.4V68.0741H178.873V65.7559H186.51Z M199.153 75.072H196.57L195.839 69.7098L193.379 75.0843H192.623L190.145 69.7098L189.425 75.072H186.83L188.238 65.7559H190.796L192.992 70.8228L195.199 65.7559H197.77L199.153 75.072Z';
  async function storyImage(src) {
    const W = 1080, H = 1920, PAD = 60;
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
    await Promise.all([document.fonts.load('italic 800 88px "Adelle Sans ARM"'), document.fonts.load('600 40px "Adelle Sans ARM"')]).catch(() => {});
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const pw = W - 2 * PAD, ph = Math.min(pw * img.height / img.width, H * 0.6);
    const top = Math.round((H - (150 + 80 + ph + 90 + 130)) / 2);   // eyes · gap · picture · gap · band, centred
    // The eyes with the ™ (the drawing is 112.6 × 50)
    const ew = 340, s = ew / 112.6;
    g.save(); g.translate((W - ew) / 2, top); g.scale(s, s);
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(23.05, 24.98, 23.05, 24.98, 0, 0, Math.PI * 2); g.ellipse(72.94, 24.98, 23.05, 24.98, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000';
    g.beginPath(); g.arc(26.83, 24.98, 10.93, 0, Math.PI * 2); g.arc(69.16, 24.98, 10.93, 0, Math.PI * 2); g.fill();   // looking at you
    g.fillStyle = '#fff'; g.transform(0.81531, 0, 0, 0.81531, -49.837, -52.879); g.fill(new Path2D(TM_MARK));
    g.restore();
    const py = top + 150 + 80;
    g.drawImage(img, PAD, py, pw, ph);
    const tag = '#AIՔեզԲան';
    g.font = 'italic 800 88px "Adelle Sans ARM", sans-serif';
    const tw = g.measureText(tag).width;
    g.save(); g.translate(W / 2, py + ph + 90 + 65); g.rotate(-2.5 * Math.PI / 180);
    g.fillStyle = '#FFCA53'; g.fillRect(-tw / 2 - 40, -65, tw + 80, 130);
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tag, 0, 4);
    g.restore();
    g.font = '600 40px "Adelle Sans ARM", sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText('aiqezban.ai', W / 2, H - 80);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.9));
    return URL.createObjectURL(blob);
  }
  // TODO: the real call once the image API is chosen (model-agnostic: photo, who, style id → image URL, status, error,
  // cost). Until then a simulated answer, 2–5 s
  // POST /api/ugc (api/ugc.js): the picture + line 1 of the footer. ?mock=1 on the page asks the server for the sample
  const history = [];
  async function request({ photo, who, time }) {
    const form = new FormData();
    form.append('photo', await shrink(photo));
    if (document.documentElement.dataset.theme) form.append('theme', document.documentElement.dataset.theme);   // new-year-create.html: data-theme="winter" → the winter prompt (api/ugc.js)
    form.append('who', who); form.append('time', time); history.slice(-6).forEach((h) => form.append('history', h));   // exclusion only (api/ugc.js)
    const mock = new URLSearchParams(location.search).get('mock') === '1' ? '?mock=1' : '';
    const res = await fetch('/api/ugc' + mock, { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (typeof data.left === 'number') setLeft(data.left);   // the server's count (lib/ugc-limit.mjs)
    else if (res.ok && data.image && quota.cap) setLeft(quota.left - 1);   // no server count (no Redis, the sample): the page's own
    if (!res.ok || !data.image) throw Object.assign(new Error(data.error || 'failed'), { photo: res.status === 400 || res.status === 413 || res.status === 422 || res.status === 429, limit: res.status === 429 });   // 400 / 413 / 422 (no face): the photo itself (api/ugc.js · MSG)
    if (data.history) history.push(data.history);
    if (data.mock) setTimeout(() => toast('Նմուշ նկար։ AI-ն միացված չէ'), 1200);   // no AI key on this server: the sample, said plainly
    state.question = data.question;
    return data.image;
  }
  // The photo as a JPEG ≤ 1024px (Vercel refuses bodies over 4.5 MB)
  async function shrink(file) {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) return file;
    const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));   // enough for the face; a smaller upload is faster
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((resolve) => c.toBlob((b) => resolve(b ? new File([b], 'photo.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.88));
  }

  // The picture as a file, made once per result (state.file), so Download and Share can hand it over straight from the tap
  async function makeFile(url) {
    const blob = await (await fetch(url)).blob();
    return new File([blob], 'aiqezban.jpg', { type: blob.type || 'image/jpeg' });
  }
  const fileNow = async () => state.file || (state.file = await makeFile(state.storyUrl || state.resultUrl));
  // A phone (touch first): a web page can't write into the photo gallery itself, only the share sheet can, where iOS
  // has «Save Image» and Android «Save to device» / Gallery. A plain download there lands in Files / Downloads
  const isPhone = window.matchMedia('(pointer: coarse)').matches;
  // Android puts a plain download in Downloads, which the Gallery / Google Photos shows: Download saves straight there
  // (owner, 8 Dec 2026). iPhone keeps the share sheet: its «Save Image» is the only way into Photos
  const isAndroid = /Android/i.test(navigator.userAgent);
  // Share (owner, 8 Dec 2026: «share is downloading, not sharing»): the picture through the share sheet where the browser
  // can share files; else the page's link through the share sheet (desktop, in-app browsers); else the link is copied.
  // Never a download: that's the other button. The link is the start page (data-ugc-share-url), not this step
  const shareLink = () => new URL(root.dataset.ugcShareUrl || location.pathname, location.origin).href;
  async function shareImage() {
    const link = shareLink();
    try {
      const file = await fileNow();
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: TEXT.shareText }); toast('Կիսվեցիր'); return true; }
      if (navigator.share) { await navigator.share({ url: link, text: TEXT.shareText }); toast('Կիսվեցիր'); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return false; console.warn('ugc: share', e && e.name); }
    try { await navigator.clipboard.writeText(`${TEXT.shareText} ${link}`); toast('Հղումը պատճենվեց'); return true; }
    catch { toast(link); return false; }
  }
  async function saveImage() {
    if (isPhone && !isAndroid) {
      try {
        const file = await fileNow();
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); await settle(); confirmSaved(); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }   // the menu closed with nothing picked: no message
    }
    if (await download()) confirmSaved();   // every screen now, not phones only (owner, 7 Dec 2026); only once it's handed over
  }
  // A moment for the browser or the phone to write the file after it took it (owner, 8 Dec 2026: «saved» came too early).
  // No browser reports when a plain download has finished, so the confirmation waits for the file to be built and handed
  // over, then this beat
  const settle = () => new Promise((resolve) => setTimeout(resolve, 900));
  // «Նկարը պահված է» once the phone's share menu closes with something picked (the page can't tell Save Image from a chat
  // app) or the plain download went: 3 s in the head bubble, then the result's own line again
  let savedTimer = 0;
  function confirmSaved() {
    toast('Նկարը պահված է');
    if (state.step !== 'result' || root.dataset.ugcFrame) return;   // the New Year page: the toast only, the bubbles stay as they are (owner, 8 Dec 2026: the height jumped)
    setCopy(COPY.saved);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { if (state.step === 'result') setCopy(COPY.done); }, 3000);
  }
  // A short pill over the arrows, «Նկարը պահված է ✓» / «Կիսվեցիր ✓», 2.5 s (tailwind.css · .ugc__toast); also read out
  let toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('p'); toastEl.className = 'ugc__toast'; toastEl.setAttribute('role', 'status');
      (root.querySelector('.ugc__frame') || root).append(toastEl);
    }
    toastEl.innerHTML = '<i class="ic ic--check" aria-hidden="true"></i>'; toastEl.append(text);
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2500);
  }
  // The finished file itself (built first, never a half-made card), as its own blob URL → true once handed to the browser
  async function download() {
    let file;
    try { file = await fileNow(); } catch { return false; }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = 'aiqezban.jpg';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    await settle();
    return true;
  }
  // Step 1's likes: every so often a heart or a thumbs-up pops up over the gift and drifts up (tailwind.css · .like); only
  // while the gift shows (step 1, no photo yet), never with reduced motion or in a hidden tab
  const likes = $('[data-ugc-likes]');
  if (likes && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const HEART = '<svg viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
    const THUMB = '<svg viewBox="0 0 24 24"><path d="M7 10v12H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H8.5V10l3.5-8a3.13 3.13 0 0 1 3 3.88Z"/></svg>';
    const KINDS = [['heart', HEART], ['thumb', THUMB], ['pink', HEART], ['orange', HEART], ['thumb', THUMB]]
      .filter(([kind]) => root.dataset.ugcLikes !== 'hearts' || kind !== 'thumb');   // new-year-create.html: hearts only (owner, 8 Dec 2026)
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pop = () => {
      const [kind, svg] = KINDS[Math.floor(Math.random() * KINDS.length)];
      const w = likes.clientWidth, h = likes.clientHeight, bare = kind === 'pink' || kind === 'orange';
      const el = document.createElement('span');
      el.className = `like like--${kind}`;
      el.innerHTML = svg;
      el.style.cssText = `--x:${rnd(.06, .82) * w}px; --y:${rnd(.45, .78) * h}px; --s:${w * rnd(bare ? .07 : .09, bare ? .11 : .13)}px;` +
        `--rise:${rnd(.2, .34) * h}px; --dx:${rnd(-.12, .12) * w}px; --r:${rnd(-18, 18)}deg; --t:${rnd(2.4, 3.6)}s`;
      el.addEventListener('animationend', () => el.remove());
      likes.append(el);
    };
    (function loop() {
      setTimeout(() => {
        if (!document.hidden && state.step === 'photo' && !state.photoUrl) { pop(); if (Math.random() < .3) setTimeout(pop, 140); }
        loop();
      }, rnd(380, 820));
    })();
  }

  const sheet = document.getElementById('contest-sheet');
  $('[data-ugc-download]').addEventListener('click', saveImage);   // phones: the share sheet's «Save Image» puts it in Photos
  $('[data-ugc-share]').addEventListener('click', async () => { if (await shareImage() && sheet && !sheet.open) sheet.showModal(); });   // after sharing: the contest rules

  const again = document.getElementById('ugc-new');
  $('[data-ugc-new]').addEventListener('click', () => { const a = root.dataset.ugcAgain; if (a === 'same') generate(); else if (a === 'photo') go('photo'); else again.showModal(); });   // data-ugc-again: "same" = one more from the same photo; "photo" = back to the photo step to keep it or pick another (new-year-create.html, owner, 8 Dec 2026)
  again.addEventListener('close', () => {
    if (again.returnValue !== 'new') return;
    state.who = ''; state.text = ''; state.time = ''; time.value = ''; state.picks = []; suggestFor = null;
    $$('input[name="ugc-who"]').forEach((r) => { r.checked = false; });
    about.value = ''; other.hidden = true;
    go('photo');
  });
  again.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => again.close('stay')));

  // The contest tab opens its sheet; ✕, Escape or the dimmed page close it
  const tab = root.querySelector('[data-contest-tab]');
  if (sheet && tab) {
    tab.addEventListener('click', () => { if (!sheet.open) sheet.showModal(); });
    sheet.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => sheet.close()));
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  }


  // One picture a day (owner, 3 Dec 2026). The prototype keeps the day's picture in this browser (localStorage): the result
  // shows a second bubble with a countdown, «start again» hides, and coming back within 24 hours opens it again.
  // A private window or cleared site data gets round it; the real limit belongs on the server with the image API.
  // ?reset clears it, for testing
  // DAILY_LIMIT_ENABLED: false while testing (owner, 3 Dec 2026): no limit, no countdown, nothing kept; true turns it all back on
  const DAILY_LIMIT_ENABLED = false;
  const DAY = 24 * 60 * 60 * 1000, KEY = 'aqb-ugc-day';
  const note = $('[data-ugc-note]'), waitTime = $('[data-ugc-wait-time]'), again_ = $('[data-ugc-new]'), forward = $('[data-ugc-forward]');
  forward.addEventListener('click', () => go('result'));
  // Three pictures per person (owner, 8 Dec 2026; data-ugc-cap="3" on new-year-create.html). The server counts for real
  // (lib/ugc-limit.mjs, with Redis); the page keeps its own count too, so the count on «Էլի մեկը» works without it (the
  // sample, staging). The server's number wins whenever it sends one. ?reset clears the page's count (testing).
  // None left: the photo step says so in its bubble, the camera and the create button go, «Էլի մեկը» goes (.is-spent)
  const quota = { cap: Number(root.dataset.ugcCap) || 0, left: null };
  const leftChip = $('[data-ugc-left]');
  const PHOTO_TITLE = COPY.photo.title;
  function setLeft(n) {
    if (!quota.cap) return;
    quota.left = Math.max(0, Math.min(quota.cap, n));
    try { localStorage.setItem('aqb-ugc-made', String(quota.cap - quota.left)); } catch (e) {}
    const againLabel = root.querySelector('.ugc__again-label');
    if (TEXT.again && againLabel) {   // the button says it all: «Եվս երկու նկար» (owner, 8 Dec 2026: the round «2» was confusing); none left: «Մնաց 0 նկար», greyed out, «Հետ» beside it
      againLabel.textContent = quota.left > 0 ? TEXT.again.replace('{left}', (TEXT.againWords || [])[quota.left] || quota.left) : (TEXT.againNone || '');
      const againBtn = againLabel.closest('[data-ugc-new]'); if (againBtn) againBtn.disabled = quota.left === 0;
      root.classList.add('has-again-count'); if (leftChip) leftChip.hidden = true;
    } else if (leftChip) { leftChip.textContent = TEXT.left.replace('{left}', quota.left).replace('{cap}', quota.cap); leftChip.hidden = quota.left === quota.cap; leftChip.setAttribute('aria-label', TEXT.leftLabel.replace('{left}', quota.left)); }   // on «Էլի մեկը»: how many more (owner: not on the picture, not «3/3» while it's made)
    root.classList.toggle('is-spent', quota.left === 0);
    COPY.photo.title = quota.left === 0 ? TEXT.limit : PHOTO_TITLE;
    if (state.step === 'photo' && !root.classList.contains('is-busy')) setCopy(COPY.photo);
    refresh();
  }
  if (quota.cap) {
    let made = 0;
    try { made = Number(localStorage.getItem('aqb-ugc-made')) || 0; } catch (e) {}
    queueMicrotask(() => setLeft(quota.cap - made));   // after the rest of this block has run (refresh() needs dayLimit)
    fetch('/api/ugc', { cache: 'no-store' }).then((r) => r.json()).then((d) => { if (typeof d.left === 'number') setLeft(d.left); }).catch(() => {});
  }

  const dayLimit = {
    read() { if (!DAILY_LIMIT_ENABLED) return null; try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
    left() { const d = this.read(); return d ? Math.max(0, d.at + DAY - Date.now()) : 0; },
    saved() { const d = this.read(); return d && d.img && this.left() > 0 ? d.img : ''; },
    start(file) {   // called the moment the result shows: the limit starts at once with the answers; the picture is kept when its file is ready
      if (!DAILY_LIMIT_ENABLED) return;
      const write = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } };
      let d = this.read();
      if (!d || this.left() <= 0) {
        d = { at: Date.now(), img: '', who: state.who, text: state.text, time: state.time, picks: state.picks, items: [...suggest.querySelectorAll('input')].map((i) => i.value), photo: '' };
        write(d); showWait();
        smallPhoto(state.photoUrl).then((pic) => { const now = this.read(); if (pic && now && now.at === d.at && !write({ ...now, photo: pic })) write(now); });
      }
      if (!file || d.img) return;
      const r = new FileReader();
      r.onload = () => { const now = this.read() || d; if (!write({ ...now, img: r.result })) write({ ...now, img: '' }); };
      r.readAsDataURL(file);
    },
    // Coming back within the day: the picture, and every answer as it was, so going back shows them (owner, 3 Dec 2026)
    restore() {
      const d = this.read();
      if (!d) return;
      state.who = d.who || ''; state.text = d.text || ''; state.time = d.time || ''; pendingPicks = d.picks || [];
      $$('input[name="ugc-who"]').forEach((r) => { r.checked = r.value === state.who; });
      about.value = state.text; other.hidden = state.who !== 'other'; time.value = state.time;
      if (state.who === 'other' && state.text.trim() && d.items && d.items.length === 3) asked.set(state.text.replace(/\s+/g, ' ').trim(), Promise.resolve(d.items));
      if (d.photo) { state.photoUrl = d.photo; photo.src = d.photo; }
    },
  };
  // The photo, small enough to keep with the day's answers (a JPEG, 720px at most)
  function smallPhoto(url) {
    return new Promise((resolve) => {
      if (!url) { resolve(''); return; }
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => resolve('');
      img.src = url;
    });
  }
  if (new URLSearchParams(location.search).has('reset')) { try { localStorage.removeItem(KEY); } catch {} }
  let waitTimer = 0;
  const pad = (n) => String(n).padStart(2, '0');
  function showWait() {
    const ms = dayLimit.left(), on = ms > 0;
    clearTimeout(waitTimer);
    if (note.hidden === on) {   // the limit starts or ends: the second bubble shows or hides, the actions swap
      note.hidden = !on; again_.hidden = on; forward.hidden = !on; root.classList.toggle('is-waiting', on);
      refresh();
    }
    if (!on) return;
    const secs = Math.floor(ms / 1000);
    waitTime.textContent = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;   // a live countdown, 23:59:59 (owner, 3 Dec 2026)
    waitTimer = setTimeout(showWait, (ms % 1000) + 20);   // ticks each second
  }

  function showSaved(url) {   // the day's picture, back without making a new one
    state.run++;
    state.resultUrl = url; state.file = null; makeFile(url).then((f) => { if (state.resultUrl === url) state.file = f; });
    result.src = url; result.hidden = false;
    root.classList.remove('is-busy'); run.hidden = true; status.hidden = true; navs.result.hidden = false;
    setCopy(COPY.done); refresh();
    requestAnimationFrame(() => result.classList.add('is-in'));
    showWait();
  }

  showWait();
  if (dayLimit.saved()) dayLimit.restore();
  go(dayLimit.saved() ? 'result' : 'photo');
})();
