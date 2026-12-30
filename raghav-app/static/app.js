/* Starts the app and connects every button, form and spoken command to the data. */
import { LONG, dayRecord, ymd, ym, pad, dayOf, addDays, mins, esc, safeUrl, nice, clock, uid, fill, dayPlan, daysTo, matchEnd, parseTask, parseSpend, parseWorkout, splitTasks, splitSpoken, tidySpeech, spendCsv, icsFile, nextWall, toneOf, palette, dimming, rupees, kindOf, habitDone, habitDue, learn, WEEK, tripPhase, watchIn } from "./lib.js";
import { A, $, $$, api, save, flush, sync, change, undo, toast, dlg, open, ask, icon, ext, myFace, upload, download, photo, bin, emptyBin } from "./ui.js";
import { VIEWS, NAV } from "./views.js";
import { PEEK } from "./peek.js";
import { LOOKS, lookOf } from "./looks.js";
import { FORMS, askNotify } from "./forms.js";
import { understand } from "./command.js";
import { WALLPAPERS } from "./wallpapers.js";
import { setup, talk, openTalk, closeTalk, listen, stopListening, speakIcon, dictate, reply, stop, speak } from "./voice.js";
import { leadMatch, findMatch } from "./cricket.js";
import { board, WIDGETS } from "./today.js";
import { shownMatch } from "./score.js";
import { slide, fit, unroll } from "./board.js";
import { LEAGUES } from "./kit.js";
import { hunt, another, retryPics } from "./bucket.js";
import { paperOf } from "./habits.js";
import { animate } from "./figure.js";
import { SESSIONS, planDay } from "./plan.js";
import { PLAYER, startSession, startMove, stopAsk } from "./player.js";
import { detail, chosen } from "./fitness.js";
import { BAND, bandSetup, importFiles, freshBand } from "./band.js";
import { startMusic, stopMusic } from "./music.js";
import { ATTEND, ATTENDFORMS, receive, place } from "./attend.js";
import { attendOn } from "./register.js";

const S = () => A.S, today = () => ymd(new Date()), root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
const find = (list, id) => A.S[list].find(x => x.id === id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("raghav-" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("raghav-" + k, JSON.stringify(v)); } catch { /* private window */ } } };

/* ---------- moving between sections ---------- */
const ORDER = [...NAV.filter(Boolean).map(n => n[0]), "me"], TITLES = Object.fromEntries([...NAV.filter(Boolean), ["me", "Me"]]);
function drawNav() {
  $("#nav").innerHTML = NAV.map(n => n ? `<button data-tab="${n[0]}">${icon(n[0])}<span class="label">${n[1]}</span></button>` : `<hr>`).join("");
  $("#speak").innerHTML = `${icon("mic")}<span class="label">Speak</span><kbd class="label">V</kbd>`; $("#menu").innerHTML = icon("menu"); $("#mic").innerHTML = icon("mic");
}
let lensAt = null;
function moveLens(jump) {
  const lens = $("#lens"), to = $(`#nav [data-tab="${A.tab}"]`); $$("#nav [data-tab], #me").forEach(b => b.dataset.tab === A.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  if (!to) { lens.style.opacity = 0; lensAt = null; return; }
  const y = to.offsetTop, h = to.offsetHeight, from = lensAt; lensAt = y; lens.style.cssText = `opacity:1;height:${h}px;transform:translateY(${y}px)`;
  if (from === null || from === y || jump || calm.matches) return;
  const stretch = 1 + Math.min(.5, Math.abs(y - from) / 500); /* the glass drop stretches as it travels, then settles */
  lens.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${from + (y - from) * .55}px) scale(.96, ${stretch})`, offset: .35 }, { transform: `translateY(${y + (y - from) * .035}px) scale(1.02, .97)`, offset: .72 }, { transform: `translateY(${y}px)` }], { duration: 460, easing: "cubic-bezier(.3, .7, .3, 1)" });
}
A.go = (tab, item = "", back) => {
  const was = A.tab, same = was === tab && A.item === item; if (!VIEWS[tab]) tab = "today";
  A.tab = tab; A.item = item; A.filter.q = ""; A.more = 40; A.arrange = false; A.moneyDay = ""; if (!back && !same) history.pushState(null, "", "#" + tab + (item ? "/" + item : ""));
  A.render(); moveLens(); mood();
  /* With a mouse the menu stays where it is until you move off it; only the dimming lifts, so you can see the page change. Touch and keys close it. */
  if (sideOpen()) { if (over) $("#scrim").classList.remove("on"); else { setTimeout(() => menu(false), calm.matches ? 0 : 380); $("#view").focus({ preventScroll: true }); } }
  if (same) return; scrollTo(0, 0);
  const dir = was === tab ? 1 : Math.sign(ORDER.indexOf(tab) - ORDER.indexOf(was)) || 1;
  if (!calm.matches) [...$("#view").children].slice(0, 6).forEach((el, i) => el.animate([{ opacity: 0, transform: `translateY(${dir * 26}px)` }, { opacity: 1, transform: "none" }], { duration: 420, delay: i * 28, easing: "cubic-bezier(.2, .8, .2, 1)", fill: "backwards" }));
  if (tab === "cricket") { document.body.classList.add("lights"); clearTimeout(lamps); lamps = setTimeout(() => document.body.classList.remove("lights"), 1600); item ? loadMatch() : (loadLive(), loadTable()); } else if (tab === "today") { loadLive(); loadMatch(); }
};
let lamps; /* the floodlights flicker on once, when you walk in */
/* Travel and Money are daylight, Cricket is a sunny outfield, and everything else is smoked glass. Travel has soft music. */
const TONES = { travel: "#eef3f8", money: "#eef3f8", cricket: "#e3f3df" };
/* The colour you picked in the design bar. "Match the wallpaper" leaves every hue to the photo. */
function look() {
  const k = lookOf(), l = LOOKS[k], s = root.style; document.body.dataset.look = k;
  for (const [v, x] of [["--th", l.h], ["--tc", l.c], ["--ta", l.a], ["--tac", l.ac], ["--tb", l.b]]) x === undefined ? s.removeProperty(v) : s.setProperty(v, x);
}
function mood() {
  look(); const tone = TONES[A.tab] || (LOOKS[lookOf()].light ? "#f6f3ee" : ""); document.body.classList.toggle("light", !!tone); document.body.dataset.tone = TONES[A.tab] ? A.tab : tone ? "day" : "dark"; $("meta[name=theme-color]").content = tone || "#1b1917"; document.title = A.tab === "today" ? A.S.name : `${TITLES[A.tab]}, ${A.S.name}`;
  if (A.tab === "travel" && A.S.settings.music && navigator.userActivation?.hasBeenActive && !document.hidden) startMusic(); else stopMusic(); soften();
}
const route = () => { const [t, i = ""] = decodeURIComponent(location.hash.slice(1)).split("/"); return [VIEWS[t] ? t : "today", i]; };
addEventListener("popstate", () => { $$("dialog[open]").forEach(d => d.close()); A.go(...route(), true); });
/* The sidebar stays out of the way until you ask for it. */
const sideOpen = () => $("#side").classList.contains("open");
function menu(on, back) {
  const side = $("#side"); clearTimeout(leaving); leaving = 0; if (!on) peek(""); if (on === sideOpen()) return; over = !!(on && mouse && mouse.x < side.offsetWidth + 26 && performance.now() - mouse.t < 900); side.classList.toggle("open", on); side.inert = !on; $("#scrim").classList.toggle("on", on); $("#menu").setAttribute("aria-expanded", on); $("#menu").setAttribute("aria-label", on ? "Close the menu" : "Open the menu");
  if (on) { moveLens(true); ($("#side [aria-current]") || $("#side button")).focus({ preventScroll: true }); } else if (back) $("#menu").focus({ preventScroll: true });
}
/* Pointing at a section shows what is in it, beside the menu. The menu and the preview both go when the pointer leaves them. */
let over = false, leaving = 0, peekT = 0, mouse = null, showing = "";
function peek(tab, keep) {
  const box = $("#peek"), btn = tab && $(`#side [data-tab="${tab}"]`); clearTimeout(peekT); peekT = 0;
  if (!btn || !PEEK[tab] || innerWidth < 640) { showing = ""; box.classList.remove("open"); box.inert = true; return; }
  if (!keep || showing !== tab) box.scrollTop = 0; const fresh = showing !== tab; showing = tab; box.innerHTML = PEEK[tab](new Date()); box.setAttribute("aria-label", `Preview of ${btn.textContent.trim()}`);
  const side = $("#side").getBoundingClientRect(), r = btn.getBoundingClientRect(), h = box.offsetHeight; box.style.left = side.right + 10 + "px"; box.style.top = Math.round(Math.max(14, Math.min(r.top - 12, innerHeight - h - 14))) + "px"; box.style.setProperty("--from", Math.round(r.top + r.height / 2 - box.offsetTop) + "px");
  if (fresh && box.classList.contains("open") && !calm.matches) box.firstElementChild?.animate([{ opacity: 0, transform: "translateX(-10px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, .8, .2, 1)" });
  box.classList.add("open"); box.inert = false;
}
A.peekAgain = () => { if (showing) peek(showing, true); };
addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return; const was = mouse; mouse = { x: e.clientX, y: e.clientY, t: performance.now() }; if (!sideOpen()) return;
  const side = $("#side").getBoundingClientRect(), p = $("#peek").getBoundingClientRect(), inPeek = showing && e.clientX <= p.right + 8 && e.clientY >= p.top - 8 && e.clientY <= p.bottom + 8, inSide = e.clientX <= side.right + 12;
  if (inSide || inPeek) { over = true; clearTimeout(leaving); leaving = 0; } else if (over && !leaving) leaving = setTimeout(() => { over = false; if (!$("dialog[open]")) menu(false); }, 380);
  const tab = inSide && e.target.closest?.("#side [data-tab]")?.dataset.tab; if (!tab || tab === showing) { if (tab) clearTimeout(peekT); return; }
  /* heading sideways into the open preview: don't swap it for the rows you cross on the way */
  const aiming = showing && was && e.clientX - was.x > Math.abs(e.clientY - was.y); clearTimeout(peekT); peekT = setTimeout(() => { if (sideOpen()) peek(tab); }, aiming ? 320 : showing ? 70 : 160);
}, { passive: true });
document.addEventListener("focusin", e => { const b = e.target.closest?.("#side [data-tab]"); if (b && sideOpen() && b.matches(":focus-visible") && !over) peek(b.dataset.tab); });
/* On a touch screen: swipe in from the left edge for the menu, and sideways for months and photos. */
let from = null;
addEventListener("touchstart", e => { const t = e.touches[0]; from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, el: e.target } : null; }, { passive: true });
addEventListener("touchend", e => {
  if (!from) return; const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y, { x, el } = from; from = null; if (Math.abs(dx) < 60 || Math.abs(dy) > 45) return;
  if (sideOpen()) return dx < 0 ? menu(false) : 0; if ($("#light").open) return DO["light-go"](dx < 0 ? 1 : -1); if ($("dialog[open]")) return; if (x < 30 && dx > 0) return menu(true);
  if (A.tab === "calendar" && el.closest(".month")) DO.month(dx < 0 ? 1 : -1); else if (A.tab === "money" && el.closest(".purse, .kind-top") && (dx > 0 || A.moneyMonth)) DO["money-month"](dx < 0 ? 1 : -1);
}, { passive: true });

