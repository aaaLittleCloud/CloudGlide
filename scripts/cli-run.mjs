// Temporary verification runner: calls the OpenClaw CLI with argv arrays,
// avoiding PowerShell's native-argument mangling. stdio inherit only.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const fnPath = args[args.indexOf("--fn-file") + 1];
if (fnPath) {
  const idx = args.indexOf("--fn-file");
  args.splice(idx, 2, "--fn", readFileSync(fnPath, "utf8").replace(/\s+/g, " "));
}

const entry = path.resolve("node_modules/openclaw/openclaw.mjs");
const result = spawnSync(process.execPath, [entry, ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    OPENCLAW_STATE_DIR: path.resolve(".openclaw-state"),
    OPENCLAW_CONFIG_PATH: path.resolve(".openclaw-state/openclaw.json"),
    OPENCLAW_NO_RESPAWN: "1",
  },
  timeout: 120_000,
});
process.exit(result.status ?? 1);
