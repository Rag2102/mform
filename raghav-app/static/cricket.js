/* Cricket: internationals and four leagues (IPL, BBL, WPL, SA20), and one match in detail. */
import { ymd, addDays, dayOf, esc, clock, gap, nice, span, daysTo, when, matchEnd, watchIn, wanted, APPS, MONTHS } from "./lib.js";
import { A, icon, head, sub, link, chips, go, count } from "./ui.js";
import { shirt, kit, LEAGUES, CLUBS } from "./kit.js";

const now2 = m => ({ ...m, ...(A.live[m.id] || {}) });
const ALL = () => A.feed.matches.filter(m => m.sport === "cricket" && wanted(m) && m.event).map(now2);
export const nextMatches = (now, n) => ALL().filter(m => m.state !== "post" && matchEnd(m) >= ymd(now) && (m.teams || []).length > 1).sort((a, b) => isLive(b) - isLive(a) || a.start.localeCompare(b.start)).slice(0, n);
export const findMatch = id => ALL().find(m => m.event === id);
export const isLive = m => m.state === "in";
const startsIn = (m, now) => { const n = daysTo(m.start, now); return `${n > 1 ? nice(m.start) : when(n)}, ${clock(m.start.slice(11, 16))}`; };
export const matchScore = m => {
  const l = A.live[m.id] || m, s = (l.teams || []).filter(t => t.score).map(t => `${t.abbr || t.name} ${t.score}`).join(", ");
  return l.state === "in" ? `<div class="live small${l.pause ? " stopped" : ""}">${esc(l.pause || "Live now")}${s ? ": " + esc(s) : ""}${!l.pause && l.summary && l.summary !== "Live" ? ". " + esc(l.summary) : ""}</div>` : l.state === "post" ? `<div class="small">${esc(l.summary || "Finished")}</div>` : tossNow(l) ? `<div class="small">${esc(tossNow(l))}</div>` : "";
};
/* Before the start: the toss, from whichever place has it first. */
const tossNow = m => tossLine(A.live[m.id] || m, A.match?.id === m.event ? A.match : null);

