/* The guided workout, full screen: one exercise at a time, moving, with a clock, spoken cues and rests. It writes what you did to the record. */
import { ymd, uid, esc, gap } from "./lib.js";
import { A, $, icon, save, toast } from "./ui.js";
import { MOVES, real } from "./moves.js";
import { SESSIONS, LEVELS, steps, levelOf } from "./plan.js";
import { fig, animate, freeze } from "./figure.js";
import { speak } from "./voice.js";

let P = null, timer = 0, lock = null, ctx = null;
const box = () => $("#player"), total = () => P.list.reduce((a, x) => a + x.secs, 0), mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
function beep(f = 660, len = .09, at = 0) { if (!A.S.settings.cues || !window.AudioContext) return; try { ctx ||= new AudioContext(); ctx.resume(); const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.16, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .02); } catch { /* no sound here */ } }
const say = t => { if (A.S.settings.cues) speak(t, true); };
const awake = async on => { try { if (on) lock = await navigator.wakeLock?.request("screen"); else { await lock?.release(); lock = null; } } catch { /* the screen may dim */ } };

export const playing = () => !!P && box().open;
export function startSession(id, level = levelOf(A.S)) { const s = SESSIONS[id]; if (s) begin({ id, level, name: s.name, list: steps(id, level) }); }
export function startMove(m) { if (MOVES[m]) begin({ id: "", level: levelOf(A.S), name: MOVES[m].name, list: [{ m, secs: LEVELS[levelOf(A.S)].on, part: "One round" }] }); }
function begin(o) {
  P = { ...o, i: 0, left: o.list[0].secs, paused: true, lead: 5, did: [], date: ymd(new Date()) }; const d = box(); d.className = "work"; if (!d.open) d.showModal(); shell(); show(); $("[data-do=p-pause]", d).focus({ focusVisible: false }); awake(true); clearInterval(timer); let last = performance.now();
  timer = setInterval(() => { const n = performance.now(), dt = Math.min(2, (n - last) / 1000); last = n; if (P && !P.asking && !P.over) tick(dt); }, 100);
  P.paused = false; say(`${P.name}. First, ${MOVES[P.list[0].m].name}. Get ready.`);
}
function shell() {
  box().innerHTML = `<div class="drain" aria-hidden="true"><i></i></div><header><div><b>${esc(P.name)}</b><span id="p-part"></span></div><button class="round" data-do="p-cues" aria-pressed="${!!A.S.settings.cues}" aria-label="Spoken cues" data-tip="Spoken cues">${icon("sound")}</button><button class="round" data-do="p-stop" aria-label="Stop">${icon("x")}</button></header>
    <div class="segs" aria-hidden="true">${P.list.map(x => `<i class="${x.rest ? "gap" : ""}" style="flex:${x.secs}"></i>`).join("")}</div><div class="p-stage"></div>
    <div class="p-text"><h2 id="p-name" aria-live="polite"></h2><p id="p-how"></p></div><p class="p-clock" id="p-clock" role="timer"></p>
    <div class="p-keys"><button class="round" data-do="p-back" aria-label="Previous exercise">${icon("back")}</button><button class="round big" data-do="p-pause" aria-label="Pause">${icon("pause")}</button><button class="round" data-do="p-skip" aria-label="Skip to the next">${icon("skip")}</button></div><p class="p-foot"><button class="link" data-do="p-easier" aria-pressed="false">Make it easier</button><span id="p-left"></span></p>`;
}
function show() {
  const x = P.list[P.i], next = P.list.slice(P.i + 1).find(s => s.m), id = x.rest ? next.m : x.m, m = MOVES[id], d = box(); P.easier = false;
  d.classList.toggle("resting", !!x.rest); $(".p-stage", d).innerHTML = fig(id); animate(d); $("#p-name").textContent = x.rest ? "Rest" : m.name; $("#p-part").textContent = x.rest ? "" : x.part;
  $("#p-how").textContent = x.rest ? `Next: ${m.name}. ${m.how[0]}` : m.how[0]; [...d.querySelectorAll(".segs i")].forEach((e, i) => { e.classList.toggle("done", i < P.i); e.classList.toggle("on", i === P.i); }); $("[data-do=p-easier]", d).setAttribute("aria-pressed", "false"); $("[data-do=p-easier]", d).hidden = !!x.rest; paint();
}
function paint() {
  const x = P.list[P.i], s = Math.ceil(P.left), d = box(); $("#p-clock").textContent = P.lead > 0 ? `Starts in ${Math.ceil(P.lead)}` : s >= 60 ? mmss(s) : s; $("#p-clock").classList.toggle("small", P.lead > 0); $(".drain i", d).style.transform = `scaleY(${P.lead > 0 ? 1 : Math.max(0, P.left / x.secs)})`;
  const done = P.list.slice(0, P.i).reduce((a, x) => a + x.secs, 0) + x.secs - P.left, on = $(".segs .on", d); if (on) on.style.setProperty("--f", 1 - P.left / x.secs); $("#p-left").textContent = `${mmss(Math.max(0, Math.round(total() - done)))} to go`;
}
function tick(dt) {
  if (P.paused) return; const x = P.list[P.i];
  if (P.lead > 0) { const a = Math.ceil(P.lead); P.lead -= dt; if (Math.ceil(P.lead) < a && P.lead < 3) beep(P.lead <= 0 ? 990 : 620, P.lead <= 0 ? .3 : .09); return paint(); }
  const a = Math.ceil(P.left), before = P.left; P.left -= dt; const b = Math.ceil(P.left); if (b < a && b <= 3 && b > 0) beep();
  if (!x.rest) { const cue = Math.floor(3 * (1 - P.left / x.secs)), was = Math.floor(3 * (1 - before / x.secs)); if (cue !== was && cue < 3 && !P.easier) { $("#p-how").textContent = MOVES[x.m].how[cue]; if (cue === 1 && x.secs >= 30) say(MOVES[x.m].how[1]); } if (a > 10 && b === 10 && x.secs >= 30) say("Ten seconds"); }
  if (P.left <= 0) next(); else paint();
}
function note() { const x = P.list[P.i], secs = Math.round(x.secs - Math.max(0, P.left)); if (!x.rest && P.lead <= 0 && secs >= 5) { const old = P.did.find(d => d.n === MOVES[x.m].name); if (old) old.secs += secs; else P.did.push({ n: MOVES[x.m].name, secs }); } }
function next() {
  note(); if (P.i >= P.list.length - 1) return finish(); P.i++; const x = P.list[P.i]; P.left = x.secs; P.lead = 0; show(); beep(x.rest ? 520 : 990, .25); say(x.rest ? `Rest. Next, ${MOVES[P.list.slice(P.i).find(s => s.m).m].name}` : MOVES[x.m].name);
}
const secs = () => P.did.reduce((a, x) => a + x.secs, 0);
function store(partial) {
  const s = secs(), rests = P.list.slice(0, P.i + 1).filter(x => x.rest).reduce((a, x) => a + x.secs, 0), w = { id: uid(), at: Date.now(), routine: "", name: P.name, date: P.date, mins: Math.max(1, Math.round((s + (P.id ? rests : 0)) / 60)), km: 0, note: partial ? "Stopped early" : "", moves: [], did: P.did, guided: P.id || "move", level: P.level };
  A.S.workouts.push(w); save(); return w;
}
function finish() {
  if (secs() < 20) { shut(); return toast("Skipped to the end, so nothing was recorded."); }
  P.over = true; const w = store(); P.saved = w.id; awake(false); beep(660, .15); beep(880, .15, .16); beep(1100, .4, .32); say(`Done. ${w.mins} ${w.mins === 1 ? "minute" : "minutes"}. Well done.`); const d = box(); d.classList.remove("resting"); d.classList.add("over");
  d.innerHTML = `<div class="p-end"><div class="p-stage">${fig("jacks")}</div><h2>${esc(P.name)}, done</h2><p>${gap(w.mins)} on your record for today.</p><ul>${P.did.map(x => `<li><span>${esc(x.n)}</span><b>${x.secs >= 60 ? mmss(x.secs) + " min" : x.secs + " s"}</b></li>`).join("")}</ul>${P.id ? `<div class="feel" role="group" aria-label="How did it feel?"><span>How did it feel?</span>${[["easy", "Easy"], ["right", "About right"], ["hard", "Hard"]].map(([k, v]) => `<button class="btn" data-do="p-feel" data-id="${k}" aria-pressed="false">${v}</button>`).join("")}</div>` : ""}<button class="btn main" data-do="p-close">Finish</button></div>`; animate(d); $("[data-do=p-close]", d).focus();
}
function shut() { clearInterval(timer); awake(false); window.speechSynthesis?.cancel(); P = null; if (box().open) box().close(); A.render(); }
export const stopAsk = () => {
  if (!P || P.over) return shut(); note(); const s = secs(); if (s < 20) return shut(); P.asking = true; freeze($(".fig", box()), true);
  const el = document.createElement("div"); el.className = "p-ask"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", "Stop here?"); el.innerHTML = `<h2>Stop here?</h2><p>You've done ${gap(Math.max(1, Math.round(s / 60)))} of moving.</p><div class="acts"><button class="btn main" data-do="p-save">Save it and stop</button><button class="btn" data-do="p-go">Keep going</button><button class="btn" data-do="p-drop">Don't save</button></div>`; box().append(el); $("button", el).focus();
};
export const PLAYER = {
  "p-pause"() { if (!P || P.over) return; P.paused = !P.paused; const b = $("[data-do=p-pause]", box()); b.innerHTML = icon(P.paused ? "play" : "pause"); b.setAttribute("aria-label", P.paused ? "Carry on" : "Pause"); box().classList.toggle("held", P.paused); freeze($(".fig", box()), P.paused); if (P.paused) window.speechSynthesis?.cancel(); },
  "p-skip": () => { if (P && !P.over && !P.asking) next(); }, "p-back": () => { if (!P || P.over || P.asking) return; note(); let i = P.i - 1; while (i > 0 && P.list[i].rest) i--; P.i = Math.max(0, i); P.left = P.list[P.i].secs; show(); },
  "p-cues"(_, el) { A.S.settings.cues = !A.S.settings.cues; save(); el.setAttribute("aria-pressed", A.S.settings.cues); if (!A.S.settings.cues) window.speechSynthesis?.cancel(); },
  "p-easier"(_, el) { P.easier = !P.easier; el.setAttribute("aria-pressed", P.easier); $("#p-how").textContent = P.easier ? MOVES[P.list[P.i].m].easy : MOVES[P.list[P.i].m].how[0]; },
  "p-stop": () => stopAsk(), "p-save": () => { store(true); shut(); toast("On your record for today."); }, "p-drop": () => shut(), "p-go": () => { $(".p-ask", box())?.remove(); const x = P.list[P.i], old = P.did.find(d => !x.rest && d.n === MOVES[x.m].name); if (old) { old.secs -= Math.round(x.secs - P.left); if (old.secs <= 0) P.did = P.did.filter(d => d !== old); } P.asking = false; if (!P.paused) freeze($(".fig", box()), false); },
  "p-feel"(k, el) { const w = A.S.workouts.find(w => w.id === P?.saved); if (!w) return; w.feel = k; save(); el.parentElement.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === el)); }, "p-close": () => shut()
};
document.addEventListener("keydown", e => {
  if (!playing() || P.asking || P.over) return; const k = { " ": "p-pause", ArrowRight: "p-skip", ArrowLeft: "p-back" }[e.key]; if (!k || (e.key === " " && e.target.closest("button") && e.target.dataset.do !== "p-pause")) return; e.preventDefault(); if (!e.repeat) PLAYER[k]();
});
export const watch = m => `<a class="btn" href="${real(MOVES[m])}" target="_blank" rel="noopener noreferrer">${icon("play")}Watch a real one</a>`;
