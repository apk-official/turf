// App entry point. Creates the window and wires up each feature module —
// the actual logic for each one lives in ./features and ./services.
import "dotenv/config";
import { app } from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { startWatcher } from "./watcher";
import { createMainWindow } from "./window";
import { startFacingTracking } from "./features/facing";
import { startTypingDetection } from "./features/typing";
import { startSettingsFeature, getSettings } from "./features/settings";
import { startContextMenuFeature } from "./features/contextMenu";
import { startLiveMatchFeature } from "./features/liveMatch";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createWindow() {
  const win = createMainWindow(path.join(__dirname, "preload.mjs"));

  startFacingTracking(win); // left/right facing based on cursor position
  startTypingDetection(win); // dribble animation while typing anywhere
  const { updateSettings } = startSettingsFeature(win); // mute + competition preference, persisted
  startContextMenuFeature(win, updateSettings); // right-click / two-finger-click menu
  startLiveMatchFeature(win, () => getSettings().preferredCompetition); // score bubble + goal commentary

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);

  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  startWatcher(win); // pet-event triggers (goal/redcard/foul) from Desktop file changes
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
