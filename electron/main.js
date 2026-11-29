const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const http = require("http");

let nextServer = null;
let serverErrorLog = "";
const PORT = 3000;
const APP_URL = `http://localhost:${PORT}`;

function findStandaloneServer() {
  const baseDir = path.join(process.resourcesPath, "standalone");
  const directServer = path.join(baseDir, "server.js");
  if (fs.existsSync(directServer)) {
    return { cwd: baseDir, script: directServer };
  }

  // Fallback if Next.js nested the app under project folder name
  if (fs.existsSync(baseDir)) {
    const entries = fs.readdirSync(baseDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const nestedServer = path.join(baseDir, entry.name, "server.js");
        if (fs.existsSync(nestedServer)) {
          return { cwd: path.join(baseDir, entry.name), script: nestedServer };
        }
      }
    }
  }

  return null;
}

function loadEnvLocalIfPresent() {
  const envCandidates = [
    path.join(process.resourcesPath, ".env.local"),
    path.join(__dirname, "..", ".env.local"),
  ];

  const loadedVars = {};
  for (const envPath of envCandidates) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex === -1) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let val = trimmed.slice(eqIndex + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      loadedVars[key] = val;
    }
  }
  return loadedVars;
}

function createMainWindow(serverStarted) {
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: "RestroSync POS",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    dialog.showErrorBox(
      "Page Load Failed",
      `Could not load ${APP_URL}\nError: ${errorDescription} (${errorCode})\n\nServer Log:\n${serverErrorLog || "No server stderr output"}`
    );
  });

  if (!serverStarted) {
    dialog.showErrorBox(
      "Local POS Server Did Not Start",
      `Server did not respond at ${APP_URL} in time.\n\nServer Log:\n${serverErrorLog || "No server stderr output"}`
    );
  }

  win.loadURL(APP_URL);
}

function waitForServer(url, retries = 45, delayMs = 400) {
  return new Promise((resolve) => {
    let attempts = 0;

    const check = () => {
      attempts += 1;
      const req = http.get(url, (res) => {
        res.resume();
        resolve(true);
      });

      req.on("error", () => {
        if (attempts >= retries) {
          resolve(false);
        } else {
          setTimeout(check, delayMs);
        }
      });

      req.setTimeout(1000, () => {
        req.destroy();
      });
    };

    check();
  });
}

function startPackagedNextServer() {
  const target = findStandaloneServer();
  if (!target) {
    dialog.showErrorBox(
      "Server Bundle Missing",
      `Could not find standalone server.js inside:\n${path.join(process.resourcesPath, "standalone")}`
    );
    return;
  }

  const envFromFile = loadEnvLocalIfPresent();

  nextServer = spawn(process.execPath, [target.script], {
    cwd: target.cwd,
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      ...envFromFile,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
    },
  });

  if (nextServer.stderr) {
    nextServer.stderr.on("data", (chunk) => {
      serverErrorLog = (serverErrorLog + chunk.toString()).slice(-1500);
    });
  }

  nextServer.on("error", (err) => {
    serverErrorLog += `\nSpawn error: ${err.message}`;
  });
}

app.whenReady().then(async () => {
  if (!app.isPackaged) {
    createMainWindow(true);
    return;
  }

  startPackagedNextServer();
  const ready = await waitForServer(APP_URL);
  createMainWindow(ready);
});

app.on("window-all-closed", () => {
  if (nextServer && !nextServer.killed) {
    nextServer.kill();
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});