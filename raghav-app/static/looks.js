/* The colours of the interface. Each look is a set of hues and strengths; app.css turns them into every surface, line and
   button. All of them were checked for readable text on every screen. */
import { A, icon } from "./ui.js";

/* id: name, two colours for its swatch, and what it sets. h: surface, c: how strongly it is tinted, a: buttons, b: second colour */
export const LOOKS = {
  photo: { name: "Match the wallpaper", sw: ["conic-gradient(oklch(.8 .13 80), oklch(.72 .15 38), oklch(.68 .15 330), oklch(.74 .12 185), oklch(.8 .13 80))"] },
  saffron: { name: "Saffron", sw: ["oklch(.79 .155 62)", "oklch(.34 .05 48)"], h: 48, c: .03, a: 64, ac: .15, b: 28 },
  outfield: { name: "Outfield", sw: ["oklch(.82 .17 142)", "oklch(.33 .055 152)"], h: 154, c: .034, a: 142, ac: .165, b: 105 },
  lagoon: { name: "Lagoon", sw: ["oklch(.83 .12 188)", "oklch(.34 .05 192)"], h: 192, c: .032, a: 188, ac: .12, b: 155 },
  rose: { name: "Rose", sw: ["oklch(.78 .145 12)", "oklch(.33 .055 5)"], h: 6, c: .034, a: 12, ac: .13, b: 335 },
  orchid: { name: "Orchid", sw: ["oklch(.79 .145 322)", "oklch(.33 .06 318)"], h: 318, c: .036, a: 322, ac: .14, b: 355 },
  graphite: { name: "Graphite", sw: ["oklch(.93 .004 90)", "oklch(.3 .003 90)"], h: 90, c: .002, a: 90, ac: .008, b: 90 },
  daylight: { name: "Daylight", sw: ["oklch(.99 .004 90)", "oklch(.7 .15 52)"], light: true, h: 82, c: .012, a: 46, ac: .14, b: 90 }
};
export const lookOf = () => LOOKS[A.S.settings.look] ? A.S.settings.look : "photo";
const face = l => `style="--s1:${l.sw[0]};--s2:${l.sw[1] || l.sw[0]}"`;
export const swatches = () => { const on = lookOf(); return Object.entries(LOOKS).map(([k, l]) => `<button class="look${l.light ? " bright" : ""}" data-do="look" data-id="${k}" aria-pressed="${k === on}" aria-label="${l.name}" data-tip="${l.name}" ${face(l)}><i></i></button>`).join(""); };
/* On the home screen, top right: colours, the photo behind, and the layout. */
export const designBar = () => `<div class="design glass${A.designOpen ? " shown" : ""}" role="group" aria-label="Design"><div class="tools" id="tools"><div><span class="looks" role="group" aria-label="Interface colour">${swatches()}</span><span class="bar-line" aria-hidden="true"></span><button class="round" data-do="wall" aria-label="Next wallpaper" data-tip="Next wallpaper">${icon("image")}</button><button class="round" data-do="arrange" aria-label="Arrange widgets" data-tip="Arrange widgets">${icon("widgets")}</button><span class="bar-line" aria-hidden="true"></span></div></div><button class="round fold" data-do="design" aria-expanded="${!!A.designOpen}" aria-controls="tools" aria-label="Colours, wallpaper and layout" data-tip="${A.designOpen ? "Close" : "Colours, wallpaper and layout"}">${icon(A.designOpen ? "x" : "palette")}</button></div>`;
/* The same choice with names, for the Me page. */
export const lookCards = () => { const on = lookOf(); return `<div class="look-cards">${Object.entries(LOOKS).map(([k, l]) => `<button data-do="look" data-id="${k}" aria-pressed="${k === on}" class="${l.light ? "bright" : ""}" ${face(l)}><span class="mini" aria-hidden="true"><i></i><i></i><i></i><b></b></span>${l.name}</button>`).join("")}</div>`; };
