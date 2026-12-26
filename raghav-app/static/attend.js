/* Attendance on screen: the register on College, a widget on Today, marking a class, and bringing the numbers in from IMS. */
import { MONTHS, ymd, dayOf, esc, nice, clock, ago } from "./lib.js";
import { A, $, $$, icon, sub, link, count, open, dlg, field, foot, save, change, toast, ext, empty } from "./ui.js";
import { least, standing, overall, pc, advice, byRisk, tally, mustGo, history, disputes, toMark, markOf, markClass, markSubject, newSubject, marksIn, CODES, readIms, rowsFromText, takeIms, goneFrom } from "./register.js";

export const IMS = "https://www.imsnsit.org/imsnsit/student.htm";
const today = () => ymd(new Date()), find = id => A.S.subjects.find(x => x.id === id), short = d => `${dayOf(d).getDate()} ${MONTHS[dayOf(d).getMonth()]}`;

/* ---------- pieces ---------- */
/* How much you've attended, with a notch at the minimum. */
const gauge = r => `<div class="gauge" role="img" aria-label="${r.pct === null ? "No classes yet" : `${pc(r.pct)} attended. The minimum is ${r.m}%`}"><i style="width:${r.pct ?? 0}%"></i><b style="left:${r.m}%"></b></div>`;
const strip = (x, n) => { const h = history(x).slice(-n); return h.length ? `<span class="sheet-row" role="img" aria-label="Last ${count(h.length, "class", "classes")}: ${h.filter(y => y.v).length} attended">${h.map(y => `<i class="${y.v ? "on" : ""}${y.mine ? " mine" : ""}" data-tip="${nice(y.d)}: ${y.v ? "attended" : "missed"}${y.mine ? ", marked by you" : ""}"></i>`).join("")}</span>` : ""; };
/* Two buttons for one class. Pressing the one that's on takes the mark off. */
export const markPair = (c, day) => { const v = markOf(A.S, day, c.id); return `<span class="mark" role="group" aria-label="${esc(c.name)}, ${clock(c.start)}">${[[1, "Attended", "check"], [0, "Missed", "x"]].map(([n, t, i]) => `<button class="${n ? "yes" : "no"}" data-do="mark" data-id="${esc(c.id)}" data-day="${day}" data-k="${n}" aria-pressed="${v === n}" aria-label="${t}: ${esc(c.name)}" data-tip="${t}">${icon(i)}</button>`).join("")}</span>`; };
const fromIms = () => { const a = A.S.attend; return a.at ? `From IMS ${ago(a.at)}${a.to ? `, up to ${short(a.to)}` : ""}` : ""; };

