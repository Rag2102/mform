/* Turns a spoken or typed sentence into one action. It only decides; app.js does the work.
   Returns { act, data, say } or, when something is missing, { form, data, say }. */
import { DAYS, LONG, MONTHS, WEEK, CATS, ymd, ym, dayOf, addDays, daysTo, when, nice, clock, gap, rupees, span, parseTask, parseSpend, parseWorkout, parseTimetable, guessCat, toPaise, dayPlan, upNext, monthMoney, fitWeek, matchList, tripPhase, kindOf, KINDS, hackCount, hackSort, RESULTS } from "./lib.js";
import { least, standing, overall, pc, advice, byRisk, subjectOf, marksIn, attendOn } from "./register.js";

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUMWORD = Object.keys(ONES).join("|") + "|hundred|thousand";
/* "two hundred fifty rupees" to "250 rupees". A lone "one" is left alone unless a unit follows. */
export function digits(s) {
  s = s.replace(/\bhalf an hour\b/gi, "30 min").replace(/\b(?:an|one) hour and a half\b/gi, "90 min").replace(/\b(?:an|one) hour\b/gi, "1 hour").replace(/\ba (hundred|thousand)\b/gi, "one $1");
  return s.replace(new RegExp(`\\b(?:${NUMWORD})(?:(?:[ -]| and )(?:${NUMWORD}))*\\b`, "gi"), (run, at, all) => {
    const words = run.toLowerCase().split(/[ -]/).filter(w => w !== "and");
    if (words.length === 1 && words[0] === "one" && !/^\s*(?:hours?|hrs?|min|km|kilomet|rupee|kg)/i.test(all.slice(at + run.length))) return run;
    let total = 0, part = 0;
    for (const w of words) { if (w === "thousand") { total += (part || 1) * 1000; part = 0; } else if (w === "hundred") part = (part || 1) * 100; else part += ONES[w]; }
    return String(total + part);
  });
}
export const tidy = raw => digits(raw.trim().replace(/[.!?]+$/, "").replace(/\b([ap])\.\s?m\b\.?/gi, "$1m").replace(/(\d)\.(\d\d)\s?(am|pm)/gi, "$1:$2$3").replace(/[’‘]/g, "'").replace(/\s+/g, " "))
  .replace(/^(?:(?:hey|hi|ok|okay|please|so|and|uh|um)\s*,?\s+)+/i, "").replace(/^can you (?:please )?/i, "").replace(/\s+please$/i, "").replace(/\bkilomet(?:er|re)s?\b/gi, "km").replace(/\bkilos?(?:grams?)?\b/gi, "kg");

const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const PLACES = { today: /^(today|home|my day|schedule|dashboard)$/, calendar: /^(calendar|month)$/, tasks: /^(tasks?|to ?do(?: list)?|to-do(?: list)?)$/, college: /^(college|timetable|time table|classes|courses?|tests|exams|attendance)$/, fitness: /^(fitness|workouts?|gym|exercise|health)$/, money: /^(money|spending|expenses|budget|savings|wallet|finance)$/, habits: /^(habits?|habit tracker|streaks?)$/, cricket: /^(cricket|live cricket|scores?|scorecards?|commentary|live match(?:es)?|ipl|bbl|big bash(?: league)?|wpl|sa20|sa 20)$/, sports: /^(sports?|matches|football|f1|formula 1)$/, hackathons: /^(?:hackathons?|hackathon record|record of hackathons|hackathons? i (?:did|took part in))$/, travel: /^(travel|trips?|travelling|photos|favourite photos)$/, bucket: /^(bucket list|bucket|goals)$/, activity: /^(activity|moves|history|log)$/ };
const COLOURS = [["photo", /\b(match the wallpaper|wallpaper|photo|normal|default|original|automatic)\b/, "the wallpaper's"], ["saffron", /\b(saffron|orange|amber|yellow)\b/], ["outfield", /\b(outfield|green)\b/], ["lagoon", /\b(lagoon|teal|turquoise|aqua|sea ?green|cyan)\b/], ["rose", /\b(rose|red|pink)\b/], ["orchid", /\b(orchid|purple|violet|magenta)\b/], ["graphite", /\b(graphite|gr[ae]y|black|dark|silver)\b/], ["daylight", /\b(daylight|light|white|bright)\b/]];
const place = s => Object.keys(PLACES).find(k => PLACES[k].test(s.toLowerCase().trim()));
const STOP = new Set("a an the my is was for to of on in and i it done as class classes lecture task lesson".split(" "));
const words = s => s.toLowerCase().replace(/(\w)-(?=\w)/g, "$1").replace(/[^\p{L}\p{N} ]/gu, " ").split(" ").filter(w => w && !STOP.has(w));
/* The item sharing the most words with what was said, if at least half of the spoken words match. */
export function closest(list, said, name = x => x.name) {
  const w = words(said); if (!w.length) return null;
  let best = null, top = 0;
  for (const x of list) { const have = words(name(x)), hit = w.filter(a => have.some(b => a === b || (a.length > 3 && b.startsWith(a)) || (b.length > 3 && a.startsWith(b)))).length / w.length; if (hit > top) { top = hit; best = x; } }
  return top >= .5 ? best : null;
}
const listDay = (S, feed, d, now) => {
  const p = dayPlan(S, feed, d, now).filter(x => !x.done), n = daysTo(ymd(d), now), label = n >= 0 && n < 2 ? when(n) : nice(ymd(d));
  if (!p.length) return `Nothing left ${n === 0 ? "today" : n === 1 ? "tomorrow" : "on " + label}.`;
  const said = p.slice(0, 6).map(x => x.name + (x.t ? " at " + clock(x.t) : "")).join(", ");
  return `${label}: ${said}${p.length > 6 ? `, and ${p.length - 6} more` : ""}.`;
};

