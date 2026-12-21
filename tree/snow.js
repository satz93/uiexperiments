// Falling snow over the tree: drifts, piles up at the bottom and on the pedestal,
// and blows sideways when the phone is tilted (or the page is dragged). A tap knocks it off the tree.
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
      ledgeMax: 8,            // max snow depth on a ledge (unless the ledge sets its own)
      slump: 1.2,             // neighbours steeper than this even out
      blurShare: 0.1,         // share of flakes drawn soft and out of focus, close to the viewer
      blurOpacity: 0.5,       // their opacity
      blurSpread: 2.2,        // how far their soft edge reaches, in flake radii
      knockRadius: 28,        // a tap knocks the snow off within this many px of the finger
      knockShake: 0,          // share of the snow elsewhere on the tree a tap also shakes off (0 = only at the finger)
      gravity: 0.16,          // px per frame², for knocked-off snow
    };

    const canvas = document.getElementById("snow");
    const ctx = canvas.getContext("2d");
    // The out-of-focus flakes are far away, behind the tree: drawn on a canvas under it
    const backCanvas = document.getElementById("snow-back");
    const backCtx = backCanvas.getContext("2d");
    const rand = ([a, b]) => a + Math.random() * (b - a);
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let W = 0, H = 0, flakes = [], ground = [];
    // Flakes that just landed: each sinks into the snow under it over a moment, shrinking
    // and spreading as the layer rises to take it in (instead of popping into the pile)
    let merging = [];
    const MERGE_FRAMES = 28, MERGE_MAX = 500;
    // Snow knocked off by a tap: hops up, then falls to the ground
    let kicked = [];
    let tilt = 0, tiltTarget = 0;   // -1 (left) .. 1 (right)
    const ledges = new Map(); // id -> { cols, base, left, width, chance, max }

    function makeFlake(spreadAbove) {
      return {
        x: Math.random() * W,
        y: spreadAbove ? -Math.random() * H : -5 - Math.random() * 15,
        r: rand(CONFIG.radius),
        speed: rand(CONFIG.speed),
        wind: rand(CONFIG.wind),
        phase: Math.random() * Math.PI * 2,
        depth: Math.random(),  // how far from the viewer: decides which surfaces it can land on
        blur: Math.random() < CONFIG.blurShare,  // out of focus and far away: drifts behind the tree, never lands
      };
    }

    function resize() {
      for (const m of merging) give(m, 1);   // their spots move when the tree is re-laid out
      merging = [];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = Math.round(rect.width);
      H = Math.round(rect.height);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      backCanvas.width = W * dpr;
      backCanvas.height = H * dpr;
      backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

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

    // Ledges come from the 3D scene. tree.js projects them onto the screen and
    // publishes window.snowLedges = [{ id, pts: [[x, y], ...], chance, max }]:
    // each is a line (left to right) that snow can rest on: the pedestal top, the
    // tree's outline. chance = share of flakes that hit it (the rest
    // fall past in front); max = deepest the snow gets there, in px.
    // Page elements snow can settle on (marked data-snow-ledge): the top of their
    // rounded box, as a ledge like the tree's. Rebuilt only when the box moves.
    const domLedges = new Map();
    function readDomLedges() {
      const out = [];
      const box = canvas.getBoundingClientRect();
      document.querySelectorAll("[data-snow-ledge]").forEach((el, k) => {
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 4) return;
        const key = [r.left, r.top, r.width, r.height].map(Math.round).join(",");
        let s = domLedges.get(el);
        if (!s || s.key !== key) {
          const rad = Math.min(r.height / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
          const left = r.left - box.left, top = r.top - box.top, pts = [];
          // Along the top, round over the corners until they get steep (about 55°)
          const inset = rad * (1 - Math.sin(Math.PI * 0.31));
          for (let i = 0; i <= 60; i++) {
            const x = left + inset + ((r.width - 2 * inset) * i) / 60;
            const dx = Math.max(0, rad - Math.min(x - left, left + r.width - x));
            pts.push([x, top + rad - Math.sqrt(Math.max(0, rad * rad - dx * dx))]);
          }
          s = { id: "dom" + k, pts, chance: 1, max: 7, key };
          domLedges.set(el, s);
        }
        out.push(s);
      });
      return out;
    }

    function readLedges() {
      for (const s of [...(window.snowLedges || []), ...readDomLedges()]) {
        let l = ledges.get(s.id);
        const left = s.pts[0][0], width = s.pts[s.pts.length - 1][0] - left;
        const n = Math.max(2, Math.round(width / CONFIG.col));
        if (!l || l.cols.length !== n) {
          l = { cols: new Array(n).fill(0) };
          ledges.set(s.id, l);
        }
        if (l.src !== s) {   // new placement (first frame or a resize): resample the line
          l.src = s;
          l.left = left;
          l.width = width;
          l.chance = s.chance ?? 1;
          l.max = s.max ?? CONFIG.ledgeMax;
          l.base = l.cols.map((_, i) => lineY(s.pts, left + (i / (n - 1)) * width));
        }
      }
    }

    // Height of a polyline at x (pts sorted by x)
    function lineY(pts, x) {
      let k = 1;
      while (k < pts.length - 1 && pts[k][0] < x) k++;
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
      const u = x1 === x0 ? 0 : Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
      return y0 + (y1 - y0) * u;
    }

    function tryLand(f, prevX, prevY) {
      // Ledges first (pedestal, tree)
      for (const l of ledges.values()) {
        if (f.depth > l.chance || f.x < l.left || f.x > l.left + l.width) continue;
        // Compare against the surface under the flake both before and after this step:
        // on a steep slope a flake drifting sideways would otherwise skip past the line
        const before = surfaceAt(l, prevX), now = surfaceAt(l, f.x);
        if (prevY + f.r <= before.top && f.y + f.r >= now.top) {
          land(l, now.i, f);
          return true;
        }
      }
      // Ground
      const g = surfaceAt(null, f.x);
      if (f.y + f.r >= g.top) {
        land(null, g.i, f);
        return true;
      }
      return false;
    }

    // Top of the snow at x on a ledge (or the ground, l = null): column, height, slope angle
    function surfaceAt(l, x) {
      if (!l) {
        const i = Math.min(ground.length - 1, Math.max(0, Math.round(x / CONFIG.col)));
        return { i, top: H - ground[i], angle: 0 };
      }
      const pos = Math.min(l.cols.length - 1, Math.max(0, ((x - l.left) / l.width) * (l.cols.length - 1)));
      const k = Math.min(l.cols.length - 2, Math.floor(pos)), i = Math.round(pos);
      const step = l.width / (l.cols.length - 1);
      return { i, top: l.base[k] + (l.base[k + 1] - l.base[k]) * (pos - k) - l.cols[i],
               angle: Math.atan2(l.base[k + 1] - l.base[k], step) };
    }

    function land(l, i, f) {
      merging.push({ l, i, x: f.x, r: f.r, amount: f.r * 1.6, given: 0, t: 0 });
      if (merging.length > MERGE_MAX) give(merging.shift(), 1);
    }

    // Hand a merging flake's snow to the layer under it, up to share p (0..1) of it in all
    function give(m, p) {
      const add = m.amount * (p - m.given);
      if (add <= 0) return;
      m.given = p;
      if (m.l) deposit(m.l.cols, m.i, add, m.l.max);
      else deposit(ground, m.i, add, CONFIG.groundMax);
    }

    function update(dt) {
      for (const m of merging) {
        m.t += dt;
        const u = Math.min(1, m.t / MERGE_FRAMES);
        give(m, u * (2 - u));                 // most of it early, easing off at the end
      }
      merging = merging.filter((m) => m.t < MERGE_FRAMES);
      for (let k = 0; k < flakes.length; k++) {
        const f = flakes[k];
        const prevX = f.x, prevY = f.y;
        f.phase += 0.012 * dt;
        f.y += f.speed * dt;
        // Tilt pushes flakes sideways; bigger, faster flakes respond a bit more
        f.x += (f.wind + Math.sin(f.phase) * CONFIG.sway + tilt * CONFIG.tiltPush * (0.6 + f.speed * 0.4)) * dt;
        if (f.x < -10) f.x = W + 10;
        else if (f.x > W + 10) f.x = -10;
        if (f.blur) { if (f.y - f.r * CONFIG.blurSpread > H) flakes[k] = makeFlake(false); }
        else if (f.y > -f.r && tryLand(f, prevX, prevY)) flakes[k] = makeFlake(false);
      }
      for (const k of kicked) {
        k.vy += CONFIG.gravity * dt;
        k.vx *= Math.pow(0.99, dt);
        k.x += (k.vx + tilt * CONFIG.tiltPush * 0.5) * dt;
        k.y += k.vy * dt;
        const gi = Math.min(ground.length - 1, Math.max(0, Math.round(k.x / CONFIG.col)));
        if (k.vy > 0 && k.y + k.r >= H - ground[gi]) { deposit(ground, gi, k.r * 1.6, CONFIG.groundMax); k.done = true; }
      }
      kicked = kicked.filter((k) => !k.done && k.x > -20 && k.x < W + 20);
      tilt += (tiltTarget - tilt) * CONFIG.tiltEase * dt;
      canvas.dataset.tilt = tilt.toFixed(2); // handy for debugging
      slump(ground);
      creep(ground);
      for (const l of ledges.values()) {
        slump(l.cols);
        creep(l.cols);
        // A full ledge sheds a little at each end, like snow sliding off
        const last = l.cols.length - 1;
        if (l.cols[0] > l.max * 0.6) l.cols[0] *= 0.97;
        if (l.cols[last] > l.max * 0.6) l.cols[last] *= 0.97;
      }
    }

    // Draw a pile as a smooth filled shape sitting on a baseline (a number, or one y per column)
    function drawPile(cols, x0, width, base) {
      const n = cols.length, step = width / (n - 1 || 1);
      const by = (i) => (typeof base === "number" ? base : base[i]);
      ctx.beginPath();
      ctx.moveTo(x0, by(0));
      let px = x0, py = by(0) - cols[0];
      ctx.lineTo(px, py);
      for (let i = 1; i < n; i++) {
        const x = x0 + i * step, y = by(i) - cols[i];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x; py = y;
      }
      ctx.lineTo(x0 + width, by(n - 1) - cols[n - 1]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(x0 + i * step, by(i));
      ctx.closePath();
      ctx.fill();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = CONFIG.color;

      // Sharp falling flakes in one path, one fill
      const p = new Path2D();
      for (const f of flakes) {
        if (f.blur) continue;
        p.moveTo(f.x + f.r, f.y);
        p.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      for (const k of kicked) {
        p.moveTo(k.x + k.r, k.y);
        p.arc(k.x, k.y, k.r, 0, Math.PI * 2);
      }
      ctx.fill(p);

      // Flakes sinking into the snow: sitting on the layer's (rising) top, they shrink and
      // spread along the surface until they're part of it
      for (const m of merging) {
        const { top, angle } = surfaceAt(m.l, m.x);
        const e = 1 - Math.min(1, m.t / MERGE_FRAMES);         // 1 just landed .. 0 gone
        const ry = m.r * e, rx = m.r * Math.sqrt(e) * (1 + 0.5 * (1 - e));
        if (ry < 0.05) continue;
        ctx.beginPath();
        ctx.ellipse(m.x + Math.sin(angle) * ry, top - Math.cos(angle) * ry, rx, ry, angle, 0, Math.PI * 2);
        ctx.fill();
      }

      drawPile(ground, 0, W, H);
      for (const l of ledges.values()) drawPile(l.cols, l.left, l.width, l.base.map((y) => y + 0.5));

      backCtx.clearRect(0, 0, W, H);
      // Out-of-focus flakes, behind the tree: a soft round glow at half opacity
      for (const f of flakes) {
        if (!f.blur) continue;
        const R = f.r * CONFIG.blurSpread;
        const g = backCtx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
        g.addColorStop(0, `rgba(255, 255, 255, ${CONFIG.blurOpacity})`);
        g.addColorStop(0.35, `rgba(255, 255, 255, ${CONFIG.blurOpacity * 0.8})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        backCtx.fillStyle = g;
        backCtx.beginPath();
        backCtx.arc(f.x, f.y, R, 0, Math.PI * 2);
        backCtx.fill();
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
      if (reduceMotion.matches) { ctx.clearRect(0, 0, W, H); backCtx.clearRect(0, 0, W, H); return; }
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

    // ---- Tap: knock the snow off ----
    // Snow right at the tap pops up and tumbles off (knockShake > 0 would also shake a
    // little off everywhere else on the tree).
    function knock(x, y, R = CONFIG.knockRadius) {
      const onTree = hitsTree(x, y);
      let budget = 160;
      const spawn = (sx, sy, power, angle = 0) => {
        if (budget-- <= 0) return;
        const away = Math.sign(sx - x) || (Math.random() < 0.5 ? -1 : 1);
        // Pop up off the surface (its normal leans with the slope), then drift outwards
        kicked.push({
          x: sx, y: sy - 1, r: rand(CONFIG.radius) * 0.9,
          vx: Math.sin(angle) * 1.2 * power + away * rand([0.2, 1.4]) * power,
          vy: -rand([1.6, 4.2]) * power,
        });
      };
      for (const l of ledges.values()) {
        const step = l.width / (l.cols.length - 1);
        let carry = 0;
        l.cols.forEach((h, i) => {
          if (h < 0.2) return;
          const cx = l.left + i * step, cy = l.base[i] - h;
          const d = Math.hypot(cx - x, cy - y);
          const near = d < R ? 1 - Math.pow(d / R, 3) : 0;
          const share = Math.min(1, near + (onTree ? CONFIG.knockShake : 0));
          if (share <= 0) return;
          const off = h * share;
          l.cols[i] -= off;
          // About one flake per flake-sized bit of snow
          carry += (off * step) / 6;
          const k1 = Math.min(i + 1, l.cols.length - 1), k0 = Math.max(0, i - 1);
          const angle = Math.atan2(l.base[k1] - l.base[k0], (k1 - k0) * step);
          while (carry >= 1) { carry--; spawn(cx + rand([-1, 1]) * step, cy, 0.6 + 0.6 * Math.max(near, onTree ? 0.4 : 0), angle); }
        });
      }
      // Flakes still sinking in go too (whatever of them the layer hasn't taken yet)
      merging = merging.filter((m) => {
        if (!m.l) return true;
        const { top, angle } = surfaceAt(m.l, m.x), d = Math.hypot(m.x - x, top - y);
        if (d < R || (onTree && Math.random() < CONFIG.knockShake)) { spawn(m.x, top, d < R ? 1 : 0.6, angle); return false; }
        return true;
      });
    }

    // Is (x, y) on the tree? Under its outline, above the pedestal (or on the star)
    function hitsTree(x, y) {
      let pedestal = Infinity;
      for (const [id, l] of ledges) if (id.startsWith("pedestal")) pedestal = Math.min(pedestal, ...l.base);
      for (const [id, l] of ledges) {
        if (x < l.left - 6 || x > l.left + l.width + 6) continue;
        const top = lineY(l.src.pts, x);
        if (id.startsWith("outline") && y > top - 10 && y < pedestal) return true;
        if (id.startsWith("star") && Math.abs(y - top) < 40) return true;
      }
      return false;
    }

    addEventListener("pointerdown", (e) => {
      if (reduceMotion.matches) return;
      const box = canvas.getBoundingClientRect();
      // Pressing something snow sits on (the music toggle) shakes all of its snow off
      const ledgeEl = e.target.closest?.("[data-snow-ledge]");
      if (ledgeEl) {
        const r = ledgeEl.getBoundingClientRect();
        knock(r.left + r.width / 2 - box.left, r.top - box.top, r.width / 2 + 12);
        return;
      }
      if (e.target.closest?.("button")) return;
      knock(e.clientX - box.left, e.clientY - box.top);
    });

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
    addEventListener("pointerdown", (e) => { if (!sensorLive && !e.target.closest?.("button")) dragX = e.clientX; });
    addEventListener("pointermove", (e) => {
      if (dragX == null || sensorLive) return;
      tiltTarget = clamp((e.clientX - dragX) / (W * 0.35));
    });
    const endDrag = () => { if (dragX != null && !sensorLive) tiltTarget = 0; dragX = null; };
    addEventListener("pointerup", endDrag);
    addEventListener("pointercancel", endDrag);
  })();
  
