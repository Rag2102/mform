/* The week's plan. Built around what the evidence supports for losing belly fat: regular brisk movement, strength work at
   least twice a week and enough sleep. Core work makes the middle stronger; it doesn't choose where fat goes. */
import { ymd, addDays, dayRecord } from "./lib.js";
import { MOVES } from "./moves.js";

export const LEVELS = [{ name: "Start", on: 30, off: 20, rounds: 2, say: "30 seconds on, 20 off, two rounds" }, { name: "Build", on: 40, off: 20, rounds: 3, say: "40 seconds on, 20 off, three rounds" }, { name: "Push", on: 45, off: 15, rounds: 3, say: "45 seconds on, 15 off, three rounds" }];
/* easy: what to do instead at the first level. */
const SOFT = { highknees: "march", climber: "birddog", jacks: "march", burpee: "squat", sideplank: "plank", skater: "kneeelbow" };
export const SESSIONS = {
  core: { name: "Core and sweat", why: "Strong middle, heart rate up", warm: ["march", "kneeelbow"], main: ["highknees", "deadbug", "climber", "plank", "bicycle", "bridge"], cool: ["cobra", "child"] },
  strength: { name: "Full-body strength", why: "Muscle keeps your body burning more all day", warm: ["march", "catcow"], main: ["squat", "pushup", "lunge", "birddog", "bridge", "superman"], cool: ["hipflex", "child"] },
  intervals: { name: "Intervals", why: "The most sweat for the least time", warm: ["march", "sidebend"], main: ["jacks", "squat", "boxing", "skater", "highknees", "burpee"], cool: ["fold", "hipflex"] },
  walkcore: { name: "Walk, then core", why: "20 minutes brisk, then a short belly circuit", walk: 20, warm: ["catcow"], main: ["legraise", "sideplank", "deadbug", "crunch", "plank"], rounds: -1, cool: ["cobra"] },
  walk: { name: "Brisk walk", why: "The easiest way to a smaller waist: do it often", walk: 30 },
  long: { name: "Long one, your choice", why: "Cricket, a run, cycling or a long walk", walk: 45, free: true },
  stretch: { name: "Stretch and reset", why: "Loosen up for the week", warm: [], main: ["catcow", "child", "cobra", "hipflex", "fold", "sidebend"], flat: 40, cool: [] },
  belly: { name: "Quick belly circuit", why: "When there's no time", warm: ["march"], main: ["crunch", "plank", "bicycle", "legraise", "climber"], rounds: -1, cool: ["cobra"], extra: true }
};
export const WEEKPLAN = ["stretch", "core", "walk", "strength", "walkcore", "intervals", "long"]; /* Sunday first */
export const levelOf = S => Math.min(2, Math.max(0, Math.round(+S.plan?.level) || 0));
/* Everything in one session, in order: moves with their seconds, and rests between them. */
export function steps(id, level) {
  const s = SESSIONS[id], L = LEVELS[level]; if (!s?.main) return []; const out = [], swap = m => level === 0 && SOFT[m] || m, rounds = s.flat ? 1 : Math.max(1, L.rounds + (s.rounds || 0)), add = (m, secs, part) => out.push({ m, secs, part });
  for (const m of s.warm) add(m, 40, "Warm up");
  for (let r = 1; r <= rounds; r++) { const used = new Set(); s.main.forEach(x => { let m = swap(x); if (used.has(m)) m = x; used.add(m); if (s.flat) return add(m, s.flat, "Stretch"); if (out.length) out.push({ rest: true, secs: r > 1 && used.size === 1 ? L.off + 25 : L.off }); add(m, L.on, rounds > 1 ? `Round ${r} of ${rounds}` : "Main part"); }); }
  if (s.cool.length) { out.push({ rest: true, secs: 15 }); for (const m of s.cool) add(m, 40, "Cool down"); }
  return out;
}
export const minsOf = (id, level) => (SESSIONS[id].walk || 0) + Math.round(steps(id, level).reduce((a, x) => a + x.secs, 0) / 60);
export const movesOf = (id, level) => [...new Set(steps(id, level).filter(x => x.m).map(x => x.m))];
/* What the plan says for a date, and whether something was done that day. */
export function planDay(S, d) { const key = ymd(d), id = WEEKPLAN[d.getDay()], r = dayRecord(S, key); return { key, id, ...SESSIONS[id], did: r.workouts.length > 0, mins: r.mins }; }
export const planWeek = (S, now) => { const a = addDays(now, -((now.getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => planDay(S, addDays(a, i))); };
/* After three sessions in a row that felt easy, it's time to go up; two hard ones, down. */
export function nextLevel(S) {
  const l = levelOf(S), f = [...S.workouts].filter(w => w.guided && w.feel && w.level === l).sort((a, b) => (b.at || 0) - (a.at || 0)).map(w => w.feel);
  if (l < 2 && f.length >= 3 && f.slice(0, 3).every(x => x === "easy")) return l + 1; if (l > 0 && f.length >= 2 && f.slice(0, 2).every(x => x === "hard")) return l - 1; return null;
}

/* Tips, one a day on the main page and all of them under Weight and waist. src: where it comes from. */
export const TIPS = [
  ["You can't choose where fat comes off", "Crunches build the muscle underneath, but your belly shrinks when your whole body does. That's why this plan mixes walking, strength and core.", "University of Sydney", "https://www.sydney.edu.au/news-opinion/news/2023/11/07/spot-reduction--why-targeting-weight-loss-to-a-specific-area-is-.html"],
  ["Aim for 150 minutes a week", "Brisk walking counts. Five walks of half an hour does it. Add strength work on two days.", "NHS", "https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/"],
  ["Slow is what lasts", "About half to one kilo a week is a safe pace. Faster usually comes back.", "CDC", "https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html"],
  ["Sleep is part of the plan", "In a small trial, healthy people kept to four hours a night ate about 300 calories more a day and gained belly fat.", "Mayo Clinic trial, 2022", "https://pubmed.ncbi.nlm.nih.gov/35361348/"],
  ["Measure your waist, not just your weight", "Keep it under half your height. A tape around your middle, just above the hip bones, after breathing out.", "NHS", "https://www.nhs.uk/health-assessment-tools/calculate-your-waist-to-height-ratio"],
  ["400 grams of vegetables and fruit a day", "That's about five handfuls. Dal, curd, eggs, paneer and roti all fit around it. Fried food and sweets are the part to make smaller.", "WHO", "https://www.who.int/news-room/fact-sheets/detail/healthy-diet"],
  ["Drinks count too", "Keep added sugar under about 50 grams a day, 12 level teaspoons. One can of a cold drink is most of that, so sweet drinks are the easiest thing to cut in a hostel.", "WHO", "https://www.who.int/news-room/fact-sheets/detail/healthy-diet"],
  ["Any movement is better than none", "Missed the session? A ten minute walk after dinner still counts towards the week.", "WHO", "https://www.who.int/news-room/fact-sheets/detail/physical-activity"]
];
export const known = id => !!MOVES[id];
