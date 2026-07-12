import { BrowserWindow, screen } from "electron";

const FACING_POLL_MS = 50; // ~20fps — plenty for a left/right flip, cheap to poll

/**
 * The window is only 140x200, so a renderer-side `mousemove` listener only
 * fires while the cursor happens to be over the pet itself — effectively
 * never. Electron has no global mouse-move event without a native hook
 * module, so instead we poll the OS cursor position here in the main
 * process and push a simple boolean to the renderer only when it flips.
 */
export function startFacingTracking(win: BrowserWindow) {
  let lastFacingLeft: boolean | null = null;

  const facingInterval = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(facingInterval);
      return;
    }

    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getBounds();
    const centerX = bounds.x + bounds.width / 2;
    const facingLeft = cursor.x < centerX;

    if (facingLeft !== lastFacingLeft) {
      lastFacingLeft = facingLeft;
      win.webContents.send("facing-update", facingLeft);
    }
  }, FACING_POLL_MS);

  win.on("closed", () => clearInterval(facingInterval));
}
