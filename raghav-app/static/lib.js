/* Everything here is plain logic with no screen code, so it can be tested on its own. */
import { classHint } from "./register.js";
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
/* The three that get a page of their own in Money come first. Everything after them shares the fourth. */
export const CATS = ["Food", "Household", "Luxury", "Travel", "College", "Health", "Other"];
export const KINDS = [["food", "Food", ["Food"]], ["household", "Household", ["Household"]], ["luxury", "Luxury", ["Luxury"]], ["rest", "Everything else", ["Travel", "College", "Health", "Other"]]];
export const kindOf = cat => (KINDS.find(k => k[2].includes(cat)) || KINDS[3])[0];
const OLD = { Shopping: "Luxury", Fun: "Luxury", Bills: "Household" };

/* ---------- dates and text ---------- */
export const ago = at => { const m = Math.max(0, Math.round((Date.now() - at) / 6e4)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${m < 2160 ? "day" : "days"} ago`; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ym = d => ymd(d).slice(0, 7);
export const dayOf = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const safeUrl = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? esc(u.href) : ""; } catch { return ""; } };
/* "" when empty, null when it isn't a web link. */
export const fixUrl = s => { s = (s || "").trim(); if (!s) return ""; if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[\w.-]+:\d/.test(s)) s = "https://" + s; return safeUrl(s) && /\./.test(new URL(s).hostname) ? s : null; };
export const clock = t => { const h = +t.slice(0, 2), m = t.slice(3, 5); return `${h % 12 || 12}${m === "00" ? "" : ":" + m}${h < 12 ? "am" : "pm"}`; };
export const gap = m => m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? "day" : "days"}`;
export const daysTo = (s, now = new Date()) => Math.round((dayOf(s) - dayOf(ymd(now))) / 864e5);
export const when = n => n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n < 0 ? `${-n} days ago` : `In ${n} days`;
export const nice = s => { const d = dayOf(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const span = (a, b) => !b || a === b ? nice(a) : a.slice(0, 7) === b.slice(0, 7) ? `${dayOf(a).getDate()} to ${dayOf(b).getDate()} ${MONTHS[dayOf(b).getMonth()]} ${b.slice(0, 4)}` : `${dayOf(a).getDate()} ${MONTHS[dayOf(a).getMonth()]} to ${dayOf(b).getDate()} ${MONTHS[dayOf(b).getMonth()]} ${b.slice(0, 4)}`;
export const weekStart = d => addDays(d, -((d.getDay() + 6) % 7));

/* ---------- saved data ---------- */
export const BLANK = {
  name: "Raghav", classes: [], courses: [], tasks: [], bucket: [], mine: [], days: {}, saved: {}, hidden: {}, skips: {},
  routines: [], workouts: [], weights: [], waists: [], fitGoal: 4, body: {}, plan: { level: 0, from: "", target: 0, steps: 8000, height: 0 }, hacks: [],
  spend: [], budget: { total: 0, cats: {} }, savings: [], owed: [],
  subjects: [], attend: { min: 75, at: 0, sem: "", to: "" },
  trips: [], walls: [], habits: [], dismissed: {}, asked: "", widgets: [],
  avatar: { mode: "drawn", photo: "", opt: { top: "shortWaved", hair: "2c1b18", skin: "d08b5b", beard: "", glasses: "", shirt: "hoodie", cloth: "1558a8", eyes: "default", mouth: "smile" } },
  settings: { sports: ["cricket"], teams: [], indiaOnly: true, remind: 10, look: "photo", cues: true, wall: "mix", photo: "", speak: true, ask: true, music: true, pics: true }
};
/* Adds anything missing, and drops anything of the wrong type, so old or damaged data still opens. */
export function fill(s) {
  const out = structuredClone(BLANK), isObj = v => v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(s)) return out;
  for (const k of Object.keys(s)) {
    if (!(k in out)) { out[k] = s[k]; continue; }
    const want = out[k];
    if (Array.isArray(want)) { if (Array.isArray(s[k])) out[k] = s[k].filter(k === "walls" ? x => typeof x === "string" : isObj); }
    else if (isObj(want)) { if (isObj(s[k])) out[k] = { ...want, ...s[k] }; }
    else if (typeof s[k] === typeof want) out[k] = s[k];
  }
  if (isObj(s.avatar)) out.avatar.opt = { ...BLANK.avatar.opt, ...(isObj(s.avatar.opt) ? s.avatar.opt : {}) };
  if (!isObj(out.budget.cats)) out.budget.cats = {};
  if (!Array.isArray(out.settings.sports)) out.settings.sports = ["cricket"];
  out.settings.teams = Array.isArray(out.settings.teams) ? out.settings.teams.filter(t => typeof t === "string") : [];
  for (const h of out.habits) { if (!Array.isArray(h.days)) h.days = [...WEEK]; if (!Array.isArray(h.log)) h.log = []; if (!isObj(h.times)) h.times = {}; }
  out.subjects = out.subjects.filter(x => typeof x.name === "string" && x.name); for (const x of out.subjects) { for (const k of ["marks", "days"]) if (!isObj(x[k])) x[k] = {}; if (!Array.isArray(x.as)) x.as = []; for (const k of ["ims", "start"]) if (!isObj(x[k])) delete x[k]; }
  for (const k in out.body) if (!/^\d{4}-\d\d-\d\d$/.test(k) || !isObj(out.body[k])) delete out.body[k];
  out.hacks = out.hacks.filter(x => typeof x.name === "string" && x.name);
  /* hackathons typed in as plain dates before there was a record of them */
  for (const x of out.mine) if (x.type === "hackathon" && x.title) out.hacks.push({ id: x.id, name: x.title, place: x.venue || "", start: x.start || "", end: x.end || "", deadline: x.deadline || "", finals: "", result: "going", team: "", project: "", prize: "", note: x.note || "", link: x.url || "", at: Date.now() });
  out.mine = out.mine.filter(x => x.type !== "hackathon");
  /* names used before Money was split into food, household and luxury */
  for (const x of out.spend) if (OLD[x.cat]) x.cat = OLD[x.cat];
  for (const k in OLD) if (out.budget.cats[k]) { out.budget.cats[OLD[k]] = (+out.budget.cats[OLD[k]] || 0) + +out.budget.cats[k]; delete out.budget.cats[k]; }
  return out;
}

/* ---------- reading what you type ---------- */
export function parseTime(s) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(s.trim()); if (!m) return null;
  let h = +m[1]; const ap = (m[3] || "").toLowerCase();
  if (h > 23 || +(m[2] || 0) > 59 || (ap && (h > 12 || !h))) return null;
  if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
  return { t: `${pad(h)}:${m[2] || "00"}`, ap, h };
}
const DAYWORD = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?";
const dayIndex = w => DAYS.findIndex(x => x.toLowerCase() === w.toLowerCase().slice(0, 3));
export function parseTask(text, now = new Date()) {
  let s = " " + text.trim().replace(/\s+/g, " ") + " ", due = "", time = "", repeat = [];
  const cut = (re, fn) => { const m = re.exec(s); if (m && fn(m) !== false) s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); };
  cut(/\s(?:at )?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{1,2}:\d{2})(?=\s)/i, m => { const p = parseTime(m[1]); if (!p) return false; time = p.t; });
  /* "at 7" and "7 in the morning": without am or pm, 1 to 7 means afternoon or evening. */
  if (!time) cut(/\s(?:at )?(\d{1,2})(?: o'?clock)? (?:in the |at )(morning|afternoon|evening|night)(?=\s)/i, m => { const p = parseTime(m[1] + (/morn/i.test(m[2]) ? "am" : "pm")); if (!p) return false; time = p.t; });
  if (!time) cut(new RegExp(`\\sat (\\d{1,2})(?: o'?clock)?(?=\\s*$|\\s(?:on|by|this|next|today|tomorrow|tonight|every|daily|${DAYWORD})\\s)`, "i"), m => { const h = +m[1]; if (h > 23 || !h) return false; time = `${pad(h <= 7 ? h + 12 : h)}:00`; });
  cut(/\s(?:every ?day|daily(?=\s*$))(?=\s)/i, () => { repeat = [...WEEK]; });
  if (!repeat.length) cut(/\s(?:every weekday|weekdays|on weekdays)(?=\s)/i, () => { repeat = [1, 2, 3, 4, 5]; });
  if (!repeat.length) cut(new RegExp(`\\severy ((?:${DAYWORD}(?:\\s*(?:,|&|and)?\\s+|(?=\\s)))+)`, "i"), m => { repeat = [...new Set([...m[1].matchAll(new RegExp(DAYWORD, "gi"))].map(x => dayIndex(x[0])))]; });
  if (!repeat.length) {
    const soon = n => ymd(addDays(now, n));
    cut(/\s(?:on |by )?(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)(?:uary|ruary|ch|il|ust|ember|ober|tember)?(?=\s)/i, m => {
      if (due) return false; const mo = MONTHS.findIndex(x => x.toLowerCase() === m[2].toLowerCase().slice(0, 3)); let d = new Date(now.getFullYear(), mo, +m[1]);
      if (d.getMonth() !== mo) return false; if (ymd(d) < ymd(now)) d = new Date(now.getFullYear() + 1, mo, +m[1]); due = ymd(d);
    });
    if (!due) cut(/\s(?:on |by )?(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)(?:uary|ruary|ch|il|ust|ember|ober)? (\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, m => { const r = parseTask(`x ${m[2]} ${m[1]}`, now); if (!r.due) return false; due = r.due; });
    if (!due) cut(/\s(?:on |by )?(?:the )?day after tomorrow(?=\s)/i, () => { due = soon(2); });
    if (!due) cut(/\s(?:by )?(today|tonight|tomorrow|tmrw)(?: (morning|afternoon|evening|night))?(?=\s)/i, m => { due = soon(/^to(day|night)$/i.test(m[1]) ? 0 : 1); });
    if (!due) cut(/\s(?:on |by )(?:the )?(\d{1,2})(?:st|nd|rd|th)(?=\s)/i, m => { let d = new Date(now.getFullYear(), now.getMonth(), +m[1]); if (ymd(d) < ymd(now)) d = new Date(now.getFullYear(), now.getMonth() + 1, +m[1]); if (!+m[1] || d.getDate() !== +m[1]) return false; due = ymd(d); });
    /* A short day name only counts at the start or end, or after on/by/this/next, so "buy sun cream" stays a task. */
    if (!due) cut(new RegExp(`\\s(?:(?:on|by|this|next) ${DAYWORD}|(?:sun|mon|tues|wednes|thurs|fri|satur)day|${DAYWORD}(?=\\s*$))(?=\\s)|^\\s${DAYWORD}(?=\\s)`, "i"), m => { due = soon((dayIndex(m[0].trim().split(" ").pop()) - now.getDay() + 7) % 7); });
  }
  const name = s.replace(/\s+/g, " ").trim();
  if (time && !due && !repeat.length) due = ymd(now);
  return { text: name || text.trim(), due, time, repeat };
}
/* One class per line: "Mon 9:00-10:00 DBMS, Room 204, https://meet.google.com/..." */
export function parseTimetable(text) {
  const out = [], bad = [];
  let day = null;
  for (const raw of text.split("\n")) {
    let s = raw.trim(); if (!s) continue;
    const link = (/https?:\/\/\S+/.exec(s) || [""])[0].replace(/[,;)]+$/, ""); if (link) s = s.replace(link, "").trim();
    const d = /^((?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[\s,/&]*)+):?\s*/i.exec(s);
    if (d) { day = [...d[1].matchAll(/mon|tue|wed|thu|fri|sat|sun/gi)].map(m => dayIndex(m[0])); s = s.slice(d[0].length); if (!s) continue; }
    const r = /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:-|–|to)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/i.exec(s);
    const a = r && parseTime(r[1]), b = r && parseTime(r[2]);
    if (!day || !a || !b) { bad.push(raw.trim()); continue; }
    /* If only one side says am or pm, the other follows it. If neither does, 1 to 7 means afternoon. */
    const as = (p, ap) => `${pad(p.h % 12 + (ap === "pm" ? 12 : 0))}${p.t.slice(2)}`;
    const guess = p => p.h >= 1 && p.h <= 7 ? as(p, "pm") : p.t;
    const start = a.ap ? a.t : b.ap && a.h <= 12 ? (as(a, b.ap) < b.t ? as(a, b.ap) : as(a, "am")) : guess(a);
    const end = b.ap ? b.t : a.ap && b.h <= 12 ? (as(b, a.ap) > start ? as(b, a.ap) : as(b, "pm")) : guess(b);
    const rest = s.replace(r[0], " ").split(/[,|\t]| {2,}/).map(x => x.trim()).filter(Boolean);
    if (!rest.length || mins(end) <= mins(start)) { bad.push(raw.trim()); continue; }
    for (const k of new Set(day)) out.push({ id: uid(), day: k, start, end, name: rest[0].slice(0, 80), room: rest.slice(1).join(", ").slice(0, 80), link: fixUrl(link) || "" });
  }
  return { out, bad };
}
const GUESS = [
  ["Household", /\b(recharge|jio|airtel|wi-?fi|broadband|rent|electricity|bills?|gas|cylinder|maid|laundry|detergent|soap|shampoo|toothpaste|toiletries|cleaning|broom|bulb|battery|bucket|mattress|bedsheet|pillow|furniture|curtains?|utensils?|cooker|repairs?|plumber|electrician|carpenter|household)\b/i],
  ["Luxury", /\b(movies?|netflix|spotify|hotstar|subscription|concert|match tickets?|games?|party|bowling|shoes|sneakers|shirts?|clothes|amazon|flipkart|myntra|jeans|jacket|bag|jersey|shopping|watch|perfume|headphones|earphones|airpods|phone|iphone|laptop|gadget|ps5|gift|salon|haircut|spa|luxury)\b/i],
  ["Food", /\b(chai|tea|coffee|lunch|dinner|breakfast|snacks?|food|momos?|samosa|pizza|burger|maggi|zomato|swiggy|canteen|restaurant|cafe|juice|mess|biryani|roll|groceries|grocery|blinkit|zepto|milk|water)\b/i],
  ["Travel", /\b(metro|auto|uber|ola|rapido|bus|train|flight|petrol|fuel|cab|rickshaw|irctc|toll|parking|hotel)\b/i],
  ["Health", /\b(gym|protein|medicines?|doctor|pharmacy|chemist|supplements?|physio)\b/i],
  ["College", /\b(books?|notes|print(?:out)?s?|xerox|photocopy|stationery|pens?|fees?|exam|course|udemy|project|hackathon)\b/i],
  ["Luxury", /\b(bat|match)\b/i]
];
export const guessCat = note => (GUESS.find(([, re]) => re.test(note)) || ["Other"])[0];
export const MAX_PAISE = 1e10; // ten crore rupees
export const toPaise = v => { const n = Math.round(parseFloat(String(v).replace(/[₹,\s]/g, "")) * 100); return n > 0 && n <= MAX_PAISE ? n : 0; };
export function parseSpend(text, now = new Date()) {
  let s = " " + text.trim().replace(/\s+/g, " ") + " ", date = ymd(now);
  s = s.replace(/\s(yesterday|today)(?=\s)/i, (_, w) => { if (/yes/i.test(w)) date = ymd(addDays(now, -1)); return " "; });
  const all = [...s.matchAll(/(₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(k)\b)?(?:\/-)?\s?(₹|rs\b|rupees\b|bucks\b)?/gi)].map(m => ({ m, amt: Math.round(parseFloat(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1) * 100), marked: !!(m[1] || m[4]) }));
  const pick = all.filter(x => x.marked).concat([...all].sort((a, b) => b.amt - a.amt))[0];
  if (!pick || !(pick.amt > 0) || pick.amt > MAX_PAISE) return null;
  const inward = /^\s*\+/.test(s) || /\b(got|received|salary|stipend|pocket money|refund|cashback|prize)\b/i.test(s);
  let note = (s.slice(0, pick.m.index) + " " + s.slice(pick.m.index + pick.m[0].length)).replace(/^\s*[+-]/, " ").replace(/\s+/g, " ").trim().replace(/^(?:spent |paid |for |on )+/i, "").replace(/ (?:for|on|of)$/i, "");
  const named = CATS.find(c => new RegExp(`(?:^|\\s)${c}$`, "i").test(note));
  const cat = inward ? "Income" : named || guessCat(note);
  if (named && note.length > named.length) note = note.slice(0, -named.length).trim();
  return { amt: pick.amt, dir: inward ? "in" : "out", cat, note: (note || (inward ? "Money in" : cat)).slice(0, 100), date };
}
export function parseWorkout(text) {
  let s = " " + text.trim() + " ", m = 0, km = 0;
  s = s.replace(/\s(\d+(?:\.\d+)?)\s*(?:km|kms|k)(?=\s)/i, (_, n) => { km = +n; return " "; });
  s = s.replace(/\s(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(\d+)\s*(?:minutes?|mins?|m))?(?=\s)/i, (_, h, x) => { m = Math.round(+h * 60) + +(x || 0); return " "; });
  if (!m) s = s.replace(/\s(\d+)\s*(?:minutes?|mins?|m)(?=\s)/i, (_, x) => { m = +x; return " "; });
  const name = s.replace(/\s+/g, " ").trim().replace(/ (?:for|in)$/i, "");
  if (!m && !km) return null;
  return { name: name ? name[0].toUpperCase() + name.slice(1, 80) : km ? "Run" : "Workout", mins: Math.min(m, 1440), km: Math.min(km, 1000) };
}

/* ---------- what is on a given day ---------- */
export const lastDay = x => (x.end || x.start || x.deadline).slice(0, 10);
/* The source's end time runs past the last day of play, so multi-day matches use the dates in the description. */
export function matchEnd(m) {
  const r = /([A-Z][a-z]{2}) (\d+)-(?:([A-Z][a-z]{2}) )?(\d+) (\d{4})/.exec(m.detail || "");
  if (r) return `${r[5]}-${pad(MONTHS.indexOf(r[3] || r[1]) + 1)}-${pad(r[4])}`;
  return m.weekend && m.end ? m.end.slice(0, 10) : m.start.slice(0, 10);
}
/* The cricket you asked for: four leagues, men's internationals, and women's only with India, South Africa, Australia or England. */
const FOUR = /^(India|South Africa|Australia|England) Women$/;
export const wanted = m => {
  const names = (m.teams || []).map(t => t.name || ""); if (/Under-19/.test(names.join() + m.series + m.title) || names.some(n => / A$/.test(n))) return false;
  if (m.cup) return true; if (!m.top) return false; return !(m.women || names.some(n => / Women$/.test(n))) || names.some(n => FOUR.test(n));
};
export const follows = (S, m) => S.settings.sports.includes(m.sport) && !S.hidden[m.id] && (m.sport !== "cricket" || wanted(m)) && (m.sport !== "cricket" || m.india || (m.teams || []).some(t => S.settings.teams.includes(t.name)) || (!S.settings.indiaOnly && !m.cup));
export const matchList = (S, feed, now = new Date()) => feed.matches.filter(m => follows(S, m) && matchEnd(m) >= ymd(now)).sort((a, b) => a.start.localeCompare(b.start));
export const tripPhase = (t, now = new Date()) => !t.start ? "someday" : (t.end || t.start) < ymd(now) ? "past" : t.start <= ymd(now) ? "now" : "next";
export function dayPlan(S, feed, d, now = new Date()) {
  const key = ymd(d), dow = d.getDay(), today = key === ymd(now), out = [];
  for (const c of S.classes) if (c.day === dow && !S.skips[key + c.id])
    out.push({ kind: "class", id: c.id, t: c.start, end: c.end, name: c.name, meta: [c.room, key >= ymd(now) && classHint(S, c.name)].filter(Boolean).join(". "), link: c.link, go: "Join class" });
  for (const c of S.courses) if ((c.days || []).includes(dow))
    out.push({ kind: "course", id: c.id, t: c.time || "", name: c.name, meta: [c.platform, c.next && "Next: " + c.next].filter(Boolean).join(", "), link: c.link, go: "Open course", done: (c.log || []).includes(key), tick: true });
  for (const r of S.routines) if ((r.days || []).includes(dow))
    out.push({ kind: "workout", id: r.id, t: r.time || "", name: r.name, meta: `${r.moves.length} ${r.moves.length === 1 ? "exercise" : "exercises"}`, done: S.workouts.some(w => w.routine === r.id && w.date === key), tick: true, start: today });
  for (const m of matchList(S, feed, now)) if (m.start.slice(0, 10) <= key && matchEnd(m) >= key)
    out.push({ kind: "match", id: m.id, t: m.start.slice(11, 16), name: m.title, meta: [m.series, m.venue].filter(Boolean).join(", "), link: m.url, go: "Scorecard", m });
  for (const x of [...Object.values(S.saved), ...S.mine]) {
    if (x.deadline && x.deadline.slice(0, 10) === key) out.push({ kind: "deadline", id: x.id + "-d", t: x.deadline.slice(11, 16), name: "Register for " + x.title, meta: "Last day", link: x.url, go: "Register" });
    if (x.start && x.start.slice(0, 10) <= key && lastDay({ ...x, end: x.end || x.start }) >= key)
      out.push({ kind: x.type === "test" ? "test" : x.type === "match" ? "game" : "event", id: x.id, t: x.allday || x.start.length < 16 || x.start.slice(0, 10) < key ? "" : x.start.slice(11, 16), name: x.title, meta: x.venue || x.place, link: x.url, go: "Open" });
  }
  for (const x of S.hacks) for (const [at, what] of [[x.start, ""], [x.finals, "Final: "], [x.deadline, "Register for "]]) if (at && (at.slice(0, 10) === key || (!what && x.end && at.slice(0, 10) <= key && x.end >= key)))
    out.push({ kind: at === x.deadline ? "deadline" : "event", id: x.id, t: at.length > 10 && at.slice(0, 10) === key ? at.slice(11, 16) : "", name: what + x.name, meta: at === x.deadline ? "Last day" : (what && x.finalsAt) || x.place, link: x.link, go: "Open", hack: true });
  for (const t of S.trips) for (const p of t.plan || []) if (p.date === key) out.push({ kind: "trip", id: t.id, t: p.time || "", name: p.text, meta: t.place });
  for (const h of S.habits) if (habitDue(h, key)) out.push({ kind: "habit", id: h.id, t: h.time || "", name: h.name, meta: "", done: habitDone(S, h, key), tick: true });
  for (const t of S.trips) if (t.start && t.start <= key && (t.end || t.start) >= key) {
    const n = daysTo(key, dayOf(t.start)) + 1, len = daysTo(t.end || t.start, dayOf(t.start)) + 1;
    out.push({ kind: "trip", id: t.id, t: "", name: t.place, meta: len > 1 ? `Day ${n} of ${len}` : "Day trip" });
  }
  for (const t of S.tasks) {
    const rep = (t.repeat || []).length > 0;
    if (rep ? t.repeat.includes(dow) && key >= (t.since || "") : t.due === key || (today && ((!t.done && (!t.due || t.due < key)) || t.doneOn === key)))
      out.push({ kind: "task", id: t.id, t: t.time || "", name: t.text, repeat: rep, meta: !rep && t.due && t.due < key && !t.done ? "Was due " + nice(t.due) : "", done: rep ? (t.log || []).includes(key) : t.done, tick: true });
  }
  return out.sort((a, b) => (a.t || "99").localeCompare(b.t || "99"));
}
export function upNext(S, feed, now = new Date()) {
  for (let i = 0; i < 8; i++) {
    const d = addDays(now, i);
    for (const x of dayPlan(S, feed, d, now)) {
      if (!x.t || x.done || (x.m && x.m.start.slice(0, 10) !== ymd(d))) continue;
      const at = new Date(d); at.setHours(+x.t.slice(0, 2), +x.t.slice(3), 0, 0);
      const until = Math.ceil((at - now) / 6e4);
      if (until > 0) return { ...x, until, d };
      if (x.end && mins(x.end) > now.getHours() * 60 + now.getMinutes()) return { ...x, until, d, now: true };
    }
  }
}

/* Splits "finish OS assignment, gym at 6, then call mom" into separate tasks. */
/* Speech has no commas, so a new "and" + something to do starts a new task. "Read and write chapter 3" stays whole. */
const DOING = "add|apply|ask|attend|book|bring|buy|call|charge|check|clean|collect|complete|cook|do|download|draft|drop|email|exercise|finish|fix|get|give|go|gym|learn|mail|make|meet|message|order|pack|pay|pick|practice|practise|prepare|print|register|remind|renew|return|revise|send|solve|start|study|submit|take|text|update|upload|visit|wake|wash|watch|i have|i need|i want|i got|i spent|i paid|i slept|i did|i worked|i walked|i ran|i went|i've|i'll|i am|i'm|my|there is|there's|spent|paid|slept|walked|also";
/* What speech recognition often writes down, put right: "10 a m", "6 p.m.", "by milk", "spend 200". */
export const tidySpeech = t => t.replace(/(\d)\s*(?:or |o )?([ap])\.?\s?m\b\.?/gi, "$1 $2m").replace(/[.?!]+$/, "").replace(/\s+/g, " ").trim().replace(/^(?:um+|uh+|ok(?:ay)?|so|and|then|also|hey|please)[, ]+(?=\S)/i, "").replace(/(^|\band )by (?!\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow|the end|next|then|now|noon|midnight|evening|morning)/gi, "$1buy ").replace(/^spend (?=(?:rs\.? ?|₹ ?|rupees )?\d)/i, "spent ");
export const splitSpoken = text => splitTasks(text).flatMap(l => { const out = []; let rest = l; for (;;) { const m = new RegExp(`^(\\S+\\s+\\S.*?)\\s+and\\s+(?:then\\s+|also\\s+)?(?=(?:${DOING})\\b)`, "i").exec(rest); if (!m) break; out.push(m[1]); rest = rest.slice(m[0].length); } return [...out, rest]; }).map(x => x.trim()).filter(Boolean);
export const splitTasks = text => text.split(/\n|;|,\s+(?:and\s+)?(?:then\s+)?|\s+(?:and\s+)?then\s+/i).map(x => x.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, "").replace(/^\s*(?:and|also)\s+/i, "").replace(/[.\s]+$/, "").trim()).filter(Boolean).slice(0, 40);

