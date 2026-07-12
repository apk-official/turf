// Persisted app settings (mute flags + preferred competition), stored as
// JSON in the OS's per-app data folder so they survive restarts.
import { app, ipcMain, BrowserWindow } from "electron";
import fs from "fs";
import path from "path";

export interface Settings {
  /** Mutes the one-shot file-event sounds (goal/redcard/yellowcard.mp3). */
  actionSoundsMuted: boolean;
  /** Mutes the spoken ElevenLabs goal-commentary clips specifically. */
  commentaryMuted: boolean;
  /** A specific football-data.org competition code to lock onto, or null for "Auto". */
  preferredCompetition: string | null;
}

const DEFAULT_SETTINGS: Settings = {
  actionSoundsMuted: false,
  commentaryMuted: false,
  preferredCompetition: null,
};

const settingsPath = path.join(app.getPath("userData"), "settings.json");

function loadSettings(): Settings {
  try {
    const raw = fs.readFileSync(settingsPath, "utf-8");
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS }; // no settings file yet, or unreadable — defaults
  }
}

function saveSettings(settings: Settings) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings));
  } catch (err) {
    console.error("Failed to persist settings:", err);
  }
}

let settings = loadSettings();

/** Current settings, for other features (the context menu, live-match polling) to read. */
export function getSettings(): Settings {
  return settings;
}

/**
 * Registers settings-related IPC handlers and returns `updateSettings` so
 * other features (the context menu) can change settings too, with everyone
 * staying in sync via the same persisted state + broadcast.
 */
export function startSettingsFeature(win: BrowserWindow): { updateSettings: (partial: Partial<Settings>) => void } {
  const updateSettings = (partial: Partial<Settings>) => {
    settings = { ...settings, ...partial };
    saveSettings(settings);
    if (!win.isDestroyed()) {
      win.webContents.send("settings-update", settings);
    }
  };

  ipcMain.on("close-app", () => app.quit());
  ipcMain.handle("get-settings", () => settings);
  ipcMain.on("toggle-action-sounds-mute", () => updateSettings({ actionSoundsMuted: !settings.actionSoundsMuted }));
  ipcMain.on("toggle-commentary-mute", () => updateSettings({ commentaryMuted: !settings.commentaryMuted }));
  ipcMain.on("set-preferred-competition", (_event, code: string | null) =>
    updateSettings({ preferredCompetition: code })
  );

  return { updateSettings };
}