/* ---------- drawing ---------- */
/* Nothing redraws while you're pressing something, or the press would land on a button that no longer exists. */
let pressed = false, waiting = false;
addEventListener("pointerdown", () => { pressed = true; }, true);
for (const t of ["pointerup", "pointercancel", "blur"]) addEventListener(t, () => { pressed = false; if (waiting) setTimeout(() => { if (waiting && !pressed) A.render(); }); }, true);
A.render = quiet => {
  if (!A.S) return; if (pressed) { waiting = true; return; } waiting = false;
  const name = "on-" + A.tab + (A.item ? " one" : ""), html = VIEWS[A.tab](new Date()), same = A.drawn === name; if (quiet === true && same && html === A.html) return; /* new scores that change nothing on this page */
  /* Safari empties the page for a moment while it swaps the contents. Without its old height held, that moment sends you back to the top. */
  const at = scrollY; $("#view").style.minHeight = same ? $("#view").offsetHeight + "px" : ""; const kept = $$("#view .w-body, #view .receipts, #view .scroll").map(e => [e.scrollTop, e.scrollLeft]), open = $$("#view details").map(d => d.open), view = $("#view"), f = document.activeElement, inside = f && view.contains(f), which = f => `form[data-form="${f.dataset.form}"]` + ["cat", "id"].map(k => f.dataset[k] ? `[data-${k}="${CSS.escape(f.dataset[k])}"]` : `:not([data-${k}])`).join(""), typed = $$("form[data-form] input[type=text], form[data-form] select", view).map(e => [which(e.form), e.name, e.value]);
  const sel = !inside ? null : f.form?.dataset.form && f.name ? `${which(f.form)} [name="${f.name}"]` : f.dataset.in ? `[data-in="${f.dataset.in}"]` : f.dataset.set ? `[data-set="${f.dataset.set}"]` : f.dataset.do ? `[data-do="${f.dataset.do}"]${["id", "k", "i", "day", "date", "month"].filter(k => f.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join("")}` : null, caret = inside && f.type !== "checkbox" && f.selectionStart;
  view.className = name; view.innerHTML = A.html = html;
  if (same) $$("#view details").forEach((d, i) => { d.open = !!open[i]; }); if (same) $$("#view .w-body, #view .receipts, #view .scroll").forEach((e, i) => { if (kept[i]) [e.scrollTop, e.scrollLeft] = kept[i]; }); A.drawn = name; fit();
  for (const [form, name, v] of typed) { const e = v && $(`${form} [name="${name}"]`, view); if (e) e.value = v; }
  if (sel) { const n = $(sel, view); if (n) { n.focus({ preventScroll: true }); if (typeof caret === "number") try { n.setSelectionRange(caret, caret); } catch { /* not a text box */ } } }
  if (same) { view.getBoundingClientRect(); view.style.minHeight = ""; if (scrollY !== at) scrollTo({ top: at, behavior: "instant" }); }
  $("#me").innerHTML = `<img src="${myFace()}" alt=""><span class="label">${esc(A.S.name)}</span>`; $("#me").setAttribute("aria-label", `Me, ${A.S.name}`); A.peekAgain(); animate(view); hunt(); const wk = $(".fit-week"); if (wk && wk.scrollWidth > wk.clientWidth) { const d = $(`[data-id="${A.fitDay || today()}"]`, wk)?.parentElement; if (d) wk.scrollLeft = d.offsetLeft - wk.offsetLeft - (wk.clientWidth - d.offsetWidth) / 2; }
};

