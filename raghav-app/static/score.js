/* The match on Today: every live, finished and coming match of the day, one at a time, with the state of play. */
import { ymd, addDays, daysTo, esc, clock, gap, when, nice, pad, matchEnd, matchList, follows } from "./lib.js";
import { A, icon, go } from "./ui.js";
import { shirt } from "./kit.js";
import { isLive, watchBox, tossLine, nextUp } from "./cricket.js";

const fresh = m => ({ ...m, ...(A.live[m.id] || {}) });
const fav = m => m.india || (m.teams || []).some(t => A.S.settings.teams.includes(t.name));
const rank = m => (fav(m) ? 0 : m.cup ? 2 : 1);

const shut = m => /stumps/i.test(m.pause || ""); /* done for the day, so a match being played now goes first */

/* What the card can show, best first. A night match that runs past midnight stays until it ends. */
export function todaysMatches(now) {
  const key = ymd(now), eve = ymd(addDays(now, -1)), late = A.feed.matches.filter(m => m.start.slice(0, 10) === eve && matchEnd(m) === eve && A.live[m.id]?.state === "in" && follows(A.S, m)), all = [...late, ...matchList(A.S, A.feed, now)].map(fresh);
  const live = all.filter(isLive).sort((a, b) => shut(a) - shut(b) || rank(a) - rank(b) || a.start.localeCompare(b.start)), pre = all.filter(m => m.state !== "in" && m.state !== "post" && matchEnd(m) >= key), soon = pre.filter(m => m.start.slice(0, 10) <= key), done = all.filter(m => m.state === "post").reverse(), near = soon.filter(m => new Date(m.start) - now < 108e5), list = [...live, ...near, ...done, ...soon.filter(m => !near.includes(m))]; /* a result leads until the next match is three hours away */
  return (list.length ? list : pre.slice(0, 1)).slice(0, 5);
}
export const shownMatch = (now, list = todaysMatches(now)) => list.find(m => m.id === A.pick) || list[0];

