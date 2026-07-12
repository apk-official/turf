import { useEffect, useState } from 'react';

const BUBBLE_DISPLAY_MS = 45_000;

/**
 * Auto-hiding speech bubble. Parent renders this with `key={competitionName
 * + scoreLine}`, so a new match update forces a fresh mount — that's what
 * resets `visible` back to true, via useState's initializer rather than an
 * imperative reset. The effect only calls setState from the setTimeout
 * callback (async, not the effect body itself), which React 19 requires.
 * The × button lets someone dismiss it early instead of waiting the full
 * 45s — same `visible` state, just set directly on click.
 */
export function LiveMatchBubble({ competitionName, scoreLine }: { competitionName: string; scoreLine: string }) {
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
        padding: '6px 18px 6px 10px',
        borderRadius: 12,
        border: '2px solid #1a1a1a',
        background: '#ffffff',
        color: '#1a1a1a',
        textAlign: 'center',
        WebkitAppRegion: 'no-drag',
      } as React.CSSProperties}
    >
      <button
        onClick={() => setVisible(false)}
        aria-label="Dismiss"
        style={{
          position: 'absolute',
          top: 2,
          right: 2,
          width: 14,
          height: 14,
          lineHeight: '12px',
          borderRadius: '50%',
          border: 'none',
          background: 'rgba(0,0,0,0.1)',
          color: '#1a1a1a',
          fontSize: 10,
          cursor: 'pointer',
          padding: 0,
          WebkitAppRegion: 'no-drag',
        } as React.CSSProperties}
      >
        ×
      </button>

      <div style={{ fontSize: 9, fontWeight: 600, opacity: 0.6, marginBottom: 2, textTransform: 'uppercase' }}>
        {competitionName}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.3 }}>{scoreLine}</div>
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
