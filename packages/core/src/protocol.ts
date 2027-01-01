/**
 * Wire protocol (docs/spec/protocol.md). One JSON message per WebSocket frame, shape { t, ... }.
 * Client → server messages are validated with ClientMsg; server → client messages are typed by ServerMsg
 * (zod too, so tests can validate every outgoing frame).
 */
import { KEEPS } from "./quiz/keep.js";
import { z } from "zod";
import { EMOTES, HALL_STEPS, TURN } from "./modes/hall/pace.js";
import { TANKS, TEA_STATIONS, TEA_TEAM, TEA_TEAMS_MAX } from "./modes/tea/rules.js";
import { THEME_COLORS, THEME_GROUNDS } from "./theme.js";

export const ROOM_CAP = 200;
export const ANSWER_MAX = 80;
export const WALL_MAX = 140;
export const RATE_LIMIT_PER_SEC = 10;
export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const KEEPALIVE_PING = "p";
export const KEEPALIVE_PONG = "q";

// ---------- shared shapes ----------
export const Phase = z.enum(["lobby", "boost", "intro", "open", "closed", "reveal", "explain", "board", "podium", "awards", "ended"]);
export type Phase = z.infer<typeof Phase>;

export const Settings = z.object({
  /** when phones get their personal result */
  phoneResult: z.enum(["atBoard", "never"]),
  /** hide the leaderboard for the last 3, 4 or 5 questions, never more than half the quiz (0 = never) */
  hideBoardLast: z.union([z.literal(0), z.literal(3), z.literal(4), z.literal(5)]),
  /** false = every correct answer gets full points, however slow */
  speed: z.boolean(),
  /** phones may guess the share of the class that is right while they wait */
  guess: z.boolean(),
  /** checkbox questions: partial points */
  partial: z.boolean(),
  /** type-answer: ignore Vietnamese marks for every question */
  ignoreDiacritics: z.boolean(),
  /** allow joining after start (enters at the next question with 0 points) */
  lateJoin: z.boolean(),
  /** intro → open automatically after this many ms (0 = host only) */
  introMs: z.number().int().min(0).max(30000),
  /** closed → reveal automatically after this many ms (0 = host only) */
  closedMs: z.number().int().min(0).max(30000),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  phoneResult: "atBoard",
  hideBoardLast: 3,
  speed: true,
  guess: true,
  partial: false,
  ignoreDiacritics: false,
  lateJoin: true,
  introMs: 3000,
  closedMs: 1500,
};

/** Settings as an older version saved them: `hideBoardBeforeFinal: true` meant the last 3. */
export function upgradeSettings<T extends object>(s: T): T {
  const old = s as { hideBoardBeforeFinal?: unknown; hideBoardLast?: unknown };
  if (old.hideBoardBeforeFinal === undefined) return s;
  const { hideBoardBeforeFinal: on, ...rest } = old;
  return { hideBoardLast: on === true ? 3 : 0, ...rest } as unknown as T;
}

/** length of the ×2 / ×3 / ×4 step before the intro */
export const BOOST_MS = 3000;
const BoostX = z.union([z.literal(2), z.literal(3), z.literal(4)]);
export type BoostX = z.infer<typeof BoostX>;
/** which card turns over, and when the step began (server ms), so a reload lands in the right place */
export const Boost = z.object({ x: BoostX, at: z.number() });
export type Boost = z.infer<typeof Boost>;
const ThemeShape = z.object({ color: z.enum(THEME_COLORS), ground: z.enum(THEME_GROUNDS) });

export const AnswerValueSchema = z.union([
  z.string().max(ANSWER_MAX),
  z.array(z.string().max(8)).min(1).max(6),
]);

// ---------- hall (the lobby of every mode, docs/spec/modes.md "hall") ----------
export * from "./modes/hall/pace.js";
const HallByte = z.number().int().min(0).max(HALL_STEPS);
/** only in the lobby */
export const HallHost = z.object({ seated: z.boolean(), hands: z.array(z.string()), speakers: z.array(z.string()) });
export type HallHost = z.infer<typeof HallHost>;
/** only in the lobby while the class sits and listens */
export const HallMe = z.object({ hand: z.boolean(), mic: z.boolean() });
export type HallMe = z.infer<typeof HallMe>;
/** where somebody was sent last and the dance they do there */
export const HallPlace = z.object({ x: HallByte.optional(), z: HallByte.optional(), emote: z.enum(EMOTES).optional() });
export type HallPlace = z.infer<typeof HallPlace>;

/** in the views of every mode (modes/host.ts); left out when they say nothing */
const HostExtra = {
  /** closed for good, unlike the phase `ended` */
  shut: z.boolean().optional(),
  /** song questions of the quiz that this mode leaves out */
  songs: z.number().optional(),
};
const PlayExtra = {
  ...HostExtra,
  /** no projector right now */
  away: z.boolean().optional(),
};

/** Question as anyone may see it before reveal: never correctness. */
export const PublicQuestion = z.object({
  qid: z.string(),
  type: z.enum(["choice", "multi", "text", "info", "order", "pinpoint", "song"]),
  prompt: z.string(),
  media: z.string().nullable(),
  choices: z.array(z.object({ id: z.string(), text: z.string(), image: z.string().nullable() })),
  timeMs: z.number(),
  points: z.enum(["standard", "double", "triple", "quadruple", "none"]),
  body: z.string().optional(),
  /** song, projector only (a phone gets it as a `choice`): the cut, at `<pack>/<audio>`; null = no file. `timeMs` is its length, not the time to answer */
  audio: z.string().nullable().optional(),
});
export type PublicQuestion = z.infer<typeof PublicQuestion>;

export const You = z.object({
  qid: z.string().nullable(),
  correct: z.boolean().nullable(),
  points: z.number(),
  total: z.number(),
  rank: z.number().nullable(),
  streak: z.number(),
});
export type You = z.infer<typeof You>;

/** At most one per board, most surprising first (docs/spec/modes.md "Moments and awards"). */
export const Moment = z.object({
  id: z.enum(["close", "lastUp", "jump", "solo", "noneRight", "allRight", "streak", "leadChange", "fastest"]),
  /** fills the screen before the board; the others are one line on it */
  rare: z.boolean().optional(),
  playerId: z.string().optional(),
  name: z.string().optional(),
  /** close: the second person */
  rivalId: z.string().optional(),
  rival: z.string().optional(),
  /** streak: length; fastest: ms; close: points apart; jump: new place; lastUp: places climbed */
  n: z.number().optional(),
});
export type Moment = z.infer<typeof Moment>;

export const AwardId = z.enum(["fastest", "streak", "comeback", "accurate", "allAnswered", "guesser", "lastSprint", "calm", "pillar", "hardest", "steady", "mostRight"]);
export type AwardId = z.infer<typeof AwardId>;

const BoardRow = z.object({
  id: z.string(), name: z.string(), score: z.number(), rank: z.number(), delta: z.number(),
  /** right answers in a row now and before the latest question; both only when one of them earns the flame (≥ 3) */
  streak: z.number().optional(), was: z.number().optional(),
});
/** someone in the room, as lists show them; typed = added by the host, no phone */
const Person = z.object({ id: z.string(), name: z.string(), avatar: z.string(), connected: z.boolean(), typed: z.boolean().optional() });

export const HostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  phase: Phase,
  code: z.string(),
  title: z.string(),
  theme: ThemeShape,
  pack: z.string().nullable().default(null),
  locked: z.boolean(),
  settings: Settings,
  players: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), score: z.number(), connected: z.boolean() })),
  /** in the room but not in this game (`switch` with a roster): not in `players`, never counted */
  watchers: z.array(Person).default([]),
  qi: z.number(),
  total: z.number(),
  question: PublicQuestion.nullable(),
  /** only at `boost` (where `question` is still null) */
  boost: Boost.nullable(),
  /** projector only: the card to have ready for the next question; says nothing else about it */
  nextBoost: BoostX.nullable(),
  /** classic, projector only: the cut to have ready for the next question (at `boost`: for this one) */
  nextSong: z.string().optional(),
  /** the clock stands still at this moment; every time in this view is moved on when it goes on */
  pausedAt: z.number().nullable(),
  openAt: z.number(),
  closesAt: z.number(),
  answered: z.number(),
  connected: z.number(),
  reveal: z
    .object({
      correct: z.array(z.string()),
      accept: z.array(z.string()),
      /** pinpoint: the correct regions (0–1) and every tap, capped; order: `correct` is the letter sequence */
      regions: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).default([]),
      taps: z.array(z.tuple([z.number(), z.number()])).default([]),
      distribution: z.record(z.string(), z.number()),
      correctCount: z.number(),
      answered: z.number(),
      /** class guess: average guess and the real share, in %; null = nobody guessed */
      guess: z.object({ avg: z.number(), real: z.number(), n: z.number() }).nullable().default(null),
    })
    .nullable(),
  explain: z.object({ text: z.string(), image: z.string().nullable() }).nullable(),
  board: z
    .object({
      hidden: z.boolean(),
      top: z.array(BoardRow),
      /** everybody below `top`, in order; empty while the board is hidden */
      rest: z.array(BoardRow).default([]),
      climbers: z.array(z.object({ id: z.string(), name: z.string(), from: z.number(), to: z.number() })),
    })
    .nullable(),
  /** only at `board` */
  moment: Moment.nullable(),
  podium: z.array(BoardRow).nullable(),
  awards: z
    .array(z.object({ id: AwardId, playerId: z.string(), name: z.string(), value: z.number() }))
    .nullable(),
});
export type HostView = z.infer<typeof HostView>;

