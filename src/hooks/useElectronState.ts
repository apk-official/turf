// Small hooks that mirror state pushed from the main process over IPC —
// each one is just useState + a subscription, no logic of its own.
import { useEffect, useState } from 'react';

export interface Settings {
  actionSoundsMuted: boolean;
  commentaryMuted: boolean;
  preferredCompetition: string | null;
}

const DEFAULT_SETTINGS: Settings = {
  actionSoundsMuted: false,
  commentaryMuted: false,
  preferredCompetition: null,
};

/** Left/right facing, pushed from the main process (it polls the OS cursor position). */
export function usePointerFacing() {
  const [facingLeft, setFacingLeft] = useState(false);

  useEffect(() => {
    window.electronAPI.onFacingChange(setFacingLeft);
    // Note: preload doesn't currently expose an "off"/removeListener for this
    // channel. Since Pet only mounts once for the app's lifetime that's fine
    // here, but if that ever changes, add an unsubscribe in preload.ts and
    // call it in this cleanup to avoid stacking listeners.
  }, []);

  return facingLeft;
}

/** Whether the user is currently typing anywhere (global keystroke detection in main). */
export function useTypingState() {
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    window.electronAPI.onTypingChange(setIsTyping);
  }, []);

  return isTyping;
}

/**
 * All persisted settings (action-sound mute, commentary mute, preferred
 * competition) — initial value fetched once, then kept in sync via IPC push
 * (so changes made from the native context menu reflect here too).
 */
export function useSettings(): Settings {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    window.electronAPI.getSettings().then(setSettings);
    window.electronAPI.onSettingsChange(setSettings);
  }, []);

  return settings;
}

/** Live "main match" bubble content, or null when no featured match is live. */
export function useLiveMatch() {
  const [match, setMatch] = useState<{ competitionName: string; scoreLine: string } | null>(null);

  useEffect(() => {
    window.electronAPI.onMatchUpdate(setMatch);
  }, []);

  return match;
}
