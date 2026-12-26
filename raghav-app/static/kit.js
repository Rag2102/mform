/* Team colours, and shirts drawn in them. Drawn for this app, so no club badges are used. */
import { esc } from "./lib.js";

/* name: [shirt, trim] */
const KITS = {
  India: ["#1d6fe8", "#ff9a1f"], Australia: ["#ffd21f", "#0b6b3a"], England: ["#c8202f", "#14264f"], "South Africa": ["#0f7a4d", "#ffc72c"], "New Zealand": ["#23272b", "#9fd6e8"], Pakistan: ["#0a5c36", "#c8e86b"], "Sri Lanka": ["#23409a", "#ffc220"], "West Indies": ["#7d1d3f", "#f5b21a"], Bangladesh: ["#0c7a56", "#f0453a"], Afghanistan: ["#2a62c9", "#e23b3b"], Ireland: ["#2fa35b", "#173a7a"], Zimbabwe: ["#d6302b", "#ffd21f"], Scotland: ["#5a3f9e", "#e9e3ff"], Netherlands: ["#f47b20", "#1f3d7a"], Nepal: ["#1c4fa3", "#e5384a"], "United Arab Emirates": ["#8d9096", "#c4272f"],
  "Adelaide Strikers": ["#1ea2dc", "#17316b"], "Brisbane Heat": ["#12b3b0", "#0c4a55"], "Hobart Hurricanes": ["#6f3a9e", "#e7d7ff"], "Melbourne Renegades": ["#d8232f", "#1d1d1f"], "Melbourne Stars": ["#1ea64a", "#d7f0c4"], "Perth Scorchers": ["#f47b20", "#2b1a10"], "Sydney Sixers": ["#e33a8f", "#4c0f2f"], "Sydney Thunder": ["#a6d52d", "#1f3d10"],
  "Mumbai Indians": ["#1767b5", "#e6b655"], "Royal Challengers Bengaluru": ["#c9202c", "#f0c05a"], "Delhi Capitals": ["#2451a8", "#ef4037"], "Gujarat Giants": ["#f1742b", "#7a1f1f"], "UP Warriorz": ["#5e2f97", "#f8d34a"],
  "Chennai Super Kings": ["#fbcf1d", "#1c52a0"], "Gujarat Titans": ["#24344f", "#d8b36a"], "Kolkata Knight Riders": ["#43246b", "#e9c455"], "Lucknow Super Giants": ["#2aa3d8", "#f2702c"], "Punjab Kings": ["#d51f2b", "#e3e3e3"], "Rajasthan Royals": ["#e63f92", "#2a4ba6"], "Sunrisers Hyderabad": ["#f3702a", "#1e1a18"],
  "Durban's Super Giants": ["#1b9fd0", "#f58a3c"], "Joburg Super Kings": ["#ffd326", "#1f4f9e"], "MI Cape Town": ["#1b74c4", "#cfe6fb"], "Paarl Royals": ["#e6478f", "#3a2a7a"], "Pretoria Capitals": ["#3aa7e0", "#d5322f"], "Sunrisers Eastern Cape": ["#f2692a", "#1e1a18"]
};
const base = name => String(name || "").replace(/ (?:Women|Men)?\s*Under-19s$| Women$| A$/g, "").trim();
export const kit = name => KITS[base(name)] || (h => [`hsl(${h} 45% 40%)`, `hsl(${(h + 40) % 360} 70% 80%)`])([...base(name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7));
/* Black or white, whichever reads better on the colour. */
const ink = c => { const m = /^#(..)(..)(..)$/.exec(c); if (!m) return "#fff"; const [r, g, b] = m.slice(1).map(x => { const v = parseInt(x, 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .3 ? "#10151a" : "#fff"; };
export function shirt(t, cls = "") {
  const name = t?.name || "", [a, b] = kit(name), code = (t?.abbr || name.slice(0, 3)).replace(/-?W$/, "").slice(0, 4).toUpperCase();
  return `<svg class="shirt ${cls}" viewBox="0 0 100 96" aria-hidden="true"><path d="M34 6 12 16 2 42l17 7 4-9v50h54V40l4 9 17-7-10-26L66 6c-4 7-10 10-16 10S38 13 34 6z" fill="${a}"/><path d="M12 16 2 42l17 7 6-15z M88 16l10 26-17 7-6-15z" fill="${b}"/><path d="M34 6c4 7 10 10 16 10S62 13 66 6l-6-2c-3 4-6 6-10 6s-7-2-10-6z" fill="${b}"/><path d="M23 78h54v6H23z" fill="${b}" opacity=".9"/><path d="M34 6 12 16l5 8 20-8z" fill="#fff" opacity=".16"/><text x="50" y="${code.length > 3 ? 58 : 60}" font-size="${code.length > 3 ? 19 : code.length > 2 ? 23 : 27}" fill="${ink(a)}">${esc(code)}</text></svg>`;
}
/* The ten IPL clubs, so you can follow one before the fixtures are out. */
export const CLUBS = { ipl: [["Chennai Super Kings", "CSK"], ["Delhi Capitals", "DC"], ["Gujarat Titans", "GT"], ["Kolkata Knight Riders", "KKR"], ["Lucknow Super Giants", "LSG"], ["Mumbai Indians", "MI"], ["Punjab Kings", "PBKS"], ["Rajasthan Royals", "RR"], ["Royal Challengers Bengaluru", "RCB"], ["Sunrisers Hyderabad", "SRH"]] };
export const LEAGUES = { ipl: ["IPL", "Indian Premier League"], bbl: ["BBL", "Big Bash League"], wpl: ["WPL", "Women's Premier League"], sa20: ["SA20", "SA20"] };
