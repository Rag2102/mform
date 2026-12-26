/* Listens, shows what it heard, and hands the sentence to run(). Typing in the same box works everywhere. */
import { A, $, icon, esc } from "./ui.js";
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
/* Things to say, picked for the page that's open. Every one of them is understood. */
const EXAMPLES = {
  any: ["Finish the OS assignment tomorrow", "Spent 200 on lunch", "I worked out for 40 minutes", "What do I have tomorrow?"],
  college: ["I have a class test tomorrow", "How many classes can I miss?", "Submit the lab file on Monday"], calendar: ["What do I have tomorrow?", "I have a class test tomorrow", "Call the bank today at 5pm"],
  money: ["Spent 200 on lunch", "Rahul owes me 300", "How much money is left?"], cricket: ["India match tomorrow at 7", "Open calendar", "What do I have tomorrow?"],
  fitness: ["I worked out for 40 minutes", "I did 30 push ups", "My weight is 72 kg"], habits: ["Add habit read 20 minutes", "I worked out for 40 minutes", "What do I have tomorrow?"],
  travel: ["Trip to Manali from 5 Jan to 9 Jan", "Add skydiving to my bucket list", "Spent 200 on lunch"], bucket: ["Add skydiving to my bucket list", "Trip to Manali from 5 Jan to 9 Jan", "Open travel"], hackathons: ["Hackathon on 12 January", "Open hackathons", "What do I have tomorrow?"]
};
let rec = null, now = null, listening = false, take = () => {}, wants = () => true;

export const talk = () => $("#talk");
/* onPhrase(text, day) does one finished sentence and may return "stop", or { answer } to say out loud. */
export const setup = (onPhrase, speaks) => { take = onPhrase; wants = speaks; };
/* What the window is doing: idle, starting, listening, answering or trouble. The big button, its label and the line of help follow it. */
const MODES = { idle: ["mic", "Speak", "Say it, or type it below"], starting: ["stop", "Stop", "One moment"], listening: ["stop", "Stop", "Say one thing, then the next. Say \u201cthat\u2019s all\u201d when you\u2019re done."], answering: ["mic", "Speak now", "I'll listen again when I finish"], trouble: ["mic", "Try again", ""] };
function mode(k, note) {
  const d = talk(); if (!d?.open) return; const [i, label, help] = MODES[k], b = $(".talk-go", d), was = d.dataset.mode; d.dataset.mode = k; $("#talk-note").textContent = note ?? help;
  if (was !== k) { b.innerHTML = icon(i) + label; b.classList.toggle("main", i === "mic"); b.dataset.do = i === "stop" ? "listen-stop" : "listen"; level(0); }
}
/* How loud it is right now, 0 to 1. The bars show the last few moments, newest in the middle. */
let loud = [0, 0, 0];
function level(v) { loud = v ? [v, loud[0], loud[1]] : [0, 0, 0]; const o = $("#talk .orb"); if (o) loud.forEach((x, i) => o.style.setProperty("--l" + i, x.toFixed(2))); }
export const speakIcon = () => { const b = $("#talk [data-do=talk-speak]"), on = !!A.S.settings.speak; if (b) { b.innerHTML = icon(on ? "speaker" : "mute"); b.setAttribute("aria-pressed", on); b.dataset.tip = on ? "Answers are read out" : "Answers are only shown"; } };
export function openTalk(listenNow = true) {
  const d = talk();
  if (!d.open) {
    d.innerHTML = `<div class="talk-top"><button class="round" data-do="talk-speak" aria-label="Read answers out loud"></button><button class="round" data-do="talk-close" aria-label="Close">${icon("x")}</button></div>
      <button class="orb" data-do="listen" aria-label="Microphone" autofocus>${icon("mic")}<span class="sound" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></button>
      <div class="talk-words"><p id="heard" aria-live="polite">What should I do?</p><p id="talk-note"></p></div><button class="btn talk-go"></button><div id="reply" role="status"></div><ul class="said" aria-live="polite"></ul>
      <form class="talk-type" data-form="command"><input type="text" name="text" placeholder="Or type it here" aria-label="Type a command" maxlength="300" autocomplete="off"><button class="round main" aria-label="Send">${icon("send")}</button></form>
      <div class="try"><p>Try saying</p><div class="filters">${(EXAMPLES[A.tab] || EXAMPLES.any).map(x => `<button class="chip" data-do="example" data-id="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>`;
    d.showModal(); delete d.dataset.mode; mode("idle"); speakIcon();
  }
  if (listenNow) listen(true);
}
export function closeTalk() { stop(); if (talk().open) talk().close(); }
function state(on) { listening = on; document.body.classList.toggle("listening", on); }
/* Stops at once and drops whatever was half said. */
export function stop() { const s = now; now = null; clearInterval(s?.timer); if (rec) { const r = rec; rec = null; r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch { /* already stopped */ } } state(false); }
const heard = (t, words) => { const el = $("#heard"); if (el) { el.textContent = t; el.classList.toggle("words", !!words); } };
export function reply(text, canUndo) { const el = $("#reply"); if (el) el.innerHTML = `<p>${esc(text)}</p>${canUndo ? `<button class="link" data-do="undo">Undo</button>` : ""}`; }