export const PlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  phase: Phase,
  title: z.string(),
  theme: ThemeShape,
  pack: z.string().nullable().default(null),
  qi: z.number(),
  total: z.number(),
  question: PublicQuestion.nullable(),
  boost: Boost.nullable(),
  /** which cards this quiz uses at all, so a phone can fetch their pictures in the lobby */
  boosts: z.array(BoostX),
  openAt: z.number(),
  closesAt: z.number(),
  /** this player already answered the current question (locked screen) */
  answered: z.boolean(),
  /** own answer to the current question, so a reloaded phone shows its pad again */
  myAnswer: AnswerValueSchema.nullable(),
  /** class guess: on for this question (the phone may send it once its answer is locked) / own band 0–4 */
  canGuess: z.boolean(),
  myGuess: z.number().nullable(),
  /** false for a late joiner until the next question */
  eligible: z.boolean(),
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  you: You.nullable(),
  /** the host stopped the clock at this moment; left out while it runs */
  pausedAt: z.number().optional(),
  /** podium, until the projector has shown who won (`told`): the phone says nothing about places */
  held: z.boolean().optional(),
  /** this phone only watches this game; `top` = the three leaders once the projector has shown them (`team` instead of a name) */
  watch: z.object({ top: z.array(z.object({ name: z.string(), team: z.number().optional(), score: z.number() })) }).optional(),
});
export type PlayerView = z.infer<typeof PlayerView>;

// ---------- picker mode (hide-and-seek) ----------
export const PickerPhase = z.enum(["lobby", "hiding", "seeking", "caught", "ended"]);
export type PickerPhase = z.infer<typeof PickerPhase>;

export const PickerSettings = z.object({
  /** number of hiding spots; 0 = auto from the player count (6–12) */
  spots: z.number().int().refine((n) => n === 0 || (n >= 6 && n <= 12)),
  /** people caught per round */
  catches: z.number().int().min(1).max(20),
  pace: z.enum(["fast", "cinematic"]),
  /** seek length in ms; 0 = pace default (fast 12 s, cinematic 20 s) */
  durationMs: z.number().int().refine((n) => n === 0 || (n >= 6000 && n <= 40000)),
  map: z.enum(["yard", "home"]),
  /** bot = the seeker searches by itself; manual = the host clicks one of the anonymous shadows */
  seeker: z.enum(["bot", "manual"]),
});
export type PickerSettings = z.infer<typeof PickerSettings>;
export const DEFAULT_PICKER_SETTINGS: PickerSettings = { spots: 0, catches: 1, pace: "fast", durationMs: 0, map: "yard", seeker: "bot" };

/** One stop of the seeker. `at` = ms after seekAt when it arrives; it stays `hold` ms. */
export const SeekStep = z.object({
  spot: z.number().int(),
  at: z.number().int(),
  hold: z.number().int(),
  /** listen = on the way to `spot` it stops, listens and doubles back */
  kind: z.enum(["glance", "search", "fake", "listen", "catch"]),
});
export type SeekStep = z.infer<typeof SeekStep>;

export const PickerHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("picker"),
  phase: PickerPhase,
  code: z.string(),
  locked: z.boolean(),
  settings: PickerSettings,
  round: z.number(),
  /** typed = added by the host without a phone */
  players: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), connected: z.boolean(), typed: z.boolean().optional() })),
  spots: z.number(),
  /** counts only: who hid where is never sent */
  hidden: z.number(),
  sitOut: z.number(),
  connected: z.number(),
  seed: z.number().nullable(),
  seekAt: z.number(),
  endsAt: z.number(),
  /** as in HostView */
  pausedAt: z.number().nullable(),
  path: z.array(SeekStep).nullable(),
  /** only in `caught` / `ended` */
  caught: z.array(z.object({ id: z.string(), name: z.string(), spot: z.number() })).nullable(),
  /**
   * Manual seeker: `count` identical shadows on crowd slots 0…count-1, shuffled. Who a shadow is stays on the server
   * until it has been pulled out (then it is the last entry of `caught`).
   */
  manual: z.object({ count: z.number(), gone: z.array(z.number()), cur: z.number().nullable(), from: z.number().nullable() }).nullable(),
  /** `hiding` with the computer seeker only: player id → the place they chose. Always null with a manual seeker. */
  hides: z.record(z.string(), z.number()).nullable(),
  /** everybody caught since the room opened or the list was cleared, oldest first */
  bag: z.array(z.string()),
});
export type PickerHostView = z.infer<typeof PickerHostView>;

export const PickerPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("picker"),
  phase: PickerPhase,
  map: PickerSettings.shape.map,
  round: z.number(),
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  spots: z.number(),
  /** own choice only: spot index, "out" = sat out, null = not chosen */
  mine: z.union([z.number(), z.literal("out")]).nullable(),
  /** false = joined mid-round, plays next round */
  inRound: z.boolean(),
  endsAt: z.number(),
  /** as in PlayerView */
  pausedAt: z.number().optional(),
  result: z.enum(["caught", "safe", "out"]).nullable(),
});
export type PickerPlayerView = z.infer<typeof PickerPlayerView>;

