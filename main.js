const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell } = require("electron");
const path = require("path");
const fs = require("fs");

const MEDIA_EXTENSIONS = new Set([".m4a", ".mp3", ".wav", ".ogg", ".aac", ".flac", ".gif"]);

// Writable folder (outside app.asar) where users can drop audio files and gifs
const USER_ASSETS_DIR = path.join(app.getPath("userData"), "assets");
// Bundled defaults (inside your project in dev, inside app.asar in the build)
const DEFAULT_ASSETS_DIR = path.join(__dirname, "assets");

function listMedia(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && MEDIA_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

// Creates the user folder and seeds it with the bundled defaults
// whenever it contains no media (first run, or the folder was created empty).
// icon.jpg is not copied because .jpg is not in MEDIA_EXTENSIONS; the tray icon stays bundled.
function ensureUserAssetsFolder() {
  fs.mkdirSync(USER_ASSETS_DIR, { recursive: true });

  if (listMedia(USER_ASSETS_DIR).length > 0) return;

  for (const name of listMedia(DEFAULT_ASSETS_DIR)) {
    try {
      fs.copyFileSync(
        path.join(DEFAULT_ASSETS_DIR, name),
        path.join(USER_ASSETS_DIR, name),
        fs.constants.COPYFILE_EXCL // never overwrite user files
      );
    } catch (err) {
      console.error("Failed to copy default asset:", name, err);
    }
  }
}

// The renderer (script.js) asks for this path synchronously at startup
ipcMain.on("get-assets-path", (event) => {
  event.returnValue = USER_ASSETS_DIR;
});

let win = null;
let tray = null;

function createWindow() {
  const area = screen.getPrimaryDisplay().workArea;

  win = new BrowserWindow({
    width: 150,
    height: 150,
    x: area.x + area.width - 150 - 75,
    y: area.y + area.height - 150,

    resizable: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,

    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  win.on("will-move", (event, newBounds) => {
    const display = screen.getDisplayNearestPoint({
      x: newBounds.x + newBounds.width / 2,
      y: newBounds.y + newBounds.height / 2,
    });

    // Full physical screen bounds, including taskbar.
    const bounds = display.bounds;

    const minX = bounds.x;
    const minY = bounds.y;
    const maxX = bounds.x + bounds.width - newBounds.width;
    const maxY = bounds.y + bounds.height - newBounds.height;

    if (newBounds.x < minX || newBounds.x > maxX || newBounds.y < minY || newBounds.y > maxY) {
      event.preventDefault();
    }
  });

  win.loadFile("index.html");

  tray = new Tray(path.join(__dirname, "icon.png"));
  tray.setToolTip("Chibi Ye Shanguang");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Show App",
      click: () => {
        if (win && !win.isDestroyed()) win.show();
      },
    },
    {
      label: "Open Assets Folder",
      click: () => shell.openPath(USER_ASSETS_DIR),
    },
    {
      label: "Exit",
      click: () => app.quit(),
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on("click", () => {
    if (win && !win.isDestroyed()) win.show();
  });
}

ipcMain.on("minimise", () => {
  if (win && !win.isDestroyed()) win.hide();
});

ipcMain.on("quit-app", () => {
  app.quit();
});

app.whenReady().then(() => {
  ensureUserAssetsFolder();
  console.log("USER_ASSETS_DIR:", USER_ASSETS_DIR); // shows in the terminal in dev
  createWindow();
});

app.on("window-all-closed", () => {
  // Keep running in the system tray.
});