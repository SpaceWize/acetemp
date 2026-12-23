/* SNOWBALLS AND SNOWMEN. Loaded by gate.js only when window.ACE_XMAS is true, after xmas.js.

   Press in the snow along the bottom of the window and drag sideways (mouse or finger): a snowball forms and grows as it
   rolls, out of the snow it rolls over, which sinks behind it (AceSnow.dig in xmas.js). A mouse can also scoop straight up;
   a finger holds still a moment first, since a swipe up or down scrolls the page. Lift a ball and let go over another and
   it stacks: two or three are a snowman. Nothing is thrown: let go in the air and it drops straight down. A snowman that is
   dropped, or a ball dropped from high up, falls apart into a pile of snow (AceSnow.pour) that can be rolled up again.
   Snowmen watch the pointer (or Little Ace when it is still), wobble when brushed or bumped, hop when tapped, lean in the
   blizzard, and jump when Little Ace crashes down beside them. The head can be pulled off. The snowmen and the shape of the
   snow are kept for the visit (sessionStorage) and carry from page to page.

   One body = one stack: parts[0] is the bottom ball, x/y is where it touches the ground. A loose snowball is a stack of 1.
   Drawn on its own canvas at z 79: in front of the back bank (78), behind Little Ace (80) and the front drift (82),
   which hides the bottoms. The canvas ignores the pointer, so the page underneath still works; presses are
   picked up on the window and only kept when they land on a ball or start a roll. Nothing runs while there are no snowballs. */
