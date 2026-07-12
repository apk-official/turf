// Draws one sprite sheet frame-by-frame onto a canvas: advances `step` on a
// timer, slices the current frame out of the sheet, flips it if facing
// left, and plays the state's sound effect once on mount.
import { useEffect, useRef, useState } from 'react';
import { SPRITES, DISPLAY_SIZE } from '../sprites/config';
import { getDrawableSource } from '../lib/spriteLoader';

export function SpriteRenderer({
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

  // Advances to the next frame every frameDuration ms; loops back to 0 for
  // looping states, or stops and calls onDone for one-shot ones (goal etc.)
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

  // Redraws the canvas whenever the frame, config, or facing changes —
  // slices the current frame out of the sheet and mirrors it if facing left.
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