/* "329 & 120/4 (30 ov, target 288)" is 329 from the first innings, now 120/4 after 30 overs. */
export function readScore(s) {
  const [, runs, more] = /^([^(]*)(?:\((.*)\))?/.exec(s || ""), all = runs.trim().split(/\s*&\s*/), ov = (more || "").split(", ").find(x => / ov$/.test(x)) || "", [w, b] = (/^[\d.]+/.exec(ov)?.[0] || "0").split("."), balls = +w * 6 + +(b || 0), now = all.pop();
  return { now, before: all.join(" & "), ov: ov.replace(/\/\d+/, ""), balls, rate: balls ? (6 * parseInt(now, 10) / balls).toFixed(2) : "" };
}
/* The name people use: Smith, de Kock, van der Dussen. */
export const surname = n => { const p = String(n || "").split(" "); let i = p.length - 1; while (i > 1 && /^(de|du|da|van|der|den|von|le|la|bin)$/i.test(p[i - 1])) i--; return /^(Singh|Kumar|Khan|Ali|Ahmed)$/.test(p[i]) ? n : p.slice(Math.max(i, 0)).join(" "); };

/* The newest of the two places a score can come from: the list of live matches and this match's own page. */
function facts(m) {
  const d = A.match?.id === m.event ? A.match : null, own = d && d.at * 1000 > (A.liveAt || 0) - 9e4, teams = (own ? d.teams : m.teams?.length ? m.teams : d?.teams) || [], state = d?.state === "post" ? "post" : m.state, inn = d?.innings || [], last = inn[inn.length - 1];
  const scored = teams.filter(t => t.score), bat = teams.find(t => t.name === d?.batting) || (scored.length === 1 ? scored[0] : teams.find(t => /target/.test(t.score || ""))) || null, pause = own ? d.pause : m.pause, sum = t => inn.filter(i => t ? i.team === bat?.name : i.team !== bat?.name).reduce((a, i) => a + i.runs, 0), diff = inn.length > 1 && !d.limit && bat ? sum(true) - sum(false) : null;
  return { d, teams, state, bat, pause: pause || "", diff, last, at: Math.max(A.liveAt || 0, d ? d.at * 1000 : 0) };
}
/* The one line that matters most right now. */
export function story(m, f) {
  const { d, bat, pause, diff } = f, out = (d?.balls || []).slice(0, 6).find((b, i, l) => b.out && b.p === l[0].p), need = d?.chase, by = need ? `${bat?.abbr || bat?.name || "They"} need ${need.need} from ${need.balls} ${need.balls === 1 ? "ball" : "balls"}` : diff === null ? "" : `${bat.abbr || bat.name} ${diff > 0 ? `lead by ${diff}` : diff < 0 ? `trail by ${-diff}` : "are level"}`;
  if (f.state === "post") return d?.summary || m.summary || "Finished";
  if (pause) return [pause, by].filter(Boolean).join(". ");
  if (need) return `${by}, at ${(6 * need.need / need.balls).toFixed(2)} an over`;
  if (out) return `Wicket: ${out.how.replace(/ \([^)]*\).*$/, "")}`;
  return by || (m.summary || "").replace(/^Live$/, "");
}
const balls = d => { const l = (d?.balls || []).slice(0, 6); return l.filter(b => b.p === l[0].p).reverse(); };
const over = (d, words) => { const l = balls(d); return l.length ? `<span class="last-six">${words ? `<span class="small">Last ${l.length === 1 ? "ball" : `${l.length} balls`}</span>` : `<span class="sr">Last balls:</span>`}${l.map(b => `<i class="${b.out ? "out" : b.runs === 4 || b.runs === 6 ? "big" : ""}">${b.out ? "W" : b.runs}</i>`).join(" ")}</span>` : ""; };

/* A score that has just changed gives a small jump. */
const seen = {};
function jump(id, now) { const s = seen[id]; if (!s) seen[id] = { now, at: 0 }; else if (s.now !== now) seen[id] = { now, at: Date.now() }; const ms = Date.now() - seen[id].at; return ms < 900 ? ` class="jump" style="animation-delay:-${ms}ms"` : ""; }

const side = (t, f, m, z) => {
  const s = readScore(t.score), on = f.state === "in" && f.bat === t, rate = on && s.rate && s.balls > 5;
  return `<span class="sc-team${on ? " batting" : ""}${f.state === "post" ? (t.won || f.d?.teams.find(x => x.name === t.name)?.won ? " won" : " lost") : ""}">${shirt(t)}<span class="sc-tally"><span class="sc-runs${s.before ? " sc-two" : ""}">${s.before ? `<small>${esc(s.before)} &amp;</small> ` : ""}<b${s.now ? jump(m.id + t.name, t.score) : ' class="quiet"'}>${esc(s.now || "Yet to bat")}</b></span>${s.ov ? `<small>${esc(s.ov)}${rate && z !== "s" ? `<span class="sc-rate">, ${s.rate} an over</span>` : ""}</small>` : ""}${on ? `<span class="sr">, batting</span>` : ""}</span></span>`;
};
function crease(f, m) {
  const n = f.d?.now; if (!n || f.state !== "in" || !f.bat || /innings/i.test(f.pause) || (f.last && f.last.n !== n.p)) return "";
  const cut = f.last?.bat || [], who = [[n.bat, n.batR, n.batB], [n.other, n.otherR, n.otherB]].filter(x => x[0] && (!cut.length || cut.some(b => b.in && b.name === x[0]))), same = who.length > 1 && surname(who[0][0]) === surname(who[1][0]);
  if (!who.length) return "";
  return `<span class="sc-crew">${who.map(([name, r, b]) => `<span><span class="sc-nm">${esc(same ? name : surname(name))}</span> <b>${r}*</b> <small>(${b})</small></span>`).join("")}<span class="sc-bowler"><span class="sc-nm">${esc(surname(n.bowl))}</span> <b>${esc(n.fig.split(" in ")[0])}</b></span></span>`;
}
/* After a match: its best with bat and ball, or each innings' best in the large size. */
function stars(f, each) {
  const inn = (f.d?.innings || []).filter(i => i.bat.length), best = l => { const b = l.flatMap(i => i.bat).sort((a, b) => b.r - a.r)[0], w = l.flatMap(i => i.bowl).sort((a, b) => b.w - a.w || a.r - b.r)[0]; return `<span><span class="sc-nm">${esc(surname(b.name))}</span> <b>${b.r}${b.in ? "*" : ""}</b> <small>(${b.b})</small></span>${w ? `<span class="sc-bowler"><span class="sc-nm">${esc(surname(w.name))}</span> <b>${w.w}/${w.r}</b></span>` : ""}`; };
  return !inn.length ? "" : each ? `<div class="sc-stars"><p class="small">Best in each innings</p>${inn.map(i => `<p class="sc-crew"><small class="who-bats">${esc(i.abbr || i.team)} ${i.runs}${i.wkts < 10 ? `/${i.wkts}` : ""}</small>${best([i])}</p>`).join("")}</div>` : `<span class="sc-crew"><small>Best</small>${best(inn)}</span>`;
}
/* Batters and bowler as a small table, for the large size. */
function table(f) {
  const n = f.d?.now, i = f.last; if (!n || !i || i.n !== n.p) return "";
  const bat = i.bat.filter(b => b.in).slice(0, 2), bowl = i.bowl.find(b => b.name === n.bowl), fell = f.d.wickets?.find(w => w.p === n.p && (!f.last || w.wkts >= f.last.wkts)), next = nextUp(f.d)?.first[0];
  return `<table class="at-crease"><thead><tr><th scope="col">Batting</th><th scope="col">Runs</th><th scope="col">Balls</th><th scope="col">4s</th><th scope="col">6s</th></tr></thead><tbody>${bat.map(b => `<tr><th scope="row">${esc(b.name)}</th><td><b>${b.r}</b></td><td>${b.b}</td><td>${b.f}</td><td>${b.s}</td></tr>`).join("")}</tbody>${bowl ? `<tfoot><tr><th scope="row">${esc(bowl.name)}</th><td colspan="4"><b>${bowl.w}/${bowl.r}</b> in ${esc(bowl.o)} overs</td></tr></tfoot>` : ""}</table>${next || fell ? `<p class="small sc-fell">${next ? `<span><b>Next to bat:</b> ${esc(next)}</span>` : ""}${fell ? `<span>Last wicket: ${esc(fell.how.replace(/ \([^)]*\).*$/, ""))}, at ${fell.total}/${fell.wkts}</span>` : ""}</p>` : ""}`;
}

const label = m => (m.teams || []).length > 1 ? m.teams.map(t => t.abbr || t.name).join(" v ") : m.title;
const picker = (list, m) => list.length < 2 ? "" : `<div class="picks" role="group" aria-label="Matches today">${list.map(x => `<button data-do="score-pick" data-id="${esc(x.id)}" aria-pressed="${x === m}">${isLive(x) ? `<i class="on-air"></i><span class="sr">Live: </span>` : ""}${esc(label(x))}</button>`).join("")}</div>`;
const stamp = at => { const d = new Date(at); return at ? `Updated ${clock(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}` : ""; };

/* [what sits beside the title, the card, the title] */
export function scoreCard(now, z, list = todaysMatches(now)) {
  const m = shownMatch(now, list), f = facts(m), live = f.state === "in", post = f.state === "post", [a, b] = f.teams, pick = z === "s" ? "" : picker(list, m), open = m.event ? `data-do="match" data-id="${esc(m.event)}"` : `data-tab="sports"`, name = live ? "Live match" : post ? "Result" : "Next match";
  if ((!live && !post) || f.teams.length < 2) {
    const n = daysTo(m.start, now), until = Math.round((new Date(m.start) - now) / 6e4), at = m.weekend ? "" : clock(m.start.slice(11, 16)), close = until > 0 && until < 1440, place = (m.venue || "").split(",").pop().trim(), toss = z === "s" ? "" : tossLine(m, f.d);
    return [pick, `<button class="tie-in" ${open}>${f.teams.length > 1 ? `<span class="pair-up">${shirt(a)}${z === "s" ? "" : `<span class="vs"><b>${close ? gap(until) : n > 0 ? when(n).replace("In ", "") : m.weekend ? "Today" : "Starting"}</b><small>${close || n > 1 ? "to go" : at}</small></span>`}${shirt(b)}</span>` : ""}<span class="who">${esc(m.title)}${toss && z === "m" ? "" : `<small>${[`${n > 1 ? nice(m.start) : when(n)}${at ? `, ${at}` : ""}`, z === "s" ? "" : place].filter(Boolean).map(esc).join(". ")}</small>`}${toss ? `<small class="toss">${icon("coin")}${esc(toss)}</small>` : ""}</span></button>`, name];
  }
  const say = story(m, f), stopped = live && f.pause, line = `<span class="sc-say${stopped ? " stopped" : ""}">${stopped ? icon("pause") : ""}<span>${esc(say)}</span></span>`, mid = `<span class="sc-mid">${esc(f.d?.day || (matchEnd(m) > m.start.slice(0, 10) ? "Test" : "v"))}</span>`;
  if (z === "s") return [live ? `<span class="on-air" role="img" aria-label="Live"></span>` : "", `<button class="score small-score" ${open}>${side(a, f, m, z)}${side(b, f, m, z)}${line}</button>`, live ? "Live" : name];
  const sides = `<span class="sc-sides">${side(a, f, m, z)}${mid}${side(b, f, m, z)}</span>`;
  if (z === "m") return [pick, `<button class="score" ${open}>${sides}${post ? stars(f) : crease(f, m)}<span class="sc-foot">${live && !stopped ? over(f.d) : ""}${line}${stopped ? `<small>${stamp(f.at)}</small>` : ""}</span></button>`, name];
  return [pick, `<div class="score big-score"><button class="score-top" ${open}>${sides}${line}</button>${post ? stars(f, true) : f.d ? `${table(f)}${over(f.d, true)}` : `<p class="small">Getting the batters and bowlers.</p>`}<div class="sc-foot"><button class="btn small main" ${open}>${live ? "Scorecard and commentary" : "Full scorecard"}</button>${live ? watchBox(m) : ""}<small>${stamp(f.at)}</small></div></div>`, name];
}
