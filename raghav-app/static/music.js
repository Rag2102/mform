/* Soft music for Travel, made in the browser as it plays: slow chords with a few plucked notes. No recording is used. */
let ctx = null, out = null, timer = 0, bar = 0, on = false;
const CHORDS = [[146.83, 220, 277.18, 369.99], [123.47, 185, 246.94, 329.63], [98, 196, 246.94, 293.66], [110, 220, 277.18, 329.63]], NOTES = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];
function room() {
  const n = ctx.sampleRate * 3, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6; }
  const v = ctx.createConvolver(); v.buffer = b; return v;
}
function tone(f, at, len, level, type, attack) {
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = Math.random() * 1.2 - .6;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(p).connect(out.bus); o.start(at); o.stop(at + len + .05);
}
function play() {
  const t = ctx.currentTime + .08, c = CHORDS[bar++ % CHORDS.length];
  c.forEach((f, i) => tone(f, t + i * .12, 8.5, .07, i ? "sine" : "triangle", 2.4));
  for (let i = 0; i < 4 + Math.random() * 3; i++) tone(NOTES[Math.floor(Math.random() * NOTES.length)], t + Math.floor(Math.random() * 14) * .5, 2.6, .035, "sine", .012);
  timer = setTimeout(play, 7000);
}
export function startMusic() {
  if (on || !window.AudioContext) return; on = true;
  if (!ctx) { ctx = new AudioContext(); const master = ctx.createGain(), bus = ctx.createGain(), wet = ctx.createGain(), r = room(); wet.gain.value = .5; bus.connect(master); bus.connect(r).connect(wet).connect(master); master.connect(ctx.destination); master.gain.value = 0; out = { master, bus }; }
  ctx.resume().catch(() => {}); const g = out.master.gain; g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(.55, ctx.currentTime + 2.5); clearTimeout(timer); play();
}
export function stopMusic() {
  if (!on) return; on = false; clearTimeout(timer); const g = out.master.gain; g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(0, ctx.currentTime + .9);
  setTimeout(() => { if (!on) ctx.suspend(); }, 1000);
}
export const playing = () => on;