export const PickHistory = z.object({
  /** names picked in recent rounds (×0.25) */
  recent: z.array(z.string().max(60)).max(200),
  /** names picked in the last round (×0.1) */
  last: z.array(z.string().max(60)).max(20),
});
export type PickHistory = z.infer<typeof PickHistory>;

// ---------- poll mode (anonymous live poll) ----------
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 6;
export const PollPhase = z.enum(["lobby", "open", "closed", "ended"]);
export type PollPhase = z.infer<typeof PollPhase>;

export const PollHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("poll"),
  phase: PollPhase,
  code: z.string(),
  locked: z.boolean(),
  round: z.number(),
  /** names only; who voted what is never sent */
  players: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), connected: z.boolean() })),
  connected: z.number(),
  prompt: z.string(),
  options: z.array(z.string()),
  multi: z.boolean(),
  counts: z.array(z.number()),
  voted: z.number(),
});
export type PollHostView = z.infer<typeof PollHostView>;

export const PollPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("poll"),
  phase: PollPhase,
  round: z.number(),
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  /** letter pads only: no option text on phones */
  options: z.number(),
  multi: z.boolean(),
  /** own vote only */
  mine: z.array(z.number()).nullable(),
});
export type PollPlayerView = z.infer<typeof PollPlayerView>;

// ---------- wall mode (anonymous wall + word cloud) ----------
export const WALL_MAX_PER_PLAYER = 10;
export const WALL_POST_GAP_MS = 5000;
export const WALL_MAX_POSTS = 400;
export const WallPhase = z.enum(["lobby", "open", "closed", "ended"]);
export type WallPhase = z.infer<typeof WallPhase>;
export const WallDisplay = z.enum(["cards", "cloud"]);
export type WallDisplay = z.infer<typeof WallDisplay>;

export const WallHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("wall"),
  phase: WallPhase,
  code: z.string(),
  locked: z.boolean(),
  round: z.number(),
  players: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), connected: z.boolean() })),
  connected: z.number(),
  prompt: z.string(),
  display: WallDisplay,
  perPlayer: z.number(),
  approve: z.boolean(),
  /** no author ever; `shown` = visible on screen (approved and not hidden) */
  posts: z.array(z.object({ id: z.string(), text: z.string(), hidden: z.boolean(), approved: z.boolean() })),
});
export type WallHostView = z.infer<typeof WallHostView>;

export const WallPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("wall"),
  phase: WallPhase,
  round: z.number(),
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  /** posts this player may still send */
  left: z.number(),
  /** server epoch ms before which the next post is refused (0 = now) */
  nextAt: z.number(),
  approve: z.boolean(),
});
export type WallPlayerView = z.infer<typeof WallPlayerView>;

// ---------- team battle (classic flow + teams) ----------
export const TEAM_MIN = 2;
export const TEAM_MAX = 6;
export const TeamConfig = z.object({
  count: z.number().int().min(TEAM_MIN).max(TEAM_MAX),
  /** person = everyone plays on their own phone; team = one phone per team */
  device: z.enum(["person", "team"]),
  /** per-team device: let a second phone join the same team */
  allowSecond: z.boolean(),
  /** everyone on their own phone: pupils may change teams in the lobby, inside the host's sizes */
  self: z.boolean(),
});
export type TeamConfig = z.infer<typeof TeamConfig>;
export const DEFAULT_TEAM_CONFIG: TeamConfig = { count: 4, device: "person", allowSecond: false, self: false };

export const TeamRow = z.object({
  index: z.number(),
  score: z.number(),
  /** points gained on the last scored question */
  delta: z.number(),
  rank: z.number(),
  members: z.array(Person),
});
export type TeamRow = z.infer<typeof TeamRow>;

export const TeamHostView = HostView.extend({ mode: z.literal("team"), cfg: TeamConfig, teams: z.array(TeamRow) });
export type TeamHostView = z.infer<typeof TeamHostView>;
export const TeamPlayerView = PlayerView.extend({
  mode: z.literal("team"),
  cfg: TeamConfig,
  /** own team index, null = not in a team yet (per-team device: pick one) */
  team: z.number().nullable(),
  /** per-team device: team indices already taken by another phone */
  taken: z.array(z.number()),
  /** lobby with `cfg.self`: free places per team; empty = no choice */
  free: z.array(z.number()).optional(),
});
export type TeamPlayerView = z.infer<typeof TeamPlayerView>;

// ---------- tug (team battle with two teams and a rope) ----------
/** length of the match in minutes */
export const TUG_MINUTES = [1, 2, 3, 5] as const;
const TugMinutes = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)]);
export type TugMinutes = z.infer<typeof TugMinutes>;
/** 1 for most of the match, then in a straight line up to 2 at the end; `left` = ms on the match clock */
export function tugLate(minutes: TugMinutes, left: number): number {
  const last = minutes === 1 ? 20_000 : 30_000;
  return 2 - Math.min(1, Math.max(0, left / last));
}
const Rope = {
  /** −100 … 100: negative = the left team (index 0) is pulling ahead */
  pos: z.number(),
  winner: z.union([z.literal(0), z.literal(1), z.literal("draw")]).nullable(),
};
export const TugHostView = TeamHostView.extend({ mode: z.literal("tug"), minutes: TugMinutes, shuffle: z.boolean(), right: z.tuple([z.number(), z.number()]), ...Rope,
  /** from `podium` on: how everybody did */
  tally: z.array(z.object({ id: z.string(), right: z.number(), answered: z.number() })).optional() });
export type TugHostView = z.infer<typeof TugHostView>;
/** A question on the phone, for this player only: the letters are shuffled for them, and nothing tells the answer. */
export const TugAsk = z.object({
  /** how many this player has answered before; `answer.qid` is this number */
  n: z.number(),
  type: z.enum(["choice", "multi", "text", "order", "pinpoint"]),
  prompt: z.string(),
  media: z.string().nullable(),
  choices: z.array(z.object({ id: z.string(), text: z.string(), image: z.string().nullable() })),
  /** pictures of the question after this one, to fetch early */
  ahead: z.array(z.string()).optional(),
});
export type TugAsk = z.infer<typeof TugAsk>;
/** the right answer to a question this player got wrong */
export const TugKey = z.object({ ids: z.array(z.string()).optional(), accept: z.array(z.string()).optional(), regions: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).optional() });
export type TugKey = z.infer<typeof TugKey>;
const TugResult = z.object({ n: z.number(), ok: z.boolean(), key: TugKey.optional() });
export type TugResult = z.infer<typeof TugResult>;
export const TugPlayerView = TeamPlayerView.extend({
  mode: z.literal("tug"),
  ...Rope,
  /** own progress: answered, right, the current question, and the last result for a phone that lost its line */
  run: z.object({ n: z.number(), right: z.number(), ask: TugAsk.optional(), was: TugResult.optional() }).optional(),
});
export type TugPlayerView = z.infer<typeof TugPlayerView>;

