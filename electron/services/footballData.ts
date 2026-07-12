// Minimal shapes for the fields we actually read from football-data.org's
// responses — not a full model of their schema.
import { recordRateLimitHeaders, isThrottled } from "./footballDataRateLimit";

export interface FootballTeam {
  name?: string;
  shortName?: string;
  tla?: string;
}

export interface FootballMatch {
  id: number;
  competition?: { code?: string };
  homeTeam?: FootballTeam;
  awayTeam?: FootballTeam;
  score?: { fullTime?: { home?: number; away?: number } };
  minute?: number | null;
  status?: string;
}

export interface FootballGoal {
  score?: { home?: number; away?: number };
  scorer?: { name?: string };
}

// Every competition football-data.org's free tier supports, in the order
// they should appear in the "pick a competition" menu.
export const COMPETITION_NAMES: Record<string, string> = {
  WC: "FIFA World Cup",
  CL: "UEFA Champions League",
  BL1: "Bundesliga",
  DED: "Eredivisie",
  BSA: "Campeonato Brasileiro Série A",
  PD: "Primera Division",
  FL1: "Ligue 1",
  ELC: "Championship",
  PPL: "Primeira Liga",
  EC: "European Championship",
  SA: "Serie A",
  PL: "Premier League",
};

export const ALL_COMPETITIONS: Array<{ code: string; name: string }> = Object.entries(COMPETITION_NAMES).map(
  ([code, name]) => ({ code, name })
);

// Highest priority first — used when the user hasn't picked a specific
// competition (the "Auto" setting). Only the single most important live
// match is ever shown.
const COMPETITION_PRIORITY = ["WC", "CL", "PL", "PD", "BL1", "SA", "FL1"];

/** Best available display name for a team — falls back gracefully if some fields are missing. */
export function teamName(team?: FootballTeam): string {
  return team?.shortName || team?.name || team?.tla || "Team";
}

export interface MatchBubbleText {
  competitionName: string;
  scoreLine: string;
}

/** Turns a raw match object into the two lines the speech bubble renders. */
export function formatMatchText(match: FootballMatch): MatchBubbleText {
  const home = teamName(match.homeTeam);
  const away = teamName(match.awayTeam);
  const homeScore = match.score?.fullTime?.home ?? 0;
  const awayScore = match.score?.fullTime?.away ?? 0;
  const clock = match.minute != null ? `${match.minute}'` : match.status;
  const code = match.competition?.code ?? "";
  const competitionName = COMPETITION_NAMES[code] ?? code ?? "Live match";
  const scoreLine = `⚽ ${home} ${homeScore}-${awayScore} ${away} (${clock})`;
  return { competitionName, scoreLine };
}

/**
 * Returns the featured live match, or null if none qualify.
 * @param preferredCompetition A specific competition code to lock onto, or
 * null for "Auto" (highest-priority live match across all of them).
 */
export async function fetchFeaturedLiveMatch(preferredCompetition: string | null = null): Promise<FootballMatch | null> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return null; // feature is silently off if no key is configured

  if (isThrottled()) {
    console.warn("football-data.org rate limit nearly exhausted — skipping this poll.");
    return null;
  }

  const res = await fetch("https://api.football-data.org/v4/matches?status=LIVE", {
    headers: { "X-Auth-Token": apiKey },
  });
  recordRateLimitHeaders(res.headers);
  if (!res.ok) return null; // rate-limited or transient error — just skip this poll, try again next time

  const data = await res.json();
  const matches = (data?.matches ?? []) as FootballMatch[];
  if (matches.length === 0) return null;

  if (preferredCompetition) {
    return matches.find((m) => m.competition?.code === preferredCompetition) ?? null;
  }

  for (const code of COMPETITION_PRIORITY) {
    const match = matches.find((m) => m.competition?.code === code);
    if (match) return match;
  }
  return null; // live matches exist, but none in a competition we consider "the main one"
}

/**
 * Best-effort scorer lookup via the single-match detail endpoint (the
 * `goals[]` array with scorer names only appears there, not in the list
 * endpoint — and even then, only on tiers that include player data).
 * Returns null on anything short of a clean match, so the announcement
 * always has a safe team-only fallback.
 */
export async function fetchScorerName(
  matchId: number,
  homeScore: number,
  awayScore: number
): Promise<string | null> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return null;

  if (isThrottled()) {
    console.warn("football-data.org rate limit nearly exhausted — skipping scorer lookup.");
    return null;
  }

  try {
    const res = await fetch(`https://api.football-data.org/v4/matches/${matchId}`, {
      headers: { "X-Auth-Token": apiKey },
    });
    recordRateLimitHeaders(res.headers);
    if (!res.ok) return null;

    const data = await res.json();
    const goals = (data?.goals ?? []) as FootballGoal[];
    const matchingGoal = goals.find((g) => g.score?.home === homeScore && g.score?.away === awayScore);
    return matchingGoal?.scorer?.name ?? null;
  } catch {
    return null; // never let a missing scorer name block the announcement
  }
}
