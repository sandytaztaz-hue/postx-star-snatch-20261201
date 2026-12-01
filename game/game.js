// STAR SNATCH — a tiny browser game.
// One little rocket, falling stars to catch, asteroids to dodge.
// Plain canvas, no libraries. Move with the mouse or the arrow keys.
// Add ?auto=1 to the URL and the rocket flies itself (demo mode).

(() => {
  'use strict';

  const W = 960, H = 540;                 // logical playfield
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const AUTO = new URLSearchParams(location.search).has('auto');

  let scale = 1, offX = 0, offY = 0;
  function resize() {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    scale = Math.min(canvas.width / W, canvas.height / H);
    offX = (canvas.width - W * scale) / 2;
    offY = (canvas.height - H * scale) / 2;
  }
  addEventListener('resize', resize);
  resize();

  // ---- background stars (two slow parallax layers) ----
  const bgStars = [];
  for (let i = 0; i < 130; i++) {
    bgStars.push({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.6 + 0.4,
      tw: Math.random() * Math.PI * 2,
      sp: 6 + Math.random() * 14,
    });
  }

  const rocket = { x: W / 2, y: H - 70, w: 46, h: 64, tx: W / 2, tilt: 0 };
  let stars = [], rocks = [], sparks = [];
  let score = 0, lives = 3, best = 0;
  let state = 'title';                     // title | play | over
  let spawnT = 0, rockT = 0, elapsed = 0;
  let shake = 0, hurtT = 0, flash = 0, flame = 0;

  function reset() {
    stars = []; rocks = []; sparks = [];
    score = 0; lives = 3; elapsed = 0;
    spawnT = 0; rockT = 0; shake = 0; hurtT = 0; flash = 0;
    rocket.x = W / 2; rocket.tx = W / 2;
    state = 'play';
  }

  function spawnStar() {
    stars.push({
      x: 30 + Math.random() * (W - 60),
      y: -24, vy: 90 + Math.random() * 70 + Math.min(90, elapsed * 2.2),
      r: 13 + Math.random() * 5, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 2,
    });
  }
  function spawnRock() {
    const s = 20 + Math.random() * 22;
    rocks.push({
      x: 40 + Math.random() * (W - 80),
      y: -s, vy: 130 + Math.random() * 90 + Math.min(110, elapsed * 3),
      r: s, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 3,
      pts: Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return [Math.cos(a) * (0.78 + Math.random() * 0.3), Math.sin(a) * (0.78 + Math.random() * 0.3)];
      }),
    });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.5 + Math.random() * 0.4, color });
    }
  }

  function hit(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return dx * dx + dy * dy < (a.r + b.r) * (a.r + b.r) * 0.72;
  }

  // ---- input ----
  addEventListener('mousemove', e => {
    rocket.tx = (e.clientX - offX) / scale;
  });
  addEventListener('touchmove', e => {
    rocket.tx = (e.touches[0].clientX - offX) / scale;
    e.preventDefault();
  }, { passive: false });
  const keys = {};
  addEventListener('keydown', e => {
    keys[e.key] = true;
    if (e.key === ' ' || e.key === 'Enter') {
      if (state !== 'play') reset();
      e.preventDefault();
    }
    if (e.key === 'r' || e.key === 'R') reset();
  });
  addEventListener('keyup', e => { keys[e.key] = false; });
  addEventListener('mousedown', () => { if (state !== 'play') reset(); });

  // ---- demo autopilot: chase the nearest star, sidestep rocks ----
  function autopilot(dt) {
    let target = null, bestD = 1e9;
    for (const s of stars) {
      const d = (rocket.y - s.y) + Math.abs(s.x - rocket.x) * 0.6;
      if (s.y > rocket.y - 260 && d < bestD) { bestD = d; target = s; }
    }
    let tx = target ? target.x : W / 2;
    for (const r of rocks) {
      if (r.y > rocket.y - 200 && r.y < rocket.y + 40 && Math.abs(r.x - tx) < r.r + 55) {
        tx = r.x < tx ? tx + 130 : tx - 130;
      }
    }
    rocket.tx = Math.max(30, Math.min(W - 30, tx));
  }

  // ---- update ----
  function update(dt) {
    flame += dt * 30;
    for (const s of bgStars) {
      s.y += s.sp * dt;
      s.tw += dt * 3;
      if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
    }
    if (state !== 'play') return;
    elapsed += dt;
    if (hurtT > 0) hurtT -= dt;
    if (flash > 0) flash -= dt;
    if (shake > 0) shake -= dt * 2;

    if (AUTO) autopilot(dt);
    if (keys.ArrowLeft || keys.a) rocket.tx -= 520 * dt;
    if (keys.ArrowRight || keys.d) rocket.tx += 520 * dt;
    rocket.tx = Math.max(30, Math.min(W - 30, rocket.tx));
    const dx = rocket.tx - rocket.x;
    rocket.x += dx * Math.min(1, dt * 14);
    rocket.tilt = Math.max(-0.3, Math.min(0.3, dx * 0.0016));

    spawnT -= dt;
    if (spawnT <= 0) { spawnStar(); spawnT = 0.55 - Math.min(0.28, elapsed * 0.006); }
    rockT -= dt;
    if (rockT <= 0) { spawnRock(); rockT = 1.5 - Math.min(0.8, elapsed * 0.012); }

    const body = { x: rocket.x, y: rocket.y, r: 24 };
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.y += s.vy * dt; s.rot += s.vr * dt;
      if (s.y > H + 30) { stars.splice(i, 1); continue; }
      if (hit(s, body)) {
        score += 10;
        burst(s.x, s.y, '#ffd94a', 14);
        stars.splice(i, 1);
      }
    }
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i];
      r.y += r.vy * dt; r.rot += r.vr * dt;
      if (r.y > H + 60) { rocks.splice(i, 1); continue; }
      if (hurtT <= 0 && hit(r, body)) {
        lives -= 1;
        hurtT = 1.6; flash = 0.35; shake = 0.6;
        burst(rocket.x, rocket.y, '#ff5a4e', 26);
        rocks.splice(i, 1);
        if (lives <= 0) {
          state = 'over';
          best = Math.max(best, score);
          burst(rocket.x, rocket.y, '#ffb347', 40);
        }
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
  }

  // ---- drawing ----
  function drawStarShape(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = rot + (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawRocket() {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.tilt);
    if (hurtT > 0 && Math.floor(hurtT * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    // flame
    const fl = 16 + Math.sin(flame) * 6 + Math.random() * 4;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(-9, 26); ctx.lineTo(0, 26 + fl); ctx.lineTo(9, 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(-5, 26); ctx.lineTo(0, 26 + fl * 0.6); ctx.lineTo(5, 26); ctx.closePath(); ctx.fill();
    // fins
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-24, 28); ctx.lineTo(-12, 26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(24, 28); ctx.lineTo(12, 26); ctx.closePath(); ctx.fill();
    // body
    const g = ctx.createLinearGradient(-14, 0, 14, 0);
    g.addColorStop(0, '#dfe8ff'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#9fb4ff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.quadraticCurveTo(14, -14, 14, 4);
    ctx.lineTo(14, 24); ctx.lineTo(-14, 24); ctx.lineTo(-14, 4);
    ctx.quadraticCurveTo(-14, -14, 0, -32);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a6fd6'; ctx.lineWidth = 2; ctx.stroke();
    // window
    ctx.fillStyle = '#7dd7ff';
    ctx.beginPath(); ctx.arc(0, -2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a4a8f'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.arc(-2.5, -4.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#070b1d'); bg.addColorStop(0.6, '#101a3d'); bg.addColorStop(1, '#1c1445');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 22, (Math.random() - 0.5) * shake * 22);

    // background stars
    for (const s of bgStars) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.tw);
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ground glow
    const glow = ctx.createRadialGradient(W / 2, H - 40, 10, W / 2, H - 40, 320);
    glow.addColorStop(0, 'rgba(90,120,255,.25)'); glow.addColorStop(1, 'rgba(90,120,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, H - 260, W, 260);

    if (state === 'title') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd94a';
      ctx.font = '900 84px system-ui, sans-serif';
      ctx.shadowColor = '#ff9d2e'; ctx.shadowBlur = 26;
      ctx.fillText('STAR SNATCH', W / 2, 190);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#eaf0ff';
      ctx.font = '600 26px system-ui, sans-serif';
      ctx.fillText('One prompt. One rocket. Catch the stars, dodge the rocks.', W / 2, 245);
      ctx.fillStyle = '#9fb4ff';
      ctx.font = '500 22px system-ui, sans-serif';
      ctx.fillText('Move with mouse or arrow keys  •  click or press SPACE to launch', W / 2, 300);
      drawRocket();
      return;
    }

    // falling stars
    for (const s of stars) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.shadowColor = '#ffd94a'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffd94a';
      drawStarShape(0, 0, s.r, s.rot);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff3b0';
      drawStarShape(0, 0, s.r * 0.55, s.rot);
      ctx.fill();
      ctx.restore();
    }
    // asteroids
    for (const r of rocks) {
      ctx.save();
      ctx.translate(r.x, r.y); ctx.rotate(r.rot);
      ctx.fillStyle = '#8b8fa8';
      ctx.beginPath();
      r.pts.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px * r.r, py * r.r) : ctx.lineTo(px * r.r, py * r.r));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b6f88';
      ctx.beginPath(); ctx.arc(-r.r * 0.25, -r.r * 0.2, r.r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r.r * 0.3, r.r * 0.25, r.r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#565a73'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    // sparks
    for (const p of sparks) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (state !== 'over') drawRocket();

    // HUD
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('SCORE ' + score, 24, 46);
    ctx.textAlign = 'right';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lives ? '#ff5a6e' : 'rgba(255,255,255,.18)';
      const hx = W - 34 - i * 40, hy = 34;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 8);
      ctx.bezierCurveTo(hx - 12, hy - 4, hx - 4, hy - 12, hx, hy - 4);
      ctx.bezierCurveTo(hx + 4, hy - 12, hx + 12, hy - 4, hx, hy + 8);
      ctx.fill();
    }
    ctx.fillStyle = '#9fb4ff';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('LEVEL ' + (1 + Math.floor(elapsed / 20)), W - 24, 72);

    if (state === 'over') {
      ctx.fillStyle = 'rgba(4,6,18,.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5a4e';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.fillText('GAME OVER', W / 2, 230);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px system-ui, sans-serif';
      ctx.fillText('SCORE  ' + score, W / 2, 290);
      ctx.fillStyle = '#9fb4ff';
      ctx.font = '500 22px system-ui, sans-serif';
      ctx.fillText('Press R or click to fly again', W / 2, 340);
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,60,50,${flash * 0.9})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---- main loop ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  if (AUTO) reset();
  // tiny read-only probe hook, used to verify the game in a headless run
  window.__starSnatch = {
    get score() { return score; },
    get lives() { return lives; },
    get state() { return state; },
    get rocketX() { return Math.round(rocket.x); },
    get starCount() { return stars.length; },
  };
  requestAnimationFrame(frame);
})();
