export {};

declare global {
  interface Window {
    electronAPI: {
      onPetEvent: (callback: (event: string) => void) => void;
      onFacingChange: (callback: (facingLeft: boolean) => void) => void;
      onTypingChange: (callback: (isTyping: boolean) => void) => void;
      closeApp: () => void;
      getMuted: () => Promise<boolean>;
      toggleMute: () => void;
      onMuteChange: (callback: (isMuted: boolean) => void) => void;
      showContextMenu: () => void;
      setExpanded: (expanded: boolean) => void;
      onMatchUpdate: (callback: (matchText: string | null) => void) => void;
      onMatchGoal: (callback: (payload: { audioBase64: string; mimeType: string }) => void) => void;
    };
  }
}