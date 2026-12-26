/* The person who shows you each exercise. A jointed figure is worked out from a few poses: you give the hips, the lean and
   where the hands and feet are, and elbows and knees fall where a real arm or leg would put them. It wears your avatar's colours. */
import { A } from "./ui.js";
import { MOVES } from "./moves.js";

const TORSO = 52, UPPER = 26, FORE = 25, THIGH = 40, SHIN = 40, FLOOR = 196, RAD = Math.PI / 180;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const dir = a => [Math.sin(a * RAD), Math.cos(a * RAD)]; /* 0 points down, 90 to the right, 180 up */
const mix = (a, b, t) => typeof a === "number" ? a + (b - a) * t : a.map((v, i) => typeof v === "number" ? v + ((b[i] ?? v) - v) * t : v);
/* Elbow or knee: the third corner of a triangle whose two sides are the limb. side picks which way it bends. */
function joint(p, q, a, b, side) {
  let dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || .01; const far = a + b - .15; if (d > far) { dx *= far / d; dy *= far / d; d = far; q = [p[0] + dx, p[1] + dy]; }
  const u = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - u * u)); return [[p[0] + dx * u / d - dy / d * h * side, p[1] + dy * u / d + dx / d * h * side], q];
}
/* A hand or foot is [x, y], or [angle, angle, 1] when the whole limb should swing. */
function limb(p, spec, a, b, side) { if (spec[2] !== 1) return joint(p, spec, a, b, side); const [x, y] = dir(spec[0]), [u, v] = dir(spec[1]), m = [p[0] + x * a, p[1] + y * a]; return [m, [m[0] + u * b, m[1] + v * b]]; }

export function solve(m, t) {
  const keys = m.keys, n = keys.length, w = keys.map(k => k.w || 1), all = w.reduce((a, b) => a + b, 0); let at = (t % 1) * all, i = 0; while (i < n - 1 && at >= w[i]) at -= w[i++];
  let f = Math.min(1, at / w[i]); if (!m.even) f = f * f * (3 - 2 * f); const p = keys[i], q = keys[(i + 1) % n], v = k => { const a = p[k] ?? m[k] ?? BASE[k], b = q[k] ?? m[k] ?? BASE[k]; return a === undefined || b === undefined ? a : mix(a, b, f); };
  const h = v("h"), lean = v("t"), [sx, sy] = dir(180 - lean), sh = [h[0] + sx * TORSO, h[1] + sy * TORSO], front = m.front, e = m.e || (front ? [1, -1] : [1, 1]), k = m.k || (front ? [1, -1] : [-1, -1]);
  const px = dir(90 - lean), so = front ? 16 : 0, ho = front ? 8 : 0, S = [[sh[0] - px[0] * so, sh[1] - px[1] * so], [sh[0] + px[0] * so, sh[1] + px[1] * so]], H = [[h[0] - px[0] * ho, h[1] - px[1] * ho], [h[0] + px[0] * ho, h[1] + px[1] * ho]];
  const nod = lean + v("n"), [nx, ny] = dir(180 - nod), head = [sh[0] + nx * 21, sh[1] + ny * 21], neck = [sh[0] + nx * 9, sh[1] + ny * 9];
  return { h, sh, S, H, head, neck, nod, curve: v("c"), arms: [limb(S[0], v("L"), UPPER, FORE, e[0]), limb(S[1], v("R"), UPPER, FORE, e[1])], legs: [limb(H[0], v("l"), THIGH, SHIN, k[0]), limb(H[1], v("r"), THIGH, SHIN, k[1])], toes: [v("tl"), v("tr")], lean };
}
const BASE = { t: 0, n: 0, c: 0, tl: [11, 3], tr: [11, 3] };

