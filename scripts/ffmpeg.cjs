const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const result = spawnSync(
  process.env.PYTHON_BIN || "python",
  ["-I", "-B", resolve(__dirname, "setup-ffmpeg.py"), ...process.argv.slice(2)],
  { stdio: "inherit", windowsHide: true }
);
if (result.error)
  console.error("Set PYTHON_BIN in be/.env to your Python executable.");
process.exitCode = result.status ?? 1;