/* ---------- things that can happen to the data ---------- */
const flip = (list, k) => list.includes(k) ? list.filter(x => x !== k) : [...list, k];
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
function tick(kind, id, { day } = {}) {
  const k = day || today();
  if (kind === "task") { const t = find("tasks", id); if ((t.repeat || []).length) t.log = flip(t.log || [], k); else { t.done = !t.done; t.doneOn = t.done ? k : ""; } }
  if (kind === "habit") { const h = find("habits", id), on = (h.log || []).includes(k); h.log = flip(h.log || [], k); h.times = { ...(h.times || {}) }; if (!on && k === today()) h.times[k] = nowMin(); else delete h.times[k]; }
  if (kind === "course") { const c = find("courses", id); c.log = flip(c.log || [], k); }
  if (kind === "bucket") { const b = find("bucket", id); b.done = b.done ? "" : k; }
  if (kind === "workout") { const r = find("routines", id); A.S.workouts.push({ id: uid(), at: Date.now(), routine: id, name: r.name, date: k, mins: 0, km: 0, note: "", moves: r.moves.map(m => ({ name: m.name, sets: Array.from({ length: m.sets }, () => ({ reps: m.reps, kg: m.kg || 0 })) })) }); }
}
const addTask = p => A.S.tasks.push({ id: uid(), text: p.text.slice(0, 200), due: p.due || "", time: p.time || "", repeat: p.repeat || [], done: false, ...((p.repeat || []).length ? { log: [], since: today() } : {}) });
const APPLY = {
  task: addTask, spend: p => A.S.spend.push({ id: uid(), at: Date.now(), ...p }),
  owed: p => A.S.owed.push({ id: uid(), date: today(), ...p }), weight: p => { A.S.weights = A.S.weights.filter(w => w.date !== today()); A.S.weights.push({ id: uid(), at: Date.now(), date: today(), kg: p.kg }); },
  workout: p => A.S.workouts.push({ id: uid(), at: Date.now(), routine: "", note: "", moves: [], ...p }), routine: p => tick("workout", p.id, { day: p.date }), own: p => A.S.mine.push({ id: uid(), end: "", deadline: "", venue: "", note: "", url: "", ...p }),
  hack: ({ id, ...p }) => { const h = id && find("hacks", id); if (h) Object.assign(h, p); else A.S.hacks.push({ id: uid(), at: Date.now(), name: "", place: "", start: "", end: "", deadline: "", finals: "", result: "part", team: "", project: "", prize: "", note: "", link: "", ...p }); }, look: p => { A.S.settings.look = p.k; },
  body: ({ date, ...p }) => { const b = A.S.body[date] || {}; A.S.body[date] = { ...b, ...p, hand: [...new Set([...(b.hand || []), ...Object.keys(p)])] }; }, waist: p => { A.S.waists = A.S.waists.filter(w => w.date !== today()); A.S.waists.push({ id: uid(), at: Date.now(), date: today(), cm: p.cm }); },
  trip: p => A.S.trips.push({ id: uid(), note: "", photos: [], pack: [], plan: [], ...p }), bucket: p => A.S.bucket.push({ id: uid(), text: p.text.slice(0, 160), done: "" }), skip: p => p.ids.forEach(i => A.S.skips[p.day + i] = 1),
  attend: p => { attendOn(A.S, p); place(); },
  classes: p => A.S.classes.push(...p), tick: p => tick(p.kind, p.id), lesson: p => { const c = find("courses", p.id); c.at = (c.at || 0) + 1; c.log = [...new Set([...(c.log || []), today()])]; }, habit: p => A.S.habits.push({ id: uid(), log: [], times: {}, since: today(), ...p })
};
/* One sentence in, one thing done. Returns what to say back. */
function run(text, spoken) {
  const r = understand(text, A.S, A.feed, new Date());
  if (r.form) { closeTalk(); FORMS[r.form === "owed" ? "owe" : r.form](null, r.data); if (spoken) speak(r.say); return { say: r.say }; }
  if (r.act === "ask") { closeTalk(); FORMS.ask(); return { say: r.say }; }
  if (r.act === "go") { closeTalk(); if (r.cup) A.filter.cr = r.cup; A.go(r.data, r.item); if (r.cup) loadTable(); return { say: r.say }; }
  if (r.act === "session") { closeTalk(); A.go("fitness"); startSession(r.data.id || chosen(new Date())); return { say: r.say }; }
  if (r.act === "wall") { wall(true); return { say: r.say }; }
  if (r.act === "undo") return { say: undo() };
  if (!APPLY[r.act]) return { say: r.say, info: true };
  change(() => APPLY[r.act](r.data)); if (r.act === "look") mood(); return { say: r.say, undo: true };
}
/* Speaking: every sentence is done as soon as it's finished, and shown in a list you can take things off again. */
let said = [];
const known = () => Object.fromEntries(Object.entries(A.S).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Set(v.map(x => x?.id).filter(Boolean))]));
const fresh = was => Object.entries(A.S).flatMap(([k, v]) => Array.isArray(v) ? v.filter(x => x?.id && !was[k]?.has(x.id)).map(x => [k, x.id]) : []);
const takeBack = ids => change(() => { for (const [k, id] of ids) A.S[k] = A.S[k].filter(x => x.id !== id); });
const WHENWORD = "today|tonight|tomorrow|day after(?: tomorrow)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|morning|afternoon|evening|night|week|weekend|month|noon|\\d{1,2}(?::\\d\\d)?(?:\\s*(?:am|pm|o'?clock))?", TAIL = { test: t => new RegExp(`^(?:(?:and|on|at|by|for|in|from|the|this|next|coming|around|before|every|${WHENWORD})(?:\\s+|$))+$`, "i").test(t) && new RegExp(`\\b(?:${WHENWORD})\\b`, "i").test(t) };
const FILL = /^(?:um+|uh+|hm+|ok(?:ay)?|yes|yeah|no|so|and|the|a|right|hello|hi|please|thanks?(?: you)?)$/i, ENOUGH = /^(?:ok(?:ay)?,? )?(?:stop(?: it| listening)?|that'?s (?:all|it|everything)|that is (?:all|it)|i'?m done|i am done|done|nothing else|no more)(?: for (?:now|today))?$/i, OOPS = /^(?:no,? )?(?:undo|cancel|delete|remove|scratch)(?: (?:that|it|this|the last one|last one))?$/i;
function drawSaid() {
  const box = $("dialog[open] .said"); if (!box) return; box.innerHTML = said.slice(-8).map(x => `<li${x === said[said.length - 1] ? ' class="new"' : ""}>${icon(x.info ? "chat" : "check")}<span>${esc(x.say)}</span>${x.ids?.length || x.undo && x === said[said.length - 1] ? `<button type="button" class="link" data-do="said-off" data-id="${x.n}">Remove</button>` : x.form ? `<button type="button" class="link" data-do="said-form" data-id="${x.n}">Fill it in</button>` : ""}</li>`).join("");
  if (said.length) { const b = $("dialog.ask[open] .foot [data-do=close]"); if (b) b.textContent = "That's all"; }
}
function hearOne(l, day) {
  const was = known(); let r;
  if (day) { change(() => dayLine(l, day)); const ids = fresh(was), t = A.S.tasks.find(t => t.id === ids[0]?.[1]); r = { say: t ? `${t.text}${t.due && t.due !== day ? `, ${nice(t.due)}` : ""}${t.time ? `, ${clock(t.time)}` : ""}` : understand(l, A.S, A.feed, new Date()).say || l, undo: true, ids }; }
  else if (understand(l, A.S, A.feed, new Date()).form) { const f = understand(l, A.S, A.feed, new Date()); r = { say: f.say, form: f, info: true }; }
  else { r = run(l); r.ids = r.undo ? fresh(was) : []; if (r.undo && !r.info && r.ids[0]?.[0] === "tasks" && A.S.tasks.find(t => t.id === r.ids[0][1])?.time) askNotify(); }
  return { ...r, say: r.say.replace(/^Task added: /, ""), src: l, at: Date.now(), n: uid() };
}
function heardIt(text, day) {
  const t = tidySpeech(text); if (!t || FILL.test(t)) return; if (ENOUGH.test(t)) return "stop";
  const prev = said[said.length - 1];
  if (OOPS.test(t)) { if (prev?.ids?.length) { takeBack(prev.ids); said.pop(); } else if (prev?.undo) { undo(); said.pop(); } drawSaid(); return; }
  /* "Class test" and then, after a breath, "tomorrow at ten": the day belongs to what came before. */
  if ((prev?.form || TAIL.test(t) && prev?.ids?.length) && (TAIL.test(t) || /^(?:for |it was |about )?\d+(?:\.\d+)? ?(?:min(?:ute)?s?|hours?|km)$/i.test(t)) && Date.now() - prev.at < 12000) { if (prev.ids?.length) takeBack(prev.ids); said.pop(); said.push(hearOne(`${prev.src} ${t}`, day)); drawSaid(); return; }
  if (TAIL.test(t)) { said.push({ say: `Say what "${t}" is for, all in one go.`, info: true, n: uid(), at: Date.now() }); return drawSaid(); }
  let answer = ""; for (const l of (!APPLY[understand(t, A.S, A.feed, new Date()).act] || /^(?:what|when|how|do i|who|where|show|open|go to)\b/i.test(t) ? [t] : splitSpoken(t))) { const x = hearOne(l, day); said.push(x); if (x.info && !x.form) answer = x.say; if (!talk().open && !day) return { answer }; }
  drawSaid(); return { answer };
}
A.saidLine = () => { const n = said.filter(x => !x.info).length; return n ? `${n} ${n === 1 ? "thing" : "things"} added.` : ""; };
/* The morning question: every line becomes a task for today unless it says otherwise. */
A.addDay = (text, key) => {
  const lines = splitTasks(text);
  change(() => lines.forEach(l => dayLine(l, key)));
  return lines.length;
};
function dayLine(l, key) { const r = understand(l, A.S, A.feed, new Date()); if (APPLY[r.act] && !["task", "tick", "lesson", "routine"].includes(r.act)) APPLY[r.act](r.data); else if (r.act === "task") addTask({ ...r.data, due: r.data.due || ((r.data.repeat || []).length ? "" : key) }); else { const p = parseTask(l); addTask({ ...p, due: p.due || key }); } }
function drop(list, id, name) { if (dlg().open) dlg().close(); change(() => { A.S[list] = A.S[list].filter(x => x.id !== id); }); toast(`${name || "Deleted"}.`, true); }
const removePhotos = names => Promise.all(names.filter(photo).map(n => api("/api/photos/" + n, { method: "DELETE" }).catch(() => {})));
const icsAt = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 9), +(s.slice(14, 16) || 0));

