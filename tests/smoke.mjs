// Smoke test: serve the app, fetch every asset, assert core UI hooks exist.
import { spawn } from "node:child_process";

const port = 5219;
const server = spawn("python3", ["-m", "http.server", String(port)], { cwd: new URL("..", import.meta.url).pathname });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failures++; };

try {
  await wait(700);
  const html = await (await fetch(`http://127.0.0.1:${port}/index.html`)).text();
  check("title", html.includes("Grey Cat Deals Ledger"));
  check("board mount", html.includes('id="board"'));
  check("add dialog", html.includes('id="dealDialog"'));
  check("forecast panel", html.includes('id="forecast"'));
  const js = await (await fetch(`http://127.0.0.1:${port}/src/app.js`)).text();
  check("seed deals", js.includes("Nebius Token Factory") && js.includes("Presage"));
  check("urgency logic", js.includes("daysLeft(d) <= 3"));
  check("sentry partner hook", js.includes("__SENTRY_DSN__"));
  check("convex live client", js.includes('convexCall("query", "deals:list"') && js.includes('convexMutate("deals:add"'));
  const cfg = await (await fetch(`http://127.0.0.1:${port}/src/config.js`)).text();
  check("convex config slot", cfg.includes("window.CONVEX_URL"));
  const css = await (await fetch(`http://127.0.0.1:${port}/src/styles.css`)).text();
  check("urgent card style", css.includes(".card.urgent"));
} finally {
  server.kill();
}
process.exit(failures ? 1 : 0);
