import { BrowserWindow } from "electron";
import {
  fetchFeaturedLiveMatch,
  fetchScorerName,
  formatMatchText,
  teamName,
  type MatchBubbleText,
} from "../services/footballData";
import { buildGoalAnnouncement } from "../services/commentary";
import { textToSpeech } from "../services/elevenlabs";

const LIVE_MATCH_POLL_MS = 60_000;

// Builds one commentary line, converts it to speech, and sends the audio to
// the renderer. Used by both a real detected goal and simulateGoal below.
async function announceGoal(
  win: BrowserWindow,
  matchId: number,
  scoringTeam: string,
  homeTeam: string,
  awayTeam: string,
  homeScore: number,
  awayScore: number,
  minute: number | null
) {
  const scorerName = await fetchScorerName(matchId, homeScore, awayScore);
  const line = buildGoalAnnouncement(scoringTeam, homeTeam, awayTeam, homeScore, awayScore, minute, scorerName);
  try {
    const audioBuffer = await textToSpeech(line);
    if (!win.isDestroyed()) {
      win.webContents.send("match-goal", {
        audioBase64: audioBuffer.toString("base64"),
        mimeType: "audio/mpeg",
      });
    }
  } catch (err) {
    console.error("Failed to generate goal announcement audio:", err);
  }
}

/**
 * Fires one goal announcement through the exact same pipeline as a real
 * one, with made-up teams/score. Lets anyone hear the ElevenLabs feature on
 * demand — no real live match and no football-data.org key required.
 * Also pushes a matching bubble update, since a real goal always comes
 * alongside a bubble change too. matchId -1 will just fail the
 * (best-effort) scorer lookup and fall back to team-only commentary, which
 * is fine for a demo.
 */
export function simulateGoal(win: BrowserWindow) {
  const homeTeam = "England";
  const awayTeam = "Norway";
  const homeScore = 2;
  const awayScore = 1;
  const minute = 93;

  if (!win.isDestroyed()) {
    win.webContents.send("match-update", {
      competitionName: "Simulated Match",
      scoreLine: `⚽ ${homeTeam} ${homeScore}-${awayScore} ${awayTeam} (${minute}')`,
    });
  }

  announceGoal(win, -1, homeTeam, homeTeam, awayTeam, homeScore, awayScore, minute);
}

/**
 * Live "main match" speech bubble + spoken goal announcements. Polls
 * football-data.org; only pushes a bubble update when the text actually
 * changes, and only speaks when a tracked score increases (a goal).
 *
 * @param getPreferredCompetition Called on every poll (not just once) so a
 * competition change from the menu takes effect on the next tick.
 */
export function startLiveMatchFeature(win: BrowserWindow, getPreferredCompetition: () => string | null) {
  let lastMatchId: number | null = null;
  let lastScore: { home: number; away: number } | null = null;
  let lastBubble: MatchBubbleText | null = null;
  let isPolling = false; // guards against overlapping runs if a poll (e.g. the scorer lookup) runs long

  const pollLiveMatch = async () => {
    if (isPolling) return;
    isPolling = true;
    try {
      const match = await fetchFeaturedLiveMatch(getPreferredCompetition());

      if (!match) {
        if (lastBubble !== null && !win.isDestroyed()) {
          win.webContents.send("match-update", null);
        }
        lastBubble = null;
        lastMatchId = null;
        lastScore = null;
        return;
      }

      const bubble = formatMatchText(match);
      const bubbleChanged =
        !lastBubble ||
        bubble.competitionName !== lastBubble.competitionName ||
        bubble.scoreLine !== lastBubble.scoreLine;
      if (bubbleChanged && !win.isDestroyed()) {
        win.webContents.send("match-update", bubble);
      }
      lastBubble = bubble;

      const homeScore = match.score?.fullTime?.home ?? 0;
      const awayScore = match.score?.fullTime?.away ?? 0;

      if (match.id !== lastMatchId) {
        // Newly-featured match — start tracking silently, don't "announce a
        // goal" for whatever the score already was when we found it.
        lastMatchId = match.id;
        lastScore = { home: homeScore, away: awayScore };
        return;
      }

      const homeTeam = teamName(match.homeTeam);
      const awayTeam = teamName(match.awayTeam);

      if (lastScore && homeScore > lastScore.home) {
        await announceGoal(win, match.id, homeTeam, homeTeam, awayTeam, homeScore, awayScore, match.minute ?? null);
      } else if (lastScore && awayScore > lastScore.away) {
        await announceGoal(win, match.id, awayTeam, homeTeam, awayTeam, homeScore, awayScore, match.minute ?? null);
      }
      // Note: if both scores somehow increase within the same poll window
      // (two quick goals), only one announcement fires here — a known
      // simplification given the poll interval.

      lastScore = { home: homeScore, away: awayScore };
    } catch (err) {
      console.error("Live match poll failed:", err);
    } finally {
      isPolling = false;
    }
  };

  pollLiveMatch(); // fire once immediately instead of waiting a full interval on launch
  const matchInterval = setInterval(pollLiveMatch, LIVE_MATCH_POLL_MS);
  win.on("closed", () => clearInterval(matchInterval));
}
