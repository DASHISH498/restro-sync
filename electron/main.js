const { app, BrowserWindow, dialog, shell } = require("electron");

const LIVE_APP_URL = "https://restro-sync-sable.vercel.app";

let mainWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: "RestroSync POS",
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

  // Open external links (like Razorpay/help/docs) outside the POS window when appropriate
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
      // Ignore aborted navigations during reloads/redirects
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