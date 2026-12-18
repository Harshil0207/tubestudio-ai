const fs = require("node:fs");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { parseEnv } = require("node:util");
const root = path.resolve(__dirname, "..");
const home = path.join(root, ".local", "admin");
const pg = path.join(process.env.ProgramFiles, "PostgreSQL", "19", "bin");
const app = path.join(process.env.ProgramFiles, "pgAdmin 4");
const profile = path.join(home, "pgAdmin", "pgadmin4.db");
const passfile = path.join(home, "postgresql", "pgpass.conf");
const config = require("./pgadmin.json").Servers["1"];
const db = new URL(
  parseEnv(fs.readFileSync(path.join(root, "be", ".env"), "utf8")).DATABASE_URL
);
if (
  db.hostname !== config.Host ||
  +db.port !== config.Port ||
  db.username !== config.Username ||
  db.pathname !== "/" + config.MaintenanceDB ||
  !db.password
) {
  throw Error(
    "Expected the TubeStudio local database on port 55467. Check be/.env."
  );
}
const env = {
  ...process.env,
  APPDATA: home,
  PGPASSFILE: passfile,
  PYTHONDONTWRITEBYTECODE: "1",
};
delete env.Path;
env.PATH = path.join(app, "runtime") + ";" + process.env.PATH;
fs.mkdirSync(path.dirname(passfile), { recursive: true });
const password = decodeURIComponent(db.password);
if (/[\r\n]/.test(password)) throw Error("Invalid password format");
fs.writeFileSync(
  passfile,
  [
    db.hostname,
    db.port,
    config.MaintenanceDB,
    db.username,
    password.replace(/[\\:]/g, "\\$&"),
  ].join(":") + "\n",
  { mode: 0o600 }
);
const args = [
  "-h",
  db.hostname,
  "-p",
  db.port,
  "-U",
  db.username,
  "-d",
  config.MaintenanceDB,
];
function run(file, argv) {
  return execFileSync(file, argv, { env, windowsHide: true, encoding: "utf8" });
}
if (!fs.existsSync(profile)) {
  const setup = path.join(app, "web", "setup.py");
  const python = path.join(app, "python", "python.exe");
  run(python, ["-s", setup, "setup-db"]);
  run(python, [
    "-s",
    setup,
    "load-servers",
    path.join(__dirname, "pgadmin.json"),
  ]);
}
try {
  run(path.join(pg, "pg_isready.exe"), args);
} catch (err) {
  if (err.status !== 2) throw err;
  const data = path.join(root, ".local", "pg");
  if (!fs.existsSync(path.join(data, "PG_VERSION")))
    throw Error("No project database found.");
  const server = spawn(
    path.join(pg, "postgres.exe"),
    ["-D", data, "-p", db.port, "-h", db.hostname],
    { windowsHide: true, detached: true, stdio: "ignore" }
  );
  server.unref();
  for (let i = 0; i < 30; i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    try {
      run(path.join(pg, "pg_isready.exe"), args);
      break;
    } catch {
      /* wait for startup */
    }
  }
}
console.log(
  run(path.join(pg, "psql.exe"), [
    "-X",
    "-w",
    ...args,
    "-c",
    "SELECT current_database(), current_user, inet_server_port();",
    "-c",
    "\\dt",
  ])
);
async function openAdmin() {
  const port = "55050";
  const address = "http://127.0.0.1:" + port;
  const shortcut = path.join(home, "open.html");
  function launch() {
    if (!process.argv.includes("--headless"))
      spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          "Start-Process -FilePath $env:TS_ADMIN_LINK",
        ],
        { windowsHide: true, env: { ...process.env, TS_ADMIN_LINK: shortcut } }
      );
  }
  if (fs.existsSync(shortcut)) {
    try {
      const probe = await fetch(address + "/", {
        redirect: "manual",
        signal: AbortSignal.timeout(1800),
      });
      if (probe.status === 401 || probe.status === 403) {
        launch();
        return;
      }
    } catch {
      /* Start a new session below. */
    }
  }
  const key = require("node:crypto").randomBytes(32).toString("hex");
  const server = spawn(
    path.join(app, "python", "python.exe"),
    ["-s", path.join(app, "web", "pgAdmin4.py")],
    {
      env: {
        ...env,
        PGADMIN_INT_PORT: port,
        PGADMIN_INT_KEY: key,
        PGADMIN_SERVER_MODE: "OFF",
      },
      windowsHide: true,
      stdio: "ignore",
    }
  );
  let active = true;
  server.on("exit", () => {
    if (
      active &&
      fs.existsSync(shortcut) &&
      fs.readFileSync(shortcut, "utf8").includes(key)
    )
      fs.unlinkSync(shortcut);
    active = false;
  });
  for (let i = 0; i < 60 && active; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const check = await fetch(address + "/?key=" + key, {
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });
      if (
        !check.headers
          .getSetCookie()
          .some((c) => c.startsWith("PGADMIN_INT_KEY=" + key))
      )
        continue;
      fs.writeFileSync(
        shortcut,
        '<!doctype html><meta name="referrer" content="no-referrer"><script>location.replace("' +
          address +
          "/?key=" +
          key +
          '")</script>'
      );
      console.log("TubeStudio pgAdmin is ready. Keep this window open.");
      launch();
      return;
    } catch {
      /* local server is starting */
    }
  }
  if (active) server.kill();
  throw Error(
    "Could not start pgAdmin. Check port 55050 or reopen the existing local session."
  );
}
if (!process.argv.includes("--check")) openAdmin();