// ---------- race (up to eight run while they answer) ----------
export const RACE_LANES = 8;
export const RaceConfig = z.object({
  length: z.enum(["short", "mid", "long"]),
  /** every runner has the questions in an order of their own; off = the order of the quiz for everybody */
  shuffle: z.boolean(),
});
export type RaceConfig = z.infer<typeof RaceConfig>;
export const DEFAULT_RACE_CONFIG: RaceConfig = { length: "mid", shuffle: true };
/** a run since the last answer: `runAt` (modes/race/pace.ts) says where somebody is at any time after it */
export const RacePace = z.object({ at: z.number(), x: z.number(), v: z.number(), p: z.number(), idle: z.number(), trip: z.boolean(), cold: z.boolean() });
const RacerBase = { id: z.string(), name: z.string(), k: RacePace, /** server ms of the crossing */ done: z.number().nullable() };
export const Racer = z.object({
  ...RacerBase,
  /** 0 until it is over; then place, metres run, and the lowest place after the first quarter of the way */
  place: z.number(),
  x: z.number(),
  low: z.number(),
  right: z.number(),
  n: z.number(),
});
export type Racer = z.infer<typeof Racer>;
export const RaceHostView = HostView.extend({
  mode: z.literal("race"),
  cfg: RaceConfig,
  /** ids of the drawn */
  line: z.array(z.string()),
  /** heats somebody has run in this room */
  ran: z.record(z.string(), z.number()),
  /** metres */
  track: z.number(),
  /** in the order of the lanes, at the end by place; empty in the lobby. They run from `openAt` */
  runners: z.array(Racer),
});
export type RaceHostView = z.infer<typeof RaceHostView>;
export const RacePlayerView = PlayerView.extend({
  mode: z.literal("race"),
  /** in the line of the drawn */
  drawn: z.boolean(),
  track: z.number(),
  pausedAt: z.number().nullable(),
  /** only while they run */
  runners: z.array(z.object(RacerBase)),
  /** own place and time in ms once the projector has told; 0, null = did not run, did not get home */
  place: z.number(),
  time: z.number().nullable(),
  top: z.array(z.object({ name: z.string(), place: z.number() })),
  /** runners only, as in tug */
  run: z.object({ n: z.number(), right: z.number(), ask: TugAsk.optional(), was: TugResult.optional() }).optional(),
});
export type RacePlayerView = z.infer<typeof RacePlayerView>;

// ---------- cup (duels on the stage) ----------
export * from "./modes/cup/timing.js";
export * from "./modes/cup/tree.js";
export const CupConfig = z.object({
  /** clock of one duel; a question that has begun before zero is finished */
  clock: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60), z.literal(120), z.literal(180)]),
  /** seconds to answer, after the time to read the answers */
  answer: z.union([z.literal(3), z.literal(5), z.literal(8), z.literal(10)]),
  /** reading time of the question */
  pace: z.enum(["fast", "mid", "slow"]),
  /** wrong or too late costs a point */
  minus: z.boolean(),
  /** one after the other, with different questions and a full clock each */
  turns: z.boolean(),
  /** go on until one is left; off = one round */
  champion: z.boolean(),
  /** the losers of the semi-finals fight before the final */
  third: z.boolean(),
  /** the next duel begins by itself */
  auto: z.boolean(),
  /** questions with a mark wait for their round (`Keep`); on when the quiz has marks */
  keep: z.boolean(),
  /** who watches answers too, for the class's share and points of their own */
  all: z.boolean(),
});
export type CupConfig = z.infer<typeof CupConfig>;
export const DEFAULT_CUP_CONFIG: CupConfig = { clock: 60, answer: 5, pace: "mid", minus: true, turns: false, champion: true, third: false, auto: false, keep: false, all: true };
/**
 * bracket = the tree with the next pair · wait = a fighter is offline · enter = the pair walks in · turn = whose turn it is (`turns`)
 * open = a question, all its steps clocked by `ask` · result · tie = the scores are equal, a deciding question follows · advance = the tree after a duel: who is out, who goes on · podium
 */
export const CupPhase = z.enum(["lobby", "bracket", "wait", "enter", "turn", "open", "result", "tie", "advance", "podium", "ended"]);
export type CupPhase = z.infer<typeof CupPhase>;
const Slot = z.union([z.literal(0), z.literal(1)]);
export const CupSide = z.object({ id: z.string(), name: z.string(), score: z.number(), /** ms spent answering */ time: z.number() });
export type CupSide = z.infer<typeof CupSide>;
/** a side is null until somebody has got that far */
export const CupMatch = z.object({ a: CupSide.nullable(), b: CupSide.nullable(), winner: Slot.nullable(), /** what decided it; `tie` = a deciding question, `time` = the lower total after the last of them, `bye` = nobody to meet, `a` stands in the next round */ by: z.enum(["score", "tie", "time", "absent", "bye"]).nullable() });
export type CupMatch = z.infer<typeof CupMatch>;
/** All times are server ms. The question at `at`, the answers from `ansAt`, answering from `standAt`, the ring from `ringAt` to `closesAt`. */
export const CupAsk = z.object({ at: z.number(), ansAt: z.number(), standAt: z.number(), ringAt: z.number(), closesAt: z.number() });
export type CupAsk = z.infer<typeof CupAsk>;
const CupLevel = z.enum(KEEPS).nullable();
const Pair = <T extends z.ZodType>(x: T) => z.tuple([x, x]);
export const CupHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("cup"),
  phase: CupPhase,
  code: z.string(),
  title: z.string(),
  theme: ThemeShape,
  pack: z.string().nullable().default(null),
  locked: z.boolean(),
  players: z.array(Person),
  cfg: CupConfig,
  /** questions of the quiz a duel can use */
  fit: z.number(),
  /** lobby only: these questions, without a word on which answer is right; `level` = kept for (in this room), `mark` = what the quiz says */
  list: z.array(z.object({ k: z.string(), prompt: z.string(), picture: z.boolean(), ring: z.number(), points: z.enum(["standard", "double", "triple", "quadruple", "none"]), secs: z.number(), level: CupLevel, mark: CupLevel })),
  /** ids of the drawn, in order: 1st against 2nd, 3rd against 4th …, the last ones have a bye (`firstDuels`) */
  line: z.array(z.string()),
  /** when this phase began, and when it ends by itself (null = the host decides) */
  at: z.number(),
  until: z.number().nullable(),
  /** the clock stands still at this moment; every time in this view is moved on when it goes on */
  pausedAt: z.number().nullable(),
  /** the whole tree from the start (modes/cup/tree.ts) */
  rounds: z.array(z.object({ matches: z.array(CupMatch) })),
  third: CupMatch.nullable(),
  /** the running, next or (`advance`, `podium`) last duel in `duelOrder` */
  cur: z.number(),
  /** `wait`: who is missing */
  absent: z.array(z.string()),
  duel: z
    .object({
      /** questions so far */
      n: z.number(),
      /** zero of the duel's clock; null before the first question */
      endsAt: z.number().nullable(),
      /** whose turn; null = both */
      turn: Slot.nullable(),
      /** deciding questions so far */
      ties: z.number(),
      /** ids of those who back each side */
      fans: Pair(z.array(z.string())),
    })
    .nullable(),
  question: PublicQuestion.nullable(),
  ask: CupAsk.nullable(),
  /** who has locked an answer in; never which */
  sent: Pair(z.boolean()),
  /** only in `result`; right = null: this one was not asked */
  result: z.object({ correct: z.string(), picks: Pair(z.string().nullable()), right: Pair(z.boolean().nullable()), gain: Pair(z.number()),
    /** a deciding question: answering times in ms (null = no answer) and who has won by it (null = nobody yet) */
    tie: z.object({ ms: Pair(z.number().nullable()), win: Slot.nullable() }).nullable(),
    /** who only watches and has answered, and how many of them were right */
    crowd: z.object({ n: z.number(), right: z.number() }).nullable() }).nullable(),
  /** `podium`: one, or the winners of the only round */
  champions: z.array(z.string()),
  supporters: z.array(z.object({ id: z.string(), name: z.string(), points: z.number() })),
});
export type CupHostView = z.infer<typeof CupHostView>;
export const CupPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("cup"),
  /** whoever is not in this duel gets `duel` from the first question to the last */
  phase: z.enum([...CupPhase.options, "duel"]),
  theme: ThemeShape,
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  /** which round the running (or next) duel belongs to; `n` = 0: the third place; null = there is only one */
  round: z.object({ n: z.number(), of: z.number() }).nullable(),
  /** in the line, or still in the game */
  drawn: z.boolean(),
  /** the running (or next) duel */
  pair: Pair(z.object({ name: z.string(), score: z.number() })).nullable(),
  /** this phone fights in it, on this side */
  side: Slot.nullable(),
  turn: Slot.nullable(),
  won: Slot.nullable(),
  /** whoever may answer (`cfg.all`: who watches too): as many pads as `n`; `openAt` = pads on, `ringAt` … `closesAt` = the ring */
  question: z.object({ qid: z.string(), n: z.number() }).nullable(),
  openAt: z.number(),
  ringAt: z.number(),
  closesAt: z.number(),
  paused: z.boolean(),
  answered: z.boolean(),
  myAnswer: AnswerValueSchema.nullable(),
  /** own result, with the projector's; null = not asked */
  right: z.boolean().nullable(),
  /** own time in a deciding question, with the result */
  ms: z.number().nullable(),
  /** backing somebody: open (until `backUntil`, when set), who, and the points so far */
  canBack: z.boolean(),
  backUntil: z.number().nullable(),
  backing: Slot.nullable(),
  fanPoints: z.number(),
  /** own points in the last duel this phone fought, once it is over; null = none yet */
  own: z.number().nullable().default(null),
  champion: z.boolean(),
});
export type CupPlayerView = z.infer<typeof CupPlayerView>;

