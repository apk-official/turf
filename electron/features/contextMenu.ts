import { app, ipcMain, BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron";
import { getSettings, type Settings } from "./settings";
import { simulateGoal } from "./liveMatch";
import { ALL_COMPETITIONS } from "../services/footballData";

/**
 * macOS trackpad two-finger click surfaces as a normal `contextmenu` DOM
 * event, same as right-click — the renderer just forwards it here via IPC,
 * no custom gesture handling needed.
 */
export function startContextMenuFeature(win: BrowserWindow, updateSettings: (partial: Partial<Settings>) => void) {
  ipcMain.on("show-context-menu", () => {
    const settings = getSettings();

    // Radio group: exactly one of these is ever checked at a time.
    const matchSubmenu: MenuItemConstructorOptions[] = [
      {
        label: "Auto (recommended)",
        type: "radio",
        checked: settings.preferredCompetition === null,
        click: () => updateSettings({ preferredCompetition: null }),
      },
      { type: "separator" },
      ...ALL_COMPETITIONS.map(
        ({ code, name }): MenuItemConstructorOptions => ({
          label: name,
          type: "radio",
          checked: settings.preferredCompetition === code,
          click: () => updateSettings({ preferredCompetition: code }),
        })
      ),
    ];

    const menu = Menu.buildFromTemplate([
      {
        label: settings.actionSoundsMuted ? "Unmute Action Sounds" : "Mute Action Sounds",
        type: "checkbox",
        checked: settings.actionSoundsMuted,
        click: () => updateSettings({ actionSoundsMuted: !settings.actionSoundsMuted }),
      },
      {
        label: settings.commentaryMuted ? "Unmute Goal Commentary" : "Mute Goal Commentary",
        type: "checkbox",
        checked: settings.commentaryMuted,
        click: () => updateSettings({ commentaryMuted: !settings.commentaryMuted }),
      },
      { type: "separator" },
      {
        label: "Match",
        submenu: matchSubmenu,
      },
      {
        label: "Simulate Goal",
        click: () => simulateGoal(win),
      },
      { type: "separator" },
      {
        label: "Close Turf",
        click: () => app.quit(),
      },
    ]);
    menu.popup({ window: win });
  });
}
