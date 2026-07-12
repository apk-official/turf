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

/** Picks a random entry so the same goal doesn't always sound identical. */
function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** 1st, 2nd, 3rd, 4th... for reading the minute out loud naturally. */
function ordinalSuffix(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  switch (n % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

/** Builds the full spoken line for a goal: a random phrase + the current score. */
export function buildGoalAnnouncement(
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
