import { migrateDataDir } from "../core/migrate";
import { app, BrowserWindow, ipcMain, dialog, shell, Menu, Notification } from "electron";
import path from "node:path";
import { registerIpc as registerCoreIpc } from "./ipc";

// electron-vite emits CJS for the main process, so __dirname already exists.
const isDev = !!process.env.ELECTRON_RENDERER_URL;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: "UniX",
    backgroundColor: "#ffffff",
    // The window has no separate title bar. The renderer's own brand row and
    // topbar sit flush against the top edge, and the native caption buttons are
    // drawn over them. A normal frame put a black strip above the white app
    // whenever Windows was in dark mode — a second title bar the design never had.
    // macOS keeps its traffic lights, inset over the sidebar.
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const }
      : process.platform === "win32"
        ? {
            titleBarStyle: "hidden" as const,
            // Matches the app's topbar until the renderer reports the active theme;
            // `unix:titlebar-theme` repaints it on every theme change.
            titleBarOverlay: { color: "#ffffff", symbolColor: "#1a1a1a", height: 48 },
          }
        : {}),
    icon: path.join(__dirname, "../../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
    // Startup timing hook: written as soon as the first frame is ready, with no
    // artificial delay, so the measurement reflects the app rather than the
    // screenshot harness.
    const stamp = process.env.UNIX_STARTUP_STAMP;
    if (stamp) {
      void import("node:fs").then((fs) =>
        fs.writeFileSync(stamp, String(Date.now()), "utf8"),
      );
    }
  });

  // Verification hook: render once, write a PNG, then exit. Used by the release
  // checklist so a build can prove the window actually painted.
  //
  // Driven from ready-to-show rather than did-finish-load: in a packaged build
  // the renderer's module graph loads after the document finishes, so capturing
  // on did-finish-load races the first React paint and sometimes yields a blank
  // frame. ready-to-show also fires later, which makes the wait unnecessary.
  const shot = process.env.UNIX_SCREENSHOT;
  if (shot) {
    mainWindow.once("ready-to-show", () => {
      setTimeout(async () => {
        const fail = async (reason: string) => {
          await import("node:fs").then((fs) =>
            fs.writeFileSync(shot + ".error.txt", reason, "utf8"),
          );
          app.exit(1);
        };

        try {
          const theme = process.env.UNIX_SCREENSHOT_THEME;
          if (theme) {
            await mainWindow!.webContents.executeJavaScript(
              `(() => {
                 localStorage.setItem("unix-theme", ${JSON.stringify(theme)});
                 document.documentElement.dataset.theme = ${JSON.stringify(theme)};
               })()`,
            );
            await new Promise((r) => setTimeout(r, 400));
          }

          const click = process.env.UNIX_SCREENSHOT_CLICK;
          if (click) {
            const clicked = await mainWindow!.webContents.executeJavaScript(
              `(() => {
                 const target = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(click)});
                 if (target) target.click();
                 return Boolean(target);
               })()`,
            );
            if (!clicked) {
              await fail(`button not found: ${click}`);
              return;
            }
            await new Promise((r) => setTimeout(r, 700));
          }

          const image = await mainWindow!.webContents.capturePage();
          const png = image.toPNG();
          if (png.length < 1000) {
            await fail(`captured frame looks empty: ${png.length} bytes`);
            return;
          }
          const fs = await import("node:fs");
          fs.writeFileSync(shot, png);
          app.exit(0);
        } catch (error) {
          await fail(String(error));
        }
      }, 2200);
    });
  }

  mainWindow.webContents.on("console-message", (_e, level, message) => {
    if (process.env.UNIX_DEBUG) console.log(`[renderer:${level}] ${message}`);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  if (isDev) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL!);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

/**
 * Data directory.
 *
 * Electron derives userData from package.json "name", which is "unix-desktop" —
 * the npm package slug, not the name on the window. Pin it so the folder matches
 * the product and the docs, and so renaming the package later cannot silently
 * orphan everyone's sessions.
 *
 * Earlier builds wrote to "unix-desktop". Those users must not lose their
 * transcripts, so the old directory is moved on first launch of the new layout.
 */
const APP_DATA = app.getPath("appData");
const DATA_DIR = path.join(APP_DATA, "UniX");
const LEGACY_DIR = path.join(APP_DATA, "unix-desktop");

app.setPath("userData", DATA_DIR);

const migrated = migrateDataDir(LEGACY_DIR, DATA_DIR);
if (process.env.UNIX_DEBUG) console.log("[migrate]", migrated.status);

app.whenReady().then(() => {
  // Windows/Linux draw the menu inside the window frame, so File/Edit/View/Window
  // sits between the title bar and the app. Drop it entirely: nothing in it is
  // reachable from the UI's own controls, and clipboard shortcuts are handled by
  // Chromium's renderer, not by menu roles. macOS keeps its application menu.
  if (process.platform !== "darwin") Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

function registerIpc() {
  ipcMain.handle("unix:pick-workspace", async () => {
    const result = await dialog.showOpenDialog({
      title: "选择工作区目录",
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle("unix:app-info", () => ({
    version: app.getVersion(),
    platform: process.platform,
    dataDir: app.getPath("userData"),
  }));

  /**
   * Repaint the native caption buttons for the active palette.
   *
   * With `titleBarStyle: "hidden"` the buttons float over the renderer, so their
   * background is a solid colour Electron paints, not something CSS can reach.
   * Leaving it at the initial white made the window's top-right corner a white
   * block on every dark theme.
   */
  ipcMain.handle(
    "unix:titlebar-theme",
    (event, input: { color?: unknown; symbolColor?: unknown }) => {
      if (process.platform !== "win32") return false;
      const hex = (value: unknown) =>
        typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
      const color = hex(input?.color);
      const symbolColor = hex(input?.symbolColor);
      if (!color || !symbolColor) return false;
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return false;
      win.setTitleBarOverlay({ color, symbolColor, height: 48 });
      return true;
    },
  );

  /**
   * A finished turn, announced while the user is looking at something else.
   *
   * The renderer decides *when* (a long turn, an unfocused window); this only
   * draws the OS notification and brings the window forward when it is clicked.
   * Nothing is announced when the window is focused: a banner for something the
   * user is already watching is noise.
   */
  ipcMain.handle("unix:notify", (_e, payload: unknown) => {
    const body = (typeof payload === "object" && payload !== null ? payload : {}) as Record<string, unknown>;
    const title = typeof body.title === "string" ? body.title.slice(0, 80) : "UniX";
    const message = typeof body.body === "string" ? body.body.slice(0, 200) : "";
    if (!Notification.isSupported()) return false;

    const win = mainWindow;
    if (win && win.isFocused()) return false;

    const notification = new Notification({ title, body: message, silent: false });
    notification.on("click", () => {
      if (!win) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    });
    notification.show();
    return true;
  });

  registerCoreIpc();
}