(() => {
  'use strict';
  if (!window.ACE_XMAS) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const G = 1900, PACK = 1.7, GAP = 0.84, TAU = Math.PI * 2, KEY = 'ace-xmas-men';
  const small = () => innerWidth < 600;
  const maxR = () => small() ? 38 : 58;
  const maxBodies = () => small() ? 5 : 9;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const snowTop = () => window.AceSnow && AceSnow.top ? AceSnow.top() : 30;
  const level = () => innerHeight - Math.max(6, snowTop() * 1.3);      // where a ball rests: just under the crest of the back bank (about 1.5x the front drift)
  const rise = (x) => window.AceSnow && AceSnow.at ? AceSnow.at(x) : 0;
  const ground = (x, r) => level() - (r ? (rise(x - r * 0.4) + rise(x) * 2 + rise(x + r * 0.4)) / 4 : rise(x));
  const SCARVES = [['#c8382f', '#96231d'], ['#d9a441', '#a87620'], ['#2f7d55', '#1d5638']];

  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.className = 'ace-snowmen';
  cv.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:79;display:none';
  const c = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function size() {
    dpr = Math.min(small() ? 1.5 : 2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); drawn = null;
  }

  /* ── packed snow: three lumpy, speckled balls that turn as they roll; the light on them does not turn ── */
  const T = 256, TEX = [0, 1, 2].map((n) => {
    const t = document.createElement('canvas'); t.width = t.height = T;
    const g = t.getContext('2d'), m = T / 2, R = m - 6, p = n * 2.1;
    g.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = i / 90 * TAU, r = R * (0.972 + 0.014 * Math.sin(a * 3 + p) + 0.009 * Math.sin(a * 5 + p * 2) + 0.005 * Math.sin(a * 11 + p));
      g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
    }
    g.closePath(); g.fillStyle = '#f3f5f8'; g.fill(); g.clip();
    for (let i = 0; i < 16; i++) {                                       // soft dents
      const x = Math.random() * T, y = Math.random() * T, r = 16 + Math.random() * 30, s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, 'rgba(176,192,214,.26)'); s.addColorStop(1, 'rgba(176,192,214,0)');
      g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1500; i++) {                                     // grain
      g.fillStyle = Math.random() < 0.6 ? 'rgba(255,255,255,.75)' : 'rgba(150,168,194,.34)';
      const s = 0.8 + Math.random() * 1.7; g.fillRect(Math.random() * T, Math.random() * T, s, s);
    }
    return t;
  });
  const SHADE = document.createElement('canvas'); SHADE.width = SHADE.height = T;
  { const g = SHADE.getContext('2d'), m = T / 2, s = g.createRadialGradient(m * 0.7, m * 0.6, m * 0.15, m * 0.86, m * 0.84, m * 1.12);
    s.addColorStop(0, 'rgba(255,255,255,.5)'); s.addColorStop(0.45, 'rgba(214,224,238,.05)'); s.addColorStop(0.8, 'rgba(116,138,172,.3)'); s.addColorStop(1, 'rgba(84,104,140,.5)');
    g.fillStyle = s; g.beginPath(); g.arc(m, m, m - 9, 0, TAU); g.fill(); }

  /* ── bodies ── */
  let bodies = [], bits = [], pours = [], props = [], drag = null, pend = null, now = 0, stormUntil = 0, idN = 0, dirty = false, running = false, last = 0, drawn = null;
  const ptr = { x: 0, y: 0, vx: 0, vy: 0, t: -1e9, mt: 0 };
  const ace = { x: 0, y: 0, vx: 0, vy: 0, hit: 0, on: false };
  const part = (r) => ({ r, a: Math.random() * TAU, tex: Math.floor(Math.random() * 3) });
  const body = (x, y, parts) => ({ x, y, parts, vx: 0, vy: 0, l: 0, lv: 0, sq: 0, sv: 0, held: false, air: false, born: now, melt: 1, cheer: 0, shock: 0,
    fx: 0, fy: 0, nd: 1, blink: 2 + Math.random() * 4, ph: Math.random() * 6, look: null, id: ++idN, scarf: idN % 3, aim: null });
  const isMan = (b) => b.parts.length > 1;
  const mass = (b) => b.parts.reduce((s, p) => s + p.r * p.r, 0);
  /* Centres of every ball in the stack, bottom first, bent by its lean. */
  function centres(b) {
    const out = [{ x: b.x, y: b.y - b.parts[0].r, r: b.parts[0].r }];
    for (let i = 1; i < b.parts.length; i++) {
      const p = out[i - 1], d = (b.parts[i - 1].r + b.parts[i].r) * GAP, a = b.l * (0.45 + 0.55 * i);
      out.push({ x: p.x + Math.sin(a) * d, y: p.y - Math.cos(a) * d, r: b.parts[i].r });
    }
    return out;
  }
  const bump = (b, k) => { if (!calm.matches) b.lv = clamp(b.lv + k, -7, 7); };
  const squash = (b, k) => { if (!calm.matches) b.sv = clamp(b.sv + k, -9, 9); };
  const dust = (x, n, o) => { if (window.AceSnow && AceSnow.kick) AceSnow.kick(x, n, o); };
  function crumbs(x, y, n, v) {
    if (calm.matches) return;
    for (let i = 0; i < n && bits.length < 160; i++) {
      const a = Math.random() * TAU, s = v * (0.3 + Math.random());
      bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * 0.5, r: 1 + Math.random() * 2.6, t: 0.5 + Math.random() * 0.5 });
    }
  }
  function hop(b, k) { if (b.held || b.air) return; b.vy = -k; b.air = true; squash(b, -2.5); }
  /* It falls apart: every ball breaks into lumps that drop, the snow in it is poured out as a pile, and what he was wearing lands on top. */
  function crumble(b) {
    const cs = centres(b), man = isMan(b), wide = Math.sqrt(cs.reduce((s, q) => s + Math.PI * q.r * q.r * PACK * 0.8, 0) / 1.1);   // one broad heap, about twice as wide as it is high at the shoulders
    cs.forEach((q, i) => {
      pours.push({ x: q.x, left: Math.PI * q.r * q.r * PACK * 0.8, rate: Math.PI * q.r * q.r * PACK * 0.8 / 0.42, w: wide, wait: i * 0.09 });
      if (!calm.matches) for (let n = 0; n < 9 + q.r * 0.3; n++) {
        const a = Math.random() * TAU, d = Math.random() * q.r * 0.8;
        bits.push({ x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: Math.cos(a) * 70 * Math.random(), vy: -40 * Math.random(), r: q.r * (0.09 + Math.random() * 0.2), t: 1.6, lump: Math.floor(Math.random() * 3), a: a });
      }
    });
    if (man) {
      const h = cs[cs.length - 1], add = (k, x, y, s) => props.push({ k, x, y, s, vx: (Math.random() - 0.5) * 90, vy: -120 * Math.random(), a: (Math.random() - 0.5) * 0.6, t: 14, col: b.scarf, f: b.nd < 0 ? -1 : 1 });
      add('carrot', h.x, h.y, h.r); add('twig', h.x - h.r, h.y + h.r, cs[cs.length - 2].r); add('twig', h.x + h.r, h.y + h.r, cs[cs.length - 2].r);
      if (cs.length > 2) add('scarf', h.x, h.y + h.r * 0.8, h.r);
    }
    dust(b.x, 16, { v: 0.55, w: cs[0].r * 2, clouds: 2 });
    bodies.splice(bodies.indexOf(b), 1); dirty = true;
  }
  function stack(a, b) {                                                // a, a loose ball, lands on top of b
    const top = b.parts[b.parts.length - 1];
    b.parts.push(a.parts[0]); a.parts[0].a = 0;
    bodies.splice(bodies.indexOf(a), 1);
    b.cheer = now + 1.5; b.born = now; b.blink = 0.9;
    b.nd = a.x < b.x ? 1 : -1;
    squash(b, 4.5); bump(b, clamp((a.x - b.x) / top.r, -1, 1) * 1.6 + a.vx * 0.002);
    crumbs(b.x, centres(b)[b.parts.length - 1].y + a.parts[0].r * 0.8, 12, 90);
    dirty = true;
  }
  function behead(b, vx, vy) {                                          // the top ball comes off as a loose ball
    const at = centres(b)[b.parts.length - 1], p = b.parts.pop(), n = body(at.x, at.y + p.r, [p]);
    n.vx = vx; n.vy = vy; n.air = true; n.noStack = now + 0.35;
    b.shock = now + 1.4; squash(b, -2); bodies.push(n); dirty = true;
    return n;
  }
  function room() {                                                     // too many: the oldest loose ball falls apart, else the oldest snowman
    const live = bodies.filter((b) => !b.melting && !b.held);
    if (live.length < maxBodies()) return;
    const old = live.filter((b) => !isMan(b)).sort((a, b) => a.born - b.born)[0] || live.sort((a, b) => a.born - b.born)[0];
    if (old) crumble(old);
  }

  /* ── pointer ── */
  const UI = '.ace-companion,.ace-launcher,.ace-chat,.ace-think,.ace-gate,.ace-flash,[role="dialog"],dialog,input,textarea,select,label,button,header,nav,video,iframe';
  const locked = () => { const k = document.documentElement.classList; return k.contains('gate-locked') || k.contains('intro-lock') || k.contains('intro'); };
  const inSnow = (x, y) => y > innerHeight - Math.max(34, snowTop() * 1.55) - rise(x);
  function hitAt(x, y, pad) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; if (b.melting) continue;
      const cs = centres(b);
      for (let j = cs.length - 1; j >= 0; j--) if (Math.hypot(x - cs[j].x, y - cs[j].y) < cs[j].r + pad) return { b, j };
    }
    return null;
  }
  const isUI = (t) => !!(t && t.closest && t.closest(UI));
  function grab(b, e, fresh) {
    b.held = true; b.aim = null; b.look = null;
    drag = { b, id: e.pointerId, ox: fresh ? 0 : b.x - e.clientX, oy: fresh ? 0 : b.y - e.clientY, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: !!fresh, fresh: !!fresh };
    bodies.splice(bodies.indexOf(b), 1); bodies.push(b);                // on top while carried
    document.documentElement.classList.add('snow-hold');
    wake();
  }
  addEventListener('pointerdown', (e) => {
    swallow = false;
    if (drag || pend || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || locked() || isUI(e.target)) return;
    const h = hitAt(e.clientX, e.clientY, e.pointerType === 'touch' ? 8 : 2);
    if (h) { h.b.shock = 0; grab(h.b, e); drag.j = h.j; swallow = true; return; }
    if (inSnow(e.clientX, e.clientY)) {
      const p = pend = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', e };
      if (p.touch) setTimeout(() => { if (pend === p) scoop(e); }, 260);   // a finger held still picks up a handful
    }
  });
  addEventListener('contextmenu', (e) => { if (drag && e.pointerType !== 'mouse') e.preventDefault(); });
  function make(e, r) {                                                 // a new ball, made of the snow where the hand is
    pend = null; room(); swallow = true; now = performance.now() / 1000;
    const got = AceSnow.dig(e.clientX, Math.PI * r * r * PACK, r + 8), rr = Math.max(5, Math.sqrt(got / PACK / Math.PI));
    const b = body(e.clientX, ground(e.clientX, rr), [part(rr)]);
    bodies.push(b); grab(b, e, true); crumbs(e.clientX, b.y - 4, 6, 70);
  }
  const scoop = (e) => make(e, small() ? 14 : 18);
  addEventListener('pointermove', (e) => {
    const dtm = Math.max(0.004, (e.timeStamp - ptr.mt) / 1000);
    if (e.isPrimary) {
      if (dtm < 0.2) { ptr.vx = ptr.vx * 0.6 + (e.clientX - ptr.x) / dtm * 0.4; ptr.vy = ptr.vy * 0.6 + (e.clientY - ptr.y) / dtm * 0.4; } else ptr.vx = ptr.vy = 0;
      ptr.mt = e.timeStamp; ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now = performance.now() / 1000;
    }
    if (pend && e.pointerId === pend.id) {
      const dx = e.clientX - pend.x, dy = e.clientY - pend.y;
      if (pend.touch && Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) pend = null;      // a finger going up or down is scrolling the page
      else if (Math.abs(dx) > 7) make(e, small() ? 6 : 8);
      else if (!pend.touch && Math.abs(dy) > 9) scoop(e);
    }
    if (drag && e.pointerId === drag.id) {
      drag.x = e.clientX; drag.y = e.clientY;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) {
        drag.moved = true;
        if (isMan(drag.b) && drag.j === drag.b.parts.length - 1) {      // taken by the head: only the head comes away
          const b = drag.b, n = behead(b, 0, 0);
          b.held = false; b.vy = 0; n.held = true; drag.b = n; drag.ox = n.x - drag.sx; drag.oy = n.y - drag.sy;
        }
      }
    }
    if (e.pointerType === 'mouse' && !drag) hover(e);
  }, { passive: true });
  /* A finger that is rolling or carrying snow must not scroll the page as well. */
  addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
  const stopSel = (e) => { if (drag || pend) e.preventDefault(); };
  addEventListener('selectstart', stopSel); addEventListener('dragstart', stopSel);
  let swallow = false;                                                  // the click that ends a roll must not open a link lying under the snow
  addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  function drop(e, lost) {
    if (pend && e.pointerId === pend.id) pend = null;
    if (!drag || e.pointerId !== drag.id) return;
    const b = drag.b, d = drag; drag = null; b.held = false;
    document.documentElement.classList.remove('snow-hold');
    if (!d.moved && !lost) {                                            // a tap: hop
      b.cheer = now + 1.1; b.vx = 0; hop(b, isMan(b) ? 330 : 260); bump(b, (b.x - e.clientX) * 0.05);
    } else {
      /* Nothing is thrown. On the ground a ball rolls on a little; in the air it is simply let go, and drops. */
      const up = ground(b.x, b.parts[0].r) - b.y;
      b.vx = b.air || isMan(b) || performance.now() - ptr.mt > 90 ? 0 : clamp(ptr.vx, -240, 240); b.vy = 0;
      b.breaks = isMan(b) ? up > 24 : up > (small() ? 130 : 190);
      if (!isMan(b) && b.air) {                 // let go above another ball: help it drop on the middle
        const at = b.y - b.parts[0].r; let best = null, bd = 1e9;
        for (const o of bodies) {
          if (o === b || o.melting || o.parts.length > 2 || b.parts[0].r > o.parts[o.parts.length - 1].r * 1.6) continue;
          const cs = centres(o), t = cs[cs.length - 1], dx = Math.abs(t.x - b.x);
          if (dx < t.r * 1.15 && at < t.y + t.r * 0.25 && dx < bd) { bd = dx; best = o; }
        }
        if (best) { b.aim = best; b.breaks = false; }
      }
    }
    dirty = true;
  }
  addEventListener('pointerup', (e) => drop(e)); addEventListener('pointercancel', (e) => drop(e, true));
  addEventListener('blur', () => { if (drag) drop({ pointerId: drag.id }, true); pend = null; });

  /* The mouse passing through: brushes make snowmen wobble and nudge loose balls along. */
  let wasGrab = false;
  function hover(e) {
    const ui = isUI(e.target) || locked(), link = e.target && e.target.closest && e.target.closest('a'), h = ui ? null : hitAt(e.clientX, e.clientY, 2);
    const g = !!h || (!ui && !link && inSnow(e.clientX, e.clientY));
    if (g !== wasGrab) { wasGrab = g; document.documentElement.classList.toggle('snow-grab', g); }
    if (!h || e.buttons) return;
    const b = h.b, sp = clamp(ptr.vx, -1200, 1200);
    if (now - (b.brush || -9) < 0.12 || Math.abs(sp) < 160) return;
    b.brush = now;
    if (isMan(b)) { bump(b, sp * 0.0034 * (0.5 + h.j * 0.5)); if (Math.abs(sp) > 700) { b.cheer = now + 0.7; crumbs(e.clientX, e.clientY, 5, 80); } }
    else b.vx = clamp(b.vx + sp * 0.35, -420, 420);
  }
  const css = document.createElement('style');
  css.textContent = 'html.snow-grab,html.snow-grab body *{cursor:grab!important}html.snow-hold,html.snow-hold body *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}';
  document.head.append(css);

  /* ── physics ── */
  function step(b, dt) {
    const r = b.parts[0].r, gy = ground(b.x, r), x0 = b.x, v0 = b.vx;
    if (b.held) {
      const tx = clamp(drag.x + drag.ox, r, W - r), want = drag.y + drag.oy;
      /* A new ball stays on the ground until the hand is clearly above it, so rolling does not need a steady hand. */
      const lift = drag.fresh ? (drag.y < gy - r * 2 - 14 ? drag.y + r : gy) : want < gy - (b.air ? 3 : 12) ? want : gy;
      if (drag.fresh && lift < gy) { drag.fresh = false; drag.oy = r; }
      const k = Math.min(1, dt * (b.air ? 20 : 15));
      b.x += (tx - b.x) * k; b.y += (Math.min(gy, lift) - b.y) * k;
      b.air = b.y < gy - 3; b.vx = (b.x - x0) / dt; b.vy = 0;
      if (b.air && isMan(b)) b.shock = now + 0.2;
    } else {
      if (b.air) {
        b.vy += G * dt; b.y += b.vy * dt;
        if (b.aim) { if (bodies.includes(b.aim)) { const cs = centres(b.aim); b.x += (cs[cs.length - 1].x - b.x) * Math.min(1, dt * 14); } else b.aim = null; }
        if (b.y >= gy) {
          const hit = b.vy; b.y = gy; b.aim = null;
          if (b.breaks) { crumble(b); return; }
          if (hit > 330) { dust(b.x, Math.min(26, Math.round(hit / 40)), { v: 0.4 + hit / 2600, w: r * 1.8, clouds: hit > 800 ? 2 : 0 }); squash(b, Math.min(6, hit / 170)); }
          if (hit > 260) b.vy = -hit * (isMan(b) ? 0.12 : 0.24); else { b.vy = 0; b.air = false; }
        }
      } else {
        b.y += (gy - b.y) * Math.min(1, dt * 18);                       // it goes up and down with the snow under it
        const tilt = (rise(b.x + r * 0.6) - rise(b.x - r * 0.6)) / (r * 1.2);
        if (!isMan(b) && Math.abs(tilt) > 0.16) b.vx -= tilt * 760 * dt;                    // and a ball rolls down a slope
      }
      b.vx *= Math.exp(-dt * (b.air ? 0.15 : isMan(b) ? 5.5 : 1.7));
      if (Math.abs(b.vx) < 3) b.vx = 0;
      b.x += b.vx * dt;
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx) * 0.45; } else if (b.x > W - r) { b.x = W - r; b.vx = -Math.abs(b.vx) * 0.45; }
    }
    const dx = b.x - x0;
    if (!isMan(b)) {
      b.parts[0].a += dx / r;
      if (!b.air && Math.abs(dx) > 0.02) {                              // rolling picks up snow: quick at first, slower as it gets big
        const m = maxR(), want = Math.min(m * m - r * r, Math.min(60, Math.abs(dx)) * (b.held ? 2.6 : 0.5));
        if (want > 0 && window.AceSnow && AceSnow.dig) {                // only as much as there is snow to take here
          b.parts[0].r = Math.sqrt(r * r + AceSnow.dig(b.x, Math.PI * want * PACK, r * 0.7 + 7) / PACK / Math.PI); dirty = true;
        }
        if (Math.random() < Math.abs(dx) * 0.05) crumbs(b.x - Math.sign(dx) * r * 0.7, b.y - 6, 1, 60);
      }
    } else if (!calm.matches) b.lv -= (b.vx - v0) * 0.0024;             // the top lags behind when the bottom moves
    if (b.melting) { b.melt -= dt * 0.9; if (b.melt <= 0) { bodies.splice(bodies.indexOf(b), 1); dirty = true; } }
    else if (!b.held && !isMan(b) && r < 13 && now - b.born > 9) { b.melting = true; AceSnow.pour(b.x, Math.PI * r * r * PACK, r); }         // leftovers from a short swipe
    // the wobble and squash springs
    const storm = now < stormUntil && !calm.matches ? 0.16 + 0.1 * Math.sin(now * 5 + b.ph) : 0;
    b.lv += (-(b.l - storm) * 95 - b.lv * 5.2) * dt; b.l = clamp(b.l + b.lv * dt, -0.6, 0.6);
    b.sv += (-b.sq * 260 - b.sv * 13) * dt; b.sq = clamp(b.sq + b.sv * dt, -0.22, 0.26);
  }

  function collide(a, b) {
    if (a.melting || b.melting || (a.held && a.air) || (b.held && b.air)) return;
    if ((isMan(a) && !isMan(b)) || (isMan(a) === isMan(b) && b.air && !a.air)) { const t = a; a = b; b = t; }     // a is the loose one, or the one in the air
    const ca = centres(a), cb = centres(b);
    if (!isMan(a) && !a.held && a.air && a.vy > 0 && b.parts.length < 3 && !(now < a.noStack)) {
      const t = cb[cb.length - 1], p = ca[0], dx = p.x - t.x;
      if ((a.aim === b || Math.abs(dx) < t.r * 0.8) && Math.abs(a.vx) < 520 && p.y < t.y - t.r * 0.1 && Math.hypot(dx, p.y - t.y) < (p.r + t.r) * 0.9 && p.r <= t.r * 1.6) { stack(a, b); return true; }
    }
    if (!isMan(a) && !a.held && a.air && a.vy > 200 && b.parts.length > 2 && Math.hypot(ca[0].x - cb[2].x, ca[0].y - cb[2].y) < ca[0].r + cb[2].r) { b.shock = now + 1.2; squash(b, 4); crumble(a); return true; }   // a fourth ball breaks over his head
    if (a.aim === b) return;
    let deep = 0, at = null;
    for (const p of ca) for (let j = 0; j < cb.length; j++) {
      const q = cb[j], o = p.r + q.r - Math.hypot(p.x - q.x, p.y - q.y);
      if (o > deep) { deep = o; at = { p, q, j }; }
    }
    if (!at) return;
    let nx = at.p.x - at.q.x, ny = at.p.y - at.q.y; const d = Math.hypot(nx, ny) || 1;
    nx = nx / d || 1; ny /= d;
    if (!a.air || ny > 0) { nx = nx < 0 ? -1 : 1; ny = 0; }
    const ma = a.held ? 1e9 : mass(a), mb = b.held ? 1e9 : mass(b), s = ma + mb, rel = (a.vx - b.vx) * nx + (a.vy - (b.air ? b.vy : 0)) * ny;
    a.x += nx * deep * mb / s; b.x -= nx * deep * ma / s;
    if (ny < 0) a.y += ny * deep;
    if (rel >= 0) return;
    const force = -rel, j = force * 1.35 * ma * mb / s;
    if (isMan(b) && !isMan(a) && !a.held && force > 260) {              // a snowball hits a snowman
      crumbs(at.p.x - nx * at.p.r, at.p.y, 8 + Math.round(force / 110), 110);
      b.shock = now + 0.9; b.nd = nx; bump(b, -nx * Math.min(5, force * 0.0042) * (0.6 + at.j * 0.4));
    } else if (isMan(b)) bump(b, -nx * Math.min(2.5, force * 0.003));
    if (isMan(a)) bump(a, nx * Math.min(2.5, force * 0.003));
    if (!a.held) { a.vx += nx * j / ma; if (ny) a.vy += ny * j / ma; }
    if (!b.held) b.vx -= nx * j / mb;
  }

  function watchAce(dt) {
    const w = window.AceCompanion && AceCompanion.where ? AceCompanion.where() : null;
    if (!w) { ace.on = false; return; }
    if (ace.on) { ace.vx = (w.x - ace.x) / dt; ace.vy = (w.y - 50 - ace.y) / dt; }
    ace.x = w.x; ace.y = w.y - 50; ace.on = true;
    const sp = Math.hypot(ace.vx, ace.vy);
    if (!w.airborne || sp < 300 || sp > 6000 || now - ace.hit < 0.4) return;
    for (const b of bodies) {                                           // Little Ace, thrown or falling, runs into one
      const k = centres(b).findIndex((q) => Math.hypot(q.x - ace.x, q.y - ace.y) < q.r + 30);
      if (k < 0 || b.held) continue;
      ace.hit = now; b.shock = now + 1;
      if (isMan(b)) bump(b, clamp(ace.vx * 0.004, -4, 4) || 1); else b.vx = clamp(b.vx + ace.vx * 0.5, -500, 500);
      crumbs(ace.x, ace.y, 10, 120);
    }
  }

  function mind(b, dt) {                                                // where a snowman is looking, blinking
    const cs = centres(b), h = cs[cs.length - 1];
    let tx, ty;
    if (b.look && now < b.look.until) { tx = b.look.x; ty = b.look.y; }
    else if (now - ptr.t < 4) { tx = ptr.x; ty = ptr.y; }
    else if (ace.on) { tx = ace.x; ty = ace.y; }
    else { tx = h.x + Math.sin(now * 0.4 + b.ph) * 200; ty = h.y; }
    const dx = tx - h.x, dy = ty - h.y, k = Math.min(1, dt * 7);
    b.fx += (clamp(dx / 190, -1, 1) - b.fx) * k; b.fy += (clamp(dy / 230, -1, 1) - b.fy) * k;
    if (Math.abs(dx) > 14) b.nd += ((dx > 0 ? 1 : -1) - b.nd) * Math.min(1, dt * 9);
    b.blink -= dt; if (b.blink < -0.13) b.blink = 1.8 + Math.random() * 4.5;
  }

  /* ── drawing ── */
  function ball(x, y, r, a, tex) {
    c.save(); c.translate(x, y);
    c.save(); c.rotate(a); c.drawImage(TEX[tex], -r * 1.05, -r * 1.05, r * 2.1, r * 2.1); c.restore();
    c.drawImage(SHADE, -r * 1.05, -r * 1.05, r * 2.1, r * 2.1);
    c.restore();
  }
  function arm(q, side, ang, r) {
    const x = q.x + side * r * 0.82, y = q.y - r * 0.28, L = r * 0.78, ex = x + side * Math.cos(ang) * L, ey = y - Math.sin(ang) * L;
    c.beginPath(); c.moveTo(x - side * r * 0.2, y + 2); c.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 + r * 0.08, ex, ey);
    for (const f of [0.6, -0.5]) { c.moveTo(x + (ex - x) * 0.66, y + (ey - y) * 0.66); c.lineTo(x + (ex - x) * 0.66 + side * Math.cos(ang + f) * L * 0.34, y + (ey - y) * 0.66 - Math.sin(ang + f) * L * 0.34); }
    c.stroke();
  }
  function spade(x, y, s) {                                             // his buttons are little spades
    c.beginPath(); c.moveTo(x, y - s);
    c.bezierCurveTo(x + s * 0.3, y - s * 0.45, x + s, y - s * 0.1, x + s * 0.85, y + s * 0.4); c.bezierCurveTo(x + s * 0.7, y + s * 0.75, x + s * 0.2, y + s * 0.65, x + s * 0.1, y + s * 0.35);
    c.lineTo(x + s * 0.32, y + s); c.lineTo(x - s * 0.32, y + s); c.lineTo(x - s * 0.1, y + s * 0.35);
    c.bezierCurveTo(x - s * 0.2, y + s * 0.65, x - s * 0.7, y + s * 0.75, x - s * 0.85, y + s * 0.4); c.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.3, y - s * 0.45, x, y - s); c.fill();
  }
  function scarf(b, head, below) {
    const r = head.r, [col, dk] = SCARVES[b.scarf], a = b.l * 1.2, w = Math.min(r * 0.86, below.r * 0.8), side = b.id % 2 ? 1 : -1;
    c.save(); c.translate(head.x + (below.x - head.x) * 0.45, head.y + r * 0.86); c.rotate(a);
    c.save(); c.translate(side * w * 0.45, 0); c.rotate(-a - b.l * 1.3 + (now < stormUntil && !calm.matches ? -0.6 + 0.25 * Math.sin(now * 9) : 0));
    c.fillStyle = dk; c.beginPath(); c.roundRect(-r * 0.17, 0, r * 0.36, r * 0.98, r * 0.06); c.fill();
    c.fillStyle = col; c.fillRect(-r * 0.17, r * 0.62, r * 0.36, r * 0.09); c.restore();
    c.fillStyle = col; c.beginPath(); c.moveTo(-w, -r * 0.16); c.quadraticCurveTo(0, r * 0.12, w, -r * 0.16); c.lineTo(w * 1.02, r * 0.12); c.quadraticCurveTo(0, r * 0.44, -w * 1.02, r * 0.12); c.closePath(); c.fill();
    c.restore();
  }
  function face(b, q) {
    const r = q.r, shock = now < b.shock, happy = now < b.cheer;
    c.save(); c.translate(q.x, q.y); c.rotate(b.l * 0.9);
    const x = b.fx * r * 0.27, y = b.fy * r * 0.16 - r * 0.12, er = r * (shock ? 0.115 : 0.085), shut = b.blink < 0 && !shock ? 0.12 : 1;
    c.fillStyle = '#23262c';
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * 0.27, y, er, er * 1.12 * shut, 0, 0, TAU); c.fill(); }
    if (happy || shock) {
      c.strokeStyle = '#23262c'; c.lineWidth = Math.max(1.2, r * 0.05); c.lineCap = 'round'; c.beginPath();
      if (shock) c.arc(x, y + r * 0.56, r * 0.08, 0, TAU); else c.arc(x, y + r * 0.34, r * 0.24, 0.35, Math.PI - 0.35);
      c.stroke();
    }
    const nx = x + b.nd * r * 0.02, ny = y + r * 0.25, len = b.nd * r * 0.62, t = r * 0.1;                 // the carrot points where he looks
    const g = c.createLinearGradient(0, ny - t, 0, ny + t); g.addColorStop(0, '#f0894c'); g.addColorStop(1, '#cf5f2a');
    c.fillStyle = g; c.beginPath(); c.moveTo(nx, ny - t); c.quadraticCurveTo(nx + len * 0.6, ny - t * 0.7, nx + len, ny + t * 0.35); c.quadraticCurveTo(nx + len * 0.5, ny + t * 1.1, nx, ny + t);
    c.ellipse(nx, ny, t * 0.9, t, 0, Math.PI / 2, Math.PI * 1.5, b.nd < 0); c.fill();
    c.restore();
  }
  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (drawn) c.clearRect(drawn[0], drawn[1], drawn[2] - drawn[0], drawn[3] - drawn[1]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const grow = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
    for (const p of props) {                                            // what he was wearing, lying on the pile
      const s = p.s; c.save(); c.globalAlpha = Math.min(1, p.t); c.translate(p.x, p.y); c.rotate(p.a); c.scale(p.f, 1); c.lineCap = 'round';
      if (p.k === 'carrot') { c.fillStyle = '#e2743a'; c.beginPath(); c.moveTo(-s * 0.3, -s * 0.11); c.quadraticCurveTo(s * 0.1, -s * 0.1, s * 0.36, 0); c.quadraticCurveTo(s * 0.1, s * 0.1, -s * 0.3, s * 0.11); c.closePath(); c.fill(); }
      else if (p.k === 'twig') { c.strokeStyle = '#6d5140'; c.lineWidth = Math.max(1.8, s * 0.065); c.beginPath(); c.moveTo(-s * 0.4, 0); c.lineTo(s * 0.4, -s * 0.05); c.moveTo(s * 0.14, -s * 0.03); c.lineTo(s * 0.34, -s * 0.22); c.stroke(); }
      else { c.fillStyle = SCARVES[p.col][1]; c.beginPath(); c.roundRect(s * 0.1, -s * 0.02, s * 0.6, s * 0.28, s * 0.06); c.fill(); c.fillStyle = SCARVES[p.col][0]; c.beginPath(); c.roundRect(-s * 0.7, -s * 0.18, s * 1.1, s * 0.3, s * 0.1); c.fill(); }
      c.restore(); grow(p.x, p.y, s + 6);
    }
    c.globalAlpha = 1;
    for (const b of bodies) {
      const cs = centres(b), n = cs.length, m = Math.max(0, b.melt);
      c.save(); c.translate(b.x, b.y); c.scale((1 + b.sq * 0.55) * (0.6 + 0.4 * m), (1 - b.sq) * m); c.translate(-b.x, -b.y);
      if (n > 1) {
        const q = cs[n - 2], up = now < b.cheer, sc = now < b.shock, st = now < stormUntil;
        const base = up ? 0.95 + (calm.matches ? 0 : 0.35 * Math.sin(now * 17)) : sc || st ? 0.8 : 0.42 + (calm.matches ? 0 : 0.05 * Math.sin(now * 1.4 + b.ph));
        c.strokeStyle = '#6d5140'; c.lineWidth = Math.max(1.8, q.r * 0.065); c.lineCap = 'round';
        arm(q, -1, base + b.l * 1.2, q.r); arm(q, 1, base - b.l * 1.2, q.r);
      }
      for (let i = 0; i < n; i++) {
        ball(cs[i].x, cs[i].y, cs[i].r, b.parts[i].a + b.l * i * 0.6, b.parts[i].tex);
        if (n > 1 && i === n - 2) {
          c.fillStyle = '#23262c'; const q = cs[i], s = Math.max(2, q.r * 0.085), ox = b.fx * q.r * 0.08;
          spade(q.x + ox, q.y - q.r * 0.02, s); spade(q.x + ox, q.y + q.r * 0.34, s);
        }
      }
      if (n > 2) scarf(b, cs[2], cs[1]);
      if (n > 1) face(b, cs[n - 1]);
      c.restore();
      const lift = clamp(1 - (ground(b.x, b.parts[0].r) - b.y) / 26, 0, 1) * m;           // snow packed round the foot of it
      if (lift > 0.02) {
        const r = b.parts[0].r, w = r * 1.25, h = Math.max(5, r * 0.3);
        c.save(); c.translate(b.x, b.y + h * 0.35); c.scale(w, h); c.globalAlpha = lift;
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, '#fff'); g.addColorStop(0.6, 'rgba(255,255,255,.92)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
      }
      for (const q of cs) grow(q.x, q.y, q.r * 2.3 + 6);
    }
    for (const p of bits) if (p.lump !== undefined) { ball(p.x, p.y, p.r, p.a, p.lump); grow(p.x, p.y, p.r + 4); }
    c.fillStyle = '#f4f7fb';
    for (const p of bits) { if (p.lump !== undefined) continue; c.globalAlpha = Math.min(1, p.t * 3); c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); grow(p.x, p.y, 6); }
    c.globalAlpha = 1;
    drawn = x1 > x0 ? [x0, y0, x1, y1] : null;
  }

  function frame(ms) {
    if (!bodies.length && !bits.length && !pours.length && !props.length) { draw(); running = false; cv.style.display = 'none'; save(); return; }
    requestAnimationFrame(frame);
    now = ms / 1000;
    if (document.hidden) { last = now; return; }
    const dt = clamp(now - last, 0.001, 0.04); last = now;
    if (window.AceSnow) hook();
    watchAce(dt);
    for (let s = 0; s < 2; s++) {                                       // two half steps: fast throws do not pass through
      for (const b of bodies.slice()) step(b, dt / 2);
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) if (collide(bodies[i], bodies[j])) { j = bodies.length; i = bodies.length; }
    }
    for (const b of bodies) if (isMan(b)) mind(b, dt);
    for (let i = bits.length - 1; i >= 0; i--) { const p = bits[i]; p.t -= dt; p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t <= 0 || p.y > ground(p.x) + 6 + p.r) bits.splice(i, 1); }
    for (let i = pours.length - 1; i >= 0; i--) { const p = pours[i]; if ((p.wait -= dt) > 0) continue; const n = Math.min(p.left, p.rate * dt); AceSnow.pour(p.x, n, p.w); p.left -= n; if (p.left <= 0.5) pours.splice(i, 1); dirty = true; }
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i], gy = ground(p.x) - p.s * 0.08; p.t -= dt; if (p.t <= 0) { props.splice(i, 1); continue; }
      if (p.y < gy - 2) { p.vy += G * 0.6 * dt; p.x = clamp(p.x + p.vx * dt, 4, W - 4); p.y = Math.min(gy, p.y + p.vy * dt); p.a += p.vx * 0.02 * dt; } else { p.y = gy; p.vy = 0; p.vx = 0; p.a += (-Math.atan((rise(p.x + 8) - rise(p.x - 8)) / 16) * p.f * p.f - p.a) * Math.min(1, dt * 5); }
    }
    draw();
    if (dirty && now - saved > 1) save();
  }
  function wake() { if (running) return; running = true; cv.style.display = ''; last = now = performance.now() / 1000; requestAnimationFrame(frame); }

  /* ── what they notice: a big landing beside them, the blizzard ── */
  let hooked = false;
  function hook() {
    if (hooked || !window.AceSnow || !AceSnow.splash) return; hooked = true;
    const sp = AceSnow.splash, bl = AceSnow.blizzard;
    AceSnow.splash = (x, y, v) => { sp(x, y, v); for (const b of bodies) { const d = Math.abs(b.x - x); if (d < 420 && !b.held) { b.shock = now + 1.1; b.look = { x, y: y - 40, until: now + 2.5 }; hop(b, (1 - d / 520) * 360); bump(b, (b.x < x ? -1 : 1) * 1.6); } } };
    AceSnow.blizzard = () => { bl(); stormUntil = performance.now() / 1000 + 11; };
  }

  /* ── kept for the visit ── */
  let saved = 0;
  function save() {
    dirty = false; saved = now;
    try {
      if (localStorage.getItem('ace-xmas') !== 'on') return;             // Christmas was just switched off: the next one starts with none
      sessionStorage.setItem(KEY, JSON.stringify({ snow: AceSnow.shape(), men: bodies.filter((b) => !b.melting && (isMan(b) || b.parts[0].r > 13)).map((b) => ({ x: +(b.x / W).toFixed(4), r: b.parts.map((p) => +p.r.toFixed(1)), s: b.scarf })) })); } catch (e) {}
  }
  function load() {
    let a = []; try { a = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) {}
    if (a && Array.isArray(a.snow) && AceSnow.shape) AceSnow.shape(a.snow);
    a = a && a.men; if (!Array.isArray(a)) return;
    for (const o of a.slice(0, maxBodies())) {
      if (!o || !Array.isArray(o.r) || !o.r.length) continue;
      const b = body(clamp(o.x, 0, 1) * W, ground(clamp(o.x, 0, 1) * W), o.r.slice(0, 3).map((r) => part(clamp(+r || 20, 8, maxR()))));
      b.scarf = SCARVES[o.s] ? o.s : 0; b.parts.slice(1).forEach((p) => { p.a = 0; }); bodies.push(b);
    }
    if (bodies.length) wake();
  }
  addEventListener('pagehide', save);
  addEventListener('resize', () => { const k = innerWidth / (W || innerWidth); size(); for (const b of bodies) b.x *= k; });

  window.AceSnowmen = {                                                 // for trying things out
    list: () => bodies.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), r: b.parts.map((p) => Math.round(p.r)), air: b.air, held: b.held, lean: +b.l.toFixed(3), look: +b.fx.toFixed(2), shock: now < b.shock, cheer: now < b.cheer })),
    clear() { bodies.length = 0; save(); }
  };
  function start() { document.body.append(cv); size(); hook(); load(); }
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
})();
