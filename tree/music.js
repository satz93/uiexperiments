// Background music: "Christmas" by Nastelbom (royalty-free track), looped.
// Browsers only allow sound after the visitor interacts, so it starts on the first
// tap / click / key press; the on/off toggle under the tree switches it (and the
// choice is remembered). Played through Web Audio so it can fade in and out
// smoothly everywhere (iPhones ignore the volume of a plain <audio> element).
(() => {
  const SRC = "audio/christmas.mp3";
  const VOLUME = 0.45;        // 0..1
  const FADE_IN = 1.5, FADE_OUT = 0.6;   // seconds

  // Download the file straight away; decode it once there's an audio context
  const file = fetch(SRC).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
  let buffer = null;

  let ctx = null, gain = null, source = null, playing = false;
  let offset = 0, startedAt = 0;   // where in the track to carry on from

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
  }

  async function getBuffer() {
    if (!buffer) {
      const data = await file;
      buffer = await new Promise((ok, fail) => ctx.decodeAudioData(data.slice(0), ok, fail));
    }
    return buffer;
  }

  async function start() {
    if (playing) return;
    if (!ctx) setup();
    playing = true;
    show();
    const resumed = ctx.resume();   // inside the tap, so the browser allows it
    let buf;
    try { buf = await getBuffer(); await resumed; }
    catch (err) { console.warn("Music could not load:", err); playing = false; show(); return; }
    if (!playing || source) return;  // switched off again while it loaded
    source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    source.connect(gain);
    const now = ctx.currentTime;
    source.start(now, offset % buf.duration);
    startedAt = now - offset;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(VOLUME, now + FADE_IN);
  }

  function stop() {
    if (!playing) return;
    playing = false;
    show();
    if (!source) return;
    const now = ctx.currentTime, s = source;
    source = null;
    offset = (now - startedAt) % s.buffer.duration;   // pick up from here next time
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    s.stop(now + FADE_OUT + 0.05);
    setTimeout(() => { if (!playing) ctx.suspend(); }, (FADE_OUT + 0.1) * 1000);
  }

  // ---- On/off toggle ----
  const btn = document.getElementById("music");
  const KEY = "tree-music";
  // (storage can be blocked, e.g. in a sandboxed frame: then just don't remember)
  const load = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, v); } catch (_) { /* not remembered */ } };
  let wanted = load() !== "off";
  function show() {
    btn.setAttribute("aria-checked", String(playing));
    btn.classList.toggle("on", playing);
  }
  btn.addEventListener("click", () => {
    if (playing) { stop(); wanted = false; } else { start(); wanted = true; }
    save(wanted ? "on" : "off");
  });
  show();

  // Start with the first interaction anywhere (unless the visitor turned it off before)
  const first = (e) => {
    if (btn.contains(e.target)) return;   // the toggle handles itself
    removeEventListener("pointerdown", first, true);
    removeEventListener("keydown", first, true);
    if (wanted) start();
  };
  addEventListener("pointerdown", first, true);
  addEventListener("keydown", first, true);

  // Quiet while the page is hidden
  document.addEventListener("visibilitychange", () => {
    if (!ctx || !playing) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
})();
