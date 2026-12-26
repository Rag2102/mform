/* Every dialog you type into. Each one checks what was typed, changes the data and saves. */
import { DAYS, LONG, MONTHS_LONG, WEEK, CATS, ymd, ym, dayOf, esc, clock, nice, fixUrl, safeUrl, uid, parseTask, parseTimetable, toPaise, dayPlan, lastSets, LINKS, RESULTS } from "./lib.js";
import { PAPERS, paperOf } from "./habits.js";
import { MOVES } from "./moves.js";
import { fig, animate } from "./figure.js";
import { watch } from "./player.js";
import { A, $, $$, api, open, dlg, field, pick, foot, icon, ext, photo, bin, go, link, save, toast, upload, BADLINK } from "./ui.js";

const find = (list, id) => A.S[list].find(x => x.id === id);
const put = (list, n) => { const i = A.S[list].findIndex(x => x.id === n.id); if (i < 0) A.S[list].push(n); else A.S[list][i] = n; save(); };
const dayPick = (on, legend) => `<fieldset class="field"><legend>${legend}</legend><div class="days">${WEEK.map(d => `<label class="chip"><input type="checkbox" name="d${d}" ${(on || []).includes(d) ? "checked" : ""}><span>${DAYS[d]}</span></label>`).join("")}</div></fieldset>`;
const daysOf = v => WEEK.filter(d => v["d" + d]);
const rs = p => p ? String(p / 100) : "";
const money = (label, name, v, more = "") => field(label + " (₹)", name, "text", v, `inputmode="decimal" autocomplete="off" ${more}`);
const BADAMT = "Type the amount as a number, like 250.";
export const askNotify = async () => { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission().catch(() => {}); };

/* A list of exercises that can grow and shrink while the dialog is open. */
function moveEditor(moves, sets) {
  const box = $("#moves");
  const read = () => {
    moves.splice(0, moves.length, ...$$(".move", box).map(m => {
      const name = $("[data-n]", m).value.trim();
      return sets ? { name, sets: $$(".set", m).map(s => ({ reps: Math.max(0, Math.round(+$("[data-r]", s).value) || 0), kg: Math.max(0, +$("[data-k]", s).value || 0) })) }
        : { name, sets: Math.max(1, Math.min(20, +$("[data-s]", m).value || 3)), reps: Math.max(1, +$("[data-r]", m).value || 10), kg: Math.max(0, +$("[data-k]", m).value || 0) };
    }));
  };
  const num = (d, v, label, more = "") => `<label><input type="number" data-${d} value="${v || ""}" min="0" max="2000" ${more} aria-label="${label}"><small>${label}</small></label>`;
  const draw = focus => {
    box.innerHTML = moves.map((m, i) => `<div class="move"><div class="row"><input type="text" data-n value="${esc(m.name)}" placeholder="Bench press" aria-label="Exercise ${i + 1}" maxlength="60" list="known"><button type="button" class="icon" data-x="${i}" aria-label="Remove exercise ${i + 1}">${icon("x")}</button></div>
      ${sets ? `<div class="sets">${m.sets.map((s, j) => `<div class="set"><span>${j + 1}</span>${num("r", s.reps, "reps")}${num("k", s.kg, "kg", 'step="0.5"')}</div>`).join("")}</div><button type="button" class="link" data-set-add="${i}">Add a set</button>${m.sets.length > 1 ? `<button type="button" class="link" data-set-del="${i}">Remove last set</button>` : ""}` : `<div class="row nums">${num("s", m.sets, "sets")}${num("r", m.reps, "reps")}${num("k", m.kg, "kg", 'step="0.5"')}</div>`}</div>`).join("") + `<button type="button" class="btn small" data-move-add>${icon("plus")}Add an exercise</button>`;
    if (focus !== undefined) $$("[data-n]", box)[focus]?.focus();
  };
  box.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; read(); const d = b.dataset;
    if (d.x) moves.splice(+d.x, 1);
    else if (d.setAdd) { const s = moves[+d.setAdd].sets; s.push({ ...(s[s.length - 1] || { reps: 10, kg: 0 }) }); }
    else if (d.setDel) moves[+d.setDel].sets.pop();
    else { moves.push(sets ? { name: "", sets: [{ reps: 10, kg: 0 }] } : { name: "", sets: 3, reps: 10, kg: 0 }); return draw(moves.length - 1); }
    draw();
  };
  if (sets) box.onchange = e => { /* a known exercise fills in what you did last time */
    if (!e.target.matches("[data-n]")) return; const i = $$("[data-n]", box).indexOf(e.target), old = lastSets(A.S, e.target.value.trim()); if (!old.length) return;
    read(); moves[i].sets = structuredClone(old); draw(); toast("Filled in from last time.");
  };
  draw(); return read;
}
const known = () => `<datalist id="known">${[...new Set([...A.S.routines.flatMap(r => r.moves), ...A.S.workouts.flatMap(w => w.moves || [])].map(m => m.name))].map(n => `<option value="${esc(n)}">`).join("")}</datalist>`;

