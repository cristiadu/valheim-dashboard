import type { CHAT_KINDS } from '#/patterns';

/** Why the server refused a join. */
export type JoinRefusedReason =
  | 'wrongPassword'
  | 'incompatibleVersion'
  | 'notPermitted'
  | 'invalidSessionTicket'
  | 'serverFull'
  | 'blockedByHost'
  | 'notAuthenticated'
  | 'crossplayNotAllowed';

/**
 * How a player session ended: the player left, their connection timed out, the server stopped cleanly,
 * or a new log started without a clean stop (a crash).
 */
export type SessionEndReason = 'left' | 'timedOut' | 'serverStopped' | 'serverCrashed';

/** How a chat message was sent: normal talk, a shout or a whisper. */
export type ChatKind = (typeof CHAT_KINDS)[number];

/** How a tame changed: a creature was tamed, a young tame was born, a young tame grew up, or a tame died. */
export type TameChange = 'tamed' | 'born' | 'grewUp' | 'died';

/** A move a player's game shows to everyone: a dodge roll, a jump, being staggered, or a weapon hit landed on a creature. */
export type MoveKind = 'dodged' | 'jumped' | 'staggered' | 'landed';

/** One event read from `logs.txt`. `timeUtc` is the log time moved to UTC, as an ISO string. */
export type LogEvent = { timeUtc: string } & (
  | { type: 'knownPlayer'; steamName: string; steamId: string }
  | { type: 'playerConnecting'; connectionId: string; steamId: string | null }
  | { type: 'steamLinked'; playFabId: string; steamId: string }
  | { type: 'handshake'; connectionId: string }
  | { type: 'characterSpawned'; character: string; peerId: string }
  | { type: 'playerDied'; character: string }
  | { type: 'playerLeft'; peerId: string }
  | { type: 'playerCount'; players: number; isJoin: boolean }
  | { type: 'playerDisconnecting'; isTimeout: boolean }
  | { type: 'socketClosed'; steamId: string }
  | { type: 'joinRefused'; reason: JoinRefusedReason; connectionId: string | null; message: string }
  | { type: 'raidCheck'; possibleRaids: number }
  | { type: 'raidStarted'; raid: string }
  | { type: 'pieceBuilt'; piece: string; builder: string | null }
  | { type: 'pieceDestroyed'; piece: string; builder: string | null }
  | { type: 'nightSkipped'; day: number }
  | { type: 'chatMessage'; character: string; kind: ChatKind; text: string }
  | { type: 'ping'; character: string; x: number; z: number }
  | { type: 'globalKey'; key: string; isSet: boolean }
  | { type: 'raidEnded'; raid: string }
  | { type: 'bossSummoned'; boss: string; summoner: string | null }
  | { type: 'bossHurt'; boss: string; percent: number }
  | { type: 'bossDefeated'; boss: string; seconds: number; attackers: string[] }
  | { type: 'closeCall'; character: string; health: number; maxHealth: number; area: string; fighting: string[] }
  | { type: 'dayStarted'; day: number }
  | { type: 'deathDetails'; character: string; area: string; fighting: string[] }
  | { type: 'areaEntered'; character: string; area: string; place?: string }
  | { type: 'placeFound'; character: string; place: string; x: number; z: number }
  | { type: 'teleported'; character: string; portal: string | null }
  | { type: 'pvpChanged'; character: string; isOn: boolean }
  | { type: 'wentToBed'; character: string }
  | { type: 'gearSeen'; character: string; item: string; quality: number }
  | { type: 'wearing'; character: string; items: string[] }
  | { type: 'creatureKilled'; creature: string; level: number; attackers: string[] }
  | { type: 'tameChanged'; creature: string; change: TameChange; name: string | null }
  | { type: 'petNamed'; creature: string; name: string }
  | { type: 'signWritten'; author: string | null; text: string }
  | { type: 'itemHung'; item: string; player: string | null }
  | { type: 'itemPickedUp'; item: string; count: number; player: string | null; isFirstPickup: boolean; itemId: string | null }
  | { type: 'itemDropped'; item: string; count: number; player: string | null; itemId: string }
  | { type: 'chestChanged'; item: string; count: number; chest: string; player: string | null; isStored: boolean }
  | { type: 'harvested'; plant: string; player: string | null }
  | { type: 'tombstoneEmptied'; owner: string | null; player: string | null; isTakenLogged: boolean }
  | { type: 'position'; character: string; x: number; z: number }
  | { type: 'planted'; plant: string; player: string | null }
  | { type: 'ate'; character: string; item: string | null; maxHealthGain: number | null }
  | { type: 'smelting'; item: string; count: number; station: string; player: string | null }
  | { type: 'foodStarted'; kind: 'cooking' | 'fermenting'; item: string; station: string; player: string | null }
  | { type: 'foodDone'; isBurnt: boolean; item: string; station: string; player: string | null }
  | { type: 'meadReady'; item: string; count: number; station: string }
  | { type: 'meadTapped'; item: string; count: number; station: string; player: string | null }
  | { type: 'sailing'; character: string; ship: string }
  | { type: 'crafting'; character: string; station: string }
  | { type: 'emote'; character: string; emote: string }
  | { type: 'bedClaimed'; character: string }
  | { type: 'portalNamed'; portal: string; player: string | null }
  | { type: 'wardChanged'; ward: string; builder: string | null; isOn: boolean }
  | { type: 'itemMade'; item: string; count: number; level: number; crafter: string }
  | { type: 'powerUsed'; character: string }
  | { type: 'locationRevealed'; location: string; player: string | null }
  | { type: 'riding'; player: string | null; creature: string }
  | { type: 'saddled'; creature: string; saddle: string | null; player: string | null }
  | { type: 'loaded'; item: string; count: number; station: string; player: string | null }
  | { type: 'offered'; item: string; count: number; altar: string; player: string | null }
  | { type: 'feasted'; character: string; feast: string }
  | { type: 'terrainShaped'; piece: string; count: number; player: string | null }
  | { type: 'baitUsed'; item: string; player: string | null }
  | { type: 'tameFollowing'; creature: string; player: string }
  | { type: 'cartPulled'; player: string | null; cart: string }
  | { type: 'obliterated'; item: string; count: number; player: string | null }
  | { type: 'shot'; items: string[]; player: string | null }
  | { type: 'moves'; character: string; move: MoveKind; item: string | null; target: string | null; count: number }
  | { type: 'fueled'; fire: string; player: string | null }
  | { type: 'repaired'; piece: string; player: string | null }
  | { type: 'mapShared'; player: string | null; table: string }
  | { type: 'wardAccess'; player: string; ward: string; builder: string | null; isGiven: boolean }
  | { type: 'depleted'; kind: 'tree' | 'rock'; thing: string; player: string | null }
  | {
      type: 'chestContents';
      id: string;
      chest: string;
      x: number;
      z: number;
      builder: string | null;
      items: Record<string, number>;
    }
  | { type: 'chestRemoved'; id: string }
  | { type: 'chestLabeled'; id: string; label: string }
  | { type: 'chestUnlabeled'; id: string }
  | { type: 'leviathan'; id: string; x: number; z: number }
  | { type: 'leviathanGone'; id: string }
  | { type: 'tombstoneContents'; owner: string | null; x: number; z: number; items: Record<string, number> }
  | { type: 'worldSaveStep'; step: number; durationMs: number; saveNumber: number | null }
  | { type: 'backupCreated'; backup: string }
  | { type: 'diskSpace'; availableBytes: number; blockedBelowBytes: number; warnBelowBytes: number }
  | { type: 'serverVersion'; version: string; networkVersion: number }
  | { type: 'worldLoaded'; world: string; saveNumber: number | null }
  | { type: 'gameServer'; isConnected: boolean }
  | { type: 'crossplayError' }
  | { type: 'serverStopped' }
  | { type: 'otherLine'; message: string; isEngineLine: boolean }
);