const DO = {
  /* Today's widgets */
  arrange() { if (!A.arrange) A.S.widgets = board(A.S); A.arrange = !A.arrange; A.render(); if (A.arrange) scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); },
  "w-move"(k, el) { const l = [...A.S.widgets], i = l.findIndex(w => w.k === k), j = i + +el.dataset.i; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; slide(() => { A.S.widgets = l; save(); }); },
  "w-size"(k) { const w = A.S.widgets.find(w => w.k === k), z = WIDGETS[k].sizes; slide(() => { w.z = z[(z.indexOf(w.z) + 1) % z.length]; save(); }); },
  "w-more": unroll, "w-hide": k => slide(() => { A.S.widgets = A.S.widgets.filter(w => w.k !== k); save(); }), "w-show": k => slide(() => { A.S.widgets.push({ k, z: WIDGETS[k].first }); save(); }), "w-reset": () => slide(() => { A.S.widgets = []; A.S.widgets = board(A.S); save(); }),
  /* fitness */
  ...PLAYER, ...BAND, ...ATTEND, "fit-tab": k => { A.go("fitness", k); }, "fit-start": id => startSession(id), "move-now": id => { dlg().close(); startMove(id); }, "moves-f": k => { A.filter.moves = k; A.render(); }, "fit-level": n => { A.S.plan.level = +n; save(); },
  "fit-day"(k, el) { if (k > today()) { const p = planDay(A.S, dayOf(k)); return toast(`${LONG[dayOf(k).getDay()]}: ${p.name}. ${p.why}.`); } A.fitDay = k; A.render(); if (!el.closest(".daily")) $("#view .daily")?.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); },
  "fit-step": n => { const d = ymd(addDays(dayOf(A.fitDay || today()), +n)); if (d <= today()) { A.fitDay = d; A.render(); } }, "fit-more": () => { A.fitMore = (A.fitMore || 14) + 30; A.render(); },
  "fit-quick"(name, el) { change(() => APPLY.workout({ name, mins: +el.dataset.k, km: 0, date: today(), plan: el.dataset.plan || "" })); toast(`${name}, ${el.dataset.k} min, on today's record.`, true); }, "workout-new": (name, el) => FORMS.workout(null, { name, plan: el.dataset.plan }), "workout-on": k => FORMS.workout(null, { date: k }),
  "fit-csv"() { const q = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, keys = [...new Set([...A.S.workouts, ...A.S.weights, ...A.S.waists].map(x => x.date).concat(Object.keys(A.S.body)))].sort(), l = keys.map(k => { const r = dayRecord(A.S, k); return [k, r.workouts.map(w => [w.name, detail(w)].filter(Boolean).join(": ")).join("; "), r.mins || "", r.steps || "", r.sleep ? (r.sleep.asleep / 60).toFixed(1) : "", r.rhr || "", r.kg || "", r.cm || ""].map(q).join(","); }); download("\ufeff" + ["Date,What I did,Minutes,Steps,Hours asleep,Resting heart rate,Weight (kg),Waist (cm)", ...l].join("\r\n") + "\r\n", `fitness-${today()}.csv`, "text/csv"); toast("Spreadsheet downloaded."); },
  "hack-go": () => A.go("hackathons"), "hack-view": k => A.go("hackathons", k),
  "hack-set": (id, el) => { const h = find("hacks", id), k = el.dataset.k, r = el.getBoundingClientRect(); change(() => { h.result = k; }); if (k === "won") party(r.left + r.width / 2, r.top); if (k !== "part") FORMS.hack(id); else toast("Saved on your record.", true); },
  "hack-join"(id) { const on = A.S.hacks.find(h => h.from === id), x = A.feed.hackathons.find(x => x.id === id); if (on) return A.go("hackathons", "record"); if (!x) return; change(() => APPLY.hack({ name: x.title, start: (x.start || "").slice(0, 10), end: (x.end || "").slice(0, 10), deadline: x.deadline || "", place: x.online ? "Online" : x.place || "", link: x.url || "", result: "going", from: id })); toast("On your record. The dates are on Today and in Calendar.", true); },
  close: () => { asked(); dlg().close(); }, menu: () => menu(!sideOpen(), true), mic: () => { said = []; openTalk(); }, undo: () => { const m = undo(); if (talk().open) reply(m); toast(m); },
  talk: () => { menu(false); said = []; openTalk(); }, listen: () => listen(), "listen-stop": stopListening, "talk-speak": () => { A.S.settings.speak = !A.S.settings.speak; if (!A.S.settings.speak) window.speechSynthesis?.cancel(); save(true); speakIcon(); }, example: t => { stop(); const r = run(t); if (talk().open) reply(r.say, r.undo); }, "talk-close": closeTalk, dictate: () => { if (!said.length || !$(".said li", dlg())) said = []; dictate(today(), $("#dictate-note")); }, "said-form": n => { const f = said.find(x => x.n === n)?.form; if (f) { closeTalk(); FORMS[f.form === "owed" ? "owe" : f.form](null, f.data); } }, "said-off": n => { const x = said.find(x => x.n === n); if (!x) return; if (x.ids?.length) takeBack(x.ids); else undo(); said = said.filter(y => y !== x); drawSaid(); },
  month(n) { const d = new Date(), [y, m] = A.month || [d.getFullYear(), d.getMonth()], x = new Date(y, m + +n, 1); A.month = n === "0" ? null : [x.getFullYear(), x.getMonth()]; A.render(); },
  "money-month"(n) { const x = dayOf((A.moneyMonth || ym(new Date())) + "-01"), y = ym(new Date(x.getFullYear(), x.getMonth() + +n, 1)); A.moneyMonth = y >= ym(new Date()) ? null : y; A.more = 40; A.render(); },
  "habit-month"(n) { const x = dayOf((A.habitMonth || ym(new Date())) + "-01"), y = ym(new Date(x.getFullYear(), x.getMonth() + +n, 1)); A.habitMonth = y >= ym(new Date()) ? null : y; A.habitPick = ""; A.render(); },
  more: () => { A.more += 40; A.render(); }, "done-list": () => { A.showDone = !A.showDone; A.render(); },
  skip: id => { if (dlg().open) dlg().close(); change(() => { A.S.skips[today() + id] = 1; }); toast("Class removed from today only.", true); },
  tick(id, el) { if (el.dataset.kind === "workout" && !el.checked) { const w = A.S.workouts.find(w => w.routine === id && w.date === today()); A.render(); if (w) FORMS.workout(w.id); return; } change(() => tick(el.dataset.kind, id)); },
  "habit-tick"(id, el) {
    if (el.dataset.auto) return toast("This one punches itself from what you log."); const day = el.dataset.day || today(), h = find("habits", id), on = !(h.log || []).includes(day), r = el.getBoundingClientRect(), stub = el.classList.contains("tkt");
    if (on) { (A.punched ||= {})[id + day] = Date.now(); chad(stub ? r.left + 26 : r.left + r.width / 2, r.top + r.height / 2, paperOf(h)); } change(() => tick("habit", id, { day: el.dataset.day })); },
  "habit-open": id => { A.go("habits", id); }, "habit-back": () => A.go("habits"), "habit-day": d => { A.habitPick = A.habitPick === d ? "" : d; A.render(); }, "habit-to": m => { A.habitMonth = m >= ym(new Date()) ? null : m; A.render(); },
  "habit-idea": (n, el) => change(() => APPLY.habit({ name: n, days: [...WEEK], time: "", link: el.dataset.link || "" })),
  "learn-no": id => change(() => { A.S.dismissed[id] = 1; }),
  "learn-act"(id) {
    const x = learn(A.S, new Date()).find(x => x.id === id); if (!x) return; if (x.act.go) return FORMS[x.act.go]();
    change(() => { A.S.dismissed[id] = 1; if (x.act.habit) APPLY.habit(x.act.habit); if (x.act.off) { const h = find("habits", x.act.off.id); h.days = h.days.filter(d => d !== x.act.off.day); } if (x.act.time) find("habits", x.act.time.id).time = x.act.time.t; }); toast(x.act.habit ? `${x.act.habit.name} is now a habit.` : "Done.", true); if (x.act.time) askNotify();
  },
  idea: t => change(() => APPLY.bucket({ text: t })), lesson: id => change(() => APPLY.lesson({ id })),
  sport: k => { A.S.settings.sports = flip(A.S.settings.sports, k); save(); }, india: () => { A.S.settings.indiaOnly = !A.S.settings.indiaOnly; save(); },
  hf: k => { A.filter.hack = k; A.render(); }, lf: k => { A.filter.log = k; A.more = 40; A.render(); }, cr: k => { A.filter.cr = k; A.more = 40; A.render(); loadTable(); }, team: n => { A.S.settings.teams = flip(A.S.settings.teams, n); save(); toast(A.S.settings.teams.includes(n) ? `${n} matches now show on Today and in Calendar.` : `No longer following ${n}.`); }, "match-tab": k => { A.matchTab = k; A.render(); }, "av-tab": k => { A.avatarTab = k; A.render(); },
  star(id) { if (A.S.saved[id]) delete A.S.saved[id]; else { const x = A.feed.hackathons.find(x => x.id === id); if (!x) return; A.S.saved[id] = x; toast("Added to your dates."); } save(); },
  hide: id => { change(() => { A.S.hidden[id] = 1; delete A.S.saved[id]; }); toast("Hidden.", true); }, unhide: () => { A.S.hidden = {}; save(); toast("Hidden listings are back."); },
  match: id => { A.matchError = ""; if (A.tab === "cricket" && A.item === id) loadMatch(); else A.go("cricket", id); }, "cricket-back": () => A.go("cricket"),
  /* Mac app only: the match plays beside its own scorecard. The app looks for it in the site's list by its teams and which match of the series it is. */
  watch: id => { const m = findMatch(id), w = m && watchIn(m); if (!w?.key) return; if (A.tab !== "cricket" || A.item !== id) A.go("cricket", id); window.phone.send("watch", { app: w.key, match: { event: m.event, title: m.title, state: m.state, detail: m.detail || "", series: m.series || "", women: !!(m.women || m.cup === "wpl"), teams: (m.teams || []).map(t => ({ name: t.name, abbr: t.abbr || "" })) } }); },
  "watch-site": id => window.phone.send("watch", { app: id }), "score-pick": id => { A.pick = id; A.render(); loadMatch(); },
  async refresh(_, el) { el.disabled = true; el.textContent = "Refreshing"; toast("Checking for new listings. This takes up to a minute."); try { const r = await api("/api/refresh", { method: "POST" }); await loadFeed(); toast(r.ran ? "Listings are up to date." : "A refresh is already running."); } catch { toast("Couldn't refresh. Check your internet connection."); } A.render(); },
  ics(id) {
    const m = A.feed.matches.find(x => x.id === id), x = m || find("mine", id); if (!x) return; const s = icsAt(x.start), len = !m ? 2 : /Test/.test(m.detail) ? 8 : /ODI/.test(m.detail) ? 8 : m.sport === "football" ? 2 : 4;
    download(icsFile([{ id: x.id, title: x.title, start: s, end: new Date(+s + len * 36e5), place: x.venue, url: x.url }], A.S.settings.remind), "date.ics", "text/calendar"); toast("Open the downloaded file to add it to Calendar.");
  },
  "ics-week"() { const n = new Date(); download(icsFile(A.S.classes.map(c => { const d = addDays(n, (c.day - n.getDay() + 7) % 7), at = t => new Date(d.getFullYear(), d.getMonth(), d.getDate(), +t.slice(0, 2), +t.slice(3)); return { id: c.id, title: c.name, start: at(c.start), end: at(c.end), place: c.room, url: c.link, weekly: true }; }), A.S.settings.remind), "timetable.ics", "text/calendar"); toast("Open the downloaded file to add your timetable to Calendar."); },
  csv: () => { download("\ufeff" + spendCsv(A.S), `spending-${today()}.csv`, "text/csv"); toast("Spreadsheet downloaded."); },
  kind: k => A.go("money", k), "kind-back": () => A.go("money"), "money-day": d => { A.moneyDay = A.moneyDay === d ? "" : d; A.more = 40; A.render(); },
  settle: id => { change(() => { find("owed", id).settled = today(); }); toast("Settled.", true); },
  del: (id, el) => drop(el.dataset.list, id), "del-class": id => drop("classes", id, "Class deleted"), "del-course": id => drop("courses", id, "Course deleted"), "del-own": id => drop("mine", id, "Date deleted"), "del-hack": id => drop("hacks", id, "Hackathon deleted"), "del-task": id => drop("tasks", id, "Task deleted"), "del-habit": id => { if (A.tab === "habits" && A.item === id) A.go("habits"); drop("habits", id, "Habit deleted"); }, "del-bucket": id => { bin(find("bucket", id)?.pic?.f); drop("bucket", id, "Item deleted"); }, "del-workout": id => drop("workouts", id, "Workout deleted"), "del-routine": id => drop("routines", id, "Routine deleted"), "del-saving": id => drop("savings", id, "Goal deleted"), "del-owed": id => drop("owed", id, "Entry deleted"),
  "del-spend"(id) { if (dlg().open) dlg().close(); change(() => { A.S.spend = A.S.spend.filter(x => x.id !== id); }); toast("Entry deleted.", true); },
  async "del-trip"(id) { const t = find("trips", id), n = (t.photos || []).length; if (n && !await ask(`Delete ${t.place} and its ${n} ${n === 1 ? "photo" : "photos"}?`, "Delete trip", "This can't be undone. Your original photos stay where they were.")) return; if (!n) { A.go("travel"); return drop("trips", id, "Trip deleted"); } dlg().close(); A.S.trips = A.S.trips.filter(x => x.id !== id); if (A.S.settings.photo && t.photos.some(p => "p:" + p.f === A.S.settings.photo)) { A.S.settings.wall = "mix"; A.S.settings.photo = ""; } save(); A.go("travel"); await removePhotos(t.photos.map(p => p.f)); },
  /* bucket list */
  did(id, el) { const at = el.getBoundingClientRect(), on = !find("bucket", id).done; if (on) A.stamped[id] = Date.now(); change(() => tick("bucket", id)); if (on) { party(at.left + at.width / 2, at.top); toast("Off the bucket list. Well done.", true); } },
  "pic-next": id => another(id),
  /* travel */
  "trip-open": id => A.go("travel", id), "trip-back": () => A.go("travel"), "trip-past": () => FORMS.trip(null, { past: true }), trip: (id, el) => FORMS.trip(id, el.dataset.past ? { past: true } : {}),
  music: () => { A.S.settings.music = !A.S.settings.music; save(); mood(); }, fav: id => { const [t, f] = id.split("/"), p = find("trips", t).photos.find(p => p.f === f); p.fav = !p.fav; save(); if ($("#light").open) light(id); }, light: (id, el) => light(id, el.dataset.favs),
  pack: (id, el) => { const p = find("trips", id).pack[+el.dataset.i]; p.done = !p.done; save(); }, unpack: (id, el) => change(() => find("trips", id).pack.splice(+el.dataset.i, 1)), unplan: (id, el) => change(() => { const t = find("trips", id); t.plan = t.plan.filter(p => p.id !== el.dataset.i); }),
  "light-close": () => $("#light").close(), "light-go": n => { const i = (lit.list.findIndex(x => x === lit.id) + +n + lit.list.length) % lit.list.length; light(lit.list[i], lit.favs); },
  "light-wall": f => { A.S.settings.wall = "fixed"; A.S.settings.photo = "p:" + f; save(); wall(); toast("This is your wallpaper now."); },
  async "light-del"(id) { const [t, f] = id.split("/"); if (!await ask("Delete this photo from the app?", "Delete photo", "This can't be undone. Your original photo stays where it was.")) return; const x = find("trips", t); x.photos = x.photos.filter(p => p.f !== f); if (A.S.settings.photo === "p:" + f) { A.S.settings.wall = "mix"; A.S.settings.photo = ""; } save(); $("#light").close(); await removePhotos([f]); },
  async "del-pic"(id) { const [k, f] = id.split("/"); if (!await ask("Remove this photo from the app?", "Remove photo", "This can't be undone. Your original photo stays where it was.")) return; A.S.days[k].photos = A.S.days[k].photos.filter(x => x !== f); save(); FORMS.day(k); await removePhotos([f]); },
  /* me */
  look: k => { if (!LOOKS[k]) return; A.S.settings.look = k; save(); mood(); }, design: () => design(!A.designOpen),
  av: (v, el) => { A.S.avatar.mode = "drawn"; A.S.avatar.opt[el.dataset.k] = v; save(); }, "av-drawn": () => { A.S.avatar.mode = "drawn"; save(); }, wall: () => wall(true), pickwall: id => { A.S.settings.wall = "fixed"; A.S.settings.photo = id; save(); wall(); },
  async "del-wall"() { const f = A.S.settings.photo.slice(2); if (!A.S.walls.includes(f)) { A.S.settings.wall = "mix"; A.S.settings.photo = ""; save(); return wall(); } if (!await ask("Delete this wallpaper photo?", "Delete photo", "This can't be undone. Your original photo stays where it was.")) return; A.S.walls = A.S.walls.filter(x => x !== f); A.S.settings.wall = "mix"; A.S.settings.photo = ""; save(); wall(); await removePhotos([f]); },
  notify: async () => { await askNotify(); A.render(); }
};
for (const k of ["paste", "class", "course", "own", "hack", "body", "fit-goal", "move", "task", "habit", "ask", "wish", "routine", "weight", "goal", "spend", "budget", "saving", "save-add", "owe", "day"]) DO[k] ||= (id, el) => FORMS[k](id, el.dataset.type ? { type: el.dataset.type } : undefined);
DO.workout = (id, el) => { const { routine, date } = el.dataset, did = id && routine && A.S.workouts.find(w => w.routine === id && w.date === today()); return did ? FORMS.workout(did.id) : FORMS.workout(routine ? null : id, routine ? { routine } : date ? { date } : {}); };
/* Opens or closes the design bar where it stands, so it can slide. */
function design(on) {
  A.designOpen = on; const d = $(".design"), b = $(".fold", d || document); if (!d || !b) return; d.classList.toggle("shown", on); b.setAttribute("aria-expanded", on); b.innerHTML = icon(on ? "x" : "palette"); b.dataset.tip = on ? "Close" : "Colours, wallpaper and layout"; A.html = "";
}
/* The little disc of card that drops out when a day is punched. */
function chad(x, y, hue) {
  if (calm.matches) return; const c = document.createElement("i"); c.className = "chad"; c.style.cssText = `left:${x}px;top:${y}px;background:oklch(.84 .13 ${hue})`; document.body.append(c); const side = Math.random() < .5 ? -1 : 1;
  c.animate([{ transform: "translate(-50%, -50%) scale(1.15)" }, { transform: `translate(calc(-50% + ${side * 16}px), calc(-50% - 22px)) rotateX(150deg)`, offset: .28, easing: "cubic-bezier(.4, 0, .9, .6)" }, { transform: `translate(calc(-50% + ${side * 46}px), calc(-50% + 240px)) rotateX(760deg) rotateZ(${side * 200}deg)`, opacity: 0 }], { duration: 900 }).onfinish = () => c.remove();
}
/* A small burst of paper, for something crossed off the bucket list. */
function party(x, y) {
  if (calm.matches) return; const box = document.createElement("div"); box.className = "party"; document.body.append(box);
  for (let i = 0; i < 34; i++) { const p = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 190; p.style.cssText = `left:${x}px;top:${y}px;background:oklch(.78 .17 ${[80, 38, 145, 330, 200][i % 5]})`; box.append(p); p.animate([{ transform: "translate(-50%, -50%)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 90}px) rotate(${Math.random() * 500}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${Math.cos(a) * d * 1.15}px, ${Math.sin(a) * d + 190}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(.15, .7, .4, 1)", fill: "forwards" }); }
  setTimeout(() => box.remove(), 1900);
}

/* ---------- photos, large ---------- */
let lit = { id: "", list: [], favs: false };
function light(id, favs) {
  const [t, f] = id.split("/"), trip = find("trips", t), p = trip?.photos.find(p => p.f === f), d = $("#light"); if (!p || !photo(f)) return;
  lit = { id, favs, list: (favs ? A.S.trips.flatMap(t => (t.photos || []).filter(p => p.fav).map(p => t.id + "/" + p.f)) : trip.photos.map(p => t + "/" + p.f)) }; if (!lit.list.includes(id)) lit.list.push(id);
  d.innerHTML = `<figure><div class="print"><img src="${photo(f)}" alt="${esc(p.cap || trip.place)}"></div><figcaption><b>${esc(trip.place)}</b><input type="text" data-cap="${esc(id)}" value="${esc(p.cap)}" placeholder="Write a caption" aria-label="Caption" maxlength="140"></figcaption></figure>
    <div class="bar"><button class="round" data-do="light-go" data-id="-1" aria-label="Previous photo" ${lit.list.length < 2 ? "disabled" : ""}>${icon("left")}</button><button class="btn heart" data-do="fav" data-id="${esc(id)}" aria-pressed="${!!p.fav}">${icon("heart")}Favourite</button><button class="btn" data-do="light-wall" data-id="${f}">${icon("wall")}Use as wallpaper</button><button class="btn" data-do="light-del" data-id="${esc(id)}">${icon("trash")}Delete</button><button class="round" data-do="light-go" data-id="1" aria-label="Next photo" ${lit.list.length < 2 ? "disabled" : ""}>${icon("right")}</button></div><button class="round close" data-do="light-close" aria-label="Close">${icon("x")}</button>`;
  if (!d.open) d.showModal();
}

/* ---------- clicks, typing, files, keys ---------- */
$("#player").addEventListener("cancel", e => { e.preventDefault(); stopAsk(); });
document.addEventListener("click", e => {
  const t = e.target.closest("[data-tab]"); if (t) return A.go(t.dataset.tab);
  const el = e.target.closest("button[data-do], input[type=checkbox][data-do]"); if (el && !el.disabled) return DO[el.dataset.do]?.(el.dataset.id, el);
  if (e.target.tagName === "DIALOG") { if (e.target.id === "light") e.target.close(); if (e.target.id === "talk") closeTalk(); }
  if (sideOpen() && !e.target.closest("#side, #menu, #peek")) menu(false);
  if (A.designOpen && !e.target.closest(".design, dialog, #toast")) design(false);
});
document.addEventListener("input", e => { const d = e.target.dataset; if (d.in === "q") { A.filter.q = e.target.value; A.render(); } if (d.in === "hsort") { A.filter.hackSort = e.target.value; A.render(); } });
document.addEventListener("change", async e => {
  const el = e.target, d = el.dataset;
  if (d.cap) { const [t, f] = d.cap.split("/"); const p = find("trips", t)?.photos.find(p => p.f === f); if (p) { p.cap = el.value.trim(); save(); } }
  if (d.set === "session") { A.session = el.value === planDay(A.S, new Date()).id ? "" : el.value; return A.render(); }
  if (d.set) { const v = el.type === "checkbox" ? el.checked : el.value; if (d.set === "name") A.S.name = v.trim() || "Raghav"; else A.S.settings[d.set] = d.set === "remind" ? +v : v; save(); if (d.set === "pics" && v) retryPics(); if (d.set === "wall") { if (v === "fixed" && !A.S.settings.photo) { A.S.settings.photo = store.get("wall") || WALLPAPERS[0].id; save(); } if (v === "mine" && !mineWalls().length) toast("Add your own photos below, and one will show each time."); wall(); } }
  if (d.up && el.files.length) {
    const files = [...el.files]; el.value = "";
    if (d.up === "restore") return restore(files[0]);
    if (d.up === "trip") return addPhotos(d.id, files);
    if (d.up === "band") return importFiles(files);
    const names = await upload(files.slice(0, d.up === "avatar" ? 1 : 200), d.up === "avatar" ? 512 : 2400); if (!names.length) return;
    if (d.up === "avatar") { const old = A.S.avatar.photo; A.S.avatar.mode = "photo"; A.S.avatar.photo = names[0]; save(); if (old) removePhotos([old]); }
    else { A.S.walls.push(...names); A.S.settings.wall = "mine"; save(); wall(true); }
  }
});
async function addPhotos(id, files) { const names = await upload(files), t = find("trips", id); if (!t || !names.length) return; t.photos = [...(t.photos || []), ...names.map(f => ({ f, fav: false, cap: "" }))]; save(); }
addEventListener("dragover", e => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); $("[data-drop]")?.classList.add("over"); } });
addEventListener("dragleave", e => { if (!e.relatedTarget) $("[data-drop]")?.classList.remove("over"); });
addEventListener("drop", e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); const z = $("[data-drop]"); z?.classList.remove("over"); if (z) addPhotos(z.dataset.drop, [...e.dataTransfer.files]); else toast("Open a trip first, then drop the photos there."); });
async function restore(file) {
  if (!await ask("Replace everything in the app with this backup?", "Restore backup", "A copy of what you have now is kept in the app's data/backups folder first.")) return;
  try { await flush(); const r = await api("/api/restore", { method: "POST", body: file }); await load(); A.render(); wall(); toast(`Backup restored${r.photos ? ` with ${r.photos} ${r.photos === 1 ? "photo" : "photos"}` : ""}.`); } catch (err) { toast(err.message || "Couldn't restore that file."); }
}
document.addEventListener("submit", e => {
  const f = e.target, k = f.dataset.form; if (!k) return; e.preventDefault(); if (k === "band") return bandSetup(f); const box = f.elements.text, text = box.value.trim(); if (!text) return box.focus();
  const clear = () => { box.value = ""; };
  if (k === "command") { const inTalk = !!f.closest("#talk"); clear(); const r = run(text); if (inTalk && talk().open) reply(r.say, r.undo); else if (r.info) { openTalk(false); $("#heard").textContent = text; reply(r.say); } else if (!dlg().open) toast(r.say, r.undo); }
  if (k === "task") { const p = parseTask(text); clear(); change(() => addTask(p)); if (p.repeat.length) toast("Added as a repeating task.", true); else if (p.due > today()) toast(`Added for ${nice(p.due)}.`, true); if (p.time) askNotify(); }
  if (k === "bucket") { clear(); change(() => APPLY.bucket({ text })); }
  if (k === "spend") { const p = parseSpend(text), k = f.dataset.cat; if (p && k && p.dir === "out" && kindOf(p.cat) !== k) p.cat = { food: "Food", household: "Household", luxury: "Luxury" }[k] || "Other"; clear(); if (p) { change(() => APPLY.spend(p)); toast(`${rupees(p.amt)}, ${p.cat}.`, true); } else FORMS.spend(null, { note: text, ...(k && k !== "rest" ? { cat: k[0].toUpperCase() + k.slice(1) } : {}) }); }
  if (k === "workout") { const p = parseWorkout(text); clear(); if (p) { change(() => APPLY.workout({ ...p, date: today() })); toast(`${p.name} logged.`, true); } else FORMS.workout(null, { name: text }); }
  if (k === "habit") { const r = understand("add habit " + text.replace(/^add (?:a )?habit /i, ""), A.S, A.feed, new Date()); clear(); if (r.act === "habit") { change(() => APPLY.habit(r.data)); toast(r.say, true); if (r.data.time) askNotify(); } else FORMS.habit(null, { name: text.slice(0, 60) }); }
  if (k === "trip") { const r = understand("trip to " + text.replace(/^(?:a )?trip to /i, ""), A.S, A.feed, new Date()); clear(); if (r.act === "trip") { change(() => APPLY.trip(r.data)); toast(r.say, true); } else FORMS.trip(null, { place: text.slice(0, 60) }); }
  if (k === "pack") { clear(); change(() => { const t = find("trips", f.dataset.id); t.pack = [...(t.pack || []), ...text.split(/,|\n/).map(x => x.trim()).filter(Boolean).slice(0, 50).map(t => ({ t, done: false }))]; }); }
  if (k === "plan") { const p = parseTask(text), day = f.elements.day?.value || ""; clear(); change(() => { const t = find("trips", f.dataset.id); t.plan = [...(t.plan || []), { id: uid(), date: day, time: p.time, text: p.time ? p.text : text }]; }); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if (sideOpen()) menu(false, true); else if (A.designOpen && !$("dialog[open]")) { design(false); $(".design .fold")?.focus(); } else if (A.arrange && !$("dialog[open]")) DO.arrange(); } const d = $("#light"); if (d.open && e.target.tagName !== "INPUT" && ["ArrowLeft", "ArrowRight"].includes(e.key)) DO["light-go"](e.key === "ArrowLeft" ? -1 : 1);
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("dialog[open]")) return; if (e.key === "m" || e.key === "M") { e.preventDefault(); menu(!sideOpen(), true); } if (e.key === "v" || e.key === "V") { e.preventDefault(); DO.mic(); } if (e.key === "/") { e.preventDefault(); openTalk(false); $("#talk input").focus(); }
});
$("#dialog").addEventListener("cancel", () => asked());
$$("dialog").forEach(d => d.addEventListener("close", () => { for (const id of ["#toast", "#tip"]) { const t = $(id); if (d.contains(t)) document.body.append(t); } if ((d.id === "talk" || d.id === "dialog") && !d.open) stop(); if (A.late && !$("dialog[open]")) { A.late = false; A.render(); } }));

