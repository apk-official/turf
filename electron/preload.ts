// Bridges main-process IPC to the renderer as `window.electronAPI` — the
// only way the sandboxed renderer can talk to Electron/Node. Every method
// here should have a matching handler in electron/features/* and a type in
// src/electron.d.ts.
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  onPetEvent: (callback: (event: string) => void) => {
    ipcRenderer.on("pet-event", (_, data) => callback(data));
  },
  onFacingChange: (callback: (facingLeft: boolean) => void) => {
    ipcRenderer.on("facing-update", (_, facingLeft) => callback(facingLeft));
  },
  onTypingChange: (callback: (isTyping: boolean) => void) => {
    ipcRenderer.on("typing-update", (_, isTyping) => callback(isTyping));
  },
  closeApp: () => ipcRenderer.send("close-app"),
  getSettings: () =>
    ipcRenderer.invoke("get-settings") as Promise<{
      actionSoundsMuted: boolean;
      commentaryMuted: boolean;
      preferredCompetition: string | null;
    }>,
  onSettingsChange: (
    callback: (settings: {
      actionSoundsMuted: boolean;
      commentaryMuted: boolean;
      preferredCompetition: string | null;
    }) => void
  ) => {
    ipcRenderer.on("settings-update", (_, settings) => callback(settings));
  },
  toggleActionSoundsMute: () => ipcRenderer.send("toggle-action-sounds-mute"),
  toggleCommentaryMute: () => ipcRenderer.send("toggle-commentary-mute"),
  setPreferredCompetition: (code: string | null) => ipcRenderer.send("set-preferred-competition", code),
  showContextMenu: () => ipcRenderer.send("show-context-menu"),
  onMatchUpdate: (callback: (match: { competitionName: string; scoreLine: string } | null) => void) => {
    ipcRenderer.on("match-update", (_, match) => callback(match));
  },
  onMatchGoal: (callback: (payload: { audioBase64: string; mimeType: string }) => void) => {
    ipcRenderer.on("match-goal", (_, payload) => callback(payload));
  },
});
