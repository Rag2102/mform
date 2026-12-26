/* Attendance: where each subject stands, how many classes can still be missed, and reading the attendance page of NSUT's IMS. */
import { MONTHS, pad, ymd, dayOf, addDays, uid } from "./lib.js";

export const least = S => { const n = Math.round(+S.attend?.min); return n >= 1 && n <= 100 ? n : 75; };
/* "1+0" is two classes: one attended, one missed. Codes like GH (holiday) or TL (teacher on leave) aren't classes. */
export const marksIn = v => String(v ?? "").split("+").map(x => x.trim()).filter(x => x === "1" || x === "0").map(Number);
export const CODES = { CR: "Class rescheduled", CS: "Class suspended", GH: "Holiday", MB: "Mass bunk", MS: "Mid-sem exam", NA: "Not on the timetable", NT: "Class not taken", OD: "Teacher on official duty", TL: "Teacher on leave" };

/* What IMS counted, or the numbers typed in, plus the classes marked here that IMS doesn't have yet. */
export function tally(x) {
  const base = x.ims || x.start || {}, out = { p: +base.p || 0, t: +base.t || 0, wait: 0 };
  for (const [k, v] of Object.entries(x.marks || {})) if (!(x.ims && x.days?.[k.slice(0, 10)])) { out.t++; out.wait++; if (v) out.p++; }
  return out;
}
/* Whole numbers only, so 75% exactly is never lost to rounding. */
export const canMiss = (p, t, m) => Math.max(0, Math.floor((100 * p - m * t) / m));
export const mustGo = (p, t, m) => 100 * p >= m * t ? 0 : m >= 100 ? Infinity : Math.ceil((m * t - 100 * p) / (100 - m));
export function standing(S, x) {
  const { p, t, wait } = tally(x), m = least(S), miss = t ? canMiss(p, t, m) : 0, need = mustGo(p, t, m);
  return { p, t, wait, m, miss, need, pct: t ? 100 * p / t : null, state: !t ? "none" : need ? "low" : miss ? "safe" : "edge" };
}
export function overall(S) { const all = S.subjects.map(tally), p = all.reduce((a, x) => a + x.p, 0), t = all.reduce((a, x) => a + x.t, 0); return { p, t, pct: t ? 100 * p / t : null }; }
/* Rounded down, so 74.96% never looks like 75%. */
export const pc = v => v === null ? "–" : `${Math.floor(v * 10 + 1e-9) / 10}%`;
export const advice = r => r.state === "none" ? "No classes counted yet" : r.need === Infinity ? `Can't get back to ${r.m}%` : r.need ? `Attend the next ${r.need === 1 ? "class" : r.need} to get back to ${r.m}%` : r.miss ? `You can miss ${r.miss} more` : "You can't miss the next one";
const RISK = { low: 0, edge: 1, safe: 2, none: 3 };
export const byRisk = S => S.subjects.map(x => ({ x, r: standing(S, x) })).sort((a, b) => RISK[a.r.state] - RISK[b.r.state] || (a.r.pct ?? 0) - (b.r.pct ?? 0) || a.x.name.localeCompare(b.x.name));