function question(t, S, feed, now) {
  const l = t.toLowerCase(), cat = CATS.find(c => new RegExp(`\\b${c}\\b`, "i").test(l)), say = s => ({ act: "answer", say: s });
  const prev = /last month/.test(l), month = ym(prev ? new Date(now.getFullYear(), now.getMonth() - 1, 1) : now), m = monthMoney(S, month, now), label = prev ? "last month" : "this month";
  if (/owes? me/.test(l) || /do i owe/.test(l)) {
    const dir = /do i owe/.test(l) ? "me" : "them", open = S.owed.filter(o => !o.settled && o.dir === dir);
    return say(open.length ? open.map(o => dir === "me" ? `You owe ${o.who} ${rupees(o.amt)}` : `${o.who} owes you ${rupees(o.amt)}`).join(". ") + "." : dir === "me" ? "You don't owe anyone." : "Nobody owes you money.");
  }
  if (/\b(left|remaining|budget)\b/.test(l) && !/\b(?:days|time)\b/.test(l)) return say(!S.budget.total ? "You haven't set a monthly budget yet. Set one in Money." : m.left >= 0 ? `You have ${rupees(m.left)} left ${label}${m.perDay ? `, about ${rupees(m.perDay)} a day` : ""}.` : `You are ${rupees(-m.left)} over budget ${label}.`);
  if (/\b(spent|spend|spending|expenses?)\b/.test(l)) {
    if (/today|yesterday/.test(l)) { const d = ymd(addDays(now, /yesterday/.test(l) ? -1 : 0)); return say(`You spent ${rupees(S.spend.filter(x => x.dir === "out" && x.date === d).reduce((a, x) => a + x.amt, 0))} ${/yesterday/.test(l) ? "yesterday" : "today"}.`); }
    const amt = cat ? (m.cats.find(c => c.cat === cat) || { amt: 0 }).amt : m.spent; return say(`You spent ${rupees(amt)}${cat ? " on " + cat.toLowerCase() : ""} ${label}.`);
  }
  if (/\bhackathons?\b/.test(l) && /\b(how many|my|have i|did i|won|finals?|take part|taken part)\b/.test(l) && !/^when/.test(l)) { const c = hackCount(S); return say(c.did ? `You've taken part in ${c.did}, reached ${c.finals} ${c.finals === 1 ? "final" : "finals"} and won ${c.won}.` : "Nothing on your hackathon record yet."); }
  if (/\b(sleep|slept)\b/.test(l)) { const k = Object.keys(S.body).filter(k => S.body[k].sleep?.asleep).sort().pop(); return say(k ? `${k === ymd(now) ? "Last night" : "On " + nice(k)} you slept ${gap(S.body[k].sleep.asleep)}.` : "No sleep recorded yet."); }
  if (/\bsteps?\b/.test(l)) { const d = ymd(addDays(now, /yesterday/.test(l) ? -1 : 0)), n = S.body[d]?.steps; return say(n ? `${n.toLocaleString("en-IN")} steps ${/yesterday/.test(l) ? "yesterday" : "today"}.` : "No steps recorded for that day."); }
  if (/work ?outs?|worked out|exercise|\bgym\b/.test(l)) { const w = fitWeek(S, now); return say(`${w.count} of ${S.fitGoal} workouts this week, ${gap(w.mins)} in total.`); }
  if (/\bmatch(?:es)?\b/.test(l) || /\bplay(?:ing)?\b/.test(l)) {
    const all = [...matchList(S, feed, now), ...S.mine.filter(x => x.type === "match" && x.start && x.start.slice(0, 10) >= ymd(now))].sort((a, b) => a.start.localeCompare(b.start));
    const day = parseTask("x " + l.replace(/^.*?(today|tonight|tomorrow)/, "$1"), now).due, on = /today|tonight|tomorrow/.test(l) ? all.filter(x => x.start.slice(0, 10) === day) : all, x = on[0];
    return say(x ? `${x.title}, ${daysTo(x.start, now) > 1 ? nice(x.start) : when(daysTo(x.start, now)).toLowerCase()}${x.start.length > 10 ? " at " + clock(x.start.slice(11, 16)) : ""}${x.venue ? `, ${x.venue}` : ""}.` : "No match found.");
  }
  if (/\btrips?\b/.test(l)) { const x = S.trips.filter(x => ["now", "next"].includes(tripPhase(x, now))).sort((a, b) => a.start.localeCompare(b.start))[0]; return say(x ? `${x.place}, ${span(x.start, x.end)}. ${when(daysTo(x.start, now))}.` : "No trip planned yet."); }
  if (/\bnext\b/.test(l) && !/week|month/.test(l)) { const n = upNext(S, feed, now); return say(n ? `${n.name}${n.now ? `, on now until ${clock(n.end)}` : n.until < 1440 ? ` in ${gap(n.until)}` : `, ${nice(ymd(n.d))} at ${clock(n.t)}`}${n.meta ? `. ${n.meta}` : ""}.` : "Nothing timed in the next week."); }
  if (/^when\b/.test(l)) {
    const x = closest([...S.hacks.flatMap(h => [h.finals && { title: h.name + " final finals", start: h.finals }, h.start && { title: h.name, start: h.start }].filter(Boolean)), ...S.mine, ...Object.values(S.saved), ...S.tasks.filter(t => t.due && !t.done).map(t => ({ title: t.text, start: t.due }))], l.replace(/^when(?:'s| is| are| do i have)?/, ""), x => x.title);
    if (x) { const at = x.start || x.deadline; return say(`${x.title}: ${nice(at)}${at.length > 10 ? " at " + clock(at.slice(11, 16)) : ""}, ${when(daysTo(at, now)).toLowerCase()}.`); }
  }
  const d = parseTask("x " + l, now).due;
  if (d || /\b(today|plan|schedule|day)\b/.test(l)) return say(listDay(S, feed, d ? dayOf(d) : now, now));
  return null;
}

const AMT = "(?:₹|rs\\.? ?|rupees ?)?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?: ?(?:rs|rupees|bucks|₹))?";
const FUTURE = /^(?:remind me|i (?:have|need|want|must|should) to|i'?ll|i will|add (?:a )?task|to ?do)\b/i;

/* "I took part in HackDelhi", "reached the finals of HackDelhi", "HackDelhi final on 12 January", "we won HackDelhi, 2nd place" */
function hacking(t, plan, S, now) {
  const said = /\bhack(?:athon)?s?\b|\bhack[a-z]*\b|\bcodeathon|\bideathon/i.test(t), done = (list, s) => closest(list, s); let m;
  if (/^(?:remind me|i (?:have|need|want|must|should) to)\b/i.test(t) || /₹|\brs\b|\brupees?\b|\bspent\b|\bpaid\b/i.test(t) || /\b(revise|study|prepare|prep|register|book|buy|submit)\b/i.test(t) && !/\bregistered\b/i.test(t) || plan.repeat.length) return null;
  const clean = s => s.trim().replace(/\b(?:the |my |our )?(?:grand )?finals?\b.*$/i, "").replace(/^(?:and |but )?(?:i|we)(?:'ve|'m|'re| have| am| are| just)?\s+/i, "").replace(/^(?:(?:in|at|of|for)\s+)?(?:a|an|the|my|our)\s+/i, "").replace(/\s+(?:is|on|at|for|in|of|and|with|yesterday|today)$/i, "").replace(/\s+/g, " ").trim();
  const back = plan.due && plan.due > ymd(now) ? `${+plan.due.slice(0, 4) - 1}${plan.due.slice(4)}` : plan.due, latest = hackSort(S).find(h => ["going", "part"].includes(h.result)) || hackSort(S)[0];
  const put = (name, set, say) => { const it = /^(?:it|that|this)?$/i.test(name) ? latest : null, old = it || (words(name).length ? done(S.hacks, name) : null); if (!old && (!said || !name || /^(?:it|that|this|hackathon)$/i.test(name))) return !said ? null : { form: "hack", data: set, say: "Which hackathon was it?" }; const n = old ? old.name : cap(name); return { act: "hack", data: old ? { id: old.id, ...set } : { name: n, ...set }, say: say(n) }; };
  const text = plan.text;
  if ((m = /^(?:i|we)?(?:'ve| have)?\s*(?:just )?(?:won|came (?:first|second|third|1st|2nd|3rd)|(?:got|placed|finished) (?:the )?(?:first|second|third|1st|2nd|3rd))(?: (?:prize|place|position))?(?: (?:in|at|of))?(?: the| a)?\s*(.*)$/i.exec(text))) {
    const p = /\b(first|second|third|1st|2nd|3rd)\b/i.exec(text), prize = p ? { first: "1st place", "1st": "1st place", second: "2nd place", "2nd": "2nd place", third: "3rd place", "3rd": "3rd place" }[p[1].toLowerCase()] : "", name = clean(m[1].replace(/\b(?:first|second|third|1st|2nd|3rd) (?:prize|place|position)\b(?: (?:in|at|of))?/i, ""));
    return put(name, { result: "won", ...(prize ? { prize } : {}) }, n => `Well done. ${n} is on your record as ${prize ? prize : "won"}.`);
  }
  if ((m = /\b(?:reached|made it (?:in)?to|got (?:in)?to|qualified for|selected for|through to|in|into) (?:the )?(?:grand )?finals?(?: round)?(?: (?:of|in|at|for))?(?: the)?\s*(.*)$/i.exec(text)) && (said || S.hacks.length)) return put(clean(m[1]), { result: "final", ...(plan.due ? { finals: plan.due + (plan.time ? "T" + plan.time : "") } : {}) }, n => `${n}: you reached the final${plan.due ? `, on ${nice(plan.due)}` : ""}. Well done.`);
  if (plan.due && ((m = /^(?:the )?(?:grand )?finals? (?:of|for) (?:the )?(.+?)(?: is| are)?$/i.exec(text)) || (m = /^(.+?)(?:'s)? (?:grand )?finals?(?: (?:is|are|will be))?$/i.exec(text)))) { const old = done(S.hacks, clean(m[1])); if (old || said) return put(clean(m[1]), { result: "final", finals: plan.due + (plan.time ? "T" + plan.time : "") }, n => `Final of ${n}: ${nice(plan.due)}${plan.time ? " at " + clock(plan.time) : ""}.`); }
  if ((m = /\b(?:took part|participated|competed|taken part|have been) in (?:the |a )?(.+)$/i.exec(text)) || (said && (m = /\b(?:attended|did|finished|completed) (?:the |a )?(.+)$/i.exec(text)))) return put(clean(m[1]), { result: "part", ...(back ? { start: back } : {}) }, n => `${n} is on your record.`) || (said ? null : /\b(took part|participated|competed) in\b/i.test(t) ? { act: "hack", data: { name: cap(clean(m[1])), result: "part", ...(back ? { start: back } : {}) }, say: `${cap(clean(m[1]))} is on your record.` } : null);
  if (said && (m = /\b(?:signed up|registered|applied|taking part|participating|competing) (?:for|in|to) (?:the |a )?(.+)$/i.exec(text))) return put(clean(m[1]), { result: "going", ...(plan.due ? { start: plan.due } : {}) }, n => `Signed up for ${n}${plan.due ? `, ${nice(plan.due)}` : ""}.`);
  if (/\bhackathon\b/i.test(t) && !/\b(finish|build|work on|make|open|find|look)\b/i.test(t)) { const name = cap(clean(text.replace(/^(?:there(?:'s| is)|i(?:'ve| have)?(?: got)?|we have|add|schedule|a|an|my|the)\s+/i, "").replace(/^(?:a|an|my|the)\s+/i, "").replace(/\b(?:is |are )?(?:scheduled|coming up|happening)\b.*$/i, ""))) || "Hackathon"; return plan.due ? { act: "hack", data: { name, result: "going", start: plan.due }, say: `${name}, ${daysTo(plan.due, now) > 1 ? nice(plan.due) : when(daysTo(plan.due, now)).toLowerCase()}.` } : { form: "hack", data: { name: /^hackathon$/i.test(name) ? "" : name, result: "going" }, say: "When is it? Pick the date." }; }
  return null;
}

/* Which subject, or which class on the timetable, was named. */
const byName = (S, said) => { const x = subjectOf(S, said); if (x) return { x, name: x.name }; const names = [...new Set(S.classes.map(c => c.name))].map(name => ({ name })), c = subjectOf({ subjects: names }, said); return c ? { cls: c.name, name: c.name } : null; };
const NOTCLASS = /\b(homework|assignments?|deadlines?|tests?|exams?|quiz(?:zes)?|viva|calls?|bus|train|metro|flight|work ?outs?|gym|meetings?|match(?:es)?|trip|lunch|dinner|breakfast|hackathons?|part\b.*\bin|project|submission|registration)\b/i;
const WENT = /^(?:i(?:'ve| have| was| am|'m)?\s+)?(?:just |also )?(attended|went to|was present (?:in|for|at)|present (?:in|for|at)|been to|sat (?:in|through))\s+(.+)$/i, CUT = /^(?:i(?:'ve| have| was| am|'m)?\s+)?(?:just |also )?(missed|bunked|skipped|cut|was absent (?:in|for|from|at)|absent (?:in|for|from|at)|did(?:n't| not) (?:go to|attend|make it to)|could(?:n't| not) (?:go to|attend|make it to)|wasn't in)\s+(.+)$/i;
/* "I attended DBMS", "missed physics yesterday", "bunked all my classes", "attended DCS and signals" */
function attending(t, S, now) {
  if (!S.subjects.length && !S.classes.length || NOTCLASS.test(t) || /^(?:remind|add|i (?:have|need|want|must|should) to)\b/i.test(t)) return null;
  const a = WENT.exec(t), b = !a && CUT.exec(t); if (!a && !b) return null; const v = a ? 1 : 0, p = parseTask((a || b)[2], now), key = ymd(now), wd = /\b(?:on |last )?(sun|mon|tue|wed|thu|fri|sat)[a-z]*day\b/i.exec(t);
  /* a weekday here means the last one, not the next */
  const day = /\bday before yesterday\b/i.test(t) ? ymd(addDays(now, -2)) : /\byesterday\b/i.test(t) ? ymd(addDays(now, -1)) : /\btoday\b/i.test(t) || !p.due ? key : wd ? ymd(addDays(now, -((now.getDay() - DAYS.findIndex(d => d.toLowerCase() === wd[1].toLowerCase()) + 7) % 7))) : p.due;
  let rest = p.text.replace(/\b(day before yesterday|yesterday|today|this morning|this afternoon|last|again)\b/gi, " ").replace(/^(?:my|the|a|an)\s+/i, "").replace(/\s+/g, " ").trim(), n = 1; const num = /^([2-4]) /.exec(rest); if (num) { n = +num[1]; rest = rest.slice(2); }
  const when1 = day === key ? "" : day === ymd(addDays(now, -1)) ? " yesterday" : ` on ${nice(day)}`, verb = v ? "Attended" : "Missed", hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (/^(?:(?:all|every|each|any)(?: of)?\b.*\b(?:class(?:es)?|lectures?|them)|(?:class(?:es)?|lectures?|college)|everything)$/i.test(rest)) {
    if (day > key) return { act: "answer", say: "You can mark a class once it has started." };
    const all = S.classes.filter(c => c.day === dayOf(day).getDay() && !S.skips[day + c.id]), on = all.filter(c => day < key || c.start <= hhmm); if (!all.length) return { act: "answer", say: `There are no classes on your timetable${when1 || " today"}.` }; if (!on.length) return { act: "answer", say: "None of today's classes has started yet." };
    return { act: "attend", data: { day, v, items: on.map(c => ({ id: c.id })) }, say: `${verb} ${on.length === 1 ? on[0].name : `all ${on.length} classes`}${when1}.` };
  }
  const whole = byName(S, rest), hits = whole ? [whole] : rest.split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/i).map(s => byName(S, s)); if (!hits.length || hits.some(h => !h)) return /\b(class|classes|lecture|lab|tutorial)\b/i.test(rest) ? { act: "answer", say: `I couldn't tell which subject that is. Say it the way it's written in College.` } : null;
  if (day > key) return { act: "answer", say: "You can mark a class once it has started." };
  const known = hits.filter(h => h.x?.ims && marksIn(h.x.days[day]).length); if (known.length) { const m = marksIn(known[0].x.days[day]); return { act: "answer", say: `IMS already has ${known[0].name}${when1 || " today"}, as ${m.every(Boolean) ? "attended" : m.some(Boolean) ? "partly attended" : "missed"}.` }; }
  const items = hits.flatMap(h => Array.from({ length: hits.length === 1 ? n : 1 }, () => h.x ? { sub: h.x.id } : { cls: h.cls })), one = hits.length === 1 && hits[0].x, tryout = one && structuredClone({ ...S, subjects: [one] }); if (one) attendOn(tryout, { day, v, items });
  return { act: "attend", data: { day, v, items }, say: `${verb} ${items.length > 1 && hits.length === 1 ? `${items.length} ${hits[0].name} classes` : hits.map(h => h.name).join(" and ")}${when1}.${one ? ` ${advice(standing(tryout, tryout.subjects[0]))}.` : ""}` };
}
/* "What's my attendance", "how many classes can I miss in DBMS", "can I bunk physics tomorrow", "which subjects are low" */
function attendance(t, S) {
  const l = t.toLowerCase(), say = s => ({ act: "answer", say: s }), bunk = /\b(?:can|could|should|may) i (?:still )?(?:miss|skip|bunk|cut|leave)\b/.test(l), many = /\bhow many\b.*\b(?:miss|skip|bunk|leaves?|attend)\b/.test(l), low = /\b(?:which|what|any) subjects?\b.*\b(?:low|below|short|danger|risk|under)\b|\bam i (?:short|low|below)\b/.test(l), asks = /\battendance\b/.test(l);
  if (!(bunk || many || low || asks) || /\b(meals?|lunch|gym|work ?outs?|steps?|match|days?)\b/.test(l) && !asks && !/\bclass(?:es)?\b/.test(l)) return null;
  const list = byRisk(S).filter(x => x.r.t), rest = l.replace(/[?.!]/g, " ").replace(/\b(what(?:'s| is| are)?|how(?:'s| is| many| much)?|which|can|could|should|may|still|do|does|is|am|my|the|i|me|tell|show|miss|skip|bunk|cut|leave|leaves|attend|need|have|has|to|more|class(?:es)?|lectures?|attendance|percentage|percent|in|for|of|now|right|today|tomorrow|next|one|total|overall|subjects?|low|below|short|take|get|back|there|any|are|with|under|at|risk|danger)\b/g, " ").replace(/\d+ ?%?/g, " ").replace(/\s+/g, " ").trim();
  if (!list.length) return say("There's no attendance yet. Bring it in from IMS on College, or mark your classes as they happen.");
  if (rest) { const h = byName(S, rest), x = h?.x; if (x) { const r = standing(S, x); return say(!r.t ? `No classes counted yet in ${x.name}.` : bunk ? `${r.miss ? "Yes" : "Better not"}. ${x.name} is at ${pc(r.pct)}. ${advice(r)}.` : `${x.name}: ${pc(r.pct)}, ${r.p} of ${r.t}. ${advice(r)}.`); } if (bunk && !asks) return null; if (h) return say(`No classes counted yet in ${h.name}.`); return say(`I couldn't tell which subject that is. Say it the way it's written in College.`); }
  const bad = list.filter(x => x.r.need), m = least(S);
  if (low) return say(bad.length ? `Below ${m}%: ${bad.map(x => `${x.x.name} at ${pc(x.r.pct)}`).join(", ")}.` : `None. Every subject is at ${m}% or above.`);
  if (bunk || many) return say(`${list.slice(0, 6).map(x => `${x.x.name}: ${x.r.miss || "none"}`).join(", ")}.${bad.length ? ` ${bad.length === 1 ? "One is" : `${bad.length} are`} already below ${m}%.` : ""}`);
  return say(`${pc(overall(S).pct)} in all. ${bad.length ? `Below ${m}%: ${bad.map(x => `${x.x.name} at ${pc(x.r.pct)}`).join(", ")}.` : `Every subject is at ${m}% or above.`}`);
}

export function understand(raw, S, feed, now = new Date()) {
  const t = tidy(raw), l = t.toLowerCase(); let m;
  if (!t) return { act: "none", say: "Say or type something first." };
  if (/^(?:plan my day|ask me(?: my tasks)?|what should i do today)$/.test(l)) return { act: "ask", say: "What tasks do you have today?" };
  if (/^(undo|cancel that|scratch that|never ?mind)(?: that| it)?$/.test(l)) return { act: "undo", say: "Undone." };
  if (/\b(?:change|next|new|switch|another)\b.*\b(?:wallpaper|background)\b/.test(l)) return { act: "wall", say: "New wallpaper." };
  if (/^match the (?:wallpaper|photo)(?:'s)?(?: colou?rs?)?$/.test(l) || /\b(?:colou?rs?|theme|look)\b/.test(l) && /\b(?:change|make|set|switch|use|turn|put|go)\b/.test(l) || /^(?:make (?:it|the app|everything)|switch to|use) (?:the )?(?:saffron|orange|green|outfield|lagoon|teal|rose|pink|red|orchid|purple|graphite|gr[ae]y|daylight|light|dark)(?: (?:mode|theme|one))?$/.test(l)) {
    const c = COLOURS.slice(1).find(c => c[1].test(l)) || COLOURS.find(c => c[1].test(l)); if (c) return { act: "look", data: { k: c[0] }, say: `Colours changed to ${c[2] || c[0]}.` };
    if (/\bcolou?rs?|theme\b/.test(l) && !/\bhabit\b/.test(l)) return { act: "answer", say: "Say one of these: saffron, outfield, lagoon, rose, orchid, graphite, daylight, or match the wallpaper." };
  }
  if ((m = /^(?:open|show|go to|take me to|switch to|see)(?: me)?(?: my| the)? (.+?)(?: section| page| tab| screen)?$/.exec(l)) && place(m[1])) {
    const p = place(m[1]), cup = /^(ipl|bbl|big bash|wpl|sa ?20)/i.exec(m[1]); if (/record|i did|i took|\bmy hackathons?\b/.test(l) && p === "hackathons") return { act: "go", data: p, item: "record", say: "Here is your hackathon record." }; return { act: "go", data: p, ...(cup ? { cup: /^i/i.test(cup[1]) ? "ipl" : /^b/i.test(cup[1]) ? "bbl" : /^w/i.test(cup[1]) ? "wpl" : "sa20" } : {}), say: `Here is ${cup ? cup[1].toUpperCase() : p === "bucket" ? "your bucket list" : p}.` };
  }
  if ((m = /^(?:open|show|go to|see)(?: me)?(?: my)? (food|household|luxury)(?: (?:expenses?|spending|money))?$/.exec(l))) return { act: "go", data: "money", item: m[1], say: `Here is your ${m[1]} spending.` };
  const went = attending(t, S, now); if (went) return went;
  if (/^(?:what|how|which|can|could|should|may|am i|tell me|show me|my|do i|any)\b/.test(l) || /\?\s*$/.test(raw)) { const q = attendance(t, S); if (q) return q; }
  if (/^(?:what|when|who|how|do i|does|is there|are there|am i|have i|which|tell me|show me)\b/.test(l) || (/\?\s*$/.test(raw) && !/\d/.test(l))) { const q = question(t, S, feed, now); return q || { act: "answer", say: "I can answer about your day, attendance, matches, tests, trips, spending and workouts." }; }

  if ((m = /^(?:add|start|create|make|new|track)(?: a| an| my)?(?: new)? habit(?: of| to| for|:|,)? (.+)$/i.exec(t) || /^(?:add|track|start) (.+?) (?:as a|as my|to my) habits?$/i.exec(t))) {
    const p = parseTask(m[1], now), name = cap(p.text), link = /\b(work ?out|gym|exercise)\b/i.test(name) ? "workout" : /\bstudy\b.*\bcourse/i.test(name) ? "study" : "";
    return { act: "habit", data: { name, days: p.repeat.length ? p.repeat : [...WEEK], time: p.time, link }, say: `New habit: ${name}, ${p.repeat.length && p.repeat.length < 7 ? "every " + WEEK.filter(d => p.repeat.includes(d)).map(d => DAYS[d]).join(", ") : "every day"}${p.time ? " at " + clock(p.time) : ""}.` };
  }
  if ((m = /^(?:add |put )?(.+?) (?:to|on|in|into) (?:my |the )?bucket ?list$/i.exec(t) || /^(?:add to )?(?:my )?bucket ?list[:,]? (.+)$/i.exec(t))) return { act: "bucket", data: { text: cap(m[1]) }, say: `Added to your bucket list: ${cap(m[1])}.` };

  /* who owes whom */
  const why = /\bfor (.+)$/i.exec(t), note = why ? why[1] : "", bare = why ? t.slice(0, why.index).trim() : t;
  const owe = (who, amt, dir) => { amt = toPaise(amt); who = cap(who.trim()); return amt && who ? { act: "owed", data: { who, amt, dir, note }, say: dir === "them" ? `${who} owes you ${rupees(amt)}.` : `You owe ${who} ${rupees(amt)}.` } : null; };
  if ((m = new RegExp(`^(.+?) owes me ${AMT}$`, "i").exec(bare)) || (m = new RegExp(`^i (?:lent|gave) (?!${AMT})(.+?) ${AMT}$`, "i").exec(bare))) { const r = owe(m[1] || m[2], m[m.length - 1], "them"); if (r) return r; }
  if ((m = new RegExp(`^i? ?(?:lent) ${AMT} to (.+)$`, "i").exec(bare))) { const r = owe(m[2], m[1], "them"); if (r) return r; }
  if ((m = new RegExp(`^i owe (.+?) ${AMT}$`, "i").exec(bare))) { const r = owe(m[1], m[2], "me"); if (r) return r; }
  if ((m = new RegExp(`^i? ?borrowed ${AMT} from (.+)$`, "i").exec(bare))) { const r = owe(m[2], m[1], "me"); if (r) return r; }

  /* sleep, steps, waist, and starting a guided workout */
  if ((m = /^(?:please )?(?:start|begin|let'?s (?:do|start)|do) (?:my |the |a |today'?s )*(.*?)\s*(?:workout|session|exercises?|circuit|routine|training)(?: now)?$/i.exec(t)) && !S.routines.some(r => m[1] && r.name.toLowerCase().includes(m[1].toLowerCase()))) {
    const w = m[1].toLowerCase(), id = /belly|abs?\b|stomach|quick/.test(w) ? "belly" : /core/.test(w) ? "core" : /strength|full/.test(w) ? "strength" : /interval|hiit|cardio/.test(w) ? "intervals" : /stretch/.test(w) ? "stretch" : ""; if (id || /^(?:guided|today'?s|fitness|)$/.test(w)) return { act: "session", data: { id }, say: "Starting. Get ready." }; }
  const onDay = /\byesterday\b/i.test(t) ? ymd(addDays(now, -1)) : ymd(now), dayWord = onDay === ymd(now) ? "" : " for yesterday";
  if (/\b(slept|sleep was|hours? of sleep|hours? sleep)\b/i.test(t) && !FUTURE.test(t)) {
    const hhmm = (h, mm, ap) => { h = +h % 24; if (ap) h = h % 12 + (/p/i.test(ap) ? 12 : 0); return `${String(h).padStart(2, "0")}:${mm || "00"}`; };
    if ((m = /(?:from |at )(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*(?:to|till|until|-|and woke up at|woke up at)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?/i.exec(t))) { const from = hhmm(m[1], m[2], m[3] || (+m[1] >= 8 && +m[1] < 12 ? "pm" : +m[1] === 12 ? "am" : "")), to = hhmm(m[4], m[5], m[6]), at = s => +s.slice(0, 2) * 60 + +s.slice(3), asleep = (at(to) - at(from) + 1440) % 1440; if (asleep >= 30) return { act: "body", data: { date: onDay, sleep: { from, to, asleep } }, say: `Sleep saved${dayWord}: ${gap(asleep)}.` }; }
    if ((m = /(\d+(?:\.\d+)?)(\s+and a half)?\s*(?:hours?|hrs?|h)\b(?:\s*(?:and )?(half|\d+)\s*(?:min(?:ute)?s?)?)?/i.exec(t))) { const asleep = Math.round(+m[1] * 60) + (m[2] || m[3] === "half" ? 30 : +(m[3] || 0)); if (asleep >= 30 && asleep <= 1200) return { act: "body", data: { date: onDay, sleep: { asleep } }, say: `Sleep saved${dayWord}: ${gap(asleep)}.` }; }
  }
  if ((m = /\b(\d[\d,]*(?:\.\d)?)\s*(k|thousand)?\s*steps\b/i.exec(t) || /\bsteps\b\D{0,12}(\d[\d,]*)(k)?/i.exec(t)) && !FUTURE.test(t) && !/\bevery\b/i.test(t)) { const steps = Math.round(+m[1].replace(/,/g, "") * (m[2] ? 1000 : 1)); if (steps >= 50 && steps <= 200000) return { act: "body", data: { date: onDay, steps }, say: `${steps.toLocaleString("en-IN")} steps saved${dayWord}.` }; }
  if ((m = /\bwaist (?:is |was |size |measures? |today |now )*(\d+(?:\.\d+)?)\s*(inch(?:es)?|in\b|"|cms?|centimet(?:er|re)s?)?/i.exec(t))) { const v = +m[1], inch = /^(in|")/i.test(m[2] || "") || (!m[2] && v < 55), cm = Math.round(v * (inch ? 25.4 : 10)) / 10; if (cm >= 40 && cm <= 250) return { act: "waist", data: { cm }, say: `Waist saved: ${cm} cm.` }; }
  if ((m = /\b(?:my )?(?:body ?)?weight (?:is |was |today is |today )?(\d+(?:\.\d+)?)|\bi (?:now )?weigh (\d+(?:\.\d+)?)/i.exec(t))) { const kg = +(m[1] || m[2]); if (kg >= 20 && kg <= 400) return { act: "weight", data: { kg }, say: `Weight saved: ${kg} kg.` }; }

  /* a class that is off */
  if (/\b(cancel+ed|no|cancel)\b/i.test(t) && /\b(class|classes|lectures?|college|cancel+ed)\b/i.test(t)) {
    const d = parseTask(t, now).due || ymd(now), list = S.classes.filter(c => c.day === dayOf(d).getDay() && !S.skips[d + c.id]);
    const rest = t.replace(/\b(cancel+ed|cancel|no|is|are|was|got|has been|today|tomorrow|class(?:es)?|lectures?|college|my|the|there)\b/gi, " ").trim(), one = words(rest).length ? closest(list, rest) : null, hit = words(rest).length ? (one ? [one] : []) : list;
    if (hit.length) return { act: "skip", data: { day: d, ids: hit.map(c => c.id) }, say: `${hit.length > 1 ? `${hit.length} classes` : hit[0].name} removed for ${when(daysTo(d, now)).toLowerCase()}.` };
    if (/\bclass|lecture/i.test(t)) return { act: "answer", say: "I couldn't find that class in your timetable." };
  }
  /* a weekly class */
  if (/\bclass(?:es)?\b/i.test(t) && /\bevery\b/i.test(t) && /\d\s*(?:am|pm)?\s*(?:-|to)\s*\d/i.test(t)) {
    const time = /(?:from |at )?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i.exec(t), days = [...t.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi)].map(x => x[0]);
    const name = cap(t.replace(time[0], " ").replace(/\b(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi, " ").replace(/\b(add|a|an|my|i have|class(?:es)?|every|on|and|from|is|weekday)\b/gi, " ").replace(/\s+/g, " ").trim()) || "Class";
    const r = parseTimetable(`${(/weekday|every ?day/i.test(t) ? DAYS.slice(1, 6) : days).join(" ")} ${time[1]}-${time[2]} ${name}`);
    if (r.out.length) return { act: "classes", data: r.out, say: `${name} added, ${r.out.map(c => LONG[c.day]).join(" and ")}, ${clock(r.out[0].start)} to ${clock(r.out[0].end)}.` };
  }

  const plan = parseTask(t, now), future = plan.due > ymd(now) || plan.repeat.length > 0 || (plan.time && plan.due === ymd(now) && plan.time > `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);

  /* tests, exams and matches you type in yourself */
  const money = /(₹|\brs\b|\brupees?\b|\bbucks\b|\bspent\b|\bpaid\b|\bbought\b|\breceived\b|\bgot \d|\bpocket money\b|\bsalary\b|\bstipend\b|\bcashback\b|\brefund\b)/i.test(t) && /\d/.test(t) && !FUTURE.test(t);
  const title = (s, fallback) => cap(s.replace(/^(?:remind me (?:about|of|that)|there(?:'s| is)|i(?:'ve| have)?(?: got)?|we have|add|schedule|my|this|the|a|an)\s+/i, "").replace(/^(?:i have|a|an|my|the|this)\s+/i, "").replace(/\b(?:is |are |has been |was )?(?:scheduled|coming up|happening|going to be)\b.*$/i, "").replace(/\s+(?:is|on|at|for|of|will be)$/i, "").replace(/\s+/g, " ").trim()) || fallback;
  const own = (type, fallback) => {
    const name = title(plan.text, fallback), when1 = plan.due && plan.due + (plan.time ? "T" + plan.time : "");
    return when1 ? { act: "own", data: { type, title: name, start: when1 }, say: `${name}, ${daysTo(plan.due, now) > 1 ? nice(plan.due) : when(daysTo(plan.due, now)).toLowerCase()}${plan.time ? " at " + clock(plan.time) : ""}.` } : { form: "own", data: { type, title: name }, say: `When is it? Pick a date for ${name}.` };
  };
  /* the hackathon record: taking part, the final, and how it ended */
  const hack = hacking(t, plan, S, now); if (hack) return hack;
  const past = /\b(played|watched|gave|finished|did|worked|ran|won|lost)\b/i.test(t);
  const study = /\b(revise|study|prepare|prep|learn|practi[cs]e for|register|book|buy|submit)\b/i.test(t);
  if (!money && !past && !study && !plan.repeat.length && !/^remind me to\b/i.test(t)) {
    if (/\b(class test|unit test|test|exam|quiz|viva|mid ?-?sems?|end ?-?sems?|practical|presentation)s?\b/i.test(t) && !/\btest match\b|\bmatch\b/i.test(t)) return own("test", "Test");
    if (/\b(match|tournament)\b/i.test(t) || (/\bgame\b/i.test(t) && future)) return own("match", "Match");
  }
  /* trips */
  if (!money && ((m = /\b(?:trip|holiday|vacation|travell?ing|flying) (?:to )?(.+)$/i.exec(t)) || (m = /\bgoing to (.+ from .+ to .+)$/i.exec(t))) && !/^(?:remind|mark|tick|(?:i(?:'ve| have)? )?(?:just )?(?:finished|completed|done|did))\b/i.test(t)) {
    const r = /^(.*?)\s*(?:from |on )?(\d{1,2}(?:st|nd|rd|th)?(?: of)?(?: [a-z]{3,9})?|[a-z]{3,9} \d{1,2}(?:st|nd|rd|th)?) (?:to|till|until|-) (\d{1,2}(?:st|nd|rd|th)?(?: of)? [a-z]{3,9}|[a-z]{3,9} \d{1,2}(?:st|nd|rd|th)?)$/i.exec(m[1]);
    let where, a = "", b = "";
    if (r) { b = parseTask("x " + r[3], now).due; const mo = /[a-z]{3,9}/i.exec(r[3].replace(/\d+(?:st|nd|rd|th)/i, "").replace(/\bof\b/, "")), first = /[a-z]{3,}/i.test(r[2].replace(/\d+(?:st|nd|rd|th)/i, "").replace(/\bof\b/, "")) ? r[2] : `${parseInt(r[2], 10)} ${mo ? mo[0] : ""}`; a = parseTask("x " + first, now).due; where = r[1]; }
    else { const p = parseTask(m[1], now); a = p.due; where = p.text; }
    if (a && b && b < a) b = "";
    where = cap(where.replace(/^(?:to|the) /i, "").replace(/ (?:from|on|in)$/i, "").trim());
    if (where && where.length <= 60) return { act: "trip", data: { place: where, start: a, end: b || a }, say: a ? `Trip to ${where}, ${span(a, b)}.` : `Trip to ${where} added. Add dates when you know them.` };
  }
  if (money) { const p = parseSpend(t.replace(/^i (?:have |just )?/i, "").replace(/^just /i, "").replace(/\bbought\b/i, " ").replace(/\b(spent|paid)\b/i, " ").trim(), now); if (p) return { act: "spend", data: p, say: `${rupees(p.amt)} ${p.dir === "in" ? "added to money in" : `spent, ${p.note}, under ${p.cat}`}.` }; }

  /* workouts already done */
  const MOVE = /\b(work(?:ed|ing)? ?out|workout|exercised?|gym|ran|run(?:ning)?|jog(?:ged|ging)?|walk(?:ed|ing)?|cycl(?:ed|ing)|swam|swim(?:ming)?|yoga|cardio|leg day|chest day|push day|pull day|played (?:cricket|football|badminton|basketball|tennis|volleyball|table tennis|kabaddi|squash|hockey))\b/i;
  const REPS = /\b(\d{1,4}) (push[ -]?ups?|pull[ -]?ups?|sit[ -]?ups?|squats?|crunches|burpees?|lunges|chin[ -]?ups?)\b/i;
  if (!FUTURE.test(t) && !future && (MOVE.test(t) || REPS.test(t))) {
    const date = /\byesterday\b/i.test(t) ? ymd(addDays(now, -1)) : ymd(now), on = date === ymd(now) ? "" : " yesterday";
    const reps = REPS.exec(t); if (reps) { const n = cap(reps[2].toLowerCase()); return { act: "workout", data: { name: n, date, mins: 0, km: 0, moves: [{ name: n, sets: [{ reps: +reps[1], kg: 0 }] }] }, say: `Logged ${reps[1]} ${n.toLowerCase()}${on}.` }; }
    const w = parseWorkout(t.replace(/\b(yesterday|today|this morning|this evening|tonight)\b/gi, " ").replace(/\s+/g, " "));
    let name = (w ? w.name : t).replace(/^(?:i(?:'ve| have)? )?(?:just |also )?(?:did |went (?:to |for )?|finished |completed |played |hit )?(?:a |an |the |some |my )?/i, "").trim();
    const verb = { ran: "Run", run: "Run", running: "Run", jogged: "Jog", walked: "Walk", cycled: "Cycling", swam: "Swim", "worked out": "Workout", workout: "Workout", exercised: "Workout", "work out": "Workout" };
    const key = Object.keys(verb).find(k => name.toLowerCase().startsWith(k)); if (key) name = verb[key] + (key === "workout" || key === "worked out" ? "" : name.slice(key.length).replace(/^ (?:for|about|around)$/i, "")); 
    name = cap(name.replace(/\b(for|about|around|today|yesterday)$/i, "").trim()) || "Workout";
    if (w) return { act: "workout", data: { name, date, mins: w.mins, km: w.km }, say: `Logged ${name.toLowerCase()}${w.km ? `, ${w.km} km` : ""}${w.mins ? `, ${gap(w.mins)}` : ""}${on}.` };
    const r = S.routines.find(r => (r.days || []).includes(dayOf(date).getDay()) && !S.workouts.some(x => x.routine === r.id && x.date === date));
    if (r) return { act: "routine", data: { id: r.id, date }, say: `${r.name} ticked off${on}.` };
    return { form: "workout", data: { name, date }, say: "How long was it?" };
  }

  /* ticking things off */
  if ((m = /^(?:i(?:'ve| have)? )?(?:just )?(?:finished|completed|done with|submitted|did|attended)(?: my| the| a| an)? (.+)$/i.exec(t) || /^(?:mark|tick)(?: off)?(?: my| the)? (.+?)(?: as)?(?: done| complete[d]?| finished| off)?$/i.exec(t) || /^(.+?) (?:is )?(?:done|completed?|finished)$/i.exec(t))) {
    if (/\blessons?\b/i.test(m[1])) { const c = closest(S.courses, m[1].replace(/\blessons?\b/gi, "")) || (S.courses.length === 1 ? S.courses[0] : null); if (c) return { act: "lesson", data: { id: c.id }, say: `One more lesson of ${c.name} done.` }; }
    const now1 = dayPlan(S, feed, now, now).filter(x => x.tick && !x.done), x = closest(now1, m[1]); if (x) return { act: "tick", data: { kind: x.kind, id: x.id }, say: `Done: ${x.name}.` };
    const k = closest(S.tasks.filter(k => !k.done && !(k.repeat || []).length), m[1], k => k.text); if (k) return { act: "tick", data: { kind: "task", id: k.id }, say: `Done: ${k.text}.` };
    const b = closest(S.bucket.filter(b => !b.done), m[1], b => b.text); if (b) return { act: "tick", data: { kind: "bucket", id: b.id }, say: `Off the bucket list: ${b.text}.` };
    return { act: "answer", say: `I couldn't find "${m[1]}" on your lists.` };
  }
  /* "chai 20": short, a known kind of spending, and no date in it */
  if (!FUTURE.test(t) && !plan.due && t.split(" ").length <= 4 && /(?:^|\s)\d[\d,.]*k?(?:$|\s)/.test(t)) { const p = parseSpend(t, now); if (p && !["Other", "College"].includes(p.cat)) return { act: "spend", data: p, say: `${rupees(p.amt)} spent, ${p.note}, under ${p.cat}.` }; }

  const text = cap(plan.text.replace(/^(?:remind me (?:to |about |that )?|(?:add|create|make)(?: a| new| a new)? (?:task|reminder)(?: to| for)?[:,]? |i (?:have|need|want|must|should) to |i(?:'ve| have)(?: got)? (?:a |an )?|to ?do[:,]? |note[:,]? )/i, "").trim() || plan.text);
  const at = plan.repeat.length ? (plan.repeat.length === 7 ? "every day" : "every " + WEEK.filter(d => plan.repeat.includes(d)).map(d => DAYS[d]).join(", ")) : plan.due ? (daysTo(plan.due, now) > 1 ? nice(plan.due) : when(daysTo(plan.due, now)).toLowerCase()) : "";
  return { act: "task", data: { ...plan, text }, say: `Task added: ${text}${at ? `, ${at}` : ""}${plan.time ? " at " + clock(plan.time) : ""}.` };
}