/** Named groups of a pattern match. Optional groups that did not match are `undefined` at runtime. */
export type Groups = Record<string, string | undefined>;

/** One pattern and how to turn its match into an event. Checked in order; the first match wins. */
export type Matcher = {
  pattern: RegExp;
  toEvent: (groups: Groups, timeUtc: string, message: string) => LogEvent;
};

/** Name of an event type, for example `characterSpawned`. */
export type LogEventType = LogEvent['type'];

/** One stay of a player on the server, from character spawn to leave. Times are UTC ISO strings. */
export type PlayerSession = {
  /** In-game character name, for example `Ragnar`. */
  character: string;
  /** ID of the connection in the world, used to match the leave. */
  peerId: string;
  /** Steam ID, for example `Steam_76561198000000001`, when the log linked the connection to one. */
  steamId: string | null;
  /** Steam profile name, when the player is in the server's player history. */
  steamName: string | null;
  /** When the character spawned. */
  startUtc: string;
  /** When the session ended. Null while the player is online. */
  endUtc: string | null;
  /** Why the session ended. Null while the player is online. */
  endReason: SessionEndReason | null;
  /** Deaths during this session. */
  deaths: number;
};

/** State of a reader that reads `logs.txt` one line at a time. */
export type LogReader = {
  /** Offset of the server's clock from UTC, in minutes, for example `-420` for UTC-7. */
  serverUtcOffsetMinutes: number;
  /** Time of the last timestamped line, as a UTC ISO string. Lines without a timestamp take it. */
  lastTimeUtc: string | null;
};

/** State that turns events into player sessions, one event at a time. */
export type SessionState = {
  /** Every session seen so far, oldest first. */
  sessions: PlayerSession[];
  /** Steam name by Steam ID, from the player history at startup. */
  steamNames: Map<string, string>;
  /** Steam ID by connection ID. */
  connectionSteamIds: Map<string, string>;
  /** Handshaken connections awaiting their character spawn, in log order. */
  pendingHandshakeConnectionIds: string[];
  /** True after a timeout line, until the leave it explains. */
  isTimeoutPending: boolean;
};
