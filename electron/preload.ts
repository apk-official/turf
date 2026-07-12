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
  getMuted: () => ipcRenderer.invoke("get-muted") as Promise<boolean>,
  toggleMute: () => ipcRenderer.send("toggle-mute"),
  onMuteChange: (callback: (isMuted: boolean) => void) => {
    ipcRenderer.on("mute-update", (_, isMuted) => callback(isMuted));
  },
  showContextMenu: () => ipcRenderer.send("show-context-menu"),
  setExpanded: (expanded: boolean) => ipcRenderer.send("set-expanded", expanded),
  onMatchUpdate: (callback: (matchText: string | null) => void) => {
    ipcRenderer.on("match-update", (_, matchText) => callback(matchText));
  },
  onMatchGoal: (callback: (payload: { audioBase64: string; mimeType: string }) => void) => {
    ipcRenderer.on("match-goal", (_, payload) => callback(payload));
  },
});