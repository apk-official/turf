import { useEffect, useRef, useState } from 'react';
import idleSrc from '../sprites/idle.png';
import goalSrc from '../sprites/goal.png';
import redcardSrc from '../sprites/redcard.png';
import dribbleSrc from '../sprites/dribble.png';
import talkSrc from '../sprites/talk.png';
// Placeholder paths — drop matching audio files in src/sounds/, or tell me
// the filenames you already have and I'll line these up to match.
import goalSound from '../sounds/goal.mp3';
import redcardSound from '../sounds/redcard.mp3';
import yellowcardSound from '../sounds/yellowcard.mp3';

type PetEvent = 'created' | 'deleted' | 'bulk' | null;

interface PetProps {
  event: PetEvent;
  onAnimationEnd?: () => void;
}

interface SpriteConfig {
  src: string;
  frameCount: number;
  frameDuration: number;
  loop: boolean;
  sequence: number[];
  /**
   * Set true for sheets exported with a solid black background instead of
   * real alpha transparency (currently just goal.png). We chroma-key it
   * once at load time so it doesn't show a black box on the transparent
   * overlay window. Re-export the asset with real alpha when you get a
   * chance and this flag can go away.
   */
  chromaKeyBlack?: boolean;
  /** Optional one-shot sound effect played when this state starts. */
  sound?: string;
}

const DISPLAY_SIZE = 120;

const SPRITES: Record<string, SpriteConfig> = {
  idle: {
    src: idleSrc,
    frameCount: 8,
    frameDuration: 260,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  goal: {
    src: goalSrc,
    frameCount: 15,
    frameDuration: 90,
    loop: false,
    // hold the last celebration frame a little longer before onDone fires
    sequence: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14, 14],
    chromaKeyBlack: true,
    sound: goalSound,
  },
  redcard: {
    src: redcardSrc,
    frameCount: 8,
    frameDuration: 220,
    loop: false,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
    sound: redcardSound,
  },
  dribble: {
    src: dribbleSrc,
    frameCount: 16,
    frameDuration: 45,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  },
  talk: {
    src: talkSrc,
    frameCount: 8,
    frameDuration: 150,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
  },
};

const EVENT_TO_STATE: Record<string, string> = {
  created: 'goal',
  deleted: 'redcard',
  bulk: 'foul',
};

// --- image loading + chroma-key preprocessing --------------------------------------------

type DrawableSource = HTMLImageElement | HTMLCanvasElement;

const rawImageCache: Record<string, HTMLImageElement> = {};
const drawableCache: Record<string, DrawableSource> = {};

function loadImage(src: string): HTMLImageElement {
  if (!rawImageCache[src]) {
    const img = new Image();
    img.src = src;
    rawImageCache[src] = img;
  }
  return rawImageCache[src];
}

function chromaKeyBlack(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const THRESHOLD = 24; // pixels darker than this on every channel are treated as background

  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < THRESHOLD && data[i + 1] < THRESHOLD && data[i + 2] < THRESHOLD) {
      data[i + 3] = 0;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Returns the drawable source for a sprite once it's ready, processing
 * (and caching) the chroma-key pass exactly once per src. Returns null
 * while the underlying image is still loading; onReady fires when it's
 * available so the caller can trigger a re-draw.
 */
function getDrawableSource(config: SpriteConfig, onReady: () => void): DrawableSource | null {
  const cached = drawableCache[config.src];
  if (cached) return cached;

  const img = loadImage(config.src);

  const process = () => {
    if (drawableCache[config.src]) return;
    drawableCache[config.src] = config.chromaKeyBlack ? chromaKeyBlack(img) : img;
    onReady();
  };

  if (img.complete && img.naturalWidth > 0) {
    process();
    return drawableCache[config.src] ?? null;
  }

  img.onload = process;
  return null;
}

// Kick off preloading (and chroma-keying) for every sprite up front.
Object.values(SPRITES).forEach((config) => {
  getDrawableSource(config, () => {});
});

// --- pointer tracking (drives left/right facing) -----------------------------------------

// --- facing direction (pushed from the main process over IPC) -----------------------------

function usePointerFacing() {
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

// --- typing state (pushed from the main process over IPC) ---------------------------------

function useTypingState() {
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    window.electronAPI.onTypingChange(setIsTyping);
  }, []);

  return isTyping;
}

// --- mute state (initial value fetched, then pushed live over IPC) ------------------------

function useMuted() {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    window.electronAPI.getMuted().then(setMuted);
    window.electronAPI.onMuteChange(setMuted);
  }, []);

  return muted;
}

// --- live "main match" bubble (pushed from the main process over IPC) ---------------------

function useLiveMatch() {
  const [matchText, setMatchText] = useState<string | null>(null);

  useEffect(() => {
    window.electronAPI.onMatchUpdate(setMatchText);
  }, []);

  return matchText;
}

// --- renderer ------------------------------------------------------------------------------

