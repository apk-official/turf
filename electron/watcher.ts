// Watches the Desktop folder and translates file changes into pet-event
// IPC messages — this is what triggers the goal/redcard animations.
import chokidar from "chokidar";
import { BrowserWindow } from "electron";
import path from "path";
import os from "os";

export function startWatcher(win: BrowserWindow) {
  const watchPath = path.join(os.homedir(), "Desktop"); // pick your target folder

  const watcher = chokidar.watch(watchPath, {
    ignoreInitial: true, // don't fire events for existing files on startup
    depth: 0, // only top-level, not recursive
  });

  watcher
    .on("addDir", () => win.webContents.send("pet-event", "created"))
    .on("add", () => win.webContents.send("pet-event", "created"))
    .on("unlinkDir", () => win.webContents.send("pet-event", "deleted"))
    .on("unlink", () => win.webContents.send("pet-event", "deleted"));
}