export const FORMS = {
  paste() {
    open(`<h2>Paste your timetable</h2><p class="dim">One class per line: day, time, subject, room, link. The room and link are optional.</p>
      <label class="field"><span class="sr">Timetable</span><textarea name="t" rows="7" placeholder="Mon 9:00-10:00 DBMS, Room 204, https://meet.google.com/abc&#10;Mon Wed 11-12 Operating Systems, Lab 3&#10;Fri 2-4 pm Maths"></textarea></label>
      ${A.S.classes.length ? `<label class="check"><input type="checkbox" class="tick" name="replace">Replace my current timetable</label>` : ""}${foot("Add classes")}`, v => {
      const { out, bad } = parseTimetable(v.t);
      if (bad.length) return `Couldn't read "${bad[0]}". Write it like: Mon 9:00-10:00 DBMS`;
      if (!out.length) return "Write one class per line, like: Mon 9:00-10:00 DBMS";
      A.S.classes = v.replace ? out : [...A.S.classes, ...out]; save(); toast(`${out.length} ${out.length === 1 ? "class" : "classes"} added.`); askNotify();
    });
  },
  class(id) {
    const c = find("classes", id) || { day: new Date().getDay() || 1, start: "09:00", end: "10:00" };
    open(`<h2>${id ? "Edit class" : "Add a class"}</h2>${field("Subject", "name", "text", c.name, "required maxlength=80")}${pick("Day", "day", WEEK.map(d => [d, LONG[d]]), c.day)}
      <div class="pair">${field("Starts", "start", "time", c.start, "required")}${field("Ends", "end", "time", c.end, "required")}</div>${field("Room", "room", "text", c.room, "maxlength=80")}${field("Class link", "link", "text", c.link, 'placeholder="meet.google.com/..."')}${id && c.day === new Date().getDay() && !A.S.skips[ymd(new Date()) + id] ? `<button type="button" class="btn small" data-do="skip" data-id="${esc(id)}">No class today</button>` : ""}${foot("Save class", id && ["del-class", id])}`, v => {
      const l = fixUrl(v.link); if (l === null) return BADLINK; if (v.end <= v.start) return "The class ends before it starts. Check the times.";
      put("classes", { ...c, id: id || uid(), name: v.name.trim(), day: +v.day, start: v.start, end: v.end, room: v.room.trim(), link: l }); askNotify();
    });
  },
  course(id) {
    const c = find("courses", id) || { days: [], log: [] };
    open(`<h2>${id ? "Edit course" : "Add a course"}</h2>${field("Course", "name", "text", c.name, "required maxlength=100")}${field("Link that opens it", "link", "text", c.link, 'required placeholder="Paste the course page link"')}
      <div class="pair">${field("Platform", "platform", "text", c.platform, 'placeholder="NPTEL, Coursera, YouTube" maxlength=40')}${field("Next lesson", "next", "text", c.next, "maxlength=80")}${field("Lessons in total", "total", "number", c.total || "", "min=0 max=2000")}${field("Lessons finished", "at", "number", c.at || "", "min=0 max=2000")}</div>
      ${dayPick(c.days, "Days you study it")}${field("Time", "time", "time", c.time)}${foot("Save course", id && ["del-course", id])}`, v => {
      const l = fixUrl(v.link); if (!l) return BADLINK;
      put("courses", { ...c, id: id || uid(), name: v.name.trim(), link: l, platform: v.platform.trim(), next: v.next.trim(), total: +v.total || 0, at: +v.at || 0, time: v.time, days: daysOf(v) });
    });
  },
  own(id, p = {}) {
    const x = find("mine", id) || { type: "event", ...p }, s = x.start || "", types = [["test", "Test or exam"], ["match", "Match"], ["event", "Event"]];
    open(`<h2>${id ? "Edit date" : "Add a date"}</h2>${field("Name", "title", "text", x.title, "required maxlength=120")}${pick("Type", "type", types, x.type)}
      <div class="pair">${field("Date", "date", "date", s.slice(0, 10))}${field("Time", "time", "time", s.slice(11, 16))}${field("Last day, if longer", "last", "date", x.end || "")}${field("Register by", "deadline", "date", (x.deadline || "").slice(0, 10))}</div>${field("Place", "venue", "text", x.venue, "maxlength=100")}${field("Syllabus or note", "note", "text", x.note, "maxlength=300")}${field("Link", "url", "text", x.url)}${foot("Save date", id && ["del-own", id])}`, v => {
      const l = fixUrl(v.url); if (l === null) return BADLINK; if (!v.date && !v.deadline) return "Add the date, or the last day to register.";
      if (v.last && v.last < v.date) return "The last day is before the first day.";
      put("mine", { ...x, id: id || uid(), type: v.type, title: v.title.trim(), start: v.date && v.date + (v.time ? "T" + v.time : ""), end: v.date && v.last, deadline: v.deadline && v.deadline + "T23:59", venue: v.venue.trim(), note: v.note.trim(), url: l });
      toast(`${v.title.trim()} saved${v.date ? " for " + nice(v.date) : ""}.`); askNotify();
    });
  },
  hack(id, p = {}) {
    const x = find("hacks", id) || { result: "part", ...p };
    open(`<h2>${id ? "Edit hackathon" : "Add a hackathon"}</h2>${field("Hackathon", "name", "text", x.name, 'required maxlength=120 placeholder="Smart India Hackathon"')}${pick("How it went", "result", RESULTS, x.result)}
      <div class="pair">${field("First day", "start", "date", (x.start || "").slice(0, 10))}${field("Last day, if longer", "end", "date", x.end)}</div><div class="pair">${field("Place", "place", "text", x.place, 'maxlength=100 placeholder="Online, or the venue"')}${field("Team", "team", "text", x.team, "maxlength=100")}</div>${field("What you built", "project", "text", x.project, "maxlength=200")}
      <h3>The final</h3><div class="pair">${field("Date", "finals", "date", (x.finals || "").slice(0, 10))}${field("Time", "ftime", "time", (x.finals || "").slice(11, 16))}${field("Where", "finalsAt", "text", x.finalsAt, "maxlength=100")}</div>${field("Prize or position", "prize", "text", x.prize, 'maxlength=100 placeholder="2nd place, best design"')}
      <div class="pair">${field("Link to the project or certificate", "link", "text", x.link)}${field("Register by", "deadline", "date", (x.deadline || "").slice(0, 10))}</div>${field("Note", "note", "text", x.note, 'maxlength=300')}${foot("Save hackathon", id && ["del-hack", id])}`, v => {
      const l = fixUrl(v.link); if (l === null) return BADLINK; if (v.end && v.end < v.start) return "The last day is before the first day."; if (v.finals && v.start && v.finals < v.start) return "The final is before the first day.";
      put("hacks", { ...x, id: id || uid(), at: x.at || Date.now(), name: v.name.trim(), result: v.result, start: v.start, end: v.start && v.end, place: v.place.trim(), team: v.team.trim(), project: v.project.trim(), finals: v.finals && v.finals + (v.ftime ? "T" + v.ftime : ""), finalsAt: v.finalsAt.trim(), prize: v.prize.trim(), link: l, deadline: v.deadline && v.deadline + "T23:59", note: v.note.trim() });
      toast(`${v.name.trim()} is on your record.`); if (A.tab === "hackathons" && A.item !== "record") A.go("hackathons", "record"); if (v.finals) askNotify();
    });
  },
  task(id) {
    const t = find("tasks", id) || { repeat: id ? [] : [...WEEK] };
    open(`<h2>${id ? "Edit task" : "Add a repeating task"}</h2>${field("Task", "text", "text", t.text, "required maxlength=200")}<div class="pair">${field("Date", "due", "date", t.due)}${field("Time", "time", "time", t.time)}</div>${dayPick(t.repeat, "Repeat on these days (leave empty for once)")}${foot("Save task", id && ["del-task", id])}`, v => {
      const repeat = daysOf(v), n = { ...t, id: id || uid(), text: v.text.trim(), time: v.time, repeat, due: repeat.length ? "" : v.due };
      if (v.time && !repeat.length && !v.due) n.due = ymd(new Date());
      if (repeat.length) { n.log = t.log || []; n.since = t.since || ymd(new Date()); n.done = false; n.doneOn = ""; }
      put("tasks", n);
    });
  },
  habit(id, p = {}) {
    const h = find("habits", id) || { days: [...WEEK], log: [], times: {}, link: "", ...p };
    open(`<h2>${id ? "Edit habit" : "Add a habit"}</h2>${field("Habit", "name", "text", h.name, 'required maxlength=60 placeholder="Read 20 pages"')}${dayPick(h.days, "Days")}${field("Remind me at", "time", "time", h.time)}${pick("Punches itself when I", "link", [["", "Punch it myself"], ...Object.entries(LINKS).map(([k, l]) => [k, l[0]])], h.link)}
      <fieldset class="field"><legend>Card colour</legend><div class="papers">${PAPERS.map(([p, n]) => `<label data-tip="${n}" style="--pc:${p}"><input type="radio" name="hue" value="${p}" ${p === paperOf(h) ? "checked" : ""} aria-label="${n}"><i></i></label>`).join("")}</div></fieldset>${foot("Save habit", id && ["del-habit", id])}`, v => {
      const days = daysOf(v); if (!days.length) return "Choose at least one day.";
      put("habits", { ...h, id: id || uid(), name: v.name.trim(), days, time: v.time, link: v.link, hue: +v.hue || undefined, since: h.since || ymd(new Date()) }); if (v.time) askNotify();
    });
  },
  ask() {
    const now = new Date(), key = ymd(now), on = dayPlan(A.S, A.feed, now, now).filter(x => !x.done && x.kind !== "habit");
    open(`<div class="ask-top">${icon("sunrise")}<h2>What tasks do you have today?</h2></div><p class="dim">Press the microphone and say them, and each one is added as you speak. Or type them, separated by commas or on new lines. Add a time or a day and each one goes to the right place.</p>
      <div class="dictate"><textarea name="t" rows="4" aria-label="Today's tasks" placeholder="Finish OS assignment, gym at 6, class test tomorrow"></textarea><button type="button" class="round" data-do="dictate" aria-label="Speak your tasks">${icon("mic")}</button></div><p class="small dim" id="dictate-note" role="status"></p><ul class="said" aria-live="polite"></ul>
      ${on.length ? `<h3>Already on today</h3><ul class="rows slim">${on.slice(0, 7).map(x => `<li class="k-${x.kind}"><span class="badge">${icon(x.repeat ? "repeat" : x.kind)}</span><div class="main">${esc(x.name)}${x.meta && x.kind === "task" ? `<div class="dim small">${esc(x.meta)}</div>` : ""}</div><span class="dim small">${x.t ? clock(x.t) : ""}</span></li>`).join("")}</ul>${on.length > 7 ? `<p class="dim small">and ${on.length - 7} more</p>` : ""}` : ""}
      <div class="err" role="alert"></div><div class="foot"><button type="button" class="btn" data-do="close">${on.length ? "That's all" : "Nothing today"}</button><button class="btn main">Add to today</button></div>`, v => {
      if (!v.t.trim()) return "Type or say at least one task, or close this."; A.S.asked = ymd(new Date());
      const n = A.addDay(v.t, key); toast(n === 1 ? "1 thing added." : `${n} things added.`, true);
    }, "ask");
  },
  wish(id) {
    const b = find("bucket", id), src = photo(b.pic?.f), page = safeUrl(b.pic?.page);
    open(`${src ? `<figure class="wish-big"><img src="${src}" alt="${esc(b.pic.title || b.text)}">${page ? `<figcaption class="small">Photo: <a href="${page}" ${ext}>${esc(b.pic.by)}, ${esc(b.pic.licence)}</a></figcaption>` : ""}</figure>` : ""}<h2>${b.done ? "Done, and off the list" : "Bucket list"}</h2>${field("What you want to do", "text", "text", b.text, "required maxlength=160")}
      <div class="pair">${field("Do it by, if you like", "by", "date", b.by)}${field("Note", "note", "text", b.note, 'maxlength=300 placeholder="Who with, what it needs"')}</div><label class="btn small">${icon("camera")}${b.pic?.own ? "Change my photo" : "Use my own photo"}<input type="file" id="wishpic" accept="image/*" class="sr"></label>${foot("Save", ["del-bucket", id])}`, v => {
      const text = v.text.trim(), n = { ...b, text, by: v.by, note: v.note.trim() }, old = n.pic;
      if (text !== b.text && !old?.own) { delete n.pic; delete n.nopic; delete n.seen; } /* new words, new photo */
      put("bucket", n); if (old && !n.pic) bin(old.f);
    });
    $("#wishpic").onchange = async e => { const [f] = await upload([...e.target.files].slice(0, 1), 1600), x = find("bucket", id); if (!f || !x) return; const old = x.pic; x.pic = { f, own: true, title: x.text }; delete x.nopic; A.fresh[id] = Date.now(); save(); if (old) bin(old.f); if (!dlg().open) return;
      const typed = ["text", "by", "note"].map(k => [k, $("#dialog form").elements[k].value]); FORMS.wish(id); for (const [k, v] of typed) $("#dialog form").elements[k].value = v; };
  },

  /* ---------- fitness ---------- */
  workout(id, p = {}) {
    const w = find("workouts", id), r = !w && find("routines", p.routine), from = Date.now(), x = w || { date: ymd(new Date()), mins: 0, km: 0, note: "", ...p, ...(r ? { name: r.name, moves: r.moves.map(m => { const old = lastSets(A.S, m.name); return { name: m.name, sets: old.length ? structuredClone(old) : Array.from({ length: m.sets }, () => ({ reps: m.reps, kg: m.kg || 0 })) }; }) } : {}) };
    const moves = structuredClone(x.moves || []);
    open(`<h2>${w ? "Edit workout" : r ? esc(r.name) : "Log a workout"}</h2>${r ? `<p class="dim">Change the numbers as you go. The minutes count up while this stays open.</p>` : ""}${field("What you did", "name", "text", x.name, 'required maxlength=80 placeholder="Cricket, run, gym"')}
      <div class="pair">${field("Date", "date", "date", x.date, `required max="${ymd(new Date())}"`)}${field("Minutes", "mins", "number", x.mins || "", "min=0 max=1440")}${field("Distance in km", "km", "number", x.km || "", "min=0 max=1000 step=0.01")}${field("Note", "note", "text", x.note, "maxlength=200")}</div>
      <fieldset class="field"><legend>Exercises (optional)</legend><div id="moves"></div></fieldset>${known()}${foot(w ? "Save workout" : r ? "Finish workout" : "Log workout", w && ["del-workout", id])}`, v => {
      read(); const kept = moves.filter(m => m.name && m.sets.some(s => s.reps)).map(m => ({ ...m, sets: m.sets.filter(s => s.reps) }));
      if (!+v.mins && !+v.km && !kept.length && !w) return "Add the minutes, a distance or an exercise.";
      if (v.name.trim() !== x.name) delete x.guided; put("workouts", { ...x, id: id || uid(), at: x.at || Date.now(), routine: x.routine || "", name: v.name.trim(), date: v.date, mins: Math.round(+v.mins) || 0, km: +v.km || 0, note: v.note.trim(), moves: kept }); if (!w) toast(`${v.name.trim()} logged.`);
    }, "wide");
    const read = moveEditor(moves, true), min = $("[name=mins]", dlg());
    if (r) { let own = false; min.oninput = () => own = true; const f = $("form", dlg()), t = setInterval(() => { if (!f.isConnected || !dlg().open) return clearInterval(t); if (!own) min.value = Math.round((Date.now() - from) / 6e4) || ""; }, 5000); }
  },
  routine(id) {
    const r = find("routines", id) || { days: [], time: "", moves: [{ name: "", sets: 3, reps: 10, kg: 0 }] }, moves = structuredClone(r.moves);
    open(`<h2>${id ? "Edit routine" : "New routine"}</h2>${field("Name", "name", "text", r.name, 'required maxlength=60 placeholder="Push day"')}${dayPick(r.days, "Days")}${field("Time", "time", "time", r.time)}<fieldset class="field"><legend>Exercises</legend><div id="moves"></div></fieldset>${known()}${foot("Save routine", id && ["del-routine", id])}`, v => {
      read(); const kept = moves.filter(m => m.name); if (!kept.length) return "Add at least one exercise.";
      put("routines", { ...r, id: id || uid(), name: v.name.trim(), days: daysOf(v), time: v.time, moves: kept });
    }, "wide");
    const read = moveEditor(moves, false);
  },
  body(k) {
    const d = k || ymd(new Date()), b = A.S.body[d] || {}, w = A.S.weights.find(x => x.date === d), c = A.S.waists.find(x => x.date === d), s = b.sleep || {};
    open(`<h2>${d === ymd(new Date()) ? "Your numbers for today" : `Numbers for ${nice(d)}`}</h2><p class="dim">Fill in what you know and leave the rest empty.</p>
      <div class="pair">${field("Steps", "steps", "number", b.steps || "", "min=0 max=200000 inputmode=numeric")}${field("Distance walked, km", "km", "number", b.km || "", "min=0 max=200 step=0.1")}</div>
      <div class="pair">${field("Fell asleep", "from", "time", s.from)}${field("Woke up", "to", "time", s.to)}${field("Or hours asleep", "hours", "number", s.asleep && !s.from ? Math.round(s.asleep / 6) / 10 : "", "min=0.5 max=20 step=0.1")}</div>
      <div class="pair">${field("Weight, kg", "kg", "number", w?.kg || "", "min=20 max=400 step=0.1")}${field("Waist, cm", "cm", "number", c?.cm || "", "min=30 max=250 step=0.1")}${field("Resting heart rate", "rhr", "number", b.rhr || "", "min=25 max=150")}</div>${foot("Save")}`, v => {
      const S = A.S, n = { ...b }, hand = new Set(b.hand || []); if (!!v.from !== !!v.to) return "Add both the time you fell asleep and the time you woke up.";
      for (const f of ["steps", "km", "rhr"]) { const x = +v[f] || 0; if (x === (+b[f] || 0)) continue; if (x) n[f] = x; else delete n[f]; hand.add(f); }
      if (v.from && (v.from !== s.from || v.to !== s.to)) { const a = +v.from.slice(0, 2) * 60 + +v.from.slice(3), z = +v.to.slice(0, 2) * 60 + +v.to.slice(3); n.sleep = { from: v.from, to: v.to, asleep: (z - a + 1440) % 1440 || 1440 }; hand.add("sleep"); }
      else if (!v.from && +v.hours && Math.round(+v.hours * 60) !== s.asleep) { n.sleep = { asleep: Math.round(+v.hours * 60) }; hand.add("sleep"); } else if (!v.from && !+v.hours && s.asleep) { delete n.sleep; hand.add("sleep"); }
      n.hand = [...hand]; if (Object.keys(n).some(f => !["hand", "band"].includes(f)) || b.band) S.body[d] = n; else delete S.body[d];
      for (const [f, l] of [["kg", "weights"], ["cm", "waists"]]) { const old = f === "kg" ? w : c, x = +v[f] || 0; if (x === (old?.[f] || 0)) continue; S[l] = S[l].filter(y => y.date !== d); if (x) S[l].push({ id: uid(), at: Date.now(), date: d, [f]: x }); }
      A.fitDay = d; save(); toast(`Saved for ${d === ymd(new Date()) ? "today" : nice(d)}.`);
    });
  },
  "fit-goal"() {
    const p = A.S.plan; open(`<h2>What you're aiming for</h2><div class="pair">${field("Steps a day", "steps", "number", p.steps || 8000, "min=1000 max=50000 step=500 required")}${field("Target weight, kg", "target", "number", p.target || "", "min=30 max=300 step=0.5")}${field("Your height, cm", "height", "number", p.height || "", "min=100 max=230 step=0.5")}</div><p class="dim small">Height is only used to compare your waist with half of it, and to say when your weight is low enough.</p>${foot("Save")}`, v => {
      const t = +v.target || 0, h = +v.height || 0; if (t && h && t / (h / 100) ** 2 < 18.5) return `${t} kg is under the healthy range for your height. The lowest healthy weight is about ${Math.ceil(18.5 * (h / 100) ** 2)} kg.`; Object.assign(p, { steps: +v.steps, target: t, height: h }); save();
    });
  },
  move(id) {
    const m = MOVES[id]; if (!m) return; open(`<div class="move-show">${fig(id)}</div><h2>${esc(m.name)}</h2><ol class="cues">${m.how.map(x => `<li>${esc(x)}</li>`).join("")}</ol><dl class="ways"><div><dt>Easier</dt><dd>${esc(m.easy)}</dd></div><div><dt>Harder</dt><dd>${esc(m.hard)}</dd></div><div><dt>Watch out</dt><dd>${esc(m.slip)}</dd></div></dl><div class="foot"><button type="button" class="btn" data-do="close">Close</button>${watch(id)}<button type="button" class="btn main" data-do="move-now" data-id="${id}">${icon("play")}Do it now</button></div>`, null, "move-card"); animate(dlg());
  },
  weight() { open(`<h2>Add your weight</h2><div class="pair">${field("Weight in kg", "kg", "number", "", "required min=20 max=400 step=0.1")}${field("Date", "date", "date", ymd(new Date()), `required max="${ymd(new Date())}"`)}</div>${foot("Save weight")}`, v => { A.S.weights = A.S.weights.filter(w => w.date !== v.date); put("weights", { id: uid(), at: Date.now(), kg: +v.kg, date: v.date }); }); },
  goal() { open(`<h2>Weekly goal</h2>${pick("Workouts each week", "n", [1, 2, 3, 4, 5, 6, 7].map(n => [n, n]), A.S.fitGoal)}${foot("Save goal")}`, v => { A.S.fitGoal = +v.n; save(); }); },

  /* ---------- money ---------- */
  spend(id, p = {}) {
    const x = find("spend", id) || { dir: "out", cat: "Food", date: ymd(new Date()), ...p };
    open(`<h2>${id ? "Edit entry" : "Add spending or money in"}</h2><div class="pair">${money("Amount", "amt", rs(x.amt), "required")}${pick("Type", "dir", [["out", "Spent"], ["in", "Money in"]], x.dir)}${pick("Category", "cat", CATS.map(c => [c, c]), x.cat === "Income" ? "Other" : x.cat)}${field("Date", "date", "date", x.date, "required")}</div>${field("What for", "note", "text", x.note, "maxlength=100")}${foot("Save", id && ["del-spend", id])}`, v => {
      const amt = toPaise(v.amt); if (!amt) return BADAMT; const cat = v.dir === "in" ? "Income" : v.cat;
      put("spend", { ...x, id: id || uid(), at: x.at || Date.now(), amt, dir: v.dir, cat, note: v.note.trim() || (v.dir === "in" ? "Money in" : cat), date: v.date });
    });
  },
  budget() {
    const b = A.S.budget;
    open(`<h2>Monthly budget</h2>${money("For everything", "total", rs(b.total), 'placeholder="8000"')}<p class="dim small">Limits for one kind of spending are optional. Food, household and luxury each show theirs on the receipt.</p><div class="pair">${CATS.map(c => money(c, "c-" + c, rs(b.cats[c]))).join("")}</div>${foot("Save budget")}`, v => {
      const cats = {}; for (const c of CATS) if (v["c-" + c].trim()) { const n = toPaise(v["c-" + c]); if (!n && v["c-" + c].trim() !== "0") return `${c}: ${BADAMT}`; if (n) cats[c] = n; }
      const total = toPaise(v.total); if (v.total.trim() && !total && v.total.trim() !== "0") return BADAMT; A.S.budget = { total, cats }; save();
    });
  },
  saving(id) {
    const g = find("savings", id) || { have: 0 };
    open(`<h2>${id ? "Edit goal" : "Save for something"}</h2>${field("What for", "name", "text", g.name, 'required maxlength=60 placeholder="Cricket bat"')}<div class="pair">${money("Goal", "goal", rs(g.goal), "required")}${money("Saved so far", "have", rs(g.have))}</div>${foot("Save goal", id && ["del-saving", id])}`, v => { const goal = toPaise(v.goal); if (!goal) return BADAMT; put("savings", { ...g, id: id || uid(), name: v.name.trim(), goal, have: toPaise(v.have) }); });
  },
  "save-add"(id) { const g = find("savings", id); open(`<h2>Add to ${esc(g.name)}</h2>${money("Amount", "amt", "", "required")}${foot("Add money")}`, v => { const n = toPaise(v.amt); if (!n) return BADAMT; put("savings", { ...g, have: g.have + n }); }); },
  owe(id, p = {}) {
    const o = find("owed", id) || { dir: "them", date: ymd(new Date()), ...p };
    open(`<h2>${id ? "Edit" : "Lent or borrowed"}</h2>${pick("Who owes", "dir", [["them", "They owe me"], ["me", "I owe them"]], o.dir)}<div class="pair">${field("Name", "who", "text", o.who, "required maxlength=40")}${money("Amount", "amt", rs(o.amt), "required")}</div>${field("What for", "note", "text", o.note, "maxlength=100")}${foot("Save", id && ["del-owed", id])}`, v => { const amt = toPaise(v.amt); if (!amt) return BADAMT; put("owed", { ...o, id: id || uid(), dir: v.dir, who: v.who.trim(), amt, note: v.note.trim() }); });
  },

  /* ---------- travel ---------- */
  trip(id, p = {}) {
    const t = find("trips", id) || { photos: [], pack: [], ...p };
    open(`<h2>${id ? "Edit trip" : p.past ? "Add a past trip" : "Plan a trip"}</h2>${field("Place", "place", "text", t.place, 'required maxlength=60 placeholder="Manali"')}<div class="pair">${field("From", "start", "date", t.start, p.past ? `required max="${ymd(new Date())}"` : "")}${field("To", "end", "date", t.end)}</div>${p.past ? "" : `<p class="dim small">Leave the dates empty to keep it under Someday.</p>`}${money("Budget, if you have one", "budget", rs(t.budget))}<label class="field"><span>Notes</span><textarea name="note" rows="3" maxlength="2000">${esc(t.note)}</textarea></label>${foot("Save trip", id && ["del-trip", id])}`, v => {
      if (v.end && !v.start) return "Add the first day too."; if (v.end && v.end < v.start) return "The trip ends before it starts. Check the dates."; if (v.budget.trim() && v.budget.trim() !== "0" && !toPaise(v.budget)) return BADAMT;
      const { past, ...rest } = t, n = { ...rest, id: id || uid(), place: v.place.trim(), start: v.start, end: v.start ? v.end || v.start : "", note: v.note.trim(), budget: toPaise(v.budget) }; put("trips", n);
      if (!id) { A.go("travel", n.id); if (p.past) toast(`${n.place} added. Now add your photos.`); }
    });
  },
  day(k) {
    const d = dayOf(k), now = new Date(), plan = dayPlan(A.S, A.feed, d, now), j = A.S.days[k] || {}, pics = (j.photos || []).filter(p => /^[0-9a-f]{12}\.jpg$/.test(p));
    open(`<h2>${LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}</h2>${plan.length ? `<ul class="rows plan">${plan.map(x => `<li class="k-${x.kind}${x.done ? " done" : ""}"><div class="time">${x.t ? clock(x.t) : ""}</div><span class="badge">${icon(x.repeat ? "repeat" : x.kind)}</span><div class="main"><span class="name">${esc(x.name)}</span>${x.meta ? `<div class="dim small">${esc(x.meta)}</div>` : ""}</div>${go(x.link, x.go)}</li>`).join("")}</ul>` : `<p class="dim">Nothing planned.</p>`}
      ${field("Add a task for this day", "task", "text", "", 'placeholder="Pack for the hackathon 8pm" maxlength=200')}${field("One line about the day", "note", "text", j.note, "maxlength=200")}
      ${pics.length ? `<div class="gallery small">${pics.map(p => `<div><img src="/photos/${p}" alt="Photo from ${nice(k)}"><button type="button" class="heart" data-do="del-pic" data-id="${k}/${p}" aria-label="Remove this photo">${icon("x")}</button></div>`).join("")}</div>` : ""}
      <label class="btn small">${icon("camera")}Add photos<input type="file" id="daypics" accept="image/*" multiple class="sr"></label>${foot("Save day")}`, v => {
      if (v.task.trim()) { const t = parseTask(v.task); A.S.tasks.push({ id: uid(), text: t.text, time: t.time, due: k, repeat: [], done: false }); }
      const n = { ...(A.S.days[k] || {}), note: v.note.trim() }; if (n.note || (n.photos || []).length) A.S.days[k] = n; else delete A.S.days[k]; save();
    }, "wide");
    $("#daypics").onchange = async e => {
      const names = await upload(e.target.files); if (!names.length) return; const note = $("[name=note]", dlg())?.value.trim() || j.note || "";
      A.S.days[k] = { ...(A.S.days[k] || {}), note, photos: [...((A.S.days[k] || {}).photos || []), ...names] }; save(); if (dlg().open) FORMS.day(k);
    };
  }
};