/* ---------- habits ---------- */
export const habitDue = (h, key) => key >= (h.since || "") && (h.days || WEEK).includes(dayOf(key).getDay());
/* A linked habit ticks itself from what the rest of the app already knows about that day. */
export const LINKS = {
  workout: ["Log a workout", (S, k) => S.workouts.some(w => w.date === k)],
  study: ["Finish a lesson or study a course", (S, k) => S.courses.some(c => (c.log || []).includes(k))],
  steps: ["Reach my steps goal", (S, k) => (+S.body[k]?.steps || 0) >= (+S.plan.steps || 8000)],
  sleep: ["Sleep 7 hours or more", (S, k) => (+S.body[k]?.sleep?.asleep || 0) >= 420],
  tasks: ["Finish every task due that day", (S, k) => { const l = S.tasks.filter(t => (t.repeat || []).length ? t.repeat.includes(dayOf(k).getDay()) && k >= (t.since || "") : t.due === k); return l.length > 0 && l.every(t => (t.repeat || []).length ? (t.log || []).includes(k) : t.done); }]
};
export const habitDone = (S, h, key) => (h.log || []).includes(key) || !!(LINKS[h.link] && LINKS[h.link][1](S, key));
export function habitStreak(S, h, now = new Date()) {
  let run = 0, best = 0, cur = 0; const days = Math.min(730, Math.max(0, -daysTo(h.since || ymd(now), now)) + 1);
  for (let i = days - 1; i >= 0; i--) { const k = ymd(addDays(now, -i)); if (!habitDue(h, k)) continue; if (habitDone(S, h, k)) { run++; best = Math.max(best, run); } else if (i) run = 0; }
  cur = run; return { now: cur, best };
}
/* How many of the habits due on a day were done. */
export function habitDay(S, key) { const due = S.habits.filter(h => habitDue(h, key)); return { due: due.length, done: due.filter(h => habitDone(S, h, key)).length }; }
export function habitRate(S, h, from, to) { let due = 0, done = 0; for (let d = dayOf(from); ymd(d) <= to; d = addDays(d, 1)) { const k = ymd(d); if (habitDue(h, k)) { due++; if (habitDone(S, h, k)) done++; } } return { due, done }; }

