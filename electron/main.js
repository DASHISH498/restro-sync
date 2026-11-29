const path = require("path");
const { app, BrowserWindow, dialog, shell } = require("electron");

const path = require("path");
const LIVE_APP_URL = "https://restro-sync-sable.vercel.app";
const APP_ICON_PATH = path.join(__dirname, "icon.ico");


let mainWindow = null;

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

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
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

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});