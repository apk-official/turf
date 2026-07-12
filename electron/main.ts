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

function buildGoalAnnouncement(
  scoringTeam: string,
  homeTeam: string,
  awayTeam: string,
  homeScore: number,
  awayScore: number,
  minute: number | null
): string {
  const clock = minute != null ? ` at ${minute}'` : "";
  return `GOAL! ${scoringTeam} scores${clock}! Current score: ${homeTeam} ${homeScore}, ${awayTeam} ${awayScore}.`;
}

async function fetchFeaturedLiveMatch(): Promise<any | null> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return null; // feature is silently off if no key is configured

  const res = await fetch("https://api.football-data.org/v4/matches?status=LIVE", {
    headers: { "X-Auth-Token": apiKey },
  });
  if (!res.ok) return null; // rate-limited or transient error — just skip this poll, try again next time

  const data = await res.json();
  const matches = (data?.matches ?? []) as Array<any>;
  if (matches.length === 0) return null;

  for (const code of COMPETITION_PRIORITY) {
    const match = matches.find((m) => m.competition?.code === code);
    if (match) return match;
  }
  return null; // live matches exist, but none in a competition we consider "the main one"
}

async function announceGoal(
  win: BrowserWindow,
  scoringTeam: string,
  homeTeam: string,
  awayTeam: string,
  homeScore: number,
  awayScore: number,
  minute: number | null
) {
  const line = buildGoalAnnouncement(scoringTeam, homeTeam, awayTeam, homeScore, awayScore, minute);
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

const COMPACT_SIZE = { width: 140, height: 140 };
const EXPANDED_SIZE = { width: 320, height: 140 };

function createWindow() {
  const win = new BrowserWindow({
    width: COMPACT_SIZE.width,
    height: COMPACT_SIZE.height,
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

  ipcMain.on("set-expanded", (_event, expanded: boolean) => {
    if (win.isDestroyed()) return;
    const size = expanded ? EXPANDED_SIZE : COMPACT_SIZE;
    win.setSize(size.width, size.height);
  });

  // Live "main match" speech bubble + spoken goal announcements. Polls
  // football-data.org; only pushes a bubble update when the text actually
  // changes, and only speaks when a tracked score increases (a goal).
  const LIVE_MATCH_POLL_MS = 60_000;
  let lastMatchId: number | null = null;
  let lastScore: { home: number; away: number } | null = null;
  let lastBubbleText: string | null = null;

  const pollLiveMatch = async () => {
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
        await announceGoal(win, homeTeam, homeTeam, awayTeam, homeScore, awayScore, match.minute ?? null);
      } else if (lastScore && awayScore > lastScore.away) {
        await announceGoal(win, awayTeam, homeTeam, awayTeam, homeScore, awayScore, match.minute ?? null);
      }
      // Note: if both scores somehow increase within the same 60s poll
      // window (two quick goals), only one announcement fires here — a
      // known simplification given the poll interval.

      lastScore = { home: homeScore, away: awayScore };
    } catch (err) {
      console.error("Live match poll failed:", err);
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