/* ---------- what your entries show ---------- */
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const minuteOf = at => { const d = new Date(at); return d.getHours() * 60 + d.getMinutes(); };
const hourText = m => clock(`${pad(Math.floor(Math.round(m / 30) * 30 / 60) % 24)}:${pad(Math.round(m / 30) * 30 % 60)}`);
const roundTime = m => { const r = Math.round(m / 30) * 30; return `${pad(Math.floor(r / 60) % 24)}:${pad(r % 60)}`; };
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const PLURAL = d => LONG[d] + "s";
/* Weekdays you do something on most weeks, and the time you usually do it. Needs two weeks of entries. */
export function rhythm(dates, times, now = new Date()) {
  const from = ymd(addDays(now, -56)), seen = [...new Set(dates)].filter(d => d >= from && d <= ymd(now)).sort(); if (seen.length < 4) return null;
  const weeks = Math.min(8, Math.floor(-daysTo(seen[0], now) / 7) + 1); if (weeks < 2) return null;
  const n = Array(7).fill(0); for (const d of seen) n[dayOf(d).getDay()]++;
  const days = WEEK.filter(d => n[d] >= 2 && n[d] / weeks >= .6), mid = times.length >= 4 ? median(times) : null, near = mid === null ? 0 : times.filter(t => Math.abs(t - mid) <= 90).length / times.length;
  return days.length ? { days, weeks, count: seen.length, time: near >= .6 ? mid : null } : null;
}
export function learn(S, now = new Date()) {
  const out = [], from = ymd(addDays(now, -56)), add = (id, text, from, act) => { if (!S.dismissed[id]) out.push({ id, text, from, act }); };
  const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  const say = (r, what) => `You usually ${what} on ${r.days.length === 7 ? "every day" : list(r.days.map(PLURAL))}${r.time !== null ? `, around ${hourText(r.time)}` : ""}.`.replace("on every day", "every day");
  const w = rhythm(S.workouts.map(x => x.date), S.workouts.filter(x => x.at && ymd(new Date(x.at)) === x.date).map(x => minuteOf(x.at)), now);
  if (w) add("workout-" + w.days.join(""), say(w, "work out"), `${w.count} workouts over ${w.weeks} weeks`, S.habits.some(h => h.link === "workout" && same(h.days, w.days)) ? null : { label: "Make it a habit", habit: { name: "Work out", days: w.days, time: w.time === null ? "" : roundTime(w.time), link: "workout" } });
  const st = rhythm(S.courses.flatMap(c => c.log || []), [], now);
  if (st) add("study-" + st.days.join(""), say(st, "study your courses"), `${st.count} days over ${st.weeks} weeks`, S.habits.some(h => h.link === "study") ? null : { label: "Make it a habit", habit: { name: "Study a course", days: st.days, time: "", link: "study" } });
  /* the same one-off task typed again and again */
  const by = new Map(); for (const t of S.tasks) if (!(t.repeat || []).length) { const d = t.due || t.doneOn, k = t.text.toLowerCase().trim(); if (d && d >= from) by.set(k, { name: t.text, dates: new Set([...(by.get(k)?.dates || []), d]) }); }
  for (const [k, v] of by) if (v.dates.size >= 3 && !S.habits.some(h => h.name.toLowerCase() === k)) { const days = WEEK.filter(d => [...v.dates].some(x => dayOf(x).getDay() === d)); add("task-" + k, `You've added "${v.name}" ${v.dates.size} times.`, "your tasks from the last 8 weeks", { label: "Make it a habit", habit: { name: v.name, days: days.length > 4 ? [...WEEK] : days, time: "", link: "" } }); }
  /* spending */
  const spent = S.spend.filter(x => x.dir === "out" && x.date >= ymd(addDays(now, -27)) && x.date <= ymd(now)), notes = new Map(); for (const x of spent) { const k = x.note.toLowerCase(), n = notes.get(k) || { name: x.note, n: 0, amt: 0 }; n.n++; n.amt += x.amt; notes.set(k, n); }
  const often = [...notes.values()].filter(x => x.n >= 8).sort((a, b) => b.amt - a.amt)[0]; if (often) add("often-" + often.name.toLowerCase(), `${often.name[0].toUpperCase() + often.name.slice(1)}: ${often.n} times in 4 weeks, ${rupees(often.amt)} in all.`, "your spending", { label: "Set a limit", go: "budget" });
  const first = spent.map(x => x.date).sort()[0]; if (spent.length >= 12 && first && -daysTo(first, now) >= 20) { const t = Array(7).fill(0); for (const x of spent) t[dayOf(x.date).getDay()] += x.amt; const all = sum(t, x => x), top = t.indexOf(Math.max(...t)); if (t[top] / all >= .28) add("day-" + top, `${LONG[top]} is your biggest spending day, about ${rupees(Math.round(t[top] / 4 / 100) * 100)} each time.`, `${spent.length} entries over 4 weeks`, null); }
  for (const h of S.habits) {
    const n = Array(7).fill(0), d = Array(7).fill(0), a = h.since > from ? h.since : from; for (let x = dayOf(a); ymd(x) < ymd(now); x = addDays(x, 1)) { const k = ymd(x); if (habitDue(h, k)) { n[x.getDay()]++; if (habitDone(S, h, k)) d[x.getDay()]++; } }
    const tot = sum(n, x => x), hit = sum(d, x => x);
    if (tot >= 14 && hit / tot >= .5 && h.days.length > 1) { const worst = WEEK.filter(x => n[x] >= 3).sort((x, y) => d[x] / n[x] - d[y] / n[y])[0]; if (worst !== undefined && d[worst] / n[worst] <= .34) add(`miss-${h.id}-${worst}`, `You often miss "${h.name}" on ${PLURAL(worst)}.`, `${d[worst]} of ${n[worst]} done`, { label: `Take ${PLURAL(worst)} off`, off: { id: h.id, day: worst } }); }
    const ts = Object.values(h.times || {}).slice(-20); if (!h.time && ts.length >= 5) { const mid = median(ts); if (ts.filter(t => Math.abs(t - mid) <= 60).length / ts.length >= .6) add("time-" + h.id, `You usually do "${h.name}" around ${hourText(mid)}.`, `the last ${ts.length} times`, { label: "Remind me then", time: { id: h.id, t: roundTime(mid) } }); }
  }
  return out;
}

