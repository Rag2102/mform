/* What shows beside the menu when you point at a section: the few things you'd open it for. */
import { byRisk, advice, pc } from "./register.js";
import { ymd, ym, addDays, dayOf, esc, clock, gap, daysTo, when, nice, span, rupees, monthMoney, fitWeek, tripPhase, activityLog, dayPlan, dayRecord, hackSort, hackCount, RESULTS, habitDay, matchList } from "./lib.js";
import { A, icon, dateBox, meter, count, tick, photo, title } from "./ui.js";
import { weekDots, coming } from "./today.js";
import { envelopes } from "./money.js";
import { habitTicks } from "./habits.js";
import { shirt } from "./kit.js";
import { nextMatches, isLive } from "./cricket.js";
import { cover } from "./travel.js";

const box = (name, sum, body = "") => `<div><h2>${name}</h2><p class="sum">${sum}</p>${body}</div>`;
const rows = l => l.length ? `<ul class="w-list">${l.join("")}</ul>` : "";
const go = (d, id, text, small, at = "", k = "") => `<li class="${k}"><button class="main" data-do="${d}" data-id="${esc(id)}"><span class="name">${esc(text)}</span>${small ? `<small>${esc(small)}</small>` : ""}</button>${at ? `<span class="at">${at}</span>` : ""}</li>`;
const line = x => `<li class="k-${x.kind}"><span class="badge">${icon(x.kind)}</span><div class="main"><span class="name">${esc(x.name)}</span>${x.meta ? `<small>${esc(x.meta)}</small>` : ""}</div><span class="at">${x.key === ymd(new Date()) ? "" : when(daysTo(x.key, new Date())).replace("In ", "") + ", "}${clock(x.t)}</span></li>`;
const plural = (n, a, b) => count(n, a, b);

