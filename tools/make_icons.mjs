/* Home-screen and browser icons (2026-12-15): the arched doorway of the "Riwaq" design (see door() below), rendered to:
     site/apple-touch-icon.png      180  iOS home screen; opaque, full bleed (iOS rounds the corners itself)
     site/icons/icon-192.png, -512  manifest "any"
     site/icons/maskable-192, -512  manifest "maskable": the mark inside the central 80 % safe circle
     site/favicon.ico               16/32/48 for browsers and tools that ask for /favicon.ico
     site/favicon.svg               the tab icon (a simpler door: the lattice is mush at 16 px)
   Run: node tools/make_icons.mjs  (Playwright's Chromium; ImageMagick `convert` for the .ico). Commit the output. */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { createRequire } from "module";
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = path.join(ROOT, "site");
const NIGHT = "#16224a", BRASS = "#ec8a52", PALM = "#1f6b4a";

const lattice = (cell, col, op, id) => `<pattern id="${id}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse"><g fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${(cell / 40 * 1.1).toFixed(2)}">${
  [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([x, y]) => `<circle cx="${x * cell}" cy="${y * cell}" r="${cell / 2}"/>`).join("")}</g></pattern>`;
/* the doorway (chosen by the owner 2026-12-15 from three drafts): a palm-green arched door with the white lattice, like the
   series covers, framed by a brass arch with the star at its keystone, on the indigo band colour. k scales it about the centre. */
const door = k => {
  const w = 200 * k, h = 270 * k, x = 256 - w / 2, y = 256 - h / 2 + 14 * k, r = w / 2, R = r + 26 * k, n = v => +v.toFixed(2);
  return `<clipPath id="d"><path d="M${n(x)} ${n(y + h)}V${n(y + r)}a${n(r)} ${n(r)} 0 0 1 ${n(w)} 0V${n(y + h)}z"/></clipPath>
<linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-opacity="0"/><stop offset="1" stop-opacity=".35"/></linearGradient>
<path d="M${n(x - 26 * k)} ${n(y + h)}V${n(y + r)}a${n(R)} ${n(R)} 0 0 1 ${n(w + 52 * k)} 0V${n(y + h)}" fill="none" stroke="${BRASS}" stroke-width="${n(10 * k)}" stroke-linecap="round"/>
<g clip-path="url(#d)"><rect width="512" height="512" fill="${PALM}"/><rect width="512" height="512" fill="url(#lw)"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="url(#sh)"/></g>
<path d="M${n(x - 52 * k)} ${n(y + h)}h${n(w + 104 * k)}" stroke="${BRASS}" stroke-width="${n(10 * k)}" stroke-linecap="round"/>
<path transform="translate(256 ${n(y - 30 * k)}) scale(${n(5.2 * k)})" d="M0-5l1.6 3.4L5 0 1.6 1.6 0 5-1.6 1.6-5 0-1.6-1.6z" fill="${BRASS}"/>`;
};
const icon = k => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${lattice(64, BRASS, .10, "lt")}${lattice(40, "#fff", .13, "lw")}</defs><rect width="512" height="512" fill="${NIGHT}"/><rect width="512" height="512" fill="url(#lt)"/>${door(k)}</svg>`;

const FULL = icon(.93), MASK = icon(.74);   // MASK: everything inside the central 80 % circle that Android may crop to
/* the tab icon: the same door, drawn for 16-32 px (no lattice, thicker arch) */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${NIGHT}"/><path d="M11 27V15a5 5 0 0 1 10 0v12z" fill="${PALM}"/><path d="M8.2 27V15a7.8 7.8 0 0 1 15.6 0v12" fill="none" stroke="${BRASS}" stroke-width="1.8" stroke-linecap="round"/><path d="M5.5 27h21" stroke="${BRASS}" stroke-width="1.8" stroke-linecap="round"/><path transform="translate(16 6.2) scale(.62)" d="M0-5l1.6 3.4L5 0 1.6 1.6 0 5-1.6 1.6-5 0-1.6-1.6z" fill="${BRASS}"/></svg>`;

const out = [
  ["apple-touch-icon.png", FULL, 180], ["icons/icon-192.png", FULL, 192], ["icons/icon-512.png", FULL, 512],
  ["icons/maskable-192.png", MASK, 192], ["icons/maskable-512.png", MASK, 512],
];
fs.mkdirSync(path.join(SITE, "icons"), { recursive: true });
fs.writeFileSync(path.join(SITE, "favicon.svg"), FAVICON + "\n");
const tmp = fs.mkdtempSync("/tmp/icons-");
const browser = await chromium.launch();
const page = await browser.newPage();
const shot = async (svg, size, file) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:${NIGHT}}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: file, omitBackground: false });   // a screenshot has no alpha: iOS gets an opaque icon
};
for (const [name, svg, size] of out) await shot(svg, size, path.join(SITE, name));
const ico = [];
for (const size of [16, 32, 48]) { const f = path.join(tmp, `f${size}.png`); await shot(FAVICON, size, f); ico.push(f); }
await browser.close();
execFileSync("convert", [...ico, path.join(SITE, "favicon.ico")]);
fs.rmSync(tmp, { recursive: true });
console.log("icons written:", out.map(o => o[0]).join(", "), "+ favicon.ico, favicon.svg");
