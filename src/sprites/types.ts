/** One entry per animation state (idle, goal, redcard, dribble, talk, foul). */
export interface SpriteConfig {
  /** Imported sprite sheet — a single row of equal-width frames. */
  src: string;
  frameCount: number;
  /** Milliseconds each frame stays on screen. */
  frameDuration: number;
  /** Loop forever (idle/dribble/talk) vs. play once and call onDone (goal/redcard/foul). */
  loop: boolean;
  /** Frame indices to play, in order — repeat an index to hold on it longer. */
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

/** Whatever we actually hand to ctx.drawImage() — a raw image, or the chroma-keyed canvas. */
export type DrawableSource = HTMLImageElement | HTMLCanvasElement;
