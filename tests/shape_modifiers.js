/* Web helper self-check only. This does not compare the browser tool with desktop Inkscape.
   Parity requires the shape the browser tool actually draws, including drag, Ctrl, Shift,
   on-canvas handles, and toolbar controls, against Inkscape 1.5-dev (5ebced1). */
const G = require("../web/js/tools/shape-geom.js");

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL", msg);
    process.exitCode = 1;
  } else {
    console.log("PASS", msg);
  }
}

const start = { x: 10, y: 20 };
const end = { x: 50, y: 40 };

const plain = G.rectBox(start, end, {});
assert(plain.x === 10 && plain.y === 20 && plain.w === 40 && plain.h === 20, "plain rectangle uses the drag corners");

const fromCenter = G.rectBox(start, end, { shift: true });
assert(fromCenter.x === -30 && fromCenter.y === 0 && fromCenter.w === 80 && fromCenter.h === 40, "Shift draws the rectangle around the start point");

const square = G.rectBox(start, end, { ctrl: true, alt: true });
assert(Math.abs(square.w - square.h) < 1e-9, "Ctrl+Alt makes a square");

const ratio = G.rectBox(start, { x: 50, y: 35 }, { ctrl: true });
assert(Math.abs(ratio.w / ratio.h - Math.round(ratio.w / ratio.h)) < 1e-9, "Ctrl snaps the rectangle to an integer ratio");

const circle = G.ellipseBox(start, end, { ctrl: true, alt: true });
assert(Math.abs(circle.w - circle.h) < 1e-9, "Ctrl+Alt makes a circle");

console.log(process.exitCode ? "modifier tests failed" : "modifier tests passed");
