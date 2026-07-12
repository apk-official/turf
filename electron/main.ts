/* eslint-disable @typescript-eslint/no-explicit-any */
import "dotenv/config";
import { app, BrowserWindow, screen, systemPreferences, ipcMain, Menu } from "electron";
import { uIOhook } from "uiohook-napi";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { startWatcher } from "./watcher";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- mute state, persisted across launches -------------------------------------------------

const settingsPath = path.join(app.getPath("userData"), "settings.json");

function loadMuted(): boolean {
  try {
    const raw = fs.readFileSync(settingsPath, "utf-8");
    return JSON.parse(raw).muted === true;
  } catch {
    return false; // no settings file yet, or unreadable — default unmuted
  }
}

function saveMuted(value: boolean) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify({ muted: value }));
  } catch (err) {
    console.error("Failed to persist mute setting:", err);
  }
}

let isMuted = loadMuted();

async function textToSpeech(text: string): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    throw new Error("ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID not set (see .env.example).");
  }

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5" }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs API error (${res.status})`);
  }

  return Buffer.from(await res.arrayBuffer());
}

// --- live "main match" speech bubble + spoken goal announcements ---------------------------

// Highest priority first — only the single most important live match is ever shown.
const COMPETITION_PRIORITY = ["WC", "CL", "PL", "PD", "BL1", "SA", "FL1"];

function teamName(team: any): string {
  return team?.shortName || team?.name || team?.tla || "Team";
}

function formatMatchText(match: any): string {
  const home = teamName(match.homeTeam);
  const away = teamName(match.awayTeam);
  const homeScore = match.score?.fullTime?.home ?? 0;
  const awayScore = match.score?.fullTime?.away ?? 0;
  const clock = match.minute != null ? `${match.minute}'` : match.status;
  return `⚽ ${home} ${homeScore}-${awayScore} ${away} (${clock})`;
}

// --- goal commentary: scorer lookup (best-effort) + varied phrase bank --------------------

// Note: football-data.org's free/basic tiers exclude player-level data
// (lineups, cards, and the goal-scorer breakdown), so `scorerName` will
// often come back null — every phrase below has a team-only fallback for
// that case. If you ever upgrade tiers, scorer names should just start
// working with no code changes needed here.

const GOAL_PHRASES_WITH_SCORER: Array<(scorer: string, team: string, minuteText: string) => string> = [
  (scorer, team, minuteText) => `GOOOAL! ${scorer} finds the back of the net for ${team}${minuteText}! Absolute scenes!`,
  (scorer, team, minuteText) => `What a strike! ${scorer} buries it${minuteText}, and ${team} are up!`,
  (scorer, team, minuteText) => `${scorer}! ${scorer} scores${minuteText}! ${team} fans going wild right now!`,
  (scorer, team, minuteText) => `Unbelievable! ${scorer} with the finish${minuteText}! ${team} take the lead!`,
  (scorer, team, minuteText) => `${scorer} rises above everyone${minuteText}! ${team} in dreamland!`,
  (scorer, team, minuteText) => `Oh, that is SPECIAL! ${scorer} curls it in${minuteText}! ${team} deserve this!`,
  (scorer, team, minuteText) => `${scorer} makes no mistake${minuteText}! The stadium erupts for ${team}!`,
  (scorer, team, minuteText) => `Class finish from ${scorer}${minuteText}! ${team} believe again!`,
  (scorer, team, minuteText) => `${scorer} steps up${minuteText} and DELIVERS! ${team} can't believe it!`,
  (scorer, team, minuteText) => `Sensational! ${scorer} with an absolute rocket${minuteText}! ${team} are flying!`,
  (scorer, team, minuteText) => `${scorer} ghosts in at the back post${minuteText}! ${team} take control!`,
  (scorer, team, minuteText) => `Nobody gave him a chance, but ${scorer} scores anyway${minuteText}! ${team} roar!`,
  (scorer, team, minuteText) => `${scorer} with ice in his veins${minuteText}! ${team} lead the way!`,
  (scorer, team, minuteText) => `The keeper had no chance! ${scorer} finishes${minuteText} for ${team}!`,
];