const PROBLEM = { "not-allowed": "The microphone is blocked. Allow it for this page, or type instead.", "service-not-allowed": "Speech isn't allowed in this browser. Type instead, or open the app in Chrome or Safari.", "audio-capture": "No microphone found. Type instead.", network: "Speech isn't available in this window. Type instead, or open the app in Chrome or Safari.", "language-not-supported": "This browser doesn't know Indian English. Type instead." };
/* Recognisers sometimes show a whole sentence, then hand over only its last words as the final text. Then the longer one is kept. */
const plain = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function whole(half, fin) { const h = half.split(/\s+/).filter(Boolean), f = fin.split(/\s+/).filter(Boolean); if (!f.length) return half; const cut = h.length - f.length; return cut > 0 && f.every((w, i) => plain(w) === plain(h[cut + i])) ? half : fin; }
const QUIET = 20000, android = /Android/.test(navigator.userAgent);
/* Keeps listening while you talk. Each finished sentence is acted on straight away, so you can carry on with the next one.
   It ends when you press the button, say "that's all", or stay quiet for 20 seconds. */
async function hear(s) {
  if (!SR) return s.fail("This browser can't listen. Type instead, or open the app in Chrome or Safari.");
  window.speechSynthesis?.cancel(); stop(); now = Object.assign(s, { count: 0, last: Date.now(), at: 0, half: "", quick: 0, peak: 0, levels: 0, mic: "", names: names() });
  /* Use the computer's own speech recognition when the browser has it, so nothing is sent out. */
  try { s.local = !!SR.available && await SR.available({ langs: ["en-IN"], processLocally: true }) === "available"; } catch { /* older browser */ }
  if (now !== s) return; state(true); s.starting?.(); if (!begin(s)) return;
  s.timer = setInterval(() => { if (!s.speaking && Date.now() - s.last > QUIET) finish(s); }, 1000);
}
function begin(s) {
  const r = rec = new SR(), at = Date.now(); let used = 0; r.lang = "en-IN"; r.interimResults = true; r.continuous = !android; r.maxAlternatives = 1; r.names = s.names; if (s.local) r.processLocally = true;
  /* The app says which microphone it is using and how loud it is. A browser only says that there was some sound. */
  const ready = e => { if (rec !== r) return; if (e?.mic) s.mic = e.mic; if (!s.at) { s.at = s.last = Date.now(); s.started(); } };
  r.onstart = ready; r.onsoundstart = r.onspeechstart = () => { s.peak = 1; }; r.onlevel = v => { if (rec !== r) return; s.levels++; s.peak = Math.max(s.peak, v); s.level?.(v); };
  r.onresult = e => {
    ready(); s.last = Date.now(); let half = "", shown = s.half;
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.replace(/\s+/g, " ").trim(); if (!e.results[i].isFinal) half += " " + t; else if (i >= used) { used = i + 1; const all = whole(shown, t); shown = ""; if (all) act(s, all); if (rec !== r) return; } }
    s.half = half.trim(); if (s.half) s.show(s.half);
  };
  r.onerror = e => { if (e.error === "no-speech" || e.error === "aborted") return; const m = PROBLEM[e.error] || "That didn't work. Try again, or type instead."; stop(); s.fail(m); };
  r.onend = () => { if (rec !== r) return; rec = null; if (s.ending) return over(s); s.quick = Date.now() - at < 400 ? s.quick + 1 : 0; if (s.quick > 4) { stop(); return s.fail("Couldn't keep listening. Type instead."); } if (s.half) { const t = s.half; s.half = ""; act(s, t); } if (now === s && !s.speaking) begin(s); };
  try { r.start(); return true; } catch { stop(); s.fail("Couldn't start listening. Type instead."); return false; }
}
function act(s, text) {
  s.half = ""; s.count++; const x = take(text, s.day) || {}; if (now !== s) return; s.show("");
  if (x === "stop") return finish(s);
  /* The microphone is off while the app talks, so it doesn't hear itself. */
  if (x.answer && wants() && "speechSynthesis" in window) { s.speaking = true; s.answering ? s.answering() : s.show("Answering. I'll listen again in a moment."); const r = rec; rec = null; if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch { /* already stopped */ } } const go = s.resume = () => { if (!s.speaking) return; s.speaking = false; s.last = Date.now(); if (now === s) { s.show(""); begin(s); } }; speak(x.answer, false, go); setTimeout(go, 4000 + x.answer.length * 90); }
}
/* Lets the last sentence finish before stopping. */
function finish(s) { if (now !== s || s.ending) return; s.ending = true; clearInterval(s.timer); state(false); if (!rec) return over(s); const r = rec; try { r.stop(); } catch { /* already stopped */ } setTimeout(() => { if (now === s) over(s); }, 2500); }
function over(s) { if (now !== s) return; const t = s.half; s.half = ""; if (t) act(s, t); if (now !== s) return; stop(); s.ended(s.count, nothing(s)); }
/* Why there were no words. A microphone that is switched off or the wrong one gives no sound at all. */
const nothing = s => s.levels > 12 && !s.peak ? `${s.mic || "The microphone"} picked up no sound. Check which microphone is chosen in your Sound settings.` : !s.at || Date.now() - s.at < 2500 && s.peak < .4 ? "Stopped before you said anything." : s.peak >= .4 ? "I heard you, but couldn't make out the words. Try again, a little slower." : "I didn't hear anything. Speak a little louder, or move closer.";
/* Your own subjects, habits, places and teams, so their names are recognised. */
const names = () => { const S = A.S; return [...new Set([...S.classes, ...S.courses, ...S.habits, ...(S.hacks || [])].map(x => x.name).concat(S.trips.map(t => t.place), S.settings.teams || []))].filter(x => x && x.length < 60).slice(0, 80); };

