import { BrowserWindow, systemPreferences } from "electron";
import { uIOhook } from "uiohook-napi";

const TYPING_IDLE_MS = 600; // stop dribbling this long after the last keystroke

/**
 * Global keystroke detection, drives the dribble animation from any app.
 * Electron has no built-in way to observe keystrokes outside its own
 * window, so this uses uiohook-napi's OS-level hook. On macOS this
 * requires Accessibility permission.
 *
 * `isTrustedAccessibilityClient(true)` only *shows* the system prompt — it
 * does not wait for you to actually grant it in System Settings, and
 * returns immediately with whatever the trust status already was. Calling
 * uIOhook.start() right after that (before permission is really granted)
 * throws, and since nothing caught it before, it crashed the whole main
 * process — which looked like "the pet just disappears" on first launch,
 * then works after a restart once permission has actually taken effect.
 * Fixed by checking trust status without prompting, and skipping the hook
 * for this run if it's not granted yet, plus a try/catch as a backstop.
 */
export function startTypingDetection(win: BrowserWindow) {
  if (process.platform === "darwin") {
    const isTrusted = systemPreferences.isTrustedAccessibilityClient(false); // query only, no prompt
    if (!isTrusted) {
      systemPreferences.isTrustedAccessibilityClient(true); // now show the prompt
      console.warn(
        "Accessibility permission not yet granted — typing detection is disabled for this run. " +
          "Grant it in System Settings > Privacy & Security > Accessibility (look for \"Electron\" in dev mode), " +
          "then restart the app."
      );
      return;
    }
  }

  let isTyping = false;
  let typingTimeout: NodeJS.Timeout | null = null;

  const setTyping = (value: boolean) => {
    if (value === isTyping) return;
    isTyping = value;
    if (!win.isDestroyed()) {
      win.webContents.send("typing-update", isTyping);
    }
  };

  uIOhook.on("keydown", () => {
    setTyping(true);
    if (typingTimeout) clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => setTyping(false), TYPING_IDLE_MS);
  });

  try {
    uIOhook.start();
  } catch (err) {
    console.error("Failed to start global keystroke hook:", err);
    return;
  }

  win.on("closed", () => {
    if (typingTimeout) clearTimeout(typingTimeout);
    uIOhook.stop();
  });
}
