/* Listens, shows what it heard, and hands the sentence to run(). Typing in the same box works everywhere. */
import { A, $, icon, esc } from "./ui.js";
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const EXAMPLES = ["Finish the OS assignment tomorrow", "I worked out for 40 minutes", "India match tomorrow at 7", "I have a class test tomorrow", "Spent 200 on lunch", "I attended DBMS", "How many classes can I miss?", "What do I have tomorrow?", "How much money is left?"];
let rec = null, now = null, listening = false, take = () => {}, wants = () => true;

export const talk = () => $("#talk");
/* onPhrase(text, day) does one finished sentence and may return "stop", or { answer } to say out loud. */
export const setup = (onPhrase, speaks) => { take = onPhrase; wants = speaks; };
export function openTalk(listenNow = true) {
  const d = talk();
  if (!d.open) {
    d.innerHTML = `<button class="orb" data-do="listen" aria-label="Start or stop listening">${icon("mic")}<span></span><span></span></button><p id="heard" aria-live="polite">Say it, or type it</p><div id="reply" role="status"></div><ul class="said" aria-live="polite"></ul>
      <form class="add" data-form="command"><input type="text" name="text" placeholder="Type it here" aria-label="Type a command" maxlength="300" autocomplete="off"><button class="btn main">Do it</button></form>
      <div class="filters">${EXAMPLES.map(x => `<button class="chip" data-do="example" data-id="${esc(x)}">${esc(x)}</button>`).join("")}</div><button class="icon close" data-do="talk-close" aria-label="Close">${icon("x")}</button>`;
    d.showModal();
  }
  if (listenNow) listen();
}
export function closeTalk() { stop(); if (talk().open) talk().close(); }
function state(on) { listening = on; document.body.classList.toggle("listening", on); }
/* Stops at once and drops whatever was half said. */
export function stop() { const s = now; now = null; clearInterval(s?.timer); if (rec) { const r = rec; rec = null; r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch { /* already stopped */ } } state(false); }
const heard = t => { const el = $("#heard"); if (el) el.textContent = t; };
export function reply(text, canUndo) { const el = $("#reply"); if (el) el.innerHTML = `<p>${esc(text)}</p>${canUndo ? `<button class="link" data-do="undo">Undo</button>` : ""}`; }

const PROBLEM = { "not-allowed": "The microphone is blocked. Allow it for this page, or type instead.", "service-not-allowed": "Speech isn't allowed in this browser. Type instead, or open the app in Chrome or Safari.", "audio-capture": "No microphone found. Type instead.", network: "Speech isn't available in this window. Type instead, or open the app in Chrome or Safari.", "no-speech": "I didn't hear anything. Press the microphone and try again.", "language-not-supported": "This browser doesn't know Indian English. Type instead." };
/* Recognisers sometimes show a whole sentence, then hand over only its last words as the final text. Then the longer one is kept. */
const plain = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function whole(half, fin) { const h = half.split(/\s+/).filter(Boolean), f = fin.split(/\s+/).filter(Boolean); if (!f.length) return half; const cut = h.length - f.length; return cut > 0 && f.every((w, i) => plain(w) === plain(h[cut + i])) ? half : fin; }
const QUIET = 20000, android = /Android/.test(navigator.userAgent);
/* Keeps listening while you talk. Each finished sentence is acted on straight away, so you can carry on with the next one.
   It ends when you press the button, say "that's all", or stay quiet for 20 seconds. */
async function hear(s) {
  if (!SR) return s.fail("This browser can't listen. Type instead, or open the app in Chrome or Safari.");
  window.speechSynthesis?.cancel(); stop(); now = Object.assign(s, { count: 0, last: Date.now(), half: "", quick: 0 });
  /* Use the computer's own speech recognition when the browser has it, so nothing is sent out. */
  try { s.local = !!SR.available && await SR.available({ langs: ["en-IN"], processLocally: true }) === "available"; } catch { /* older browser */ }
  if (now !== s) return; if (!begin(s)) return;
  state(true); s.started(); s.timer = setInterval(() => { if (!s.speaking && Date.now() - s.last > QUIET) finish(s); }, 1000);
}
function begin(s) {
  const r = rec = new SR(), at = Date.now(); let used = 0; r.lang = "en-IN"; r.interimResults = true; r.continuous = !android; r.maxAlternatives = 1; if (s.local) r.processLocally = true;
  r.onresult = e => {
    s.last = Date.now(); let half = "", shown = s.half;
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
  if (x.answer && wants() && "speechSynthesis" in window) { s.speaking = true; s.show("Answering. I'll listen again in a moment."); const r = rec; rec = null; if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch { /* already stopped */ } } const go = () => { if (!s.speaking) return; s.speaking = false; s.last = Date.now(); if (now === s) { s.show(""); begin(s); } }; speak(x.answer, false, go); setTimeout(go, 4000 + x.answer.length * 90); }
}
/* Lets the last sentence finish before stopping. */
function finish(s) { if (now !== s || s.ending) return; s.ending = true; clearInterval(s.timer); state(false); if (!rec) return over(s); const r = rec; try { r.stop(); } catch { /* already stopped */ } setTimeout(() => { if (now === s) over(s); }, 2500); }
function over(s) { if (now !== s) return; const t = s.half; s.half = ""; if (t) act(s, t); if (now !== s) return; stop(); s.ended(s.count); }

const HINT = "Listening. Say one thing, then the next.";
export async function listen() {
  if (listening && now) return finish(now); reply("");
  await hear({ day: "", started: () => heard(HINT), show: t => heard(t || HINT), fail: m => { heard(m); $("#talk input")?.focus(); }, ended: n => { heard(n ? "Done. Press the microphone to say more." : "I didn't hear anything. Press the microphone and try again."); const t = A.saidLine?.(); if (n && t) speak(t); } });
}
/* The microphone in the morning question: everything you say goes on today. */
export async function dictate(day, note) {
  if (listening && now) return finish(now);
  await hear({ day, started: () => note.textContent = HINT, show: t => note.textContent = t || HINT, ended: n => note.textContent = n ? "Press the microphone to say more." : "I didn't hear anything. Press it and try again.", fail: m => { note.textContent = m; $("#dialog textarea")?.focus(); } });
}
export function speak(text, always, after = () => {}) {
  if (!(always || wants()) || !text || !("speechSynthesis" in window)) return after();
  const u = new SpeechSynthesisUtterance(text.replace(/₹\s?([\d,.]+)/g, "$1 rupees").replace(/ kg\b/g, " kilos").replace(/\bmin\b/g, "minutes")); u.lang = "en-IN"; u.onend = u.onerror = after;
  const v = speechSynthesis.getVoices().find(v => v.lang.replace("_", "-") === "en-IN" && v.localService); if (v) u.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