// ---------- tea (two bubble tea shops against each other; docs/spec/tea.md) ----------
export * from "./modes/tea/rules.js";
export const TeaConfig = z.object({
  /** bags are clear; off = they hide the cup */
  clear: z.boolean(),
  /** the teams name their shops; off = names from the safe list */
  names: z.boolean(),
  /** now and then the projector looks over a player's shoulder; missing (a room from before) = on */
  pov: z.boolean().optional(),
});
export type TeaConfig = z.infer<typeof TeaConfig>;
export const DEFAULT_TEA_CONFIG: TeaConfig = { clear: false, names: true, pov: true };
/**
 * setup = stations and names, all teams at once · tree = the host starts the next match · enter = both teams walk in · open = the match
 * closing = after the gong · count = the counts, until the host goes on · podium
 */
export const TeaPhase = z.enum(["lobby", "setup", "tree", "enter", "open", "closing", "count", "podium", "ended"]);
export type TeaPhase = z.infer<typeof TeaPhase>;
const Station = z.enum(TEA_STATIONS);
const DrinkShape = { tea: z.number().int().min(0).max(3), top: z.number().int().min(0).max(3), cov: z.number().int().min(0).max(2) };
/** Somebody with an order. `id` is unique in a shop. Every time inside a shop is match time: server ms − `openAt`. */
export const TeaGuest = z.object({
  id: z.number(),
  ...DrinkShape,
  /** a pupil (player id, name), or null for the computer's people */
  who: z.string().nullable(),
  name: z.string().nullable(),
  avatar: z.string(),
  /** at the counter from this time on (they walk in during WALK_MS before it); null = not there yet */
  sat: z.number().nullable(),
  /** id of the finished cup meant for them */
  made: z.number().nullable(),
});
export type TeaGuest = z.infer<typeof TeaGuest>;
/** A finished cup. tray = waits for the lever · belt = with Giao · mach = in the packing machine · bag = packed. In the order they got there. */
export const TeaCup = z.object({ id: z.number(), ...DrinkShape, at: z.enum(["tray", "belt", "mach", "bag"]), /** place among BAGS, for `bag` */ slot: z.number() });
export type TeaCup = z.infer<typeof TeaCup>;
export const TeaShop = z.object({
  /** portions: 0–3 teas, 4–7 toppings, 8–10 covers */
  tanks: z.array(z.number()),
  /** tank the hose is in */
  plug: z.number().nullable(),
  /** the tea Pha chế is pouring, until that cup is finished or thrown away; its portions are still in the tanks */
  brew: z.number().nullable(),
  seats: z.array(TeaGuest.nullable()),
  queue: z.array(TeaGuest),
  cups: z.array(TeaCup),
  /** when the packing machine lights up; null = it is empty */
  readyAt: z.number().nullable(),
  /** until when the way is shut: kho, pha, giao */
  jam: z.array(z.number()),
  /** a slow helper works here: kho, pha, giao */
  help: z.array(z.boolean()),
  /** null = covered (projector, last TEA_LAST_MS) */
  sold: z.number().nullable(),
  /** đồng, tips included; only from `count` on */
  money: z.number().nullable(),
  /** the last one who got their drink, for the picture */
  left: z.object({ seat: z.number(), at: z.number(), guest: TeaGuest, tip: z.number() }).nullable(),
  /** the last bag that went to the wrong person, and the last cup nobody had ordered */
  no: z.object({ seat: z.number(), at: z.number() }).nullable(),
  bin: z.object({ at: z.number(), ...DrinkShape }).nullable(),
});
export type TeaShop = z.infer<typeof TeaShop>;
/** What a player did by hand. The phone shows it at once; the room answers with the whole shop. */
export const TeaDo = z.discriminatedUnion("a", [
  /** kho: the hose goes into this tank. Nothing happens to the questions: the one that is open stays */
  z.object({ a: z.literal("plug"), tank: z.number().int().min(0).max(TANKS - 1).nullable() }),
  /** pha: the first drop of a new cup. Real orders leave orders with this tea alone from now on */
  z.object({ a: z.literal("pour"), tea: DrinkShape.tea }),
  /** pha: the cup is finished (and covered): to the tray, or thrown away when nobody ordered it */
  z.object({ a: z.literal("cup"), ...DrinkShape }),
  /** pha: a cup that was begun goes into the bin with what is in it */
  z.object({ a: z.literal("trash"), tea: DrinkShape.tea, top: DrinkShape.top.optional(), cov: DrinkShape.cov.optional() }),
  /** giao: this cup into the packing machine, which starts by itself */
  z.object({ a: z.literal("pack"), cup: z.number().int() }),
  /** giao: this bag to this guest */
  z.object({ a: z.literal("give"), cup: z.number().int(), guest: z.number().int() }),
]);
export type TeaDo = z.infer<typeof TeaDo>;
/** why not: over, somebody else's station, no portion left, the way is shut or taken, no such cup or guest, faster than possible */
export const TeaNo = z.enum(["closed", "station", "empty", "busy", "gone", "fast", "wrong"]);
export type TeaNo = z.infer<typeof TeaNo>;
export const TeaTeam = z.object({
  /** in the order of TEA_STATIONS once `taken`; before that, and where nobody is, null */
  seats: z.array(z.string().nullable()),
  ids: z.array(z.string()),
  /** "#7" = `tea.safe.7`; null = not yet */
  name: z.string().nullable(),
  /** the host has replaced it: the team cannot type another one */
  fixed: z.boolean(),
});
export type TeaTeam = z.infer<typeof TeaTeam>;
export const TeaHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("tea"),
  phase: TeaPhase,
  code: z.string(),
  title: z.string(),
  theme: ThemeShape,
  pack: z.string().nullable().default(null),
  locked: z.boolean(),
  players: z.array(Person),
  cfg: TeaConfig,
  /** questions a phone can answer with one tap */
  fit: z.number(),
  teams: z.array(TeaTeam),
  at: z.number(),
  until: z.number().nullable(),
  /** everything stands still at this moment; every time in this view is moved on when it goes on */
  pausedAt: z.number().nullable(),
  /** the match runs from here to `closesAt` (server ms); known since `enter` */
  openAt: z.number(),
  closesAt: z.number(),
  /** as in the duels (modes/cup/tree.ts): a side's `id` is the index in `teams`, `score` cups, `time` đồng of tips. `by`: score = cups, time = tips, tie = the decider */
  rounds: z.array(z.object({ matches: z.array(CupMatch) })),
  /** the running, next or last match in `duelOrder` */
  cur: z.number(),
  /** `tree`: the match before this one, whose winner has just gone on */
  last: z.number().nullable(),
  /** this is the decider */
  decider: z.boolean(),
  /** index in `teams` of both sides, and their shops from `enter` to `count` */
  pair: Pair(z.number()).nullable(),
  shops: Pair(TeaShop).nullable(),
  /** `count`: who has won; null = equal, the decider follows */
  winner: Slot.nullable(),
  champion: z.number().nullable(),
});
export type TeaHostView = z.infer<typeof TeaHostView>;
export const TeaPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("tea"),
  phase: TeaPhase,
  title: z.string(),
  theme: ThemeShape,
  pack: z.string().nullable().default(null),
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  cfg: TeaConfig,
  until: z.number().nullable(),
  pausedAt: z.number().nullable(),
  openAt: z.number(),
  closesAt: z.number(),
  decider: z.boolean(),
  /** both shops of the running or next match: for the class to choose from */
  pair: Pair(z.string().nullable()).nullable(),
  /** own team, also while another match runs; null = only a customer */
  team: z
    .object({
      name: z.string().nullable(),
      /** this phone may type a name now */
      naming: z.boolean(),
      /** everybody of the team, with the station they have taken */
      mates: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), station: Station.nullable() })),
      station: Station.nullable(),
      /** still in the tournament */
      alive: z.boolean(),
      /** sold in all matches together, once the tournament is over */
      cups: z.number().nullable().default(null),
    })
    .nullable(),
  /** whoever plays in this match (`enter` … `count`): which side, and the own shop. Everybody else is the class */
  side: Slot.nullable(),
  shop: TeaShop.nullable(),
  /** number of the last `tea` message of this phone the room has dealt with */
  did: z.number(),
  /** own questions: for a player the next gate, for the class the bar. `ask` only from `enter` to `open` */
  run: z.object({ n: z.number(), right: z.number(), ask: TugAsk.optional(), was: TugResult.optional() }),
  /** only for the class */
  guest: z
    .object({
      /** right answers, 0 … TEA_BAR */
      bar: z.number(),
      /** places per shop this phone may take now, with a full bar */
      free: Pair(z.number()),
      /** places are kept for this phone for a moment: it has had no drink yet */
      turn: z.boolean().default(false),
      /** the order that is open; `sat` as in TeaGuest: null = not at the counter yet */
      order: z.object({ shop: Slot, ...DrinkShape, sat: z.number().nullable() }).nullable(),
      /** the last drink this phone got; `n` counts them, so that a phone knows whether it was drunk */
      drink: z.object({ n: z.number(), shop: z.string(), ...DrinkShape }).nullable(),
    })
    .nullable(),
  champion: z.boolean(),
});
export type TeaPlayerView = z.infer<typeof TeaPlayerView>;

