/**
 * Generates the icons of the app from the "Znichka" ornament.
 *
 * - draws the app icon and a simpler tray icon
 * - converts both pictures to the formats that Tauri needs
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

/** Crosses of the tray icon. It has fewer of them, because it is small. */
const TRAY_PATTERN = [
  "....X.X",
  "...X.X.",
  "..X.X..",
  ".XXX...",
  "XX.XX..",
  ".XXX...",
  "..X....",
];

/** Position, step and size of the crosses, in units of the drawing. */
interface Stitch {
  start: number;
  step: number;
  size: number;
}

/** Builds the path of all crosses of a pattern. */
function drawCrosses(pattern: string[], { start, step, size }: Stitch): string {
  return pattern
    .flatMap((row, y) =>
      Array.from(row, (cell, x) =>
        cell === "X"
          ? `M${start + x * step} ${start + y * step}l${size} ${size}m0 -${size}l-${size} ${size}`
          : "",
      ),
    )
    .join("");
}

const crosses = drawCrosses(PATTERN, { start: 188, step: 75, size: 48 });
const trayCrosses = drawCrosses(TRAY_PATTERN, { start: 2, step: 6, size: 4 });
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect x="100" y="100" width="824" height="824" rx="185" fill="#372aac"/><path d="${crosses}" stroke="#fff7ed" stroke-width="22" stroke-linecap="round" fill="none"/></svg>`;
const trayIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><path d="${trayCrosses}" stroke="#000" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;

await Bun.write(`${ICONS_DIR}/icon.svg`, icon);
await Bun.write(`${ICONS_DIR}/tray.svg`, trayIcon);
await $`bun tauri icon ${ICONS_DIR}/icon.svg --output ${ICONS_DIR}`;
await $`rm -rf ${ICONS_DIR}/android ${ICONS_DIR}/ios`;
await $`bun tauri icon ${ICONS_DIR}/tray.svg --output ${ICONS_DIR} --png 44`;
await $`mv ${ICONS_DIR}/44x44.png ${ICONS_DIR}/tray.png`;