const n1 = v => Math.round(v * 10) / 10, seg = (...p) => "M" + p.map(q => `${n1(q[0])} ${n1(q[1])}`).join("L");
const PARTS = ["arm0", "sleeve0", "leg0", "short0", "shoe0", "torso", "belly", "neck", "leg1", "short1", "shoe1", "hips", "head", "hair", "face", "arm1", "sleeve1"];
const ORDER = { side: PARTS, front: ["leg0", "short0", "shoe0", "leg1", "short1", "shoe1", "arm0", "sleeve0", "arm1", "sleeve1", "neck", "torso", "belly", "hips", "head", "hair", "face"] };
export const fig = (id, o = {}) => `<svg class="fig${o.cls ? " " + o.cls : ""}" viewBox="${MOVES[id]?.box || "40 8 240 200"}" data-move="${id}"${o.still ? " data-still" : ""} ${o.label === "" ? 'aria-hidden="true"' : `role="img" aria-label="Animation: ${MOVES[id]?.name || ""}"`}></svg>`;

const live = new Set(); let looping = false;
function build(svg) {
  const m = MOVES[svg.dataset.move]; if (!m) return null; const o = A.S?.avatar?.opt || {}, hex = (v, d) => /^[0-9a-f]{6}$/i.test(v || "") ? "#" + v : d, works = m.works || [];
  svg.style.setProperty("--skin", hex(o.skin, "#d08b5b")); svg.style.setProperty("--shirt", hex(o.cloth, "#1558a8")); svg.style.setProperty("--hairc", hex(o.hair, "#2c1b18"));
  const mat = m.mat ? `<rect class="mat" x="${m.mat[0]}" y="194" width="${m.mat[1]}" height="7" rx="3.5"/>` : `<ellipse class="shade" cx="160" cy="198" rx="58" ry="5"/>`;
  svg.innerHTML = mat + (m.extra || "") + ORDER[m.front ? "front" : "side"].map(p => `<path class="f-${p.replace(/\d/, "")}${/0$/.test(p) && !m.front ? " back" : ""}${[].concat({ arm: "arms", sleeve: "arms", leg: "legs", short: "legs", belly: "belly", torso: "torso", hips: ["hips", "legs"] }[p.replace(/\d/, "")]).some(q => works.includes(q)) ? " hot" : ""}" data-p="${p}"/>`).join(""); if (m.front) svg.classList.add("front"); else svg.classList.remove("front"); svg.style.setProperty("--burn", "oklch(.9 .17 98)");
  return { svg, m, p: Object.fromEntries([...svg.querySelectorAll("[data-p]")].map(e => [e.dataset.p, e])), shade: svg.querySelector(".shade"), seen: !("IntersectionObserver" in window) };
}
function draw(f, t) {
  const s = solve(f.m, t), set = (k, d) => f.p[k].setAttribute("d", d), front = f.m.front, towards = (a, b, r) => [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r];
  const [ux, uy] = dir(180 - s.lean), side = [-uy, ux], mid = [(s.h[0] + s.sh[0]) / 2 + side[0] * s.curve, (s.h[1] + s.sh[1]) / 2 + side[1] * s.curve];
  for (const i of [0, 1]) {
    const [el, ha] = s.arms[i], [kn, an] = s.legs[i], S = s.S[i], H = s.H[i], to = s.toes[i], foot = front ? [i ? 8 : -8, 3] : to;
    set("arm" + i, seg(S, el, ha)); set("sleeve" + i, seg(S, towards(S, el, .62))); set("leg" + i, seg(H, kn, an)); set("short" + i, seg(H, towards(H, kn, .6))); set("shoe" + i, seg(an, [an[0] + foot[0], an[1] + foot[1]]));
  }
  if (front) {
    const [a, b] = s.S, [c, d] = s.H; set("torso", `M${n1(a[0])} ${n1(a[1])}L${n1(b[0])} ${n1(b[1])}L${n1(d[0] + 1)} ${n1(d[1])}L${n1(c[0] - 1)} ${n1(c[1])}Z`); const w = towards(s.h, s.sh, .32); set("belly", `M${n1(w[0] - 6)} ${n1(w[1])}L${n1(w[0] + 6)} ${n1(w[1])}`); set("hips", seg(c, d));
  } else {
    set("torso", `M${n1(s.h[0])} ${n1(s.h[1])}Q${n1(mid[0])} ${n1(mid[1])} ${n1(s.sh[0])} ${n1(s.sh[1])}`); const q = k => { const p = towards(s.h, s.sh, k); return [p[0] - side[0] * -4 + side[0] * s.curve * .6, p[1] + side[1] * 4 + side[1] * s.curve * .6]; }; set("belly", seg(q(.16), q(.52))); set("hips", seg(s.h, towards(s.h, s.sh, .06)));
  }
  set("neck", seg(s.sh, s.neck)); const [hx, hy] = s.head, R = 12.5;
  set("head", `M${n1(hx - R)} ${n1(hy)}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`);
  const rot = (x, y) => { const a = s.nod * RAD, c = Math.cos(a), i = Math.sin(a); return `${n1(hx + x * c - y * i)} ${n1(hy + x * i + y * c)}`; };
  set("hair", front ? `M${rot(-13.4, 1)}A13.4 13.4 0 0 1 ${rot(13.4, 1)}Q${rot(10.5, -5.4)} ${rot(2, -5)}Q${rot(-8, -4.6)} ${rot(-13.4, 1)}Z` : `M${rot(12.2, -4.6)}A13.4 13.4 0 1 0 ${rot(-9, 9.6)}Q${rot(-3.4, 6)} ${rot(-3, .5)}Q${rot(2, -5)} ${rot(12.2, -4.6)}Z`);
  set("face", front ? `M${rot(-4.4, 1.6)}L${rot(-4.4, 1.7)}M${rot(4.4, 1.6)}L${rot(4.4, 1.7)}M${rot(-3.4, 6.4)}Q${rot(0, 8.8)} ${rot(3.4, 6.4)}` : `M${rot(6.6, .4)}L${rot(6.6, .5)}M${rot(5, 6.6)}Q${rot(8, 7.4)} ${rot(9.6, 5.4)}`);
  if (f.shade) { f.shade.setAttribute("cx", n1((s.h[0] + s.legs[0][1][0] + s.legs[1][1][0]) / 3 + 3)); f.shade.setAttribute("rx", n1(38 + Math.abs(s.legs[0][1][0] - s.legs[1][1][0]) * .5 - Math.max(0, 188 - Math.max(s.legs[0][1][1], s.legs[1][1][1])))); }
}
const eye = "IntersectionObserver" in window ? new IntersectionObserver(l => { for (const e of l) for (const f of live) if (f.svg === e.target) f.seen = e.isIntersecting; }, { rootMargin: "60px" }) : null;
function frame(now) {
  let any = false; for (const f of live) { if (!f.svg.isConnected) { live.delete(f); eye?.unobserve(f.svg); continue; } any = true; if (f.seen && !document.hidden && f.hold === undefined) draw(f, now / 1000 / f.m.per / (f.slow || 1)); }
  if (any) requestAnimationFrame(frame); else looping = false;
}
/* Brings any figure in the page to life. Called after each redraw; ones already moving are left alone. */
export function animate(root = document) {
  for (const svg of root.querySelectorAll("svg[data-move]")) {
    if (svg.dataset.on === svg.dataset.move) continue; for (const f of live) if (f.svg === svg) live.delete(f); const f = build(svg); if (!f) continue; svg.dataset.on = svg.dataset.move;
    draw(f, calm.matches || svg.dataset.still !== undefined ? f.m.still ?? .5 : performance.now() / 1000 / f.m.per); if (calm.matches || svg.dataset.still !== undefined) continue; live.add(f); eye?.observe(svg);
  }
  if (live.size && !looping) { looping = true; requestAnimationFrame(frame); }
}
/* Stops one figure where it is, for pausing a workout. */
export const freeze = (svg, on) => { for (const f of live) if (f.svg === svg) f.hold = on ? 1 : undefined; };
