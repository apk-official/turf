// Type declarations for window.electronAPI — must stay in sync with what
// preload.ts actually exposes.
export {};

declare global {
  interface Window {
    electronAPI: {
      onPetEvent: (callback: (event: string) => void) => void;
      onFacingChange: (callback: (facingLeft: boolean) => void) => void;
      onTypingChange: (callback: (isTyping: boolean) => void) => void;
      closeApp: () => void;
      getSettings: () => Promise<{
        actionSoundsMuted: boolean;
        commentaryMuted: boolean;
        preferredCompetition: string | null;
      }>;
      onSettingsChange: (
        callback: (settings: {
          actionSoundsMuted: boolean;
          commentaryMuted: boolean;
          preferredCompetition: string | null;
        }) => void
      ) => void;
      toggleActionSoundsMute: () => void;
      toggleCommentaryMute: () => void;
      setPreferredCompetition: (code: string | null) => void;
      showContextMenu: () => void;
      onMatchUpdate: (callback: (match: { competitionName: string; scoreLine: string } | null) => void) => void;
      onMatchGoal: (callback: (payload: { audioBase64: string; mimeType: string }) => void) => void;
    };
  }
}
