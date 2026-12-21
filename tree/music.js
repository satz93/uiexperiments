// Background music: a soft music-box "Silent Night" (Gruber, 1818, public domain),
// played live with Web Audio, no audio file. Browsers only allow sound after the
// visitor interacts, so it starts on the first tap / click / key press; the speaker
// button turns it off and on (and the choice is remembered).
(() => {
  const BEAT = 0.62;          // seconds per beat (3/4 time)
  const VOLUME = 0.35;        // master volume, 0..1
  const REVERB = 0.32;        // share of sound sent to the soft room echo
  const GAP_BARS = 1;         // quiet bars before the tune starts over

  // Melody: [note, beats]. Bars of 3 beats; null = rest.
  const MELODY = [
    ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],                    // Silent night,
    ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],                    // holy night,
    ["D5", 2], ["D5", 1], ["B4", 3],                                   // All is calm,
    ["C5", 2], ["C5", 1], ["G4", 3],                                   // all is bright
    ["A4", 2], ["A4", 1], ["C5", 1.5], ["B4", 0.5], ["A4", 1],         // Round yon virgin
    ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],                    // mother and child,
    ["A4", 2], ["A4", 1], ["C5", 1.5], ["B4", 0.5], ["A4", 1],         // Holy infant so
    ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],                    // tender and mild,
    ["D5", 2], ["D5", 1], ["F5", 1.5], ["D5", 0.5], ["B4", 1],         // Sleep in heavenly
    ["C5", 3], ["E5", 3],                                              // peace,
    ["C5", 1.5], ["G4", 0.5], ["E4", 1], ["G4", 1.5], ["F4", 0.5], ["D4", 1], // Sleep in heavenly
    ["C4", 3], [null, 3],                                              // peace.
  ];
  // One chord per bar, under the melody
  const CHORDS = ["C", "C", "C", "C", "G", "G", "C", "C", "F", "F", "C", "C",
                  "F", "F", "C", "C", "G", "G", "C", "C", "C", "G7", "C", "C"];
  const CHORD_NOTES = {   // root (low), then two notes for the soft beats 2 and 3
    C: ["C3", "E4", "G4"], F: ["F3", "A4", "C5"], G: ["G2", "B3", "D4"], G7: ["G2", "B3", "F4"],
  };

  const freq = (name) => {
    const m = /^([A-G])(#?)(\d)$/.exec(name);
    const semis = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
    return 440 * Math.pow(2, (semis + 12 * (+m[3] + 1) - 69) / 12);
  };

  // The tune as a list of { t (beats from the start), note, vel }
  const notes = [];
  let t = 0;
  for (const [note, beats] of MELODY) {
    if (note) notes.push({ t, note, vel: 1 });
    t += beats;
  }
  CHORDS.forEach((c, bar) => {
    const [root, a, b] = CHORD_NOTES[c];
    notes.push({ t: bar * 3, note: root, vel: 0.55 });
    notes.push({ t: bar * 3 + 1, note: a, vel: 0.28 });
    notes.push({ t: bar * 3 + 2, note: b, vel: 0.28 });
  });
  notes.sort((x, y) => x.t - y.t);
  const LOOP_BEATS = (CHORDS.length + GAP_BARS) * 3;

  let ctx = null, master = null, wet = null, playing = false;
  let loopStart = 0, nextIndex = 0, timer = 0;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    // Soft lowpass so it sits in the background
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 4200;
    master.connect(tone).connect(ctx.destination);
    // Room echo: a convolver fed with a few seconds of fading noise
    const len = Math.round(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = REVERB;
    wet.connect(verb).connect(master);
  }

  // One music-box note: a few bell-like partials, quick strike, long ring
  function pluck(when, f, vel) {
    const out = ctx.createGain();
    out.connect(master);
    out.connect(wet);
    const ring = Math.max(0.9, 2.6 - (f - 260) / 400);   // high notes ring shorter
    for (const [mult, amp, decay] of [[1, 1, 1], [2, 0.28, 0.55], [3.01, 0.1, 0.35], [4.2, 0.05, 0.2]]) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f * mult;
      const peak = 0.3 * vel * amp, end = when + ring * decay;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(g).connect(out);
      osc.start(when);
      osc.stop(end + 0.05);
    }
  }

  // Schedule notes a little ahead of time, so the timing stays steady
  function schedule() {
    const ahead = ctx.currentTime + 0.6;
    for (;;) {
      const n = notes[nextIndex];
      const when = loopStart + n.t * BEAT;
      if (when > ahead) break;
      if (when >= ctx.currentTime - 0.05) pluck(when, freq(n.note), n.vel);
      nextIndex++;
      if (nextIndex >= notes.length) { nextIndex = 0; loopStart += LOOP_BEATS * BEAT; }
    }
  }

  async function start() {
    if (playing) return;
    if (!ctx) setup();
    await ctx.resume();
    playing = true;
    loopStart = ctx.currentTime + 0.15;
    nextIndex = 0;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 1.5);   // fade in
    clearInterval(timer);
    timer = setInterval(schedule, 100);
    schedule();
    show();
  }

  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.6);                   // fade out
    setTimeout(() => { if (!playing) ctx.suspend(); }, 700);
    show();
  }

  // ---- Speaker button ----
  const btn = document.getElementById("music");
  const KEY = "tree-music";
  // (storage can be blocked, e.g. in a sandboxed frame: then just don't remember)
  const load = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, v); } catch (_) { /* not remembered */ } };
  let wanted = load() !== "off";
  function show() {
    btn.setAttribute("aria-pressed", String(playing));
    btn.setAttribute("aria-label", playing ? "Turn music off" : "Turn music on");
    btn.classList.toggle("on", playing);
  }
  btn.addEventListener("click", () => {
    if (playing) { stop(); wanted = false; } else { start(); wanted = true; }
    save(wanted ? "on" : "off");
  });
  show();

  // Start with the first interaction anywhere (unless the visitor turned it off before)
  const first = (e) => {
    if (e.target === btn) return;   // the button handles itself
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
