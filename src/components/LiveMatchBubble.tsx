import { useEffect } from 'react';

const BUBBLE_DISPLAY_MS = 45_000;

/**
 * Speech bubble with an auto-hide timer and a manual × — visibility itself
 * is controlled by the parent (Pet), not this component. Both the timer
 * expiring and the × click just call onDismiss; the parent is what
 * actually stops rendering this component, and remembers which match data
 * was dismissed so an unrelated remount (e.g. a file-event animation
 * finishing) can't resurrect a bubble that was already closed.
 */
export function LiveMatchBubble({
  competitionName,
  scoreLine,
  onDismiss,
}: {
  competitionName: string;
  scoreLine: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timeout = setTimeout(onDismiss, BUBBLE_DISPLAY_MS);
    return () => clearTimeout(timeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
        onClick={onDismiss}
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