/* ---------- which subject a class or a spoken name belongs to ---------- */
const SMALL = new Set("a an and for in of on the to with".split(" ")), KIND = /\b(lab|labs|laboratory|practicals?|tutorials?|tut|theory|lectures?|class|classes|section|group)\b/g;
const SHORT = { dbms: "database management", rdbms: "database management", maths: "mathematics", math: "mathematics", phy: "physics", chem: "chemistry", eng: "english", oop: "object oriented programming", oops: "object oriented programming", os: "operating system", cn: "computer network", dsa: "data structures algorithms", ds: "data structures", ml: "machine learning", ai: "artificial intelligence", stats: "statistics", prob: "probability", evs: "environmental", micro: "microelectronics", se: "software engineering" };
const norm = s => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const parts = s => norm(s).split(" ").filter(w => w && !SMALL.has(w)), first = s => parts(s).map(w => w[0]).join("");
const alike = (a, b) => a === b || (a.length > 3 && b.startsWith(a)) || (b.length > 3 && a.startsWith(b));
export function subjectOf(S, said) {
  const list = S.subjects, only = f => { const hit = list.filter(f); return hit.length === 1 ? hit[0] : null; };
  for (const s of new Set([norm(said), norm(said).replace(KIND, " ").replace(/\s+/g, " ").trim()])) {
    if (!s) continue; const names = x => [x.name, x.code, ...(x.as || [])].map(norm);
    const exact = list.find(x => names(x).includes(s)); if (exact) return exact;
    const w = parts(s); if (!w.length) continue;
    const near = (s.length > 1 && !s.includes(" ") && only(x => [x.name, ...(x.as || [])].some(n => first(n) === s))) || only(x => names(x).some(n => { const have = parts(n); return have.length && (w.every(a => have.some(b => alike(a, b))) || (have.length > 1 && have.every(a => w.some(b => alike(a, b))))); }));
    if (near) return near; const long = SHORT[s] && parts(SHORT[s]), full = long && only(x => long.every(a => parts(x.name).some(b => alike(a, b)))); if (full) return full;
  }
  return null;
}
export const newSubject = (name, more = {}) => ({ id: uid(), code: "", name: String(name).trim().slice(0, 80), as: [], marks: {}, days: {}, ...more });

/* ---------- marking ---------- */
export const markKey = (day, id) => `${day} ${id}`;
export const markOf = (S, day, id) => { const k = markKey(day, id); for (const x of S.subjects) if (x.marks && k in x.marks) return x.marks[k]; };
/* Marks one timetable class attended (1) or missed (0). The same mark again takes it off. Makes the subject if it's new. */
export function markClass(S, c, day, v) {
  const k = markKey(day, c.id), was = S.subjects.find(x => x.marks && k in x.marks); let x = was || subjectOf(S, c.name);
  if (!x) S.subjects.push(x = newSubject(c.name)); x.marks ||= {}; if (was && x.marks[k] === v) delete x.marks[k]; else x.marks[k] = v; return x;
}
/* Marks one class of a subject on a day: one on the timetable first, otherwise one that isn't on it. */
export function markSubject(S, x, day, v) {
  const on = S.classes.filter(c => c.day === dayOf(day).getDay() && !S.skips[day + c.id] && subjectOf(S, c.name) === x).sort((a, b) => a.start.localeCompare(b.start)), c = on.find(c => markOf(S, day, c.id) === undefined); (x.marks ||= {})[markKey(day, c ? c.id : "+" + uid())] = v;
}
/* What was said: { day, v, items: [{ id: a class } or { sub: a subject } or { cls: a name on the timetable }] }.
   Saying it again, or the other way round, corrects the mark instead of adding a second class. */