const HINT = "Listening. Say one thing, then the next.";
/* The microphone in the voice window. Pressing it while it waits for your first words doesn't switch it off: only Stop does. */
export async function listen(first) {
  if (listening && now) {
    if (now.speaking) { const s = now; window.speechSynthesis?.cancel(); return s.resume(); }
    if (!now.count && !now.half) { $("#talk-note").textContent = "I'm already listening. Go ahead."; $("#talk .orb")?.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" }); return; }
    return finish(now);
  }
  reply(""); const s = {
    day: "", starting: () => { heard("Starting the microphone"); mode("starting"); }, started: () => { heard("I'm listening"); mode("listening"); },
    show: t => { heard(t || "I'm listening", t); mode("listening"); }, answering: () => { heard("Here's your answer"); mode("answering"); },
    level: v => { level(v); if (s.levels === 40 && !s.peak) mode("listening", `${s.mic || "The microphone"} isn't picking up any sound. Check which one is chosen in your Sound settings.`); },
    fail: m => { heard(m); mode("trouble"); $("#talk input")?.focus(); },
    ended: (n, why) => { heard(n ? "Done" : why); mode(n ? "idle" : "trouble", n ? "Press Speak to add more" : ""); const t = A.saidLine?.(); if (n && t) speak(t); }
  };
  await hear(s);
}
export const stopListening = () => { if (now) { if (now.speaking) window.speechSynthesis?.cancel(); finish(now); } };
/* The microphone in the morning question: everything you say goes on today. */
export async function dictate(day, note) {
  if (listening && now) return finish(now);
  await hear({ day, started: () => note.textContent = HINT, show: t => note.textContent = t || HINT, ended: (n, why) => note.textContent = n ? "Press the microphone to say more." : why, fail: m => { note.textContent = m; $("#dialog textarea")?.focus(); } });
}
export function speak(text, always, after = () => {}) {
  if (!(always || wants()) || !text || !("speechSynthesis" in window)) return after();
  const u = new SpeechSynthesisUtterance(text.replace(/₹\s?([\d,.]+)/g, "$1 rupees").replace(/ kg\b/g, " kilos").replace(/\bmin\b/g, "minutes")); u.lang = "en-IN"; u.onend = u.onerror = after;
  const v = speechSynthesis.getVoices().find(v => v.lang.replace("_", "-") === "en-IN" && v.localService); if (v) u.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
