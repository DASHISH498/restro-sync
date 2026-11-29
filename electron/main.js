const path = require("path");
const { app, BrowserWindow, dialog, shell, globalShortcut } = require("electron");

const LIVE_APP_URL = "https://restro-sync-sable.vercel.app";
const APP_ICON_PATH = path.join(__dirname, "icon.ico");
const MIN_ZOOM_FACTOR = 0.5;
const MAX_ZOOM_FACTOR = 2.5;
const ZOOM_STEP = 0.1;

let mainWindow = null;
let currentZoomFactor = 1.0;

function setWindowZoom(nextFactor) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const clamped = Math.min(
    MAX_ZOOM_FACTOR,
    Math.max(MIN_ZOOM_FACTOR, Number(nextFactor.toFixed(2)))
  );
  currentZoomFactor = clamped;
  mainWindow.webContents.setZoomFactor(clamped);
}

function zoomIn() {
  setWindowZoom(currentZoomFactor + ZOOM_STEP);
}

function zoomOut() {
  setWindowZoom(currentZoomFactor - ZOOM_STEP);
}

function resetZoom() {
  setWindowZoom(1.0);
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: "RestroSync POS",
    icon: APP_ICON_PATH,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.webContents.setVisualZoomLevelLimits(1, 3).catch(() => {});

  // Handle Ctrl + Plus / Minus / 0 directly inside Electron window
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const hasCtrlOrCmd = input.control || input.meta;
    if (!hasCtrlOrCmd || input.alt) return;

    if (input.key === "+" || input.key === "=") {
      event.preventDefault();
      zoomIn();
    } else if (input.key === "-" || input.key === "_") {
      event.preventDefault();
      zoomOut();
    } else if (input.key === "0") {
      event.preventDefault();
      resetZoom();
    }
  });

  // Sync zoom factor if changed via Ctrl + Mouse Wheel
  mainWindow.webContents.on("zoom-changed", (_event, zoomDirection) => {
    if (zoomDirection === "in") {
      zoomIn();
    } else if (zoomDirection === "out") {
      zoomOut();
    }
  });

  // Re-apply zoom after page navigation/reload
  mainWindow.webContents.on("did-finish-load", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.setZoomFactor(currentZoomFactor);
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.setZoomFactor(currentZoomFactor);
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(LIVE_APP_URL) || url.startsWith("about:blank")) {
      return { action: "allow" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;

      dialog.showErrorBox(
        "Unable to Load RestroSync POS",
        `Could not load:\n${validatedURL || LIVE_APP_URL}\n\nReason: ${errorDescription} (${errorCode})\n\nPlease check your internet connection and try again.`
      );
    }
  );

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.loadURL(LIVE_APP_URL);
}

app.whenReady().then(() => {
  createMainWindow();

  // Register Ctrl/Cmd + Plus/Minus/0 shortcuts when app window is focused
  globalShortcut.register("CommandOrControl+=", () => {
    if (mainWindow && mainWindow.isFocused()) zoomIn();
  });
  globalShortcut.register("CommandOrControl+Plus", () => {
    if (mainWindow && mainWindow.isFocused()) zoomIn();
  });
  globalShortcut.register("CommandOrControl+numadd", () => {
    if (mainWindow && mainWindow.isFocused()) zoomIn();
  });
  globalShortcut.register("CommandOrControl+-", () => {
    if (mainWindow && mainWindow.isFocused()) zoomOut();
  });
  globalShortcut.register("CommandOrControl+numsub", () => {
    if (mainWindow && mainWindow.isFocused()) zoomOut();
  });
  globalShortcut.register("CommandOrControl+0", () => {
    if (mainWindow && mainWindow.isFocused()) resetZoom();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});