const GOAL_PHRASES_TEAM_ONLY: Array<(team: string, minuteText: string) => string> = [
  (team, minuteText) => `GOOOAL! ${team} score${minuteText}! What a moment!`,
  (team, minuteText) => `${team} find the net${minuteText}! Incredible!`,
  (team, minuteText) => `And it's in! ${team} score${minuteText}! The crowd erupts!`,
  (team, minuteText) => `${team} break through${minuteText}! What a goal!`,
  (team, minuteText) => `Get in! ${team} strike${minuteText}! Bedlam in the stands!`,
  (team, minuteText) => `${team} have done it${minuteText}! Pure chaos out there!`,
  (team, minuteText) => `The net ripples${minuteText} — ${team} lead the celebrations!`,
  (team, minuteText) => `They've scored${minuteText}! ${team} refuse to be denied!`,
  (team, minuteText) => `Out of nowhere${minuteText}, ${team} punish them! Unbelievable!`,
  (team, minuteText) => `${team} break the deadlock${minuteText}! Absolute pandemonium!`,
  (team, minuteText) => `Right through the defense${minuteText} — ${team} make it count!`,
  (team, minuteText) => `Scenes! ${team} score${minuteText} and the whole place goes up!`,
  (team, minuteText) => `${team} weren't going to be denied${minuteText}! Magnificent!`,
  (team, minuteText) => `That's a goal that changes everything${minuteText} for ${team}!`,
];

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function buildGoalAnnouncement(
  scoringTeam: string,
  homeTeam: string,
  awayTeam: string,
  homeScore: number,
  awayScore: number,
  minute: number | null,
  scorerName: string | null
): string {
  const minuteText = minute != null ? ` in the ${minute}${ordinalSuffix(minute)} minute` : "";
  const scoreLine = `Current score: ${homeTeam} ${homeScore}, ${awayTeam} ${awayScore}.`;

  const opener = scorerName
    ? pickRandom(GOAL_PHRASES_WITH_SCORER)(scorerName, scoringTeam, minuteText)
    : pickRandom(GOAL_PHRASES_TEAM_ONLY)(scoringTeam, minuteText);

  return `${opener} ${scoreLine}`;
}

function ordinalSuffix(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  switch (n % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

/**
 * Best-effort scorer lookup via the single-match detail endpoint (the
 * `goals[]` array with scorer names only appears there, not in the list
 * endpoint — and even then, only on tiers that include player data).
 * Returns null on anything short of a clean match, so the announcement
 * always has a safe team-only fallback.
 */
async function fetchScorerName(
  matchId: number,
  homeScore: number,
  awayScore: number
): Promise<string | null> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(`https://api.football-data.org/v4/matches/${matchId}`, {
      headers: { "X-Auth-Token": apiKey },
    });
    if (!res.ok) return null;

    const data = await res.json();
    const goals = (data?.goals ?? []) as Array<any>;
    const matchingGoal = goals.find((g) => g.score?.home === homeScore && g.score?.away === awayScore);
    return matchingGoal?.scorer?.name ?? null;
  } catch {
    return null; // never let a missing scorer name block the announcement
  }
}

// async function fetchFeaturedLiveMatch(): Promise<any | null> {
//   const apiKey = process.env.FOOTBALL_DATA_API_KEY;
//   if (!apiKey) return null; // feature is silently off if no key is configured

//   const res = await fetch("https://api.football-data.org/v4/matches?status=LIVE", {
//     headers: { "X-Auth-Token": apiKey },
//   });
//   if (!res.ok) return null; // rate-limited or transient error — just skip this poll, try again next time

//   const data = await res.json();
//   const matches = (data?.matches ?? []) as Array<any>;
//   if (matches.length === 0) return null;

//   for (const code of COMPETITION_PRIORITY) {
//     const match = matches.find((m) => m.competition?.code === code);
//     if (match) return match;
//   }
//   return null; // live matches exist, but none in a competition we consider "the main one"
// }

// let mockGoalCount = 0;
// async function fetchFeaturedLiveMatch(): Promise<any | null> {
//   mockGoalCount++;
//   return {
//     id: 999,
//     competition: { code: "WC" },
//     homeTeam: { name: "England", shortName: "England" },
//     awayTeam: { name: "Norway", shortName: "Norway" },
//     score: { fullTime: { home: mockGoalCount, away: 1 } },
//     minute: 90 + mockGoalCount,
//     status: "IN_PLAY",
//   };
// }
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

// Window is a fixed size from the start, tall enough to fit the speech
// bubble above the pet. Since the window is fully transparent, the reserved
// top space is invisible whenever the bubble isn't showing — no runtime
// resizing needed, which also avoids macOS briefly flashing its native
// resize-guide overlay on every setBounds() call.
const WINDOW_WIDTH = 140;
const PET_HEIGHT = 140;
const BUBBLE_RESERVED_HEIGHT = 60;
const WINDOW_HEIGHT = PET_HEIGHT + BUBBLE_RESERVED_HEIGHT;