/* ---------- where to watch cricket in India ---------- */
export const APPS = { hotstar: ["JioHotstar", "https://www.hotstar.com/in/sports/cricket"], sony: ["Sony LIV", "https://www.sonyliv.com/custompage/sports-2245"], fancode: ["FanCode", "https://www.fancode.com/cricket"] };
/* Every series on the list was checked on 26 December 2026. The host country decides, except that JioHotstar also has India's own tours of South Africa. */
const HOSTS = { India: ["hotstar", "Star Sports", 1], "South Africa": ["fancode", "", 1], Australia: ["fancode", "Eurosport", 1], England: ["sony", "Sony Sports", 1], "New Zealand": ["sony", "Sony Sports", 1], "West Indies": ["fancode", "", 1], Ireland: ["fancode", "", 1], Zimbabwe: ["fancode", "", 0], Afghanistan: ["fancode", "", 0], "Sri Lanka": ["", "", 0], Bangladesh: ["", "", 0], Pakistan: ["", "", 0] };
export function watchIn(m) {
  const s = m.series || "", make = (app, tv, sure, more = "") => ({ key: app, app: app ? APPS[app][0] : "", url: app ? APPS[app][1] : "", tv, sure: !!sure, more });
  if (/Asia Cup/i.test(s)) return make("sony", "Sony Sports", 1);
  if (/Indian Premier League|Women's Premier League/i.test(s)) return make("hotstar", "Star Sports", 1);
  if (/^SA20/i.test(s)) return make("hotstar", "Star Sports", 1);
  if (/Big Bash/i.test(s)) return /chennai|india/i.test(m.venue || "") ? make("hotstar", "Star Sports", 1) : make("fancode", "Eurosport", 1, /\bfinal\b/i.test(m.detail || "") && !/semi|qualifier|eliminator/i.test(m.detail) ? "The final is on JioHotstar and Star Sports too." : "");
  if (/^ICC |World Cup|Champions Trophy/i.test(s)) return /qualif|league 2|play-off/i.test(s) ? make("", "", 0) : make("hotstar", "Star Sports", 1);
  if (/^India(?: Women)? tour of South Africa/i.test(s)) return make("hotstar", "Star Sports", 1);
  const host = (/ tour (?:of|to) (?:the )?([A-Z][A-Za-z ]+?)(?: \d{4}|$)/.exec(s) || [])[1], h = HOSTS[(host || "").replace(/ Women$/, "")];
  if (!h) return make("", "", 0);
  return make(h[0], h[1], h[2], host === "India" ? "India's home matches are also free on DD Sports with DD Free Dish." : "");
}

/* ---------- money, kept in paise so sums are exact ---------- */
const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const INR2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
export const rupees = p => (p % 100 ? INR2 : INR).format(p / 100);
const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);
export function monthMoney(S, month, now = new Date()) {
  const list = S.spend.filter(x => x.date.slice(0, 7) === month), out = list.filter(x => x.dir === "out");
  const size = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(), current = month === ym(now), spent = sum(out, x => x.amt), left = S.budget.total - spent;
  const daysLeft = current ? size - now.getDate() + 1 : 0;
  return {
    list: list.sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)), spent, came: sum(list.filter(x => x.dir === "in"), x => x.amt), left, daysLeft,
    perDay: daysLeft && left > 0 ? Math.floor(left / daysLeft / 100) * 100 : 0,
    cats: CATS.map(c => ({ cat: c, amt: sum(out.filter(x => x.cat === c), x => x.amt), cap: +S.budget.cats[c] || 0 })).filter(c => c.amt || c.cap).sort((a, b) => b.amt - a.amt),
    kinds: KINDS.map(([id, name, cats]) => { const mine = out.filter(x => kindOf(x.cat) === id); return { id, name, cats, list: mine, amt: sum(mine, x => x.amt), cap: sum(cats, c => +S.budget.cats[c] || 0) }; }),
    days: Array.from({ length: size }, (_, i) => { const date = `${month}-${pad(i + 1)}`; return { date, amt: sum(out.filter(x => x.date === date), x => x.amt), kinds: Object.fromEntries(KINDS.map(k => [k[0], sum(out.filter(x => x.date === date && kindOf(x.cat) === k[0]), x => x.amt)])) }; })
  };
}
/* A cell starting with = + - @ would run as a formula in Excel, so it gets a leading quote. */
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const spendCsv = S => ["Date,Type,Category,Note,Amount (INR)", ...[...S.spend].sort((a, b) => a.date.localeCompare(b.date)).map(x => [x.date, x.dir === "in" ? "Money in" : "Spent", x.cat, x.note].map(cell).join(",") + "," + (x.amt / 100).toFixed(2))].join("\r\n") + "\r\n";