// ---------- group splitter (class tool) ----------
export const SplitPhase = z.enum(["lobby", "done", "ended"]);
export type SplitPhase = z.infer<typeof SplitPhase>;
export const SplitParams = z.object({
  /** all phones / ticked phones / random N of the phones */
  who: z.enum(["all", "some", "random"]),
  ids: z.array(z.string().max(40)).max(200),
  n: z.number().int().min(1).max(200),
  by: z.enum(["count", "size"]),
  value: z.number().int().min(2).max(ROOM_CAP),
  /** names typed by the host (classes with few phones) */
  manual: z.array(z.string().max(60)).max(200),
  /** host-chosen seed so a re-split differs */
  seed: z.number().int().min(0).max(2147483647),
});
export type SplitParams = z.infer<typeof SplitParams>;
export const SplitHostView = z.object({
  role: z.literal("host"),
  hall: HallHost.optional(),
  ...HostExtra,
  mode: z.literal("split"),
  phase: SplitPhase,
  code: z.string(),
  locked: z.boolean(),
  players: z.array(z.object({ id: z.string(), name: z.string(), avatar: z.string(), connected: z.boolean() })),
  round: z.number(),
  /** names, and the ids behind them for `switch` */
  teams: z.array(z.object({ index: z.number(), members: z.array(z.string()), ids: z.array(z.string()) })).nullable(),
});
export type SplitHostView = z.infer<typeof SplitHostView>;
export const SplitPlayerView = z.object({
  role: z.literal("play"),
  hall: HallMe.optional(),
  ...PlayExtra,
  mode: z.literal("split"),
  phase: SplitPhase,
  me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }),
  round: z.number(),
  /** own team after the split; null = not in this split */
  team: z.number().nullable(),
});
export type SplitPlayerView = z.infer<typeof SplitPlayerView>;

// ---------- hall as a class tool ----------
const HallPhase = z.enum(["lobby", "ended"]);
export const HallHostView = z.object({ role: z.literal("host"), hall: HallHost.optional(), ...HostExtra, mode: z.literal("hall"), phase: HallPhase, code: z.string(), locked: z.boolean(), players: z.array(Person) });
export type HallHostView = z.infer<typeof HallHostView>;
export const HallPlayerView = z.object({ role: z.literal("play"), hall: HallMe.optional(), ...PlayExtra, mode: z.literal("hall"), phase: HallPhase, me: z.object({ id: z.string(), name: z.string(), avatar: z.string() }) });
export type HallPlayerView = z.infer<typeof HallPlayerView>;