function createWindow() {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    hasShadow: false,
    roundedCorners: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
    },
  });

  win.setHasShadow(false);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // The window is only 140x140, so a renderer-side `mousemove` listener only
  // fires while the cursor happens to be over the pet itself — effectively
  // never. Electron has no global mouse-move event without a native hook
  // module, so instead we poll the OS cursor position here in the main
  // process and push a simple boolean to the renderer only when it flips.
  let lastFacingLeft: boolean | null = null;
  const FACING_POLL_MS = 50; // ~20fps — plenty for a left/right flip, cheap to poll

  const facingInterval = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(facingInterval);
      return;
    }

    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getBounds();
    const centerX = bounds.x + bounds.width / 2;
    const facingLeft = cursor.x < centerX;

    if (facingLeft !== lastFacingLeft) {
      lastFacingLeft = facingLeft;
      win.webContents.send("facing-update", facingLeft);
    }
  }, FACING_POLL_MS);

  win.on("closed", () => clearInterval(facingInterval));

  // Global keystroke detection, drives the dribble animation from any app.
  // Electron has no built-in way to observe keystrokes outside its own
  // window, so this uses uiohook-napi's OS-level hook. On macOS this
  // requires Accessibility permission — the call below triggers the
  // system prompt on first launch; if it's denied, grant it manually in
  // System Settings > Privacy & Security > Accessibility (in dev mode
  // that's typically granted to the "Electron" binary itself, not your
  // app name, which trips people up).
  if (process.platform === "darwin") {
    systemPreferences.isTrustedAccessibilityClient(true);
  }

  let isTyping = false;
  let typingTimeout: NodeJS.Timeout | null = null;
  const TYPING_IDLE_MS = 600; // stop dribbling this long after the last keystroke

  const setTyping = (value: boolean) => {
    if (value === isTyping) return;
    isTyping = value;
    if (!win.isDestroyed()) {
      win.webContents.send("typing-update", isTyping);
    }
  };

  uIOhook.on("keydown", () => {
    setTyping(true);
    if (typingTimeout) clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => setTyping(false), TYPING_IDLE_MS);
  });

  uIOhook.start();

  win.on("closed", () => {
    if (typingTimeout) clearTimeout(typingTimeout);
    uIOhook.stop();
  });

  // --- close button, mute toggle, and the right-click / two-finger-click menu ---------------

  const setMuted = (value: boolean) => {
    isMuted = value;
    saveMuted(isMuted);
    if (!win.isDestroyed()) {
      win.webContents.send("mute-update", isMuted);
    }
  };

  ipcMain.on("close-app", () => app.quit());
  ipcMain.handle("get-muted", () => isMuted);
  ipcMain.on("toggle-mute", () => setMuted(!isMuted));

  ipcMain.on("show-context-menu", () => {
    const menu = Menu.buildFromTemplate([
      {
        label: isMuted ? "Unmute" : "Mute",
        type: "checkbox",
        checked: isMuted,
        click: () => setMuted(!isMuted),
      },
      { type: "separator" },
      {
        label: "Close Turf",
        click: () => app.quit(),
      },
    ]);
    menu.popup({ window: win });
  });

  // Live "main match" speech bubble + spoken goal announcements. Polls
  // football-data.org; only pushes a bubble update when the text actually
  // changes, and only speaks when a tracked score increases (a goal).
  const LIVE_MATCH_POLL_MS = 5_000;
  let lastMatchId: number | null = null;
  let lastScore: { home: number; away: number } | null = null;
  let lastBubbleText: string | null = null;
  let isPolling = false; // guards against overlapping runs if a poll (e.g. the scorer lookup) runs long

  const pollLiveMatch = async () => {
    if (isPolling) return;
    isPolling = true;
    try {
      const match = await fetchFeaturedLiveMatch();

      if (!match) {
        if (lastBubbleText !== null && !win.isDestroyed()) {
          win.webContents.send("match-update", null);
        }
        lastBubbleText = null;
        lastMatchId = null;
        lastScore = null;
        return;
      }

      const bubbleText = formatMatchText(match);
      if (bubbleText !== lastBubbleText && !win.isDestroyed()) {
        win.webContents.send("match-update", bubbleText);
      }
      lastBubbleText = bubbleText;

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
      // Note: if both scores somehow increase within the same 60s poll
      // window (two quick goals), only one announcement fires here — a
      // known simplification given the poll interval.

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

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    win.webContents.openDevTools({ mode: "detach" }); // remove once things work, just for debugging
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  startWatcher(win);
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});