/* ---------- wallpaper: a new one each time you open the app ---------- */
const mineWalls = () => [...A.S.walls, ...A.S.trips.flatMap(t => (t.photos || []).filter(p => p.fav).map(p => p.f))].filter(photo).map(f => ({ id: "p:" + f, src: photo(f), title: "Your photo", at: "center" }));
let shown = "", hues = { ph: 80, pa: 80, p2: 40, warm: 80 };
/* Set on the wallpaper alone: set on the whole page, every scroll step would restyle everything on it. */
let softness = "", moved = 0;
function soften() { const y = (A.tab === "today" ? Math.min(1, scrollY / (innerHeight * .55)) : 1).toFixed(2); if (y !== softness) $("#wall").style.setProperty("--soft", softness = y); }
addEventListener("scroll", () => { moved = Date.now(); soften(); }, { passive: true });
/* The soft copy of a wallpaper is blurred once, while it's tiny, so scrolling never has to blur it again. */
function smear(c) {
  const layer = (w, h) => { const l = document.createElement("canvas"); l.width = w; l.height = h; return l; }, { width: w, height: h } = c; let from = c;
  for (const [x, y] of [[1, 0], [0, 1]]) { const to = layer(w, h), g = to.getContext("2d"); let sum = 0; for (let i = 0; i <= 12; i++) { const k = i % 2 ? (i + 1) / 2 : -i / 2, v = Math.exp(-k * k / 11); sum += v; g.globalAlpha = v / sum; g.drawImage(from, k * x, k * y); } from = to; }
  const big = layer(w * 4, h * 4), g = big.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, w * 4, h * 4); return big;
}
function tint(tone) { /* each hue turns the short way round the colour wheel */
  const p = palette(tone); for (const [k, v] of [["ph", p.base], ["pa", p.accent], ["p2", p.second], ["warm", p.warm]]) { hues[k] += ((v - hues[k]) % 360 + 540) % 360 - 180; root.style.setProperty("--" + k, hues[k]); } store.set("tone", tone);
}
function picture(w) { return new Promise((ok, no) => { const go = cors => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.decoding = "async"; i.alt = ""; i.onload = () => ok(i); i.onerror = () => cors ? go(false) : no(new Error("photo")); i.src = w.src; }; go(!w.src.startsWith("/")); }); }
async function wall(next) {
  const st = A.S.settings, own = mineWalls(), all = [...WALLPAPERS, ...own], kinds = { cricket: WALLPAPERS.filter(w => w.kind === "cricket"), travel: WALLPAPERS.filter(w => w.kind === "travel"), mine: own }, pool = kinds[st.wall]?.length ? kinds[st.wall] : [...WALLPAPERS, ...A.S.walls.filter(photo).map(f => own.find(o => o.id === "p:" + f))];
  let w = st.wall === "fixed" && !next ? all.find(x => x.id === st.photo) : null;
  if (!w) { const last = store.get("wall"); if (next || !last || !pool.some(x => x.id === last) || !shown) { const r = nextWall(pool.map(x => x.id), store.get("deck", []), last); store.set("deck", r.deck); w = pool.find(x => x.id === r.id); } else w = pool.find(x => x.id === last); }
  if (!w || w.id === shown) return; const mark = shown = w.id; store.set("wall", w.id);
  try {
    const img = await picture(w); if (shown !== mark) return; img.style.objectPosition = w.at || "center";
    const c = document.createElement("canvas"); c.width = 64; c.height = 40; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 40); img.style.filter = "brightness(.55)"; try { const px = g.getImageData(0, 0, 64, 40).data; tint(toneOf(px)); img.style.filter = `brightness(${dimming(px, 64, 40)})`; } catch { /* colours can't be read, so keep the last ones */ }
    for (const [box, el] of [[$("#wall .pics"), img], [$("#wall .soft"), smear(c)]]) { box.append(el); el.getBoundingClientRect(); el.classList.add("on"); setTimeout(() => { while (box.children.length > 1) box.firstChild.remove(); }, 1500); }
    $("#credit").innerHTML = w.page ? `${esc(w.title)}. Photo: <a href="${safeUrl(w.page)}" ${ext}>${esc(w.by)}, ${esc(w.licence)}</a>` : "";
    const up = store.get("deck", [])[0], n = all.find(x => x.id === up); if (n && st.wall !== "fixed") setTimeout(() => picture(n).catch(() => {}), 4000); /* so the next one is ready */
  } catch { shown = ""; }
}

