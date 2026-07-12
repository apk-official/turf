// Top-level pet component: decides which sprite state to show (file event >
// goal audio playing > typing > idle) and renders the live match bubble
// around it. Closing Turf lives in the right-click context menu now.
import { useEffect, useRef, useState } from 'react';
import { EVENT_TO_STATE, DISPLAY_SIZE } from '../sprites/config';
import { usePointerFacing, useTypingState, useSettings, useLiveMatch } from '../hooks/useElectronState';
import { SpriteRenderer } from './SpriteRenderer';
import { LiveMatchBubble } from './LiveMatchBubble';

type PetEvent = 'created' | 'deleted' | 'bulk' | null;

interface PetProps {
  event: PetEvent;
  onAnimationEnd?: () => void;
}

export default function Pet({ event, onAnimationEnd }: PetProps) {
  const facingLeft = usePointerFacing();
  const isTyping = useTypingState();
  const settings = useSettings();
  const [matchAudioPlaying, setMatchAudioPlaying] = useState(false);
  const liveMatch = useLiveMatch();
  const matchAudioRef = useRef<HTMLAudioElement | null>(null);
  const commentaryMutedRef = useRef(settings.commentaryMuted);
  // Which bubble content has already been dismissed (× or its own timer) —
  // so an unrelated remount (a file-event animation starting/finishing)
  // can't resurrect a bubble the user already closed. A genuinely new
  // update (different competitionName/scoreLine) always shows normally.
  const [dismissedBubbleKey, setDismissedBubbleKey] = useState<string | null>(null);

  // Forget the dismissed key once the underlying data actually clears —
  // otherwise identical data arriving later (e.g. repeated Simulate Goal
  // clicks, which use fixed test data) would look "still dismissed" forever.
  // Compared and set directly in the render body (React's sanctioned
  // pattern for "reset state when a value changes") rather than in an
  // effect body, which React 19 disallows calling setState in directly.
  const [prevLiveMatch, setPrevLiveMatch] = useState(liveMatch);
  if (liveMatch !== prevLiveMatch) {
    setPrevLiveMatch(liveMatch);
    if (!liveMatch) setDismissedBubbleKey(null);
  }

  useEffect(() => {
    commentaryMutedRef.current = settings.commentaryMuted;
    // Keep a live goal-announcement clip's volume in sync if commentary mute
    // gets toggled mid-playback.
    if (matchAudioRef.current) {
      matchAudioRef.current.volume = settings.commentaryMuted ? 0 : 1;
    }
  }, [settings.commentaryMuted]);

  // Registered once — reads commentaryMutedRef.current at play-time rather
  // than a captured value, so it stays correct even if mute changes later.
  useEffect(() => {
    window.electronAPI.onMatchGoal(({ audioBase64, mimeType }) => {
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audio.volume = commentaryMutedRef.current ? 0 : 1;
      matchAudioRef.current = audio;
      audio.onended = () => setMatchAudioPlaying(false);
      audio.onerror = () => setMatchAudioPlaying(false);
      setMatchAudioPlaying(true);
      audio.play().catch(() => setMatchAudioPlaying(false));
    });
  }, []);

  // File-system-event animations always take priority, then a goal
  // announcement currently playing, then typing/idle.
  const state = event
    ? (EVENT_TO_STATE[event] ?? 'idle')
    : matchAudioPlaying
    ? 'talk'
    : isTyping
    ? 'dribble'
    : 'idle';

  const bubbleKey = liveMatch ? `${liveMatch.competitionName}-${liveMatch.scoreLine}` : null;
  const showBubble = !!liveMatch && !event && bubbleKey !== dismissedBubbleKey;

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        window.electronAPI.showContextMenu();
      }}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
      }}
    >
      {showBubble && liveMatch && (
        <LiveMatchBubble
          key={bubbleKey}
          competitionName={liveMatch.competitionName}
          scoreLine={liveMatch.scoreLine}
          onDismiss={() => setDismissedBubbleKey(bubbleKey)}
        />
      )}

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', height: DISPLAY_SIZE }}>
        <SpriteRenderer
          key={state}
          state={state}
          facingLeft={facingLeft}
          muted={settings.actionSoundsMuted}
          onDone={() => {
            if (event) onAnimationEnd?.();
          }}
        />
      </div>
    </div>
  );
}