/* The Mac app plays a match inside its own window. Everywhere else the button opens the site. */
const inside = () => window.phoneWatch === true, onNow = m => A.watching?.event === m.event && !!m.event;
const siteLink = k => inside() ? `<button class="link" data-do="watch-site" data-id="${k}">${APPS[k][0]}</button>` : go(APPS[k][1], APPS[k][0], "link");
export function watchBox(m, full) {
  const w = watchIn(m), on = onNow(m), play = (label, cls) => inside() ? `<button class="${cls}" data-do="watch" data-id="${esc(m.event)}"${on ? ` aria-pressed="true"` : ""}>${icon("tv")}${on ? full ? `Watching on ${w.app}` : "Watching" : label}</button>` : go(w.url, `${icon("tv")}${label}`, cls);
  if (!w.app) return full ? `<p class="dim">No confirmed India broadcaster for this series. Check ${siteLink("fancode")} or ${siteLink("sony")}.</p>` : "";
  return full ? `<div class="acts">${play(`Watch on ${w.app}`, "btn main")}${inside() ? go(w.url, "Open in your browser", "btn") : ""}</div><p class="dim small">${inside() ? `It plays here in the app. The first time, sign in on ${w.app}'s own page. ` : ""}${w.sure ? `${w.app} streams this series in India${w.tv ? `, and ${w.tv} shows it on TV` : ". No TV channel here has it"}. You may need a ${w.app === "FanCode" ? "match pass, a series pass or a subscription" : "subscription"}.` : `${w.app} usually streams this team's home matches in India. Check there first.`} ${w.more}</p>` : play(w.app, "btn small");
}
/* ---------- the toss, the named players, and who bats next ---------- */
/* "" until it's made. The match's own page says it one way and the list of matches another. */
export function tossLine(m, d) {
  const s = m?.summary || "", l = /^(.+?) won (?:the )?toss\b.*?\b(bat|field|bowl)/i.exec(s), t = d?.toss || (l && { team: l[1], chose: l[2].toLowerCase() });
  return t ? `${t.team} won the toss and chose to ${t.chose === "bat" ? "bat" : "field"}` : "";
}
const isToss = s => /won (?:the )?toss/i.test(s || ""), soonToss = (m, now) => { const n = (new Date(m.start) - now) / 6e4; return !m.weekend && n > 0 && n < 1440; };
/* The innings being played now, when there is one. */
const batting = d => { const i = d?.innings?.[d.innings.length - 1]; return d?.state === "in" && i && !/complete|all out|declared|forfeit|target/i.test(i.end || "") ? i : null; };
export function nextUp(d) {
  const i = batting(d); if (!i?.yet?.length) return null; const fresh = !i.bat.length;
  return { team: i.team, opening: fresh, first: fresh ? i.yet.slice(0, 2) : i.yet.slice(0, 1), then: i.yet.slice(fresh ? 2 : 1) };
}
/* Who is batting and bowling. The scorecard runs a few balls ahead of the commentary, so its word counts when it has them. */
const atCrease = d => {
  const n = d.now, i = batting(d), inn = i?.n === n.p ? i : null, card = (inn?.bat || []).filter(b => b.in).slice(0, 2), b = inn?.bowl.find(b => b.name === n.bowl), who = card.length ? card.sort((a, b) => (b.name === n.bat) - (a.name === n.bat)).map(b => [b.name, b.r, b.b]) : [[n.bat, n.batR, n.batB], ...(n.other ? [[n.other, n.otherR, n.otherB]] : [])];
  return `<p class="crease">${who.map(([name, r, b], k) => `<span>${k ? esc(name) : `<b>${esc(name)}</b>`} ${r} (${b})</span>`).join("")}<span>${esc(n.bowl)} ${esc(b ? `${b.w}/${b.r} in ${b.o}` : n.fig)}</span></p>`;
};
const nextLine = d => { const n = nextUp(d); return n ? `<p class="next-in"><span class="pill">${n.opening ? "To open" : "Next to bat"}</span><b>${n.first.map(esc).join(" and ")}</b>${n.then.length ? `<small>Then ${esc(n.then.slice(0, 3).join(", "))}</small>` : `<small>The last batter</small>`}</p>` : ""; };
/* "161/7 (20 ov, target 192)" becomes a large 161/7 with 20 ov beside it. */
const parts = t => { const [, runs, more] = /^([^(]*)(?:\((.*)\))?/.exec(t.score || ""); return { runs: runs.trim(), ov: (more || "").split(", ").filter(x => x && !/^target/.test(x)).join(", ") }; };
const teamLine = t => { const { runs, ov } = parts(t); return `<span class="side${t.won ? " won" : ""}">${shirt(t)}<span>${esc(t.name)}</span><b>${esc(runs)}${ov ? `<small>${esc(ov)}</small>` : ""}</b></span>`; };
const leagueTag = m => m.cup ? `<span class="tag lg-${m.cup}">${LEAGUES[m.cup][0]}</span>` : "";
const colours = m => { const [a, b] = (m.teams || []).map(t => kit(t.name)[0]); return a && b ? ` style="--a:${a};--b:${b}"` : ""; };
const about = m => [(m.detail || "").split(",")[0].replace(/ \((D\/)?N\)/, ""), m.cup ? m.venue : m.series].filter(Boolean).join(", ");
const calButton = m => m.state === "post" ? "" : `<button class="icon" data-do="ics" data-id="${esc(m.id)}" aria-label="Add ${esc(m.title)} to Calendar" data-tip="Add to Calendar">${icon("calendar")}</button>`;
function card(m, now) {
  const multi = matchEnd(m) > m.start.slice(0, 10);
  return `<article class="fixture${isLive(m) ? " is-live" : ""}"${colours(m)}><button class="open" data-do="match" data-id="${esc(m.event)}"><span class="small about">${isLive(m) ? `<span class="live">Live</span>` : ""}${leagueTag(m)}<span class="dim">${esc(about(m))}</span></span>
    ${(m.teams || []).map(teamLine).join("")}
    <span class="when">${m.state === "pre" ? `${startsIn(m, now)}${multi ? `, until ${nice(matchEnd(m))}` : ""}` : esc(m.pause || m.summary || "")}</span>${m.state === "pre" && tossNow(m) ? `<span class="toss small">${icon("coin")}${esc(tossNow(m))}</span>` : ""}</button>${m.state === "post" ? "" : `<div class="acts">${watchBox(m)}${calButton(m)}</div>`}</article>`;
}

/* The big match on top: what's live, else the next one that matters to you. */
const ground = `<svg class="pitch" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><ellipse cx="600" cy="560" rx="860" ry="470" class="rope"/><ellipse cx="600" cy="520" rx="430" ry="230" class="circle"/><path d="M560 300h80l34 220H526z" class="strip"/><path d="M553 322h94M536 420h128" class="crease-line"/></svg><span class="lamp left" aria-hidden="true"></span><span class="lamp right" aria-hidden="true"></span>`;
const until = (m, now) => { const n = Math.round((new Date(m.start) - now) / 6e4); return n <= 0 ? "Starting" : n < 1440 ? gap(n) : count(daysTo(m.start, now), "day"); };
function big(m, now, d) {
  const teams = d?.teams || m.teams || [], state = d?.state || m.state, live = state === "in", [a, b] = teams, face = t => { const { runs, ov } = parts(t || {}); return `<span class="corner${t?.won ? " won" : ""}">${shirt(t)}<span class="t-name">${esc(t?.name)}</span>${state === "pre" ? "" : `<b>${esc(runs || (live ? "Yet to bat" : ""))}</b><small>${esc(ov)}</small>`}</span>`; };
  return `<div class="ground arena${live ? " is-live" : ""}"${colours({ teams })}>${ground}<div class="arena-in"><p class="small">${live ? `<span class="live">Live</span>` : ""}${leagueTag(m)}${esc(d?.detail || [about(m), m.cup ? "" : m.venue].filter(Boolean).join(", "))}</p>
    <div class="faceoff">${face(a)}<span class="middle">${state === "pre" ? `<b>${until(m, now)}</b><small>${new Date(m.start) > now ? "to go" : ""}</small>` : `<b class="v">v</b>`}</span>${face(b)}</div>
    <p class="status">${state === "pre" ? startsIn(m, now) : esc([d ? d.pause : m.pause, (d?.summary || m.summary || "").replace(/^Live$/, "")].filter(x => x && !isToss(x)).join(". "))}</p>${tossLine(m, d) || tossNow(m) ? `<p class="toss">${icon("coin")}${esc(tossLine(m, d) || tossNow(m))}</p>` : state === "pre" && soonToss(m, now) ? `<p class="toss waiting">${icon("coin")}The toss is usually half an hour before the start</p>` : ""}`;
}
function lead(list, now) {
  const fav = m => m.india || (m.teams || []).some(t => A.S.settings.teams.includes(t.name)), live = list.filter(isLive), pre = list.filter(m => m.state === "pre"), near = ymd(addDays(now, 3));
  return live.find(fav) || live[0] || pre.find(m => fav(m) && m.start.slice(0, 10) <= near) || pre[0];
}
/* A league's own strip: its teams to follow, and the points table. */
function league(k, list, now) {
  const all = ALL().filter(m => m.cup === k), dates = all.map(m => m.start.slice(0, 10)).sort(), t = A.tables[k], names = [...new Map((t || []).map(x => [x.team, x.abbr])).entries()], season = A.feed.seasons?.[k], teams = names.length ? names : CLUBS[k] && !all.length ? CLUBS[k] : [...new Map(all.flatMap(m => m.teams).filter(x => x.name !== "TBA").map(x => [x.name, x.abbr])).entries()], on = A.S.settings.teams, day = s => `${dayOf(s).getDate()} ${MONTHS[dayOf(s).getMonth()]}`, played = (t || []).some(x => +x.played);
  return `<section class="league lg-${k}"><div class="lg-top"><h2>${LEAGUES[k][1]}</h2><p>${dates.length ? `${dates[0] > ymd(now) ? "Starts" : "On until"} ${day(dates[0] > ymd(now) ? dates[0] : dates[dates.length - 1])}. ${count(all.filter(m => m.state === "pre").length, "match", "matches")} to come.` : season && season.end >= ymd(now) ? `${season.start > ymd(now) ? `ESPNcricinfo lists the ${season.start.slice(0, 4)} season from ${span(season.start, season.end)}` : "The season is on"}. Matches appear here as soon as they're listed, up to 75 days ahead.` : "No matches listed right now."}</p></div>
    <div class="clubs" role="group" aria-label="Follow a team">${teams.map(([n, ab]) => `<button data-do="team" data-id="${esc(n)}" aria-pressed="${on.includes(n)}">${shirt({ name: n, abbr: ab })}<span>${esc(n.replace(/ Women$/, ""))}</span><small>${on.includes(n) ? "Following" : "Follow"}</small></button>`).join("")}</div>
    ${played ? `<div class="scroll" tabindex="0" role="region" aria-label="Points table"><table class="card points"><thead><tr><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col">Net run rate</th><th scope="col">Points</th></tr></thead><tbody>${t.map(x => `<tr class="${on.includes(x.team) ? "in" : ""}"><th scope="row"><i>${x.rank}</i>${esc(x.team)}</th><td>${esc(x.played)}</td><td>${esc(x.won)}</td><td>${esc(x.lost)}</td><td>${esc(x.nrr)}</td><td><b>${esc(x.points)}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="small">Follow a team and its matches show on Today and in Calendar, with a reminder. The points table appears after the first match.</p>`}</section>`;
}

const FILTERS = [["all", "All matches"], ["india", "India"], ["intl", "International"], ["ipl", "IPL"], ["bbl", "BBL"], ["wpl", "WPL"], ["sa20", "SA20"], ["women", "Women"]];
function picked() {
  const f = FILTERS.some(x => x[0] === A.filter.cr) ? A.filter.cr : "all", keep = { all: () => true, india: m => m.india, intl: m => !m.cup, women: m => m.women || m.cup === "wpl" }[f] || (m => m.cup === f);
  return { f, list: ALL().filter(keep).sort((a, b) => a.start.localeCompare(b.start)) };
}
export const leadMatch = now => lead(picked().list, now);
export function cricketView(now) {
  if (A.item) return centre(A.item, now);
  const { f, list } = picked(), cup = LEAGUES[f], key = ymd(now), far = ymd(addDays(now, 21)), hero = lead(list, now), live = list.filter(m => isLive(m) && m !== hero), next = list.filter(m => m !== hero && m.state === "pre" && matchEnd(m) >= key && (cup || m.start.slice(0, 10) <= far)), done = list.filter(m => m.state === "post" && matchEnd(m) >= ymd(addDays(now, -6))).reverse(), show = A.more > 40 ? next : next.slice(0, 12);
  const rows = l => `<div class="fixtures">${l.map(m => card(m, now)).join("")}</div>`;
  return head("Cricket", link("Refresh", "refresh")) + `<div class="filters leagues">${chips(FILTERS, f, "cr")}</div>
    ${hero ? `<section aria-label="${isLive(hero) ? "Live now" : "Next match"}">${big(hero, now)}<div class="acts"><button class="btn main" data-do="match" data-id="${esc(hero.event)}">${isLive(hero) ? "Scorecard and commentary" : "Match centre"}</button>${watchBox(hero)}${calButton(hero)}</div></div></div></section>` : `<section class="panel"><p class="dim">No matches to show here right now.</p></section>`}
    ${cup ? league(f, list, now) : ""}
    ${live.length ? `<section>${sub("Also live")}${rows(live)}</section>` : ""}${next.length ? `<section>${sub("Coming up")}${rows(show)}${next.length > show.length ? `<p class="acts center"><button class="btn" data-do="more">Show all ${next.length}</button></p>` : ""}</section>` : ""}${done.length ? `<section>${sub("Just finished")}${rows(done.slice(0, 9))}</section>` : ""}
    <p class="dim small">Scores come from ESPNcricinfo and update every 30 seconds here, every 20 seconds inside a match. Times are in IST. Shirt colours are drawn for this app.</p>`;
}

const card2 = (i, d) => `<section class="panel"><div class="head"><h2>${esc(i.team)} ${i.runs}${i.wkts < 10 ? "/" + i.wkts : ""}</h2><span class="dim">${esc(String(i.overs))} overs${i.end && !["complete", "all out"].includes(i.end) ? ", " + esc(i.end) : i.end === "all out" ? ", all out" : ""}${i.target ? `, target ${i.target}` : ""}</span></div>
  ${i.bat.length ? `<div class="scroll" tabindex="0" role="region" aria-label="${esc(i.team)} batting"><table class="card"><thead><tr><th scope="col">Batting</th><th scope="col">Runs</th><th scope="col">Balls</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">Strike rate</th></tr></thead><tbody>${i.bat.map(b => `<tr class="${b.in ? "in" : ""}"><th scope="row">${esc(b.name)}${b.c ? " (c)" : ""}<small>${esc(b.how)}</small></th><td><b>${b.r}</b></td><td>${b.b}</td><td>${b.f}</td><td>${b.s}</td><td>${b.b ? (100 * b.r / b.b).toFixed(1) : ""}</td></tr>`).join("")}</tbody></table></div>${i.extras ? `<p class="dim small">Extras: ${esc(i.extras.replace(/^\(|\)$/g, ""))}</p>` : ""}` : `<p class="dim">Batting figures aren't in yet.</p>`}
  ${batting(d) === i ? nextLine(d) : i.yet?.length ? `<p class="dim small">${d.state === "in" && !i.end ? "Yet to bat" : "Did not bat"}: ${esc(i.yet.join(", "))}</p>` : ""}
  ${i.bowl.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Bowling to ${esc(i.team)}"><table class="card"><thead><tr><th scope="col">Bowling</th><th scope="col">Overs</th><th scope="col">Maidens</th><th scope="col">Runs</th><th scope="col">Wickets</th><th scope="col">Economy</th></tr></thead><tbody>${i.bowl.map(b => `<tr><th scope="row">${esc(b.name)}</th><td>${esc(b.o)}</td><td>${b.m}</td><td>${b.r}</td><td><b>${b.w}</b></td><td>${esc(b.e)}</td></tr>`).join("")}</tbody></table></div>` : ""}</section>`;

const TABS = {
  score: d => d.innings.length ? [...d.innings].reverse().map(i => card2(i, d)).join("") : `<section class="panel"><p class="dim">The scorecard starts with the first ball.</p></section>`,
  comm: d => `<section class="panel">${d.balls.length ? `<ol class="balls">${d.balls.map((b, i) => `${i && b.p !== d.balls[i - 1].p ? `<li class="daybreak">Previous innings</li>` : ""}<li class="${b.out ? "out" : b.runs === 4 || b.runs === 6 ? "big" : ""}"><span class="ov">${b.over}</span><span class="res">${b.out ? "W" : b.runs}</span><div class="main"><b>${esc(b.short)}</b>${b.how ? `<div>${esc(b.how)}</div>` : ""}${b.text ? `<p>${esc(b.text)}</p>` : ""}</div></li>`).join("")}</ol>` : `<p class="dim">${d.state === "pre" ? "Commentary starts with the first ball." : "There's no ball-by-ball commentary for this match."}</p>`}<p class="dim small">Commentary: ESPNcricinfo. ${go(d.url, "Read all of it there", "link")}</p></section>`,
  tactics: d => d.tactics.length ? `<section class="panel"><dl class="tactics">${d.tactics.map(t => { const cols = (t.phases || []).reduce((a, r) => r.parts.length > a.length ? r.parts : a, []); return `<div><dt>${esc(t.head)}</dt><dd>${t.phases ? `<div class="scroll" tabindex="0" role="region" aria-label="Phase by phase"><table class="card"><thead><tr><th scope="col">Team</th>${cols.map(p => `<th scope="col">${esc(p.name)}</th>`).join("")}</tr></thead><tbody>${t.phases.map(r => `<tr><th scope="row">${esc(r.team)}</th>${cols.map((_, i) => r.parts[i]).map(p => p ? `<td><b>${p.runs}/${p.wkts}</b><small>${p.rate} an over</small></td>` : `<td class="dim">To come</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : esc(t.text)}</dd></div>`; }).join("")}</dl><p class="dim small">Worked out by this app from the balls bowled. It describes what has happened and doesn't predict the result.</p></section>` : `<section class="panel"><p class="dim">Tactics appear once a few overs have been bowled.</p></section>`,
  eleven: d => {
    const now = batting(d), up = nextUp(d), side = q => (d.teams || []).find(t => t.name === q.team) || { name: q.team, abbr: q.abbr }, twelve = d.elevens.some(q => q.names.some(p => p.only));
    /* What each player has done so far: at the crease, out, next in, still to come, or with the ball. */
    const row = (p, q, i) => {
      const bats = d.innings.filter(x => x.team === q.team).map(x => [x, x.bat.find(b => b.name === p.name)]).filter(x => x[1]), bowls = d.innings.filter(x => x.team !== q.team).map(x => x.bowl.find(b => b.name === p.name)).filter(Boolean), at = now?.team === q.team && now.bat.some(b => b.in && b.name === p.name), next = up?.team === q.team && up.first.includes(p.name);
      const runs = bats.map(([x, b]) => `${b.r}${b.in ? "*" : ""}${bats.length > 1 ? "" : ` <small>(${b.b})</small>`}`).join(" &amp; "), wkts = bowls.map(b => `${b.w}/${b.r}`).join(" &amp; ");
      const tags = [p.c && "Captain", p.k && "Keeper", p.only === "bat" && "Bats only", p.only === "field" && "Fields only", p.on && "Came on", p.off && "Went off"].filter(Boolean), what = [p.role && !/^(?:player|unknown)$/i.test(p.role) ? p.role : "", p.bats.replace(/ bat$/, "").replace(/^./, c => c.toUpperCase()), /bowl|allrounder/i.test(p.role) ? p.bowls : ""].filter(Boolean).join(", ");
      return `<li class="${at ? "at" : next ? "next" : ""}"><span class="no">${i + 1}</span><div class="main"><b>${esc(p.name)}</b>${tags.map(t => ` <span class="tag">${t}</span>`).join("")}<small>${esc(what)}</small></div><span class="did">${at ? `<span class="pill on">Batting</span>` : next ? `<span class="pill">${up.opening ? "To open" : "Next to bat"}</span>` : ""}${runs ? `<b>${runs}</b>` : ""}${wkts ? `<b class="w">${wkts}</b>` : ""}</span></li>`;
    };
    const order = [...d.elevens].sort((a, b) => (b.team === now?.team) - (a.team === now?.team));
    return d.elevens.length ? `<div class="split even">${order.map(q => `<section class="panel eleven"><div class="head"><h2>${shirt(side(q))}${esc(q.team)}</h2>${now ? `<span class="dim small">${now.team === q.team ? "Batting" : "Bowling"}</span>` : ""}</div><ol class="xi">${q.names.map((p, i) => row(p, q, i)).join("")}</ol></section>`).join("")}</div><p class="dim small">In the batting order ESPNcricinfo lists${up ? ". The captain can send in someone else" : ""}.${twelve ? " Big Bash teams name twelve: one can only bat and one can only field." : ""}</p>`
      : `<section class="panel"><p>${d.state === "pre" ? "The playing 11s are named at the toss, usually half an hour before the start. They show here by themselves." : "ESPNcricinfo hasn't listed the playing 11s for this match."}</p>${d.squads.length ? `<p class="dim small">Until then, Squads shows who they can pick from.</p>` : ""}</section>`;
  },
  squads: d => {
    const up = nextUp(d), named = q => d.elevens.find(e => e.team === q.team)?.names || [], bare = n => n.replace(/ \(captain\)$/, "");
    const who = (q, n) => { const x = bare(n), next = up?.team === q.team && up.first.includes(x); return `<li class="${next ? "next" : ""}">${esc(n)}${next ? ` <span class="pill">${up.opening ? "To open" : "Next to bat"}</span>` : ""}</li>`; };
    return `<div class="split even">${d.squads.map(q => { const xi = named(q), plays = xi.map(p => p.name + (p.c ? " (captain)" : "")), rest = xi.length ? q.names.filter(n => !xi.some(p => p.name === bare(n))) : []; /* a late call-up plays without being on the squad list */ return `<section class="panel"><h2>${esc(q.team)}</h2>${plays.length ? `<h3>Playing, in batting order</h3><ul class="names">${plays.map(n => who(q, n)).join("")}</ul>${rest.length ? `<h3>Not playing</h3><ul class="names dim">${rest.map(n => who(q, n)).join("")}</ul>` : ""}` : `<ul class="names">${q.names.map(n => who(q, n)).join("")}</ul>`}</section>`; }).join("") || `<section class="panel"><p class="dim">${d.state === "post" ? "ESPNcricinfo takes the squads down after the match. Playing 11 has everyone who played." : "Squads aren't announced yet."}</p></section>`}</div>`;
  }
};

function centre(id, now) {
  const m = findMatch(id), d = A.match?.id === id ? A.match : null, back = `<button class="btn" data-do="cricket-back">${icon("left")}All matches</button>`;
  if (!m) return head("Match", back) + `<section class="panel"><p class="dim">This match isn't in the list any more.</p></section>`;
  const state = d ? d.state : m.state, opts = state === "pre" ? (d?.elevens?.length ? [["eleven", "Playing 11"], ["squads", "Squads"]] : [["squads", "Squads"], ["eleven", "Playing 11"]]) : [["score", "Scorecard"], ["eleven", "Playing 11"], ["comm", "Commentary"], ["tactics", "Tactics"], ["squads", "Squads"]], t = opts.some(o => o[0] === A.matchTab) ? A.matchTab : opts[0][0], n = d?.now, over = state === "in" ? [...(d?.balls || [])].slice(0, 6).reverse() : [];
  return head(esc(m.title), back) + `${big(m, now, d)}
      ${n ? atCrease(d) : ""}${over.length ? `<p class="last-six"><span class="small">Last ${over.length} balls</span>${over.map(b => `<i class="${b.out ? "out" : b.runs === 4 || b.runs === 6 ? "big" : ""}">${b.out ? "W" : b.runs}</i>`).join("")}</p>` : ""}${d?.series ? `<p class="small">${esc(d.series)}</p>` : ""}</div></div>
    <div class="filters">${chips(opts, t, "match-tab")}</div>
    ${state === "post" ? "" : `<section class="panel">${sub("Watch in India")}${watchBox(m, true)}</section>`}
    ${d ? TABS[t](d) : A.matchError === id ? `<section class="panel"><p>The match details couldn't be loaded.</p>${link("Try again", "match", id)}</section>` : `<section class="panel"><p class="dim">Loading the match.</p></section>`}
    <p class="acts small">${go(d?.url || m.url, "Open on ESPNcricinfo", "link")}${go("https://www.google.com/search?q=" + encodeURIComponent(m.title + " live score"), "See it on Google", "link")}</p>`;
}