export const PEEK = {
  today(now) {
    const p = dayPlan(A.S, A.feed, now, now), left = p.filter(x => x.tick && !x.done && x.kind !== "habit").length, h = habitDay(A.S, ymd(now)), next = coming(now, 4);
    return box("Today", [left ? `${plural(left, "thing")} left to do` : "Nothing left to do", h.due ? `${h.done} of ${plural(h.due, "habit")} done` : ""].filter(Boolean).join(", ") + ".", rows(next.map(line)));
  },
  calendar(now) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(now, i)).map(d => ({ k: ymd(d), l: dayPlan(A.S, A.feed, d, now).filter(x => x.kind !== "habit" && !x.done) })).filter(d => d.l.length).slice(0, 5);
    return box("Next 7 days", days.length ? "What's on, day by day." : "Nothing planned yet.", rows(days.map(d => `<li>${dateBox(d.k, d.k === ymd(now))}<button class="main" data-do="day" data-id="${d.k}"><span class="name">${esc(d.l.slice(0, 2).map(x => x.name).join(", "))}</span>${d.l.length > 2 ? `<small>and ${d.l.length - 2} more</small>` : ""}</button></li>`)));
  },
  tasks(now) {
    const key = ymd(now), one = A.S.tasks.filter(t => !t.done && !(t.repeat || []).length).sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (a.time || "99").localeCompare(b.time || "99")), rep = A.S.tasks.filter(t => (t.repeat || []).includes(now.getDay()) && !(t.log || []).includes(key)), late = one.filter(t => t.due && t.due < key).length, all = [...one, ...rep];
    return box("Tasks", all.length ? `${plural(all.length, "task")} to do${late ? `, ${late} late` : ""}.` : "Nothing to do. Click to add one.", rows(all.slice(0, 7).map(t => `<li class="k-task">${tick("task", t.id, false, t.text)}<button class="main" data-do="task" data-id="${esc(t.id)}"><span class="name">${esc(t.text)}</span></button><span class="at${t.due && t.due < key ? " late" : ""}">${(t.repeat || []).length ? (t.time ? clock(t.time) : "Today") : t.due ? (t.due === key ? (t.time ? clock(t.time) : "Today") : when(daysTo(t.due, now))) : ""}</span></li>`)) + (all.length > 7 ? `<p class="dim small">and ${all.length - 7} more</p>` : ""));
  },
  habits(now) { const h = habitDay(A.S, ymd(now)); return box("Habits", h.due ? `${h.done} of ${h.due} done today.` : A.S.habits.length ? "None due today." : "No habits yet.", h.due ? habitTicks(now) : ""); },
  college(now) {
    const S = A.S, next = coming(now, 30).filter(x => x.kind === "class").slice(0, 3), t = S.mine.filter(x => x.type === "test" && x.start && x.start.slice(0, 10) >= ymd(now)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 2);
    return box("College", next.length || t.length || S.courses.length ? `${plural(S.classes.length, "class", "classes")} a week, ${plural(S.courses.length, "course")}.` : "No timetable yet. Paste it once and it's done.", rows([...byRisk(S).filter(l => l.r.t).slice(0, 3).map(({ x, r }) => `<li class="subj ${r.state}"><button class="main" data-do="subject" data-id="${esc(x.id)}"><span class="name">${esc(x.name)}</span><small class="say">${advice(r)}</small></button><b class="pct">${pc(r.pct)}</b></li>`), ...next.map(line), ...t.map(x => go("own", x.id, x.title, x.note, when(daysTo(x.start, now)), "k-test")), ...S.courses.slice(0, 2).map(c => `<li class="k-course"><div class="main"><span class="name">${esc(c.name)}</span>${c.total ? meter(c.at || 0, c.total) : ""}</div><span class="at">${c.total ? `${c.at || 0}/${c.total}` : ""}</span></li>`)]));
  },
  fitness(now) {
    const w = fitWeek(A.S, now), r = dayRecord(A.S, ymd(now)), bits = [r.mins && `${r.mins} min moved`, r.steps && `${r.steps.toLocaleString("en-IN")} steps`, r.sleep && `slept ${gap(r.sleep.asleep)}`].filter(Boolean);
    return box("Fitness", bits.length ? `Today: ${bits.join(", ")}.` : "Nothing recorded today yet.", `<div class="k-workout"><p class="figure">${w.count}<small>of ${A.S.fitGoal} workouts this week</small></p>${weekDots(now)}</div>`);
  },
  money(now) {
    const m = monthMoney(A.S, ym(now), now), b = A.S.budget.total, last = m.list.slice(0, 3);
    return box("Money", m.spent ? `${rupees(m.spent)} spent this month.` : "Nothing spent this month.", `${b ? `<p class="figure">${rupees(Math.abs(m.left))}<small>${m.left >= 0 ? "left" : "over budget"}</small></p>` : ""}<div class="z-m">${envelopes(m, true)}</div>${rows(last.map(x => go("spend", x.id, x.note, nice(x.date), `${x.dir === "in" ? "+" : ""}${rupees(x.amt)}`)))}`);
  },
  cricket(now) {
    const l = nextMatches(now, 4), live = l.filter(isLive).length;
    return box("Cricket", live ? `${plural(live, "match", "matches")} live now.` : "Coming up next.", rows(l.map(m => `<li>${shirt(m.teams[0])}${shirt(m.teams[1])}<button class="main" data-do="match" data-id="${esc(m.event)}"><span class="name">${esc(m.teams.map(t => t.abbr || t.name).join(" v "))}</span><small>${isLive(m) ? `<span class="live">Live</span>${esc(m.teams.map(t => (t.score || "").split(" (")[0]).filter(Boolean).join(", "))}` : `${daysTo(m.start, now) > 1 ? nice(m.start) : when(daysTo(m.start, now))}, ${clock(m.start.slice(11, 16))}`}</small></button></li>`)));
  },
  sports(now) {
    const l = [...matchList(A.S, A.feed, now).map(m => ({ t: m.title, s: m.start, w: m.weekend, id: m.event })), ...A.S.mine.filter(x => x.type === "match" && x.start && x.start.slice(0, 10) >= ymd(now)).map(x => ({ t: x.title, s: x.start }))].sort((a, b) => a.s.localeCompare(b.s)).slice(0, 5);
    return box("Sports", l.length ? "Matches you follow." : "No match coming up in the sports you follow.", rows(l.map(m => `<li class="k-match">${dateBox(m.s, daysTo(m.s, now) <= 0)}<div class="main"><span class="name">${esc(m.t)}</span><small>${when(daysTo(m.s, now))}${m.w || m.s.length < 16 ? "" : `, ${clock(m.s.slice(11, 16))}`}</small></div></li>`)));
  },
  hackathons(now) {
    const c = hackCount(A.S), rec = hackSort(A.S).slice(0, 2), open = A.feed.hackathons.filter(x => x.ncr && x.deadline && daysTo(x.deadline, now) >= 0 && !A.S.hidden[x.id]).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, rec.length ? 3 : 4);
    return box("Hackathons", c.did ? `You've taken part in ${c.did}, with ${plural(c.finals, "final")}.` : `${A.feed.hackathons.filter(x => x.ncr).length} open in Delhi NCR.`, rows([...rec.map(x => go("hack", x.id, x.name, RESULTS.find(r => r[0] === x.result)?.[1], x.finals && daysTo(x.finals, now) >= 0 ? `Final ${when(daysTo(x.finals, now)).toLowerCase()}` : "")), ...open.map(x => `<li class="k-event">${dateBox(x.deadline, daysTo(x.deadline, now) < 4)}<div class="main">${title(x.title, x.url)}<small>Register ${when(daysTo(x.deadline, now)).toLowerCase()}</small></div></li>`)]));
  },
  travel(now) {
    const S = A.S, next = S.trips.filter(x => ["now", "next"].includes(tripPhase(x, now))).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 2), past = S.trips.filter(x => tripPhase(x, now) === "past").sort((a, b) => b.start.localeCompare(a.start)), pics = past.map(t => photo(cover(t)?.f)).filter(Boolean).slice(0, 3);
    return box("Travel", `${plural(past.length, "place")} visited${next.length ? `, ${next.length} planned` : ""}.`, rows([...next.map(t => go("trip-open", t.id, t.place, span(t.start, t.end), when(daysTo(t.start, now)), "k-trip")), ...past.slice(0, 3).map(t => go("trip-open", t.id, t.place, span(t.start, t.end), t.start.slice(0, 4), "k-trip"))]) + (pics.length ? `<div class="strip">${pics.map(p => `<img src="${p}" alt="">`).join("")}</div>` : ""));
  },
  bucket() {
    const left = A.S.bucket.filter(b => !b.done), pics = left.map(b => photo(b.pic?.f)).filter(Boolean).slice(0, 3);
    return box("Bucket list", A.S.bucket.length ? `${left.length} to go, ${A.S.bucket.length - left.length} done.` : "Nothing on it yet.", rows(left.slice(0, 5).map(b => go("wish", b.id, b.text, b.by ? `By ${nice(b.by)}` : ""))) + (pics.length ? `<div class="strip">${pics.map(p => `<img src="${p}" alt="">`).join("")}</div>` : ""));
  },
  activity(now) {
    const l = activityLog(A.S).slice(0, 6);
    return box("Activity", l.length ? "The last things you did." : "Everything you do lands here.", rows(l.map(x => `<li class="k-${{ fitness: "workout", money: "money", study: "course", tasks: "task", habits: "habit", travel: "trip", hacks: "event" }[x.group]}"><span class="badge">${icon(x.icon)}</span><div class="main"><span class="name">${esc(x.text)}</span>${x.meta ? `<small>${esc(x.meta)}</small>` : ""}</div><span class="at">${when(daysTo(x.date, now))}</span></li>`)));
  },
  me() { const S = A.S; return box("Me", "Your avatar, colours, wallpaper, reminders and backups.", `<p class="small dim">${S.settings.speak ? "Replies out loud. " : ""}Reminders ${S.settings.remind} minutes before.</p>`); }
};