/* ---------- fitness ---------- */
export function fitWeek(S, d = new Date()) {
  const a = weekStart(d), from = ymd(a), to = ymd(addDays(a, 6)), list = S.workouts.filter(w => w.date >= from && w.date <= to);
  return { from, count: list.length, mins: sum(list, w => w.mins), km: Math.round(sum(list, w => w.km) * 10) / 10, days: WEEK.map((_, i) => { const k = ymd(addDays(a, i)); return { date: k, n: list.filter(w => w.date === k).length }; }) };
}
export const weeksBack = (S, n, now = new Date()) => Array.from({ length: n }, (_, i) => fitWeek(S, addDays(now, -7 * (n - 1 - i))));
/* Weeks in a row that reached the goal. This week only counts once it is reached. */
export function weekStreak(S, now = new Date()) {
  let n = 0, d = now;
  if (fitWeek(S, d).count >= S.fitGoal) n++;
  for (d = addDays(d, -7); n < 520 && fitWeek(S, d).count >= S.fitGoal; d = addDays(d, -7)) n++;
  return n;
}
export function bests(S) {
  const top = {};
  for (const w of [...S.workouts].sort((a, b) => a.date.localeCompare(b.date))) for (const m of w.moves || []) for (const s of m.sets) {
    const k = m.name.toLowerCase(), b = top[k];
    if (s.reps && (!b || s.kg > b.kg || (s.kg === b.kg && s.reps > b.reps))) top[k] = { name: m.name, kg: s.kg || 0, reps: s.reps, date: w.date };
  }
  return Object.values(top).sort((a, b) => b.kg - a.kg || b.reps - a.reps);
}
/* What you did last time for this exercise, to fill in the next session. */
export const lastSets = (S, name) => { for (const w of [...S.workouts].sort((a, b) => b.date.localeCompare(a.date))) { const m = (w.moves || []).find(m => m.name.toLowerCase() === name.toLowerCase()); if (m) return m.sets; } return []; };