function SpriteRenderer({
  state,
  facingLeft,
  muted,
  onDone,
}: {
  state: string;
  facingLeft: boolean;
  muted: boolean;
  onDone?: () => void;
}) {
  const config = SPRITES[state];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [step, setStep] = useState(0);
  const [, forceRender] = useState(0);

  // Play this state's sound effect once, when it starts.
  useEffect(() => {
    if (!config.sound) return;
    const audio = new Audio(config.sound);
    audioRef.current = audio;
    if (!muted) {
      audio.play().catch(() => {}); // ignore autoplay-policy rejections
    }
    return () => audio.pause();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // If mute gets toggled mid-playback, stop the current sound immediately.
  useEffect(() => {
    if (muted) audioRef.current?.pause();
  }, [muted]);

  useEffect(() => {
    const id = setInterval(() => {
      setStep((s) => {
        const next = s + 1;

        if (next >= config.sequence.length) {
          if (config.loop) return 0;
          clearInterval(id);
          onDone?.();
          return s;
        }

        return next;
      });
    }, config.frameDuration);

    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const source = getDrawableSource(config, () => forceRender((n) => n + 1));
    if (!source) return; // still loading — draw fires again once forceRender ticks

    const frameW = source.width / config.frameCount;
    const frameH = source.height;
    const sourceFrame = config.sequence[step];

    ctx.clearRect(0, 0, DISPLAY_SIZE, DISPLAY_SIZE);
    ctx.save();

    if (facingLeft) {
      ctx.translate(DISPLAY_SIZE, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      source,
      sourceFrame * frameW, 0,
      frameW, frameH,
      0, 0,
      DISPLAY_SIZE, DISPLAY_SIZE
    );

    ctx.restore();
  }, [step, config, facingLeft]);

  return (
    <canvas
      ref={canvasRef}
      width={DISPLAY_SIZE}
      height={DISPLAY_SIZE}
      style={{
        display: 'block',
        background: 'transparent',
        WebkitAppRegion: 'drag',
      } as React.CSSProperties}
    />
  );
}

const BUBBLE_DISPLAY_MS = 45_000;

/**
 * Rendered with `key={text}` by the parent so a new match update forces a
 * fresh mount — that's what resets visibility to true, via useState's
 * initializer rather than an imperative "reset" call. The effect below only
 * calls setState from inside the setTimeout callback (genuinely async, not
 * synchronous in the effect body), which is the one part of this that
 * legitimately needs an effect at all.
 */
function LiveMatchBubble({ text }: { text: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timeout = setTimeout(() => setVisible(false), BUBBLE_DISPLAY_MS);
    return () => clearTimeout(timeout);
  }, []);

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'relative',
        alignSelf: 'center',
        marginBottom: 8,
        maxWidth: 128,
        padding: '6px 10px',
        borderRadius: 12,
        border: '2px solid #1a1a1a',
        background: '#ffffff',
        color: '#1a1a1a',
        fontSize: 11,
        fontWeight: 700,
        textAlign: 'center',
        lineHeight: 1.3,
        WebkitAppRegion: 'no-drag',
      } as React.CSSProperties}
    >
      {text}
      {/* speech-bubble tail, pointing down at the pet — two stacked
          triangles (black then white) is the standard CSS trick for a
          bordered tail that matches the bubble's outline. */}
      <div
        style={{
          position: 'absolute',
          bottom: -9,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 0,
          height: 0,
          borderLeft: '7px solid transparent',
          borderRight: '7px solid transparent',
          borderTop: '9px solid #1a1a1a',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -6,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 0,
          height: 0,
          borderLeft: '5px solid transparent',
          borderRight: '5px solid transparent',
          borderTop: '7px solid #ffffff',
        }}
      />
    </div>
  );
}

export default function Pet({ event, onAnimationEnd }: PetProps) {
  const facingLeft = usePointerFacing();
  const isTyping = useTypingState();
  const muted = useMuted();
  const [hovered, setHovered] = useState(false);
  const [matchAudioPlaying, setMatchAudioPlaying] = useState(false);
  const liveMatch = useLiveMatch();
  const matchAudioRef = useRef<HTMLAudioElement | null>(null);
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
    // Keep a live goal-announcement clip's volume in sync if mute gets toggled mid-playback.
    if (matchAudioRef.current) {
      matchAudioRef.current.volume = muted ? 0 : 1;
    }
  }, [muted]);

  // Registered once — reads mutedRef.current at play-time rather than a
  // captured `muted` value, so it stays correct even if mute changes later.
  useEffect(() => {
    window.electronAPI.onMatchGoal(({ audioBase64, mimeType }) => {
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audio.volume = mutedRef.current ? 0 : 1;
      matchAudioRef.current = audio;
      audio.onended = () => setMatchAudioPlaying(false);
      audio.onerror = () => setMatchAudioPlaying(false);
      setMatchAudioPlaying(true);
      audio.play().catch(() => setMatchAudioPlaying(false));
    });
  }, []);

  // Bubble auto-visibility (show for BUBBLE_DISPLAY_MS, then hide) now
  // lives entirely inside <LiveMatchBubble>, keyed by the match text so a
  // fresh mount naturally resets it — see that component for why.

  // File-system-event animations always take priority, then a goal
  // announcement currently playing, then typing/idle.
  const state = event
    ? (EVENT_TO_STATE[event] ?? 'idle')
    : matchAudioPlaying
    ? 'talk'
    : isTyping
    ? 'dribble'
    : 'idle';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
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
      {liveMatch && !event && <LiveMatchBubble key={liveMatch} text={liveMatch} />}

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', height: DISPLAY_SIZE }}>
        <SpriteRenderer
          key={state}
          state={state}
          facingLeft={facingLeft}
          muted={muted}
          onDone={() => {
            if (event) onAnimationEnd?.();
          }}
        />

        {hovered && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              window.electronAPI.closeApp();
            }}
            aria-label="Close Turf"
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              width: 18,
              height: 18,
              lineHeight: '16px',
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              fontSize: 12,
              cursor: 'pointer',
              WebkitAppRegion: 'no-drag',
            } as React.CSSProperties}
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}