/* ---------- live data and reminders ---------- */
async function loadFeed() { A.feed = await api("/api/feed"); }
/* New scores are drawn at once, or as soon as the page stops scrolling or the pop-up in front closes. */
let still = 0;
const showScores = () => { clearTimeout(still); if ($("dialog[open]")) A.late = true; else if (Date.now() - moved < 250) still = setTimeout(showScores, 300); else A.render(true); };
/* A match's own page is ahead of the list of matches, so the list takes its word for up to a minute and a half. */
function agree() { const d = A.match, l = d && Object.values(A.live).find(m => m.event === d.id); if (l && d.at * 1000 > (A.liveAt || 0) - 9e4) Object.assign(l, { state: d.state, pause: d.pause }, d.teams.some(t => t.score) && { teams: d.teams }, d.state === "post" && { summary: d.summary }); }
const BEFORE = 45e5; /* from 75 minutes before the start, so the toss and the playing 11s show as soon as they're known */
async function loadLive() {
  const now = Date.now(), on = A.feed.matches.some(m => m.sport === "cricket" && (m.india || m.top || m.cup) && +new Date(m.start) < now + BEFORE && matchEnd(m) >= ymd(addDays(new Date(), -1))); if (!on || document.hidden) return;
  try { const l = await api("/api/live"); A.live = Object.fromEntries(l.map(m => [m.id, m])); A.liveAt = Date.now(); agree(); if (A.tab === "today" && A.match?.id !== onShow()?.event) loadMatch(); if (["today", "cricket", "sports"].includes(A.tab) && !A.arrange) showScores(); } catch { /* keep the last score */ }
}
/* A league's points table, kept for ten minutes. */
const tableAt = {};
async function loadTable() {
  const k = A.tab === "cricket" && !A.item && LEAGUES[A.filter.cr] ? A.filter.cr : ""; if (!k || Date.now() - (tableAt[k] || 0) < 6e5) return; tableAt[k] = Date.now();
  try { A.tables[k] = await api("/api/table/" + k); if (A.tab === "cricket" && !$("dialog[open]")) A.render(); } catch { tableAt[k] = 0; }
}
/* The match being looked at: the open one in Cricket, the one on top there when its toss is near, or the one on Today's card. */
const tossTime = m => new Date(m.start) - Date.now() < BEFORE;
const onShow = () => { if (A.tab === "cricket") { if (A.item) return findMatch(A.item); const m = leadMatch(new Date()); return m?.event && m.state === "pre" && tossTime(m) ? m : null; } const w = A.tab === "today" && !A.arrange && board(A.S).find(w => w.k === "match"), m = w && w.z !== "s" ? shownMatch(new Date()) : null; return m?.event && (m.state !== "pre" || tossTime(m)) ? m : null; };
async function loadMatch() {
  const m = onShow(), id = m?.event; if (!m || document.hidden || (A.tab === "today" && m.state === "post" && A.match?.id === id)) return;
  try { const d = await api(`/api/match/${m.league}/${id}`); if (onShow()?.event === id) { A.match = d; A.matchError = ""; agree(); showScores(); } } catch { if (A.item === id && A.match?.id !== id) { A.matchError = id; A.render(); } }
}
const told = new Set();
function remind() {
  if (!("Notification" in window) || Notification.permission !== "granted") return; const now = new Date(), t = nowMin(), key = today();
  const tell = (id, title, body, link) => { if (told.has(key + id)) return; told.add(key + id); const n = new Notification(title, { body, tag: key + id }); n.onclick = () => { window.focus(); if (safeUrl(link)) window.open(link, "_blank", "noopener"); n.close(); }; };
  for (const x of dayPlan(A.S, A.feed, now, now)) { if (!x.t || x.done || x.kind === "deadline" || (x.m && x.m.start.slice(0, 10) !== key)) continue; const left = mins(x.t) - t; if (left >= 0 && left <= A.S.settings.remind) tell(x.kind + x.id + x.t, `${x.name} ${left ? `in ${left} min` : "now"}`, [x.meta, x.link && "Click to open"].filter(Boolean).join(". "), x.link); }
  /* a habit usually done by now, going by the times you've ticked it */
  for (const h of A.S.habits) { const ts = Object.values(h.times || {}).sort((a, b) => a - b); if (h.time || ts.length < 5 || !habitDue(h, key) || habitDone(A.S, h, key)) continue; const usual = ts[Math.floor(ts.length / 2)]; if (t >= usual + 30 && t < usual + 90) tell("late" + h.id, h.name, `You usually do this by ${clock(`${pad(Math.floor(usual / 60))}:${pad(usual % 60)}`)}.`); }
}

/* ---------- start ---------- */
async function load() {
  const r = await api("/api/state"); A.S = fill(r.state); A.rev = r.rev; A.edits++; const old = ymd(addDays(new Date(), -30)); for (const k in A.S.skips) if (k.slice(0, 10) < old) delete A.S.skips[k];
  if (r.state && !Array.isArray(r.state.walls)) { const used = new Set(Object.values(A.S.days).flatMap(d => d.photos || [])); A.S.walls = A.photos.filter(p => !used.has(p)); }
}
function daily() { if (!A.blocked && A.S.settings.ask && A.S.asked !== today() && !$("dialog[open]")) FORMS.ask(); }
const asked = () => { if (dlg().open && dlg().classList.contains("ask") && A.S.asked !== today()) { A.S.asked = today(); save(); } };
async function start() {
  drawNav(); const t = store.get("tone"); if (t && Number.isFinite(t.h) && Number.isFinite(t.h2)) tint(t);
  A.photos = await api("/api/photos").catch(() => []);
  try { await load(); } catch (e) { A.S = fill(); A.blocked = true; toast(e.message); }
  await loadFeed().catch(() => {}); setup(heardIt, () => A.S.settings.speak);
  [A.tab, A.item] = route(); history.replaceState(null, "", "#" + A.tab + (A.item ? "/" + A.item : "")); A.render(); moveLens(true); mood(); wall(); root.classList.add("ready"); loadLive(); loadMatch(); loadTable(); remind(); setTimeout(daily, 900); setTimeout(emptyBin, 3000); setTimeout(freshBand, 200); setInterval(freshBand, 6e5);
  const q = new URLSearchParams(location.search); if (q.has("ims")) { history.replaceState(null, "", location.pathname + location.hash); receive(ATTENDFORMS); } if (q.has("band")) { toast(q.get("band") === "ok" ? "Signed in. Bringing in your days." : (q.get("why") || "The band wasn't connected.").slice(0, 200)); history.replaceState(null, "", location.pathname + location.hash); if (q.get("band") === "ok") setTimeout(() => DO["band-sync"](), 600); }
  let day = today(), minute = nowMin(), left = 0;
  setInterval(() => { /* once a second: the clock, and anything that changes with the minute */
    const m = nowMin(); if (m === minute) return; minute = m; const c = $("#clock"); if (c) { c.textContent = `${Math.floor(m / 60) % 12 || 12}:${pad(m % 60)}`; c.nextElementSibling.textContent = m < 720 ? "am" : "pm"; }
    if (day !== today()) { day = today(); wall(true); daily(); A.render(); } remind(); if (A.tab === "today" && !A.arrange && !$("dialog[open]")) showScores(); hunt();
  }, 1000);
  if (!A.feed.updated) { const t = setInterval(async () => { await loadFeed().catch(() => {}); if (A.feed.updated) { clearInterval(t); showScores(); loadLive(); } }, 3000); } /* the very first start */
  setInterval(loadLive, 30000); setInterval(() => { if (A.tab === "today" || (A.item && (!A.match || A.match.state !== "post"))) loadMatch(); }, 20000);
  setInterval(async () => { if (!A.feed.updated || Date.now() - new Date(A.feed.updated) > 216e5) { await loadFeed().catch(() => {}); showScores(); } }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { left = Date.now(); stopMusic(); return; } sync(); loadLive(); loadMatch(); mood(); if (Date.now() - left > 18e5) wall(true); daily(); });
  addEventListener("resize", () => { moveLens(true); soften(); fit(); });
}
start();