/* ---------- one day of moving, sleeping and weighing, put together ---------- */
export const secsOf = w => (w.did || []).reduce((a, x) => a + (+x.secs || 0), 0);
export function dayRecord(S, key) {
  const b = S.body[key] || {}, w = S.workouts.filter(x => x.date === key), on = l => l.find(x => x.date === key), h = habitDay(S, key);
  const r = { key, workouts: w, mins: sum(w, x => x.mins), km: Math.round((sum(w, x => x.km) || 0) * 10) / 10, moves: sum(w, x => (x.did || []).length + (x.moves || []).length), steps: +b.steps || 0, walked: +b.km || 0, kcal: +b.kcal || 0, rhr: +b.rhr || 0, active: +b.active || 0, sleep: b.sleep?.asleep ? b.sleep : null, kg: on(S.weights)?.kg || 0, cm: on(S.waists)?.cm || 0, habits: h, band: !!b.band };
  r.any = !!(w.length || r.steps || r.sleep || r.kg || r.cm); return r;
}
/* Change in weight per week over the last four weeks, from a straight line through the points. Needs two weeks of them. */
export function pace(list, k, now = new Date()) {
  const from = ymd(addDays(now, -28)), p = list.filter(x => x.date >= from && x.date <= ymd(now)).map(x => [daysTo(x.date, now), x[k]]); if (p.length < 3) return null;
  const xs = p.map(q => q[0]); if (Math.max(...xs) - Math.min(...xs) < 13) return null;
  const mx = sum(p, q => q[0]) / p.length, my = sum(p, q => q[1]) / p.length, d = sum(p, q => (q[0] - mx) ** 2); return Math.round(7 * sum(p, q => (q[0] - mx) * (q[1] - my)) / d * 100) / 100;
}

