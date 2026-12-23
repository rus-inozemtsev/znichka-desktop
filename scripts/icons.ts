/**
 * Generates the icons of the app from the "Znichka" ornament.
 *
 * - draws the icon with a falling star made of crosses
 * - converts it to the formats that Tauri needs
 *
 * @see https://v2.tauri.app/develop/icons/
 * @see https://bun.sh/docs/runtime/shell
 * @see https://bun.sh/docs/runtime/file-io
 */
import { $ } from "bun";

const ICONS_DIR = "src-tauri/icons";

/** Crosses of the ornament. Each "X" is a cross. */
const PATTERN = [
  "......X.X",
  ".....X.X.",
  "....X.X.X",
  ".....X.X.",
  "..X.X.X..",
  ".XXX.....",
  "XX.XX....",
  ".XXX.....",
  "..X......",
];

/** Position of the first cross, in units of the drawing. */
const START = 188;

/** Distance between adjacent crosses, in units of the drawing. */
const STEP = 75;

const crosses = PATTERN.flatMap((row, y) =>
  Array.from(row, (cell, x) =>
    cell === "X"
      ? `M${START + x * STEP} ${START + y * STEP}l48 48m0 -48l-48 48`
      : "",
  ),
).join("");
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect x="100" y="100" width="824" height="824" rx="185" fill="#fff7ed"/><path d="${crosses}" stroke="#b3261e" stroke-width="22" stroke-linecap="round" fill="none"/></svg>`;

await Bun.write(`${ICONS_DIR}/icon.svg`, icon);
await $`bun tauri icon ${ICONS_DIR}/icon.svg --output ${ICONS_DIR}`;
await $`rm -rf ${ICONS_DIR}/android ${ICONS_DIR}/ios`;