export type AnyHostView = HostView | PickerHostView | PollHostView | WallHostView | TeamHostView | TugHostView | RaceHostView | CupHostView | TeaHostView | SplitHostView | HallHostView;
export type AnyPlayerView = PlayerView | PickerPlayerView | PollPlayerView | WallPlayerView | TeamPlayerView | TugPlayerView | RacePlayerView | CupPlayerView | TeaPlayerView | SplitPlayerView | HallPlayerView;

// ---------- client → server ----------
export const HostCmd = z.discriminatedUnion("t", [
  z.object({ t: z.literal("start") }),
  z.object({ t: z.literal("next") }),
  z.object({ t: z.literal("endQuestion") }),
  z.object({ t: z.literal("skip") }),
  z.object({ t: z.literal("lockRoom"), on: z.boolean() }),
  z.object({ t: z.literal("kick"), playerId: z.string().max(40) }),
  z.object({ t: z.literal("settings"), settings: Settings.partial() }),
  z.object({ t: z.literal("end") }),
  z.object({ t: z.literal("seek"), history: PickHistory }),
  z.object({ t: z.literal("pickerSettings"), settings: PickerSettings.partial() }),
  /** picker, manual seeker: pull out the shadow on this slot */
  z.object({ t: z.literal("seekPick"), slot: z.number().int().min(0).max(ROOM_CAP - 1) }),
  /** picker: the whole list of typed names (people without a phone); replaces the previous list */
  z.object({ t: z.literal("pickerNames"), names: z.array(z.string().max(60)).max(ROOM_CAP) }),
  z.object({
    t: z.literal("pollOpen"),
    prompt: z.string().max(200),
    options: z.array(z.string().max(80)).min(POLL_MIN_OPTIONS).max(POLL_MAX_OPTIONS),
    multi: z.boolean(),
  }),
  z.object({ t: z.literal("pollClose") }),
  z.object({
    t: z.literal("wallOpen"),
    prompt: z.string().max(200),
    display: WallDisplay,
    perPlayer: z.number().int().min(1).max(WALL_MAX_PER_PLAYER),
    approve: z.boolean(),
  }),
  z.object({ t: z.literal("wallClose") }),
  z.object({ t: z.literal("wallDisplay"), display: WallDisplay }),
  z.object({ t: z.literal("wallHide"), postId: z.string().max(20), hidden: z.boolean() }),
  z.object({ t: z.literal("wallApprove"), postId: z.string().max(20) }),
  z.object({ t: z.literal("teamSettings"), settings: TeamConfig.partial() }),
  z.object({ t: z.literal("reshuffle") }),
  /** team lobby: equal sizes again */
  z.object({ t: z.literal("teamEven") }),
  /** team lobby: one person more or less; the others give or take */
  z.object({ t: z.literal("teamSize"), team: z.number().int().min(0).max(TEAM_MAX - 1), by: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({ t: z.literal("teamMove"), playerId: z.string().max(40), team: z.number().int().min(0).max(TEAM_MAX - 1) }),
  /** podium: the projector has shown who won, phones may tell their place */
  z.object({ t: z.literal("told") }),
  /** picker: empty the list of everybody caught */
  z.object({ t: z.literal("bagClear") }),
  /** tug, in the lobby: length of the match, questions in an order of one's own */
  z.object({ t: z.literal("tugSettings"), minutes: TugMinutes.optional(), shuffle: z.boolean().optional() }),
  /** every mode with a clock: stop and go on */
  z.object({ t: z.literal("pause"), on: z.boolean() }),
  /** tests only, refused unless the worker runs with E2E=1: the next deadline comes nearer by `ms`, at most up to now. `phase`: only in this step, the room may have moved on meanwhile */
  z.object({ t: z.literal("warp"), ms: z.number().int().min(1).max(3_600_000), phase: z.string().max(20).optional() }),
  z.object({ t: z.literal("raceSettings"), settings: RaceConfig.partial() }),
  /** race lobby: everybody in the lanes (the host's browser draws) */
  z.object({ t: z.literal("raceLine"), ids: z.array(z.string().max(40)).max(RACE_LANES) }),
  /** race, at the end: back to the lobby with these in the lanes */
  z.object({ t: z.literal("raceAgain"), ids: z.array(z.string().max(40)).max(RACE_LANES) }),
  z.object({ t: z.literal("cupSettings"), settings: CupConfig.partial() }),
  /** cup lobby: the whole line of the drawn (the host's browser draws) */
  z.object({ t: z.literal("cupLine"), ids: z.array(z.string().max(40)).max(32) }),
  /** cup lobby: what each question of `list` is kept for, in this room only */
  z.object({ t: z.literal("cupKeep"), levels: z.array(CupLevel).max(100) }),
  /** cup: somebody else fights instead, before their duel has begun */
  z.object({ t: z.literal("cupSwap"), out: z.string().max(40), in: z.string().max(40) }),
  /** cup: the projector still builds its stage, the first duel waits a little */
  z.object({ t: z.literal("cupHold") }),
  /** cup: stop, back to the lobby with the same line */
  z.object({ t: z.literal("cupStop") }),
  z.object({ t: z.literal("teaSettings"), settings: TeaConfig.partial() }),
  /** tea lobby: all teams, at most three each (the host's browser draws). Who is in none is the class */
  z.object({ t: z.literal("teaTeams"), teams: z.array(z.array(z.string().max(40)).max(TEA_TEAM)).max(TEA_TEAMS_MAX) }),
  /** tea, before a match: another name from the safe list for this shop */
  z.object({ t: z.literal("teaRename"), team: z.number().int().min(0).max(TEA_TEAMS_MAX - 1) }),
  /** tea: stop, back to the lobby with the same teams */
  z.object({ t: z.literal("teaStop") }),
  /** lobby: the whole class sits down and listens, or is free again */
  z.object({ t: z.literal("hallSit"), on: z.boolean() }),
  /** someone who sits walks up to the microphone */
  z.object({ t: z.literal("hallCall"), playerId: z.string().max(40) }),
  /** back to the seat; without an id everybody */
  z.object({ t: z.literal("hallBack"), playerId: z.string().max(40).optional() }),
  z.object({ t: z.literal("split"), params: SplitParams }),
  /** same room, next game (between games only); without quizId the room keeps its quiz */
  z.object({
    t: z.literal("switch"),
    mode: z.string().max(20),
    /** a saved quiz, or "sample" for the built-in one */
    quizId: z.string().regex(/^([0-9A-Za-z]{8}|sample)$/).optional(),
    /** ids of the people who play; everyone else watches. Left out = everybody plays */
    roster: z.array(z.string().max(40)).min(1).max(ROOM_CAP).optional(),
    /** team per entry of `roster` (team modes) */
    teams: z.array(z.number().int().min(0).max(Math.max(TEAM_MAX, TEA_TEAMS_MAX) - 1)).max(ROOM_CAP).optional(),
    settings: z.record(z.string().max(40), z.unknown()).optional(),
  }),
]);
export type HostCmd = z.infer<typeof HostCmd>;

/** What `locked` returned for an acked answer. Sent back with a rejoin, it restores the answer after a server restart. */
export const Receipt = z.object({ qid: z.string().max(16), value: AnswerValueSchema, elapsed: z.number(), sig: z.string().max(64) });
export type Receipt = z.infer<typeof Receipt>;

export const ClientMsg = z.discriminatedUnion("t", [
  z.object({ t: z.literal("join"), name: z.string().max(200), token: z.string().max(64).optional(), avatar: z.string().max(8).optional(), last: Receipt.optional() }),
  /** c = client clock; rtt = client's best measured rtt so far (lets the server clamp elapsed fairly) */
  z.object({ t: z.literal("sync"), c: z.number(), rtt: z.number().min(0).max(10000).optional() }),
  z.object({ t: z.literal("answer"), qid: z.string().max(16), value: AnswerValueSchema, elapsed: z.number() }),
  /** leave the room for good: gone, not offline */
  z.object({ t: z.literal("quit") }),
  /** lobby only; changes nothing but the look */
  z.object({ t: z.literal("setAvatar"), avatar: z.string().max(8) }),
  /** class guess after answering: 0 = 0–20 % … 4 = 80–100 % */
  z.object({ t: z.literal("guess"), qid: z.string().max(16), band: z.number().int().min(0).max(4) }),
  /** host only: answer to `more` */
  z.object({ t: z.literal("flush") }),
  /** picker: choose a hiding spot; null = sit out */
  z.object({ t: z.literal("hide"), spot: z.number().int().min(0).max(11).nullable() }),
  /** poll: option indexes (one, or several when multi) */
  z.object({ t: z.literal("vote"), options: z.array(z.number().int().min(0).max(POLL_MAX_OPTIONS - 1)).min(1).max(POLL_MAX_OPTIONS) }),
  /** wall: one anonymous post */
  z.object({ t: z.literal("post"), text: z.string().max(1000) }),
  /** team battle, per-team device or `cfg.self`: join a team */
  z.object({ t: z.literal("pickTeam"), team: z.number().int().min(0).max(TEAM_MAX - 1) }),
  /** cup: back this side of the duel */
  z.object({ t: z.literal("back"), side: Slot }),
  /** tea, `setup`: take this station; the first one has it */
  z.object({ t: z.literal("teaSeat"), station: Station }),
  /** tea, `setup`: name of the own shop, the last one counts. Refused words → `rejected` with qid "name" */
  z.object({ t: z.literal("teaName"), name: z.string().max(60) }),
  /** tea, a player in the match: `n` counts up from 1 in this match, one already handled does nothing (so it can be sent again) */
  z.object({ t: z.literal("tea"), n: z.number().int().min(1).max(100_000), do: TeaDo }),
  /** tea, the class with a full bar: this drink at this shop. No place → `rejected` with qid "order", reason "cap" */
  z.object({ t: z.literal("teaOrder"), shop: Slot, ...DrinkShape }),
  /** hall: walk there. Forwarded to the projector, never saved */
  z.object({ t: z.literal("go"), x: HallByte, z: HallByte }),
  z.object({ t: z.literal("emote"), id: z.enum([...EMOTES, TURN]) }),
  /** hall, seated: raise or lower the hand */
  z.object({ t: z.literal("hand"), up: z.boolean() }),
  ...HostCmd.options,
]);
export type ClientMsg = z.infer<typeof ClientMsg>;

export const HOST_CMDS: ReadonlySet<string> = new Set(HostCmd.options.map((o) => o.shape.t.value));

// ---------- server → client ----------
export const ErrorCode = z.enum(["locked", "full", "kicked", "ended", "started", "name", "teamTaken", "noRoom", "badKey", "overloaded", "noQuiz"]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const RejectReason = z.enum(["closed", "stale", "late", "dup", "invalid", "lateJoin", "rate", "cap", "early"]);
export type RejectReason = z.infer<typeof RejectReason>;

const PlayerViewAny = z.union([TeamPlayerView, TugPlayerView, RacePlayerView, CupPlayerView, TeaPlayerView, PickerPlayerView, PollPlayerView, WallPlayerView, SplitPlayerView, HallPlayerView, PlayerView]);
const HostViewAny = z.union([TeamHostView, TugHostView, RaceHostView, CupHostView, TeaHostView, PickerHostView, PollHostView, WallHostView, SplitHostView, HallHostView, HostView]);

export const ServerMsg = z.discriminatedUnion("t", [
  /** dueIn = ms until the room moves on by itself (added by the shell): a phone that hears nothing by then asks whether its line is alive */
  z.object({ t: z.literal("welcome"), playerId: z.string(), token: z.string(), view: PlayerViewAny, dueIn: z.number().optional() }),
  z.object({ t: z.literal("view"), view: PlayerViewAny, dueIn: z.number().optional() }),
  /** slow = phones on a slow line (added by the shell); left out when there are none */
  z.object({ t: z.literal("host"), view: HostViewAny, slow: z.number().optional() }),
  z.object({ t: z.literal("sync"), c: z.number(), s: z.number() }),
  z.object({ t: z.literal("locked"), qid: z.string(), elapsed: z.number().optional(), sig: z.string().optional() }),
  z.object({ t: z.literal("rejected"), qid: z.string(), reason: RejectReason }),
  z.object({ t: z.literal("progress"), answered: z.number(), connected: z.number() }),
  /** to the host: a throttled update is waiting; send `flush` after `ms` (the object itself runs no timers) */
  z.object({ t: z.literal("more"), ms: z.number() }),
  /** to the host: someone in the hall was sent somewhere or does something */
  z.object({ t: z.literal("go"), id: z.string(), x: HallByte, z: HallByte }),
  z.object({ t: z.literal("emote"), id: z.string(), emote: z.enum([...EMOTES, TURN]) }),
  /** to a host that just connected: where everybody is */
  z.object({ t: z.literal("places"), at: z.record(z.string(), HallPlace) }),
  /** tug and race: the result of an answer, and the next question with it so that nobody waits */
  z.object({ t: z.literal("judged"), ...TugResult.shape, right: z.number(), next: TugAsk, /** tea, the class: the bar now */ bar: z.number().optional() }),
  /** tea: one shop as it is now, to the projector and its three players. `did` = last action of this phone that is in it, `no` = why that one was refused */
  z.object({ t: z.literal("shop"), side: Slot, shop: TeaShop, did: z.number().optional(), no: TeaNo.optional() }),
  /** tea, to the class: places per shop this phone may take, at most one a second; `turn` = kept for it, at once */
  z.object({ t: z.literal("free"), free: Pair(z.number()), turn: z.boolean().optional() }),
  /** tug: where the rope is and the right answers of both teams; the projector ≤ 5 a second, phones ≤ 1 */
  z.object({ t: z.literal("rope"), pos: z.number(), right: z.tuple([z.number(), z.number()]) }),
  /** race, to everybody: somebody has answered and runs like this from now on */
  z.object({ t: z.literal("stride"), id: z.string(), k: RacePace }),
  z.object({ t: z.literal("you"), ...You.shape }),
  z.object({ t: z.literal("error"), code: ErrorCode }),
  z.object({ t: z.literal("kicked") }),
]);
export type ServerMsg = z.infer<typeof ServerMsg>;

/** Parse one incoming frame; null for anything invalid (ignored by the room). */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > 4096) return null;
  try {
    const r = ClientMsg.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