/* ---------- hackathons you took part in ---------- */
export const RESULTS = [["going", "Signed up"], ["part", "Took part"], ["final", "Reached the final"], ["won", "Won or placed"]];
export const hackCount = S => { const did = S.hacks.filter(x => x.result !== "going"); return { did: did.length, finals: did.filter(x => ["final", "won"].includes(x.result)).length, won: did.filter(x => x.result === "won").length, going: S.hacks.length - did.length }; };
export const hackSort = S => [...S.hacks].sort((a, b) => (b.finals || b.end || b.start || "0").localeCompare(a.finals || a.end || a.start || "0"));

/* ---------- calendar file, so reminders arrive when the app is closed ---------- */
const icsText = s => String(s || "").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
const stamp = d => d.toISOString().replace(/[-:]|\.\d+/g, "");
function fold(line) { // lines may be at most 75 bytes
  const enc = new TextEncoder(), out = []; let cur = "", size = 0;
  for (const ch of line) { const n = enc.encode(ch).length; if (size + n > 73) { out.push(cur); cur = " "; size = 1; } cur += ch; size += n; }
  return [...out, cur].join("\r\n");
}
export function icsFile(events, remind = 10) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Raghav//EN"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@raghav-app`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`, `SUMMARY:${icsText(e.title)}`);
    if (e.place) lines.push(`LOCATION:${icsText(e.place)}`);
    if (safeUrl(e.url)) lines.push(`URL:${e.url}`, `DESCRIPTION:${icsText(e.url)}`);
    if (e.weekly) lines.push("RRULE:FREQ=WEEKLY;COUNT=20");
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:-PT${remind}M`, "END:VALARM", "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

/* ---------- wallpaper order: every photo once before any repeats ---------- */
export function nextWall(pool, deck, last) {
  let left = (deck || []).filter(id => pool.includes(id));
  if (!left.length) {
    left = [...pool]; for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    if (left.length > 1 && left[0] === last) left.push(left.shift());
  }
  return { id: left[0], deck: left.slice(1) };
}

/* ---------- colour ---------- */
/* Finds the photo's main hue and a second one well apart from it, as angles on the OKLCH wheel. */
export function toneOf(px) {
  const bins = new Array(36).fill(0), lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  for (let i = 0; i < px.length; i += 4) {
    const r = lin(px[i]), g = lin(px[i + 1]), b = lin(px[i + 2]), l = Math.cbrt(.4122 * r + .5363 * g + .0514 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b);
    const A = 1.978 * l - 2.4286 * m + .4506 * s, B = .0259 * l + .7828 * m - .8087 * s, c = Math.hypot(A, B);
    if (c > .02) bins[Math.floor(((Math.atan2(B, A) * 180 / Math.PI + 360) % 360) / 10) % 36] += c;
  }
  const smooth = bins.map((v, i) => v + .6 * (bins[(i + 35) % 36] + bins[(i + 1) % 36])), top = smooth.indexOf(Math.max(...smooth));
  if (!smooth[top]) return { h: 250, h2: 300 };
  const far = smooth.map((v, i) => { const d = Math.abs(i - top); return Math.min(d, 36 - d) >= 7 ? v : 0; }), two = Math.max(...far) > smooth[top] * .04 ? far.indexOf(Math.max(...far)) : (top + 9) % 36;
  return { h: top * 10 + 5, h2: two * 10 + 5 };
}

/* How much to darken a photo so white text on its left and middle stays readable: bright snow a lot, a night match hardly. */
export function dimming(px, w, h) {
  const v = []; for (let y = Math.floor(h * .15); y < h * .85; y++) for (let x = Math.floor(w * .1); x < w * .72; x++) { const i = (y * w + x) * 4; v.push((.2126 * px[i] + .7152 * px[i + 1] + .0722 * px[i + 2]) / 255); }
  v.sort((a, b) => a - b); return Math.round(Math.max(.44, Math.min(.88, .46 / (v[Math.floor(v.length * .95)] || .01))) * 100) / 100;
}
/* Daylight screens take their tint from the photo (never a muddy yellow-green). Dark screens stay smoked grey, and
   only their accent follows the photo: gold against blue skies, coral for sunsets, green for forests and outfields. */
const muddy = h => h > 62 && h < 152;
export const palette = ({ h, h2 }) => { const base = !muddy(h) ? h : !muddy(h2) ? h2 : 168; return { base, accent: h, second: base === h2 ? (h2 + 40) % 360 : h2, warm: h >= 105 && h < 175 ? 145 : h < 48 || h >= 330 ? 38 : 80 }; };

/* ---------- words to search a photo for ---------- */
const PICS = [[/\b(northern lights|aurora)\b/i, "aurora borealis"], [/\bdharam(?:shala|sala)\b/i, "Dharamshala cricket stadium"], [/\b(world cup|ipl|test match|play a test|cricket match|india play|stadium|eden gardens|lord'?s)\b/i, "cricket stadium"], [/\bhackathon\b/i, "hackathon"], [/\b(six ?pack|abs|gym|muscle|bench press|bodybuilding)\b/i, "weight training gym"], [/\b(course|degree|cgpa|gpa|exam|semester)\b/i, "university library students"], [/\b(job|internship|startup|company|placement)\b/i, "modern office"], [/\b(coding|programming|app|website|open source)\b/i, "computer programming"], [/\b(bike|motorcycle|motorbike|royal enfield)\b.*\b(ladakh|leh|spiti)\b/i, "Khardung La"], [/\bbooks?\b/i, "bookshelf library"], [/\b(drive|driving)\b/i, "mountain road driving"], [/\bcook/i, "cooking Indian food"], [/\b(road ?trip)\b/i, "mountain road"], [/\bstars?\b|milky way/i, "Milky Way night sky"], [/\bhot air balloon/i, "hot air balloon"], [/\bbungee/i, "bungee jumping"], [/\bparaglid/i, "paragliding"], [/\bpiano\b/i, "piano"], [/\bguitar\b/i, "guitar"]];
const FILLER = new Set("i want wanna would like to go going visit see watch learn try do doing make build win buy get finish complete read run play attend take have be become own meet experience explore spend travel a an the my our one two some new this next year in at on for with and of from by into day days trip tour holiday vacation once twice friends family solo alone time all real live perfect proper own first ever at least full whole again someday 2025 2026 2027 2028".split(" "));
/* "Go skydiving in Dubai" gives ["skydiving Dubai", "Dubai", "skydiving"]: the closest match first, then looser ones. */
export function photoWords(text) {
  const all = String(text).replace(/[^\p{L}\p{N}' -]/gu, " ").split(/\s+/).filter(Boolean), keep = all.filter(w => !FILLER.has(w.toLowerCase()) && !/^\d+$/.test(w)).slice(0, 5), out = [], known = PICS.find(([re]) => re.test(text));
  if (known) out.push(known[1]); if (keep.length) out.push(keep.join(" "));
  const names = keep.filter(w => w !== all[0] && /^\p{Lu}/u.test(w)); if (names.length && names.length < keep.length) out.push(names.join(" "));
  const rest = keep.filter(w => !names.includes(w)).sort((a, b) => b.length - a.length)[0]; if (rest && keep.length > 1) out.push(rest);
  return [...new Set(out.length ? out : [all.slice(0, 5).join(" ")])].filter(Boolean).slice(0, 3);
}

/* ---------- everything you did, newest first ---------- */
export function activityLog(S) {
  const out = [], /* `open` is the dialog a row leads to */
    add = (date, group, icon, text, meta, open, id, at) => { if (date) out.push({ date, group, icon, text, meta: meta || "", open, id, at: at || 0 }); };
  for (const w of S.workouts) add(w.date, "fitness", "workout", w.name, [w.mins && gap(w.mins), w.km && `${w.km} km`, ((w.moves || []).length + (w.did || []).length) && `${(w.moves || []).length + (w.did || []).length} ${(w.moves || []).length + (w.did || []).length === 1 ? "exercise" : "exercises"}`].filter(Boolean).join(", "), "workout", w.id, w.at);
  for (const w of S.weights) add(w.date, "fitness", "weight", `Weighed ${w.kg} kg`, "", "", w.id, w.at);
  for (const w of S.waists) add(w.date, "fitness", "weight", `Waist ${w.cm} cm`, "", "", w.id, w.at);
  for (const x of S.hacks) if (x.result !== "going") add((x.finals || x.end || x.start || "").slice(0, 10), "hacks", "hackathons", x.name, [RESULTS.find(r => r[0] === x.result)?.[1], x.prize].filter(Boolean).join(", "), "hack", x.id);
  for (const x of S.spend) add(x.date, "money", x.dir === "in" ? "income" : "money", x.note, `${x.dir === "in" ? "+" : ""}${rupees(x.amt)}, ${x.cat}`, "spend", x.id, x.at);
  for (const t of S.tasks) { if (t.done) add(t.doneOn, "tasks", "task", t.text, "Task done", "task", t.id); for (const d of t.log || []) if ((t.repeat || []).length) add(d, "tasks", "repeat", t.text, "Repeating task done", "task", t.id); }
  for (const c of S.courses) for (const d of c.log || []) add(d, "study", "course", c.name, "Studied", "course", c.id);
  for (const x of S.subjects) for (const [k, v] of Object.entries(x.marks)) if (v) add(k.slice(0, 10), "study", "class", x.name, "Attended", "subject", x.id);
  for (const h of S.habits) for (const d of h.log || []) add(d, "habits", "habit", h.name, "Habit done", "habit", h.id);
  for (const b of S.bucket) add(b.done, "tasks", "bucket", b.text, "Off the bucket list", "wish", b.id);
  for (const t of S.trips) if (t.start && t.start <= ymd(new Date())) add(t.start, "travel", "trip", t.place, span(t.start, t.end), "trip-open", t.id);
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
}