/* ---------- College ---------- */
export function attendPanel(now) {
  const S = A.S, list = byRisk(S), all = overall(S), key = ymd(now), due = toMark(S, now, now), on = S.classes.filter(c => c.day === now.getDay() && markOf(S, key, c.id) !== undefined), wrong = disputes(S), low = list.filter(l => l.r.state === "low").length, stale = S.attend.at && (Date.now() - S.attend.at) / 864e5 > 7;
  if (!list.length && !S.classes.length) return `<section class="panel attendance">${sub("Attendance")}${empty(`Bring your attendance in from IMS and see how many classes you can still miss in each subject before you fall below ${least(S)}%.`, "Bring it in from IMS", "ims")}<p class="small dim">Not at NSUT, or IMS isn't up to date? ${link("Add a subject yourself", "subject")}</p></section>`;
  return `<section class="panel attendance k-class">${sub("Attendance", `${link("Add a subject", "subject")}${link(`Minimum ${least(S)}%`, "attend-min")}<button class="btn${S.attend.at && !stale ? "" : " main"}" data-do="ims">${icon("download")}${S.attend.at ? "Update from IMS" : "Bring it in from IMS"}</button>`)}
    ${list.length ? `<div class="stand"><p class="figure">${pc(all.pct)}<small>${all.t ? `${all.p} of ${count(all.t, "class", "classes")} in all` : "no classes counted yet"}</small></p><p class="${low ? "warn" : "dim"}">${!all.t ? "" : low ? `${count(low, "subject")} below ${least(S)}%` : `Every subject is at ${least(S)}% or above`}</p>${fromIms() ? `<p class="dim small">${fromIms()}</p>` : ""}</div>` : ""}
    ${due.length || on.length ? `<div class="to-mark"><h3>${due.length ? "Did you go today?" : "Marked today"}</h3><ul class="rows slim">${[...due, ...on].sort((a, b) => a.start.localeCompare(b.start)).map(c => `<li class="k-class"><div class="main"><span class="name">${esc(c.name)}</span> <span class="dim small">${clock(c.start)}</span></div><button class="link small" data-do="skip" data-id="${esc(c.id)}">No class</button>${markPair(c, key)}</li>`).join("")}</ul></div>` : ""}
    ${list.length ? `<ul class="register">${list.map(({ x, r }) => `<li class="subj ${r.state}"><button class="open" data-do="subject" data-id="${esc(x.id)}"><span class="name">${esc(x.name)}</span> <b class="pct">${pc(r.pct)}</b></button>${gauge(r)}<p class="say">${r.state === "low" || r.state === "edge" ? icon("bell") : ""}${advice(r)}</p><div class="tail">${strip(x, 12)}<span class="dim small">${r.t ? `${r.p} of ${r.t}` : ""}</span><span class="mark" role="group" aria-label="Mark a class of ${esc(x.name)} today"><button class="yes" data-do="mark-sub" data-id="${esc(x.id)}" data-k="1" aria-label="Attended ${esc(x.name)} today" data-tip="Attended one today">${icon("check")}</button><button class="no" data-do="mark-sub" data-id="${esc(x.id)}" data-k="0" aria-label="Missed ${esc(x.name)} today" data-tip="Missed one today">${icon("x")}</button></span></div></li>`).join("")}</ul>` : `<p class="dim">Mark today's classes above as they happen, or bring your numbers in from IMS.</p>`}
    ${wrong.length ? `<div class="to-mark"><h3>IMS says you missed these, but you marked them attended</h3><ul class="rows slim">${wrong.slice(0, 6).map(o => `<li><div class="main"><span class="name">${esc(o.x.name)}</span> <span class="dim small">${nice(o.d)}</span></div><button class="link small" data-do="agree" data-id="${esc(o.x.id)}" data-day="${o.d}">IMS is right</button></li>`).join("")}</ul><p class="dim small">Ask the teacher to correct it before the semester ends.</p></div>` : ""}</section>`;
}

/* ---------- Today ---------- */
export function attendWidget(now, z) {
  const S = A.S, list = byRisk(S).filter(l => l.r.t), due = toMark(S, now, now), key = ymd(now);
  if (!list.length && !due.length) return ["", `<div class="bare"><p>${z === "s" ? "How many classes can you miss?" : "See how many classes you can still miss in each subject."}</p><button class="btn small" data-do="ims">${z === "s" ? "Bring it in" : "Bring it in from IMS"}</button></div>`];
  if (z === "s") { const l = list[0]; return ["", due.length ? `<p class="small">${esc(due[0].name)}, ${clock(due[0].start)}</p><p class="dim small">Did you go?</p>${markPair(due[0], key)}` : `<button class="next-class" data-do="subject" data-id="${esc(l.x.id)}"><small>${esc(l.x.name)}</small><b>${pc(l.r.pct)}</b><small class="${l.r.state}">${advice(l.r)}</small></button>`]; }
  return [list.length ? `<span class="dim small">${pc(overall(S).pct)} in all</span>` : "", `<ul class="w-list">${due.map(c => `<li class="k-class"><div class="main"><span class="name">${esc(c.name)}</span><small>${clock(c.start)}. Did you go?</small></div>${markPair(c, key)}</li>`).join("")}${list.slice(0, z === "l" ? 12 : 6).map(({ x, r }) => `<li class="subj ${r.state}"><button class="main" data-do="subject" data-id="${esc(x.id)}"><span class="name">${esc(x.name)}</span><small class="say">${advice(r)}</small></button><b class="pct">${pc(r.pct)}</b></li>`).join("")}</ul>`];
}

/* ---------- dialogs ---------- */
/* How it's done on a computer. The iPhone app opens IMS inside itself, so prepare.py gives it its own steps. */
const how = () => { const mac = /Mac/.test(navigator.userAgent) ? "⌘" : "Ctrl+"; return `<ol class="steps"><li><a class="btn main" href="${IMS}" ${ext} data-ims-open>${icon("open")}Open IMS</a><span>Sign in, then open My Activities and your attendance. Pick the year and semester.</span></li>
      <li><span>Click once on the attendance table, press <kbd>${mac}A</kbd> then <kbd>${mac}C</kbd>, come back here and paste:</span><div class="drop-in" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Paste your attendance page here" data-hint="Click here and press ${mac}V" spellcheck="false"></div></li></ol>
      <details class="table one-click"${A.S.attend.at ? " open" : ""}><summary>Send it with one click instead</summary><p class="small">Drag this button up to your browser's bookmarks bar, once. After that, open your attendance on IMS and click the bookmark. The app opens with your numbers, ready to save.</p><a class="btn" href="${esc(bookmark(location.origin))}" data-bookmark>${icon("college")}Send my attendance</a><p class="small dim">No bookmarks bar? Press ${/Mac/.test(navigator.userAgent) ? "⌘⇧B" : "Ctrl+Shift+B"} to show it.</p></details>`; };
export const ATTENDFORMS = {
  subject(id) {
    const x = id && find(id), t = x ? tally(x) : { p: "", t: "" }, r = x && standing(A.S, x), ims = !!x?.ims, days = x ? Object.entries(x.days).filter(([, v]) => /[A-Z]/.test(v)).sort((a, b) => b[0].localeCompare(a[0])) : [], h = x ? history(x) : [], missed = h.filter(y => !y.v).reverse();
    open(`<h2>${x ? esc(x.name) : "Add a subject"}</h2>${r?.t ? `<div class="subj big ${r.state}"><p class="figure">${pc(r.pct)}<small>${r.p} of ${count(r.t, "class", "classes")}</small></p>${gauge(r)}<p class="say">${advice(r)}</p></div>
        <div class="what-if" data-p="${r.p}" data-t="${r.t}"><label for="skipn">If I miss the next</label><input type="range" id="skipn" min="0" max="${Math.max(6, Math.min(30, r.miss + 5))}" value="0"><output for="skipn">0 classes: ${pc(r.pct)}</output></div>` : ""}
      ${field("Subject", "name", "text", x?.name, 'required maxlength=80 placeholder="Signals and Systems"')}${field("Also called, if your timetable shortens it", "as", "text", (x?.as || []).join(", "), 'maxlength=120 placeholder="SS, Signals lab"')}
      ${ims ? `<p class="dim small">${esc(x.code)}. The numbers come from IMS${r.wait ? `, plus ${r.wait} you marked that IMS doesn't have yet` : ""}.</p>` : `<div class="pair">${field("Classes attended", "p", "number", t.p, "min=0 max=999 step=1")}${field("Classes held", "t", "number", t.t, "min=0 max=999 step=1")}</div>`}
      ${missed.length ? `<details class="table"><summary>${count(missed.length, "class", "classes")} missed</summary><ul class="rows slim">${missed.map(y => `<li><div class="main">${nice(y.d)}</div>${y.mine ? `<button type="button" class="link small" data-do="unmark" data-id="${esc(x.id)}" data-k="${esc(y.k)}">Take off</button>` : `<span class="dim small">From IMS</span>`}</li>`).join("")}</ul></details>` : ""}
      ${days.length ? `<details class="table"><summary>${count(days.length, "day")} that didn't count, or only partly</summary><ul class="rows slim">${days.map(([d, v]) => `<li><div class="main">${nice(d)}</div><span class="dim small">${esc([...new Set(v.split("+").filter(c => c !== "1" && c !== "0"))].map(c => CODES[c] || c).join(", "))}</span></li>`).join("")}</ul></details>` : ""}
      ${foot("Save subject", x && ["del-subject", id])}`, v => {
      const name = v.name.trim(), as = v.as.split(",").map(s => s.trim()).filter(Boolean).slice(0, 8), p = Math.round(+v.p) || 0, n = Math.round(+v.t) || 0; if (!ims && p > n) return "You can't have attended more classes than were held.";
      if (!x && A.S.subjects.some(y => y.name.toLowerCase() === name.toLowerCase())) return "That subject is already there."; const y = x || newSubject(name); y.name = name; y.as = as;
      if (!ims) { const m = tally({ marks: y.marks }); y.start = { p: p - m.p, t: n - m.t }; } /* so the totals come to what was typed, marks included */
      if (!x) A.S.subjects.push(y); place(); save();
    });
    const w = $(".what-if"); if (w) $("#skipn").oninput = e => { const k = +e.target.value, p = +w.dataset.p, n = +w.dataset.t + k, v = 100 * p / n; $("output", w).textContent = `${count(k, "class", "classes")}: ${pc(v)}`; w.classList.toggle("over", mustGo(p, n, least(A.S)) > 0); };
  },
  "attend-min"() {
    open(`<h2>Minimum attendance</h2><p class="dim">NSUT's B.Tech rule is 75% in each course. Change it if your department says something else.</p>${field("Minimum (%)", "min", "number", least(A.S), "required min=1 max=100 step=1")}${foot("Save")}`, v => { A.S.attend.min = Math.round(+v.min); save(); });
  },
  /* Step by step, because only you can sign in: IMS asks for your password and a security number each time. */
  ims(_, p = {}) {
    let got = p.got || null;
    open(`<h2>Attendance from IMS</h2><div class="ims-how"><p class="dim">IMS asks for your password and a security number each time, so you sign in there yourself. This app never sees either of them.</p>${how()}</div>
      <div class="ims-got" aria-live="polite"></div>${foot("Save attendance")}`, v => {
      if (!got) return "Paste your attendance page first."; let n = 0; change(() => { takeIms(A.S, got, !!v.gone); place(); n = got.subs.length; }); toast(`${count(n, "subject")} brought in from IMS.`, true); if (A.tab !== "college" && A.tab !== "today") A.go("college");
    }, "ims");
    const box = $(".drop-in"), main = $("#dialog .foot .main"), show = g => {
      got = g.error ? null : g; $("#dialog .err").textContent = g.error || ""; main.hidden = !got; if (!got) { $(".ims-got").innerHTML = ""; return; }
      const gone = goneFrom(A.S, g), rows = g.subs.map(x => ({ x, r: standing(A.S, { ims: x, marks: {}, days: {} }) }));
      $(".ims-how").hidden = true; $(".ims-got").innerHTML = `<p>${count(g.subs.length, "subject")}${g.sem ? `, semester ${esc(g.sem)}` : ""}${g.from ? `, ${short(g.from)} to ${short(g.to)}` : ""}. Check it matches IMS, then save.</p><ul class="rows slim">${rows.map(({ x, r }) => `<li class="subj ${r.state}"><div class="main"><span class="name">${esc(x.name)}</span><small class="say">${advice(r)}</small></div><span class="dim small">${r.t ? `${x.p} of ${x.t}` : ""}</span><b class="pct">${pc(r.pct)}</b></li>`).join("")}</ul>
        ${g.whole ? "" : `<p class="small warn">The "Overall" lines at the bottom weren't copied, so these are counted from the days that were. Copy the whole page to be sure.</p>`}${gone.length ? `<label class="check"><input type="checkbox" class="tick" name="gone" ${g.sem && A.S.attend.sem && g.sem !== A.S.attend.sem ? "checked" : ""}><span>Remove ${count(gone.length, "subject")} this page doesn't have: ${esc(gone.map(x => x.name).join(", "))}</span></label>` : ""}`;
      main.focus({ preventScroll: true });
    };
    main.hidden = true; const take = (html, text) => { const a = html ? readIms(rowsFromHtml(html)) : { error: "" }; show(a.error !== undefined && text ? (b => b.error && a.error ? a : b)(readIms(rowsFromText(text))) : a); };
    box?.addEventListener("paste", e => { e.preventDefault(); take(e.clipboardData.getData("text/html"), e.clipboardData.getData("text/plain")); });
    box?.addEventListener("beforeinput", e => e.preventDefault()); /* only pasting makes sense here */
    box?.addEventListener("drop", e => { e.preventDefault(); e.stopPropagation(); take(e.dataTransfer.getData("text/html"), e.dataTransfer.getData("text/plain")); });
    $("[data-bookmark]")?.addEventListener("click", e => { e.preventDefault(); toast("Drag it to your bookmarks bar. Clicking it here does nothing."); });
    if (p.got) show(p.got);
  }
};
export function rowsFromHtml(html) {
  const d = new DOMParser().parseFromString(html, "text/html"); d.querySelectorAll("br").forEach(b => b.replaceWith("\n"));
  return [...d.querySelectorAll("tr")].filter(r => !r.querySelector("table")).map(r => [...r.cells].map(c => c.textContent));
}
/* The first time there is attendance, its widget joins an arrangement you've already made. */
export function place() { const w = A.S.widgets; if (w.length && !A.S.attend.placed && !w.some(x => x.k === "attend")) { const i = w.findIndex(x => x.k === "plan"); w.splice(i + 1, 0, { k: "attend", z: "m" }); } A.S.attend.placed = true; }

/* ---------- the bookmark ---------- */
/* Reads the rows of the attendance table out of IMS's frames, leaving out your name and roll number. Gives null if it isn't on screen. */
export function reader(top) {
  const rows = [], walk = w => {
    try { for (const r of w.document.querySelectorAll("tr")) if (!r.querySelector("table")) { const c = [...r.cells].map(c => { const x = c.cloneNode(true); x.querySelectorAll("br").forEach(b => b.replaceWith("\n")); return x.textContent.trim(); }); rows.push(c.length > 1 || /--->/.test(c[0]) ? c : [(/semester\s*:\s*\d{1,2}(?!\d)/i.exec(c[0]) || [""])[0]]); } } catch { /* another site's frame */ }
    for (let i = 0; i < w.frames.length; i++) walk(w.frames[i]);
  };
  walk(top); return rows.some(r => /^\s*days?\s*$/i.test(r[0] || "") && r.length > 1) ? rows : null;
}
/* Runs on the IMS page when the bookmark is clicked. It opens this app and hands over those rows. */
function sender(app, read) {
  const rows = read(window.top); if (!rows) return alert("Open your attendance on IMS first, then click this again.");
  const win = window.open(app + "/?ims=1#college", "_blank"); if (!win) return alert("Your browser blocked the app from opening. Allow pop-ups for IMS and click this again.");
  const on = e => { if (e.source === win && e.origin === app && e.data === "ims-ready") { win.postMessage({ ims: rows }, app); removeEventListener("message", on); } }; addEventListener("message", on);
}
export const bookmark = app => `javascript:${encodeURIComponent(`(${sender})(${JSON.stringify(app)},${reader})`)}`;
const FROM = ["https://www.imsnsit.org", "https://imsnsit.org"];
/* The other end: this window was opened by the bookmark. Nothing is saved until you press Save. */
export function receive(forms) {
  const w = window.opener, lost = () => { $$("dialog[open]").forEach(d => d.close()); forms.ims(); $("#dialog .err").textContent = "Nothing arrived from IMS. Click the bookmark again, or copy and paste it below."; }; if (!w) return lost();
  const t = setTimeout(() => { removeEventListener("message", on); lost(); }, 6000), on = e => { if (e.source !== w || !FROM.includes(e.origin) || !Array.isArray(e.data?.ims)) return; clearTimeout(t); removeEventListener("message", on); window.opener = null; arrived(forms, e.data.ims); };
  addEventListener("message", on); for (const o of FROM) try { w.postMessage("ims-ready", o); } catch { /* not that address */ }
}
export function arrived(forms, rows) { const g = readIms(rows.slice(0, 5000).filter(Array.isArray)); $$("dialog[open]").forEach(d => d.close()); if (g.error) { forms.ims(); $("#dialog .err").textContent = g.error; } else forms.ims(null, { got: g }); }

/* ---------- what the buttons do ---------- */
const told = (x, v) => { const r = standing(A.S, x); toast(v === undefined ? `${x.name}: mark taken off.` : `${v ? "Attended" : "Missed"} ${x.name}. ${r.t ? `${advice(r)}.` : ""}`, true); };
export const ATTEND = {
  mark(id, el) { const c = A.S.classes.find(c => c.id === id), day = el.dataset.day, v = +el.dataset.k; if (!c) return; let x; change(() => { x = markClass(A.S, c, day, v); place(); }); told(x, markOf(A.S, day, id)); },
  "mark-sub"(id, el) { const x = find(id), v = +el.dataset.k; if (x.ims && marksIn(x.days[today()]).length) return toast("IMS already has today's class for this subject."); change(() => markSubject(A.S, x, today(), v)); told(x, v); },
  unmark(id, el) { const x = find(id); change(() => { delete x.marks[el.dataset.k]; }); ATTENDFORMS.subject(id); },
  agree(id, el) { const x = find(id); change(() => { for (const k in x.marks) if (k.startsWith(el.dataset.day)) delete x.marks[k]; }); toast("Your mark is taken off.", true); },
  "del-subject"(id) { dlg().close(); change(() => { A.S.subjects = A.S.subjects.filter(x => x.id !== id); }); toast("Subject deleted.", true); }
};
for (const k of ["ims", "subject", "attend-min"]) ATTEND[k] = id => ATTENDFORMS[k](id);
