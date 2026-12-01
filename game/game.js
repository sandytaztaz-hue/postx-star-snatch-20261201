// STAR SNATCH — a tiny browser game built from one prompt:
// "Build a tiny browser game where a little rocket catches falling
//  stars and dodges asteroids."
//
// No libraries, no network, no outside images. Every shape is drawn
// with canvas paths. Move with the mouse or the arrow keys. Catch a
// star for 10 points, dodge the asteroids, 3 lives. A new level
// every 10 stars caught makes everything fall a little faster.
// Add ?auto=1 to the page address and the rocket flies itself.

(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var W = 0;
  var H = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- background starfield (static positions, gentle twinkle) ----
  var bgStars = [];
  function buildStarfield() {
    bgStars = [];
    var count = Math.floor((W * H) / 9000);
    for (var i = 0; i < count; i++) {
      bgStars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.2
      });
    }
  }
  buildStarfield();
  window.addEventListener('resize', buildStarfield);

  // ---- game state ----
  var state = 'title'; // 'title' | 'playing' | 'over'
  var score = 0;
  var starsCaught = 0;
  var lives = 3;
  var level = 1;
  var auto = new URLSearchParams(window.location.search).get('auto') === '1';

  var rocket = {
    x: 0,
    y: 0,
    w: 46,
    h: 78,
    speed: 520,
    invulnerableUntil: 0,
    flame: 0
  };
  rocket.x = W / 2;
  rocket.y = H - 130;

  var stars = [];
  var rocks = [];
  var sparkles = [];
  var starTimer = 0;
  var rockTimer = 0;
  var keys = {};
  var mouseX = null;
  var lastTime = 0;

  // ---- helpers ----
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function starPoints() {
    return 10;
  }

  function fallSpeed(base) {
    return base * (1 + (level - 1) * 0.16);
  }

  function spawnStar() {
    stars.push({
      x: rand(30, W - 30),
      y: -30,
      r: rand(15, 21),
      vy: fallSpeed(rand(95, 150)),
      rot: rand(0, Math.PI * 2),
      spin: rand(-0.8, 0.8)
    });
  }

  function makeRockShape() {
    var pts = [];
    var n = 8;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      pts.push({ a: a, d: rand(0.72, 1.0) });
    }
    return pts;
  }

  function spawnRock() {
    var r = rand(24, 42);
    rocks.push({
      x: rand(r + 10, W - r - 10),
      y: -r - 20,
      r: r,
      vy: fallSpeed(rand(110, 175)),
      rot: rand(0, Math.PI * 2),
      spin: rand(-1.1, 1.1),
      shape: makeRockShape(),
      craters: [
        { dx: rand(-0.35, 0.35), dy: rand(-0.35, 0.35), cr: rand(0.16, 0.26) },
        { dx: rand(-0.35, 0.35), dy: rand(-0.35, 0.35), cr: rand(0.13, 0.22) },
        { dx: rand(-0.35, 0.35), dy: rand(-0.35, 0.35), cr: rand(0.1, 0.18) }
      ]
    });
  }

  function resetGame() {
    score = 0;
    starsCaught = 0;
    lives = 3;
    level = 1;
    stars = [];
    rocks = [];
    sparkles = [];
    starTimer = 0;
    rockTimer = 0;
    rocket.x = W / 2;
    rocket.y = H - 130;
    rocket.invulnerableUntil = 0;
    state = 'playing';
  }

  function levelUp() {
    level = Math.floor(starsCaught / 10) + 1;
  }

  // ---- drawing ----
  function drawBackground(now) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0b1026');
    grad.addColorStop(0.55, '#141b3d');
    grad.addColorStop(1, '#2a2350');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (var i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      var tw = 0.45 + 0.55 * Math.abs(Math.sin(now / 1000 * s.speed + s.phase));
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStarShape(x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = rot + (i * Math.PI) / 5 - Math.PI / 2;
      var rad = (i % 2 === 0) ? r : r * 0.45;
      var px = x + Math.cos(ang) * rad;
      var py = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawFallingStar(s) {
    ctx.save();
    ctx.shadowColor = '#ffd94a';
    ctx.shadowBlur = 18;
    drawStarShape(s.x, s.y, s.r, s.rot);
    ctx.fillStyle = '#ffd94a';
    ctx.fill();
    ctx.shadowBlur = 0;
    drawStarShape(s.x, s.y, s.r * 0.55, s.rot);
    ctx.fillStyle = '#fff3b0';
    ctx.fill();
    ctx.restore();
  }

  function drawRock(rk) {
    ctx.save();
    ctx.translate(rk.x, rk.y);
    ctx.rotate(rk.rot);
    ctx.beginPath();
    for (var i = 0; i < rk.shape.length; i++) {
      var p = rk.shape[i];
      var px = Math.cos(p.a) * p.d * rk.r;
      var py = Math.sin(p.a) * p.d * rk.r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#9aa0b5';
    ctx.fill();
    ctx.strokeStyle = '#6d7387';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7c8296';
    for (var j = 0; j < rk.craters.length; j++) {
      var c = rk.craters[j];
      ctx.beginPath();
      ctx.arc(c.dx * rk.r, c.dy * rk.r, c.cr * rk.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRocket(now) {
    var x = rocket.x;
    var y = rocket.y;
    var w = rocket.w;
    var h = rocket.h;

    // brief flash while invulnerable after a hit
    if (now < rocket.invulnerableUntil && Math.floor(now / 120) % 2 === 0) {
      ctx.globalAlpha = 0.35;
    }

    // flame (flickering orange-yellow)
    var fl = 26 + Math.sin(now / 60) * 6 + Math.random() * 5;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + h * 0.42);
    ctx.lineTo(x + 9, y + h * 0.42);
    ctx.lineTo(x, y + h * 0.42 + fl);
    ctx.closePath();
    var flameGrad = ctx.createLinearGradient(0, y + h * 0.42, 0, y + h * 0.42 + fl);
    flameGrad.addColorStop(0, '#ffb020');
    flameGrad.addColorStop(1, '#ff5a1f');
    ctx.fillStyle = flameGrad;
    ctx.fill();

    // red fins
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.28, y + h * 0.1);
    ctx.lineTo(x - w * 0.52, y + h * 0.48);
    ctx.lineTo(x - w * 0.28, y + h * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.28, y + h * 0.1);
    ctx.lineTo(x + w * 0.52, y + h * 0.48);
    ctx.lineTo(x + w * 0.28, y + h * 0.44);
    ctx.closePath();
    ctx.fill();

    // white body
    ctx.beginPath();
    ctx.moveTo(x, y - h * 0.5);
    ctx.quadraticCurveTo(x + w * 0.32, y - h * 0.18, x + w * 0.28, y + h * 0.32);
    ctx.lineTo(x + w * 0.28, y + h * 0.42);
    ctx.lineTo(x - w * 0.28, y + h * 0.42);
    ctx.lineTo(x - w * 0.28, y + h * 0.32);
    ctx.quadraticCurveTo(x - w * 0.32, y - h * 0.18, x, y - h * 0.5);
    ctx.closePath();
    var bodyGrad = ctx.createLinearGradient(x - w * 0.3, 0, x + w * 0.3, 0);
    bodyGrad.addColorStop(0, '#dfe6f5');
    bodyGrad.addColorStop(0.5, '#ffffff');
    bodyGrad.addColorStop(1, '#c3cde6');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#8b98b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // blue round window
    ctx.beginPath();
    ctx.arc(x, y - h * 0.05, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#2f6fd6';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - h * 0.05, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#7fd4ff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 2.5, y - h * 0.05 - 2.5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.globalAlpha = 1;
  }

  function drawHeart(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 16, size / 16);
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-11, -4, -6, -13, 0, -6);
    ctx.bezierCurveTo(6, -13, 11, -4, 0, 5);
    ctx.closePath();
    ctx.fillStyle = '#ff4d6d';
    ctx.fill();
    ctx.restore();
  }

  function drawHUD() {
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE ' + score, 28, 62);

    for (var i = 0; i < 3; i++) {
      var hx = W - 40 - i * 52;
      var hy = 52;
      if (i < lives) {
        drawHeart(hx, hy, 34);
      } else {
        ctx.globalAlpha = 0.25;
        drawHeart(hx, hy, 34);
        ctx.globalAlpha = 1;
      }
    }

    ctx.fillStyle = '#a8c4ff';
    ctx.font = '700 30px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('LEVEL ' + level, W - 28, 112);
    ctx.textAlign = 'left';
  }

  function drawTitle(now) {
    drawRocket(now);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ffb020';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#ffd94a';
    ctx.font = '900 ' + Math.min(120, W * 0.11) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText('STAR SNATCH', W / 2, H * 0.30);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 ' + Math.min(40, W * 0.032) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText('One prompt. One rocket. Catch the stars, dodge the rocks.', W / 2, H * 0.30 + 62);

    ctx.fillStyle = '#a8c4ff';
    ctx.font = '500 ' + Math.min(32, W * 0.026) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText('Move with mouse or arrow keys  •  click or press SPACE to launch', W / 2, H * 0.30 + 116);

    ctx.fillStyle = 'rgba(168, 196, 255, 0.75)';
    ctx.font = '400 20px Arial, Helvetica, sans-serif';
    ctx.fillText('Move with mouse or arrow keys — catch stars, dodge asteroids', W / 2, H - 24);
    ctx.textAlign = 'left';
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(5, 8, 20, 0.78)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.min(96, W * 0.09) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText('GAME OVER', W / 2, H * 0.38);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffd94a';
    ctx.font = '700 44px Arial, Helvetica, sans-serif';
    ctx.fillText('Final score: ' + score, W / 2, H * 0.38 + 72);

    ctx.fillStyle = '#a8c4ff';
    ctx.font = '500 30px Arial, Helvetica, sans-serif';
    ctx.fillText('click or press SPACE to play again', W / 2, H * 0.38 + 128);
    ctx.textAlign = 'left';
  }

  function drawSparkles() {
    for (var i = 0; i < sparkles.length; i++) {
      var sp = sparkles[i];
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (sp.life / sp.maxLife) + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- autopilot (?auto=1) ----
  function autopilot(dt) {
    // dodge: find the closest asteroid that is near above the rocket
    var threat = null;
    var threatDist = Infinity;
    for (var i = 0; i < rocks.length; i++) {
      var rk = rocks[i];
      var dy = rocket.y - rk.y;
      if (dy > 0 && dy < 260) {
        var d = Math.abs(rk.x - rocket.x);
        if (d < threatDist) {
          threatDist = d;
          threat = rk;
        }
      }
    }
    if (threat && threatDist < 110) {
      var dir = (rocket.x <= threat.x) ? -1 : 1;
      rocket.x += dir * rocket.speed * dt;
      rocket.x = Math.max(rocket.w / 2, Math.min(W - rocket.w / 2, rocket.x));
      return;
    }

    // chase: steer toward the lowest falling star still above the rocket
    // (the one the rocket can reach soonest); fall back to any star.
    var target = null;
    for (var j = 0; j < stars.length; j++) {
      var st = stars[j];
      if (st.y < rocket.y && (!target || st.y > target.y)) {
        target = st;
      }
    }
    if (!target && stars.length) target = stars[0];
    if (target) {
      var dx = target.x - rocket.x;
      var step = rocket.speed * dt;
      if (Math.abs(dx) <= step) rocket.x = target.x;
      else rocket.x += Math.sign(dx) * step;
      rocket.x = Math.max(rocket.w / 2, Math.min(W - rocket.w / 2, rocket.x));
    }
  }

  // ---- update ----
  function update(dt, now) {
    // movement
    if (auto) {
      autopilot(dt);
    } else {
      if (keys['ArrowLeft'] || keys['a']) rocket.x -= rocket.speed * dt;
      if (keys['ArrowRight'] || keys['d']) rocket.x += rocket.speed * dt;
      if (mouseX !== null) {
        var dx = mouseX - rocket.x;
        var maxStep = rocket.speed * dt * 1.4;
        if (Math.abs(dx) <= maxStep) rocket.x = mouseX;
        else rocket.x += Math.sign(dx) * maxStep;
      }
      rocket.x = Math.max(rocket.w / 2, Math.min(W - rocket.w / 2, rocket.x));
    }
    rocket.y = H - 130;

    // spawn rates scale with level
    var starInterval = Math.max(0.35, 0.9 - (level - 1) * 0.07);
    var rockInterval = Math.max(0.7, 1.7 - (level - 1) * 0.12);
    starTimer += dt;
    rockTimer += dt;
    if (starTimer >= starInterval) {
      starTimer = 0;
      spawnStar();
      if (level >= 3 && Math.random() < 0.4) spawnStar();
    }
    if (rockTimer >= rockInterval) {
      rockTimer = 0;
      spawnRock();
    }

    // falling stars
    for (var i = stars.length - 1; i >= 0; i--) {
      var s = stars[i];
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (s.y > H + 40) {
        stars.splice(i, 1);
        continue;
      }
      var hitR = rocket.w * 0.55;
      if (Math.abs(s.x - rocket.x) < hitR && Math.abs(s.y - rocket.y) < rocket.h * 0.55) {
        stars.splice(i, 1);
        score += starPoints();
        starsCaught += 1;
        levelUp();
        for (var p = 0; p < 10; p++) {
          sparkles.push({
            x: s.x + rand(-14, 14),
            y: s.y + rand(-14, 14),
            r: rand(2, 5),
            life: 0.45,
            maxLife: 0.45
          });
        }
      }
    }

    // asteroids
    for (var j = rocks.length - 1; j >= 0; j--) {
      var rk = rocks[j];
      rk.y += rk.vy * dt;
      rk.rot += rk.spin * dt;
      if (rk.y > H + 60) {
        rocks.splice(j, 1);
        continue;
      }
      var dxr = rk.x - rocket.x;
      var dyr = rk.y - rocket.y;
      var dist = Math.sqrt(dxr * dxr + dyr * dyr);
      if (dist < rk.r * 0.85 + rocket.w * 0.32 && now >= rocket.invulnerableUntil) {
        rocks.splice(j, 1);
        lives -= 1;
        rocket.invulnerableUntil = now + 1500;
        if (lives <= 0) {
          state = 'over';
        }
      }
    }

    // sparkles fade
    for (var k = sparkles.length - 1; k >= 0; k--) {
      sparkles[k].life -= dt;
      if (sparkles[k].life <= 0) sparkles.splice(k, 1);
    }
  }

  // ---- main loop ----
  function frame(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;

    drawBackground(now);

    if (state === 'title') {
      drawTitle(now);
      // idle drift on the title screen so the rocket is not frozen
      rocket.x = W / 2 + Math.sin(now / 900) * 24;
      rocket.y = H - 130;
    } else if (state === 'playing') {
      update(dt, now);
      for (var i = 0; i < stars.length; i++) drawFallingStar(stars[i]);
      for (var j = 0; j < rocks.length; j++) drawRock(rocks[j]);
      drawSparkles();
      drawRocket(now);
      drawHUD();
    } else if (state === 'over') {
      for (var a = 0; a < stars.length; a++) drawFallingStar(stars[a]);
      for (var b = 0; b < rocks.length; b++) drawRock(rocks[b]);
      drawRocket(now);
      drawHUD();
      drawGameOver();
    }

    requestAnimationFrame(frame);
  }

  // ---- input ----
  window.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
    }
    keys[e.key] = true;
    if (e.key === ' ' || e.key === 'Enter') {
      if (state === 'title' || state === 'over') resetGame();
    }
  });

  window.addEventListener('keyup', function (e) {
    keys[e.key] = false;
  });

  window.addEventListener('mousedown', function () {
    if (state === 'title' || state === 'over') resetGame();
  });

  // auto mode starts playing right away so a recording needs no click
  if (auto) {
    resetGame();
  }

  requestAnimationFrame(frame);
})();