export function attendOn(S, { day, v, items }) {
  const used = new Set(), turn = (x, k) => { x.marks[k] = v; used.add(k); };
  for (const it of items) {
    const c = it.id && S.classes.find(c => c.id === it.id); if (it.id) { if (c && markOf(S, day, c.id) !== v) markClass(S, c, day, v); continue; }
    let x = it.sub ? S.subjects.find(x => x.id === it.sub) : subjectOf(S, it.cls); if (!x && it.cls) S.subjects.push(x = newSubject(it.cls)); if (!x) continue; x.marks ||= {};
    const open = S.classes.some(c => c.day === dayOf(day).getDay() && !S.skips[day + c.id] && markOf(S, day, c.id) === undefined && subjectOf(S, c.name) === x), had = Object.keys(x.marks).filter(k => k.startsWith(day + " ") && !used.has(k)); if (had.length && !open) { turn(x, had[had.length - 1]); continue; }
    const was = new Set(Object.keys(x.marks)); markSubject(S, x, day, v); for (const k of Object.keys(x.marks)) if (!was.has(k)) used.add(k);
  }
}
/* Classes of a day that have started and aren't marked, here or on IMS. */
export function toMark(S, d, now = new Date()) {
  const key = ymd(d), t = `${pad(now.getHours())}:${pad(now.getMinutes())}`; if (key > ymd(now)) return [];
  return S.classes.filter(c => c.day === d.getDay() && !S.skips[key + c.id] && (key < ymd(now) || c.start <= t) && markOf(S, key, c.id) === undefined && !subjectOf(S, c.name)?.days?.[key]).sort((a, b) => a.start.localeCompare(b.start));
}
/* Classes marked attended here that IMS has down as missed. Worth raising with the teacher. */
export function disputes(S) {
  const out = []; for (const x of S.subjects) { const by = {}; for (const [k, v] of Object.entries(x.marks || {})) (by[k.slice(0, 10)] ||= []).push(v);
    for (const [d, mine] of Object.entries(by)) { const theirs = x.ims ? marksIn(x.days?.[d]) : []; if (theirs.length && mine.filter(Boolean).length > theirs.filter(Boolean).length && theirs.includes(0)) out.push({ x, d }); } }
  return out.sort((a, b) => b.d.localeCompare(a.d));
}
/* Every class with a date, oldest first: from IMS, and marked here. */
export function history(x) {
  const out = []; for (const [d, v] of Object.entries(x.days || {})) for (const n of marksIn(v)) out.push({ d, v: n });
  for (const [k, v] of Object.entries(x.marks || {})) if (!(x.ims && x.days?.[k.slice(0, 10)])) out.push({ d: k.slice(0, 10), v, mine: true, k });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
/* A few words for a class still to come. Empty when there is nothing to warn about yet. */
export function classHint(S, name) { const x = S.subjects?.length ? subjectOf(S, name) : null, r = x && standing(S, x); return !r || !r.t ? "" : r.need || !r.miss ? `Don't miss this one, you're at ${pc(r.pct)}` : `You can miss ${r.miss}`; }

/* ---------- reading the IMS attendance page ---------- */
/* Takes the page as rows of cells. Returns the subjects with their totals and days, or a message saying what is missing. */
export function readIms(rows, now = new Date()) {
  const clean = rows.map(r => r.map(c => String(c ?? "").replace(/\u00a0/g, " ").replace(/[^\S\n]+/g, " ").trim())), flat = clean.flat().join("\n"), mon = s => MONTHS.findIndex(m => m.toLowerCase() === s.slice(0, 3).toLowerCase());
  /* The rows only say "Jul-27". The notes under each month carry the year; without one it's the latest that isn't ahead of today. */
  const dated = /-->\s*\d\d-(\d\d)-(\d{4})\s*--/.exec(flat), from = dated && (+dated[1] >= 7 ? +dated[2] : +dated[2] - 1), yearOf = (m, d) => from ? (m >= 6 ? from : from + 1) : ymd(new Date(now.getFullYear(), m, d)) > ymd(addDays(now, 31)) ? now.getFullYear() - 1 : now.getFullYear();
  let codes = [], sem = ""; const subs = new Map(), get = c => { if (!subs.has(c)) subs.set(c, { code: c, name: "", days: {}, sum: { p: 0, t: 0 } }); return subs.get(c); };
  for (const r of clean) {
    const a = r[0] || "", s = /semester\s*:\s*(\d{1,2})(?!\d)/i.exec(r.join(" ")); if (s && !sem) sem = s[1];
    if (/^days?$/i.test(a) && r.length > 1) { codes = r.slice(1).map(c => c.replace(/\s+/g, "").toUpperCase()); codes.filter(Boolean).forEach(get); continue; }
    if (!codes.length) continue;
    const d = /^([a-z]{3})[a-z]*[ -](\d{1,2})$/i.exec(a);
    if (d && mon(d[1]) >= 0) { const m = mon(d[1]), key = `${yearOf(m, +d[2])}-${pad(m + 1)}-${pad(+d[2])}`; codes.forEach((c, i) => { const v = (r[i + 1] || "").replace(/\s+/g, "").toUpperCase(); if (!c || !/^[A-Z0-9]{1,3}(\+[A-Z0-9]{1,3})*$/.test(v)) return; const x = get(c), n = marksIn(v); x.days[key] = v; x.sum.t += n.length; x.sum.p += n.filter(Boolean).length; }); continue; }
    const o = /^overall\s*(class|absent|present)/i.exec(a); if (o) codes.forEach((c, i) => { const v = r[i + 1]; if (c && /^\d+$/.test(v || "")) get(c)["o" + o[1][0].toLowerCase()] = +v; });
  }
  if (!subs.size) return { error: "That doesn't have your attendance in it. Open the page on IMS that lists the days, with a column for each subject, and copy all of it." };
  for (const x of subs.values()) {
    /* "VTECC302-Signals and Systems". A name with a comma is broken over two lines. The notes have "--->" after the code instead. */
    const at = flat.search(new RegExp(`(^|\\n)\\s*${x.code.replace(/[^A-Z0-9]/g, "\\$&")}\\s*-(?!-)`, "i")); if (at < 0) continue;
    const lines = flat.slice(at).replace(/^\s+/, "").split("\n"), name = [lines[0].slice(lines[0].indexOf("-") + 1).trim()]; for (const l of lines.slice(1, 3)) { const s = l.trim(); if (!s || /-/.test(s) && /^[A-Z0-9]{2,12}\s*-/.test(s)) break; name.push(s); }
    x.name = name.map(s => s.replace(/,$/, "")).filter(Boolean).join(", ").slice(0, 80);
  }
  let whole = true; const list = [...subs.values()].map(x => { const full = x.oc !== undefined && (x.op !== undefined || x.oa !== undefined); whole &&= full; const t = full ? x.oc : x.sum.t, p = full ? x.op ?? x.oc - x.oa : x.sum.p; return { code: x.code, name: x.name || x.code, days: x.days, t, p: Math.min(p, t) }; });
  const days = list.flatMap(x => Object.keys(x.days).filter(d => marksIn(x.days[d]).length)).sort(); if (!days.length && !list.some(x => x.t)) return { error: "IMS has no classes on this page yet. Check that the right year and semester are picked there." };
  return { sem, subs: list, from: days[0] || "", to: days[days.length - 1] || "", whole };
}
/* Copied as plain text: tabs between cells, and "Overall" on the line above "Absent". */
export const rowsFromText = t => String(t).replace(/\r/g, "").replace(/\b(Overall|Total)[^\S\n]*\n\s*(Absent|Present)\b/gi, "$1 $2").split("\n").map(l => l.split("\t"));
/* Brings a page into the data. Marks made here stay, and so do your own names for a subject. */
export function takeIms(S, got, dropOld, now = Date.now()) {
  const old = goneFrom(S, got), page = got.subs.map(g => ({ code: g.code, name: g.name })), typed = S.subjects.filter(x => !x.code).map(x => [x, subjectOf({ subjects: page }, x.name)?.code]);
  for (const g of got.subs) {
    let x = S.subjects.find(x => x.code === g.code) || typed.find(t => t[1] === g.code)?.[0]; if (!x) S.subjects.push(x = newSubject(g.name));
    if (x.code !== g.code) { if (norm(x.name) !== norm(g.name)) x.as = [...new Set([...(x.as || []), x.name])]; x.name = g.name; x.code = g.code; } else if (!x.name || x.name === x.code) x.name = g.name;
    x.ims = { p: g.p, t: g.t }; x.days = g.days; delete x.start; x.marks ||= {};
  }
  if (dropOld) S.subjects = S.subjects.filter(x => !old.includes(x));
  S.attend = { ...S.attend, at: now, sem: got.sem || S.attend.sem || "", to: got.to };
}
/* Subjects brought in before that this page no longer has, such as last semester's. */
export const goneFrom = (S, got) => S.subjects.filter(x => x.ims && !got.subs.some(g => g.code === x.code));
