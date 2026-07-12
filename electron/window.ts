import { BrowserWindow } from "electron";

// Window is a fixed size from the start, tall enough to fit the speech
// bubble above the pet. Since the window is fully transparent, the reserved
// top space is invisible whenever the bubble isn't showing — no runtime
// resizing needed, which also avoids macOS briefly flashing its native
// resize-guide overlay on every setBounds() call.
export const WINDOW_WIDTH = 140;
export const PET_HEIGHT = 140;
export const BUBBLE_RESERVED_HEIGHT = 60;
export const WINDOW_HEIGHT = PET_HEIGHT + BUBBLE_RESERVED_HEIGHT;

export function createMainWindow(preloadPath: string): BrowserWindow {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    hasShadow: false,
    roundedCorners: false,
    webPreferences: {
      preload: preloadPath,
    },
  });

  win.setHasShadow(false);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  return win;
}
