// Falling snow over the tree: drifts, piles up at the bottom and on the pedestal,
// and blows sideways when the phone is tilted (or the page is dragged).
  (() => {
    const CONFIG = {
      color: "#ffffff",
      flakesPerScreen: 120,   // for a ~390x844 phone; scaled by area
      radius: [0.8, 2.6],
      speed: [0.6, 1.4],
      wind: [-0.3, 0.6],
      sway: 0.35,
      tiltPush: 1.6,          // sideways speed at full tilt (~45deg)
      tiltEase: 0.06,         // how quickly the snow follows the phone
      col: 3,                 // pile column width in px
      groundMax: 28,          // max height of the ground pile
      ledgeMax: 8,            // max snow depth on a card/dock
      slump: 1.2,             // neighbours steeper than this even out
    };

    const canvas = document.getElementById("snow");
    const ctx = canvas.getContext("2d");
    const rand = ([a, b]) => a + Math.random() * (b - a);
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let W = 0, H = 0, flakes = [], ground = [];
    let tilt = 0, tiltTarget = 0;   // -1 (left) .. 1 (right)
    const ledges = new Map(); // element -> { cols: [] }

    function makeFlake(spreadAbove) {
      return {
        x: Math.random() * W,
        y: spreadAbove ? -Math.random() * H : -5 - Math.random() * 15,
        r: rand(CONFIG.radius),
        speed: rand(CONFIG.speed),
        wind: rand(CONFIG.wind),
        phase: Math.random() * Math.PI * 2,
      };
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = Math.round(rect.width);
      H = Math.round(rect.height);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Resample the ground pile to the new width
      const n = Math.ceil(W / CONFIG.col) + 1;
      const old = ground;
      ground = Array.from({ length: n }, (_, i) => old[Math.floor((i * old.length) / n)] || 0);

      // Flake count follows screen area
      const target = Math.round(CONFIG.flakesPerScreen * Math.min(2, Math.max(0.5, (W * H) / (390 * 844))));
      while (flakes.length < target) flakes.push(makeFlake(true));
      flakes.length = target;
    }

    // Add snow to a column array, spread over a few neighbours
    function deposit(cols, i, amount, max) {
      const spread = 2;
      for (let d = -spread; d <= spread; d++) {
        const j = i + d;
        if (j < 0 || j >= cols.length) continue;
        cols[j] = Math.min(max, cols[j] + (amount * (1 - Math.abs(d) / (spread + 1))) / (spread + 1));
      }
    }

    // Let steep steps slide into neighbours so piles look like drifts
    function slump(cols) {
      for (let i = 1; i < cols.length; i++) {
        const diff = cols[i] - cols[i - 1];
        if (Math.abs(diff) > CONFIG.slump) {
          cols[i] -= diff * 0.25;
          cols[i - 1] += diff * 0.25;
        }
      }
    }

    // On a tilted phone, settled snow slowly creeps downhill
    function creep(cols) {
      if (Math.abs(tilt) < 0.15) return;
      const rate = 0.004 * Math.abs(tilt);
      if (tilt > 0) {
        for (let i = cols.length - 2; i >= 0; i--) { const m = cols[i] * rate; cols[i] -= m; cols[i + 1] += m; }
      } else {
        for (let i = 1; i < cols.length; i++) { const m = cols[i] * rate; cols[i] -= m; cols[i - 1] += m; }
      }
    }

    // Ledges come from the 3D scene: tree.js projects the pedestal's top onto the
    // screen and publishes it as window.snowLedges = [{ id, left, top, width }]
    function readLedges() {
      for (const s of window.snowLedges || []) {
        let l = ledges.get(s.id);
        const n = Math.max(2, Math.round(s.width / CONFIG.col));
        if (!l || l.cols.length !== n) {
          l = { cols: new Array(n).fill(0) };
          ledges.set(s.id, l);
        }
        l.left = s.left;
        l.top = s.top;
        l.width = s.width;
        l.radius = 0;
      }
    }

    // Surface height of a ledge at x (follows rounded corners)
    function ledgeSurface(l, x) {
      const dx = Math.min(x - l.left, l.left + l.width - x);
      if (dx < 0) return null;
      if (dx >= l.radius) return l.top;
      const k = l.radius - dx;
      return l.top + l.radius - Math.sqrt(l.radius * l.radius - k * k);
    }

    function tryLand(f, prevY) {
      // Ledges first (card, dock)
      for (const l of ledges.values()) {
        const surface = ledgeSurface(l, f.x);
        if (surface == null) continue;
        const i = Math.min(l.cols.length - 1, Math.max(0, Math.floor(((f.x - l.left) / l.width) * l.cols.length)));
        // Snow only stays on the flat part; on the rounded corners it slides off
        const flat = f.x - l.left >= l.radius && l.left + l.width - f.x >= l.radius;
        const top = surface - (flat ? l.cols[i] : 0);
        if (prevY + f.r <= top && f.y + f.r >= top) {
          if (flat) {
            deposit(l.cols, i, f.r * 1.6, CONFIG.ledgeMax);
            return true;
          }
          return false; // hits a rounded corner: keep falling
        }
      }
      // Ground
      const gi = Math.min(ground.length - 1, Math.max(0, Math.round(f.x / CONFIG.col)));
      if (f.y + f.r >= H - ground[gi]) {
        deposit(ground, gi, f.r * 1.6, CONFIG.groundMax);
        return true;
      }
      return false;
    }

    function update(dt) {
      for (let k = 0; k < flakes.length; k++) {
        const f = flakes[k];
        const prevY = f.y;
        f.phase += 0.012 * dt;
        f.y += f.speed * dt;
        // Tilt pushes flakes sideways; bigger, faster flakes respond a bit more
        f.x += (f.wind + Math.sin(f.phase) * CONFIG.sway + tilt * CONFIG.tiltPush * (0.6 + f.speed * 0.4)) * dt;
        if (f.x < -10) f.x = W + 10;
        else if (f.x > W + 10) f.x = -10;
        if (f.y > -f.r && tryLand(f, prevY)) flakes[k] = makeFlake(false);
      }
      tilt += (tiltTarget - tilt) * CONFIG.tiltEase * dt;
      canvas.dataset.tilt = tilt.toFixed(2); // handy for debugging
      slump(ground);
      creep(ground);
      for (const l of ledges.values()) {
        slump(l.cols);
        creep(l.cols);
        // A full ledge sheds a little at each end, like snow sliding off
        const last = l.cols.length - 1;
        if (l.cols[0] > CONFIG.ledgeMax * 0.6) l.cols[0] *= 0.97;
        if (l.cols[last] > CONFIG.ledgeMax * 0.6) l.cols[last] *= 0.97;
      }
    }

    // Draw a pile as a smooth filled shape sitting on baseline y
    function drawPile(cols, x0, width, baseY) {
      const step = width / (cols.length - 1 || 1);
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      let px = x0, py = baseY - cols[0];
      ctx.lineTo(px, py);
      for (let i = 1; i < cols.length; i++) {
        const x = x0 + i * step, y = baseY - cols[i];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x; py = y;
      }
      ctx.lineTo(x0 + width, baseY);
      ctx.closePath();
      ctx.fill();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = CONFIG.color;

      // All falling flakes in one path, one fill
      const p = new Path2D();
      for (const f of flakes) {
        p.moveTo(f.x + f.r, f.y);
        p.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill(p);

      drawPile(ground, 0, W, H);
      for (const l of ledges.values()) {
        const flatW = l.width - 2 * l.radius;
        if (flatW <= 0) continue;
        // Only the flat stretch carries snow
        const from = Math.floor((l.radius / l.width) * l.cols.length);
        const to = Math.ceil(((l.width - l.radius) / l.width) * l.cols.length);
        drawPile(l.cols.slice(from, to), l.left + l.radius, flatW, l.top + 0.5);
      }
    }

    let last = performance.now(), raf = 0;
    function frame(now) {
      const dt = Math.min(2, Math.max(0.25, (now - last) / (1000 / 60)));
      last = now;
      readLedges();
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }

    function start() {
      cancelAnimationFrame(raf);
      if (reduceMotion.matches) { ctx.clearRect(0, 0, W, H); return; }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    resize();
    new ResizeObserver(resize).observe(canvas);
    window.visualViewport?.addEventListener("resize", resize);
    reduceMotion.addEventListener?.("change", start);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(raf); else start();
    });
    start();

    // ---- Tilt: gyroscope, with drag as a fallback ----
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    let sensorLive = false;

    function onOrientation(e) {
      if (e.gamma == null) return;
      if (!sensorLive) { sensorLive = true; tiltBtn.hidden = true; }
      // Left/right tilt depends on how the phone is held
      const angle = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
      let deg = e.gamma;
      if (angle === 90) deg = -e.beta;
      else if (angle === -90 || angle === 270) deg = e.beta;
      else if (angle === 180) deg = -e.gamma;
      // Small dead zone so a phone held roughly upright stays calm
      const d = Math.abs(deg) < 4 ? 0 : deg - Math.sign(deg) * 4;
      tiltTarget = clamp(d / 40);
    }

    const tiltBtn = document.getElementById("tilt");
    const needsPermission = typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function" &&
      matchMedia("(pointer: coarse)").matches; // phones and tablets only: no pill on desktop

    if ("DeviceOrientationEvent" in window) {
      window.addEventListener("deviceorientation", onOrientation);
    }
    // iOS sends nothing until asked from a tap; offer the button only if we're not getting data
    if (needsPermission) {
      setTimeout(() => { if (!sensorLive) tiltBtn.hidden = false; }, 1000);
      tiltBtn.addEventListener("click", async () => {
        try { await DeviceOrientationEvent.requestPermission(); }
        catch (_) { /* refused, e.g. inside a sandboxed frame: drag still works */ }
        tiltBtn.hidden = true;
      });
    }

    // Fallback: drag sideways to tilt (desktop, or when sensors are blocked)
    let dragX = null;
    addEventListener("pointerdown", (e) => { if (!sensorLive && e.target !== tiltBtn) dragX = e.clientX; });
    addEventListener("pointermove", (e) => {
      if (dragX == null || sensorLive) return;
      tiltTarget = clamp((e.clientX - dragX) / (W * 0.35));
    });
    const endDrag = () => { if (dragX != null && !sensorLive) tiltTarget = 0; dragX = null; };
    addEventListener("pointerup", endDrag);
    addEventListener("pointercancel", endDrag);
  })();
  
