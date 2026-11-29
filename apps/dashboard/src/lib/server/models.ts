import type { LogReader, SessionState } from 'valheim-log';

import type { Snapshot } from '#/lib/models/snapshot';
import { MS_PER_MINUTE, MS_PER_SECOND, SECONDS_PER_DAY } from '#/lib/models/time';
import type { LogTail } from '#/lib/server/log-tail';

/** Where the server writes its log when no `LOG_FILE` is set. */
export const DEFAULT_LOG_FILE = 'C:\\Valheim Server\\logs.txt';

/**
 * Folder next to the server's log that keeps a copy of every run's log, named by the run's first line, for
 * example `20261030-154344.txt`. The server writes a new `logs.txt` on every start, so this is the history. The
 * event log plugin writes the copies, so runs are kept while the dashboard is not running.
 */
export const HISTORY_FOLDER_NAME = 'log-history';

/** File extension of a run's copy in the history folder. */
export const RUN_FILE_EXTENSION = '.txt';

/** Folder next to the server's log that holds one folder per world, for example `worlds_local\Cotil`. */
export const WORLDS_FOLDER_NAME = 'worlds_local';

/** Name of a world's main save file, with its save number, for example `_main.1561.db2`. */
export const WORLD_SAVE_FILE_PATTERN = /^_main\.(?<saveNumber>\d+)\.db2$/;

/** Where the length of the compressed zone data sits in a world save, in bytes: after the data version and the world time. */
export const ZONE_DATA_LENGTH_OFFSET = 12;

/** Size of a world save's header, in bytes: data version, world time and zone data length. */
export const WORLD_SAVE_HEADER_BYTES = 16;

/** Size of one 32-bit number in a world save, in bytes. */
export const INT_BYTES = 4;

/** Size of one generated zone in the zone data, in bytes: two 16-bit coordinates. */
export const GENERATED_ZONE_BYTES = 4;

/** Bits of a text's length each length byte holds in a world save. The game writes text as .NET's BinaryWriter does. */
export const LENGTH_BITS_PER_BYTE = 7;

/** Top bit of a length byte, set when another length byte follows. */
export const MORE_LENGTH_FLAG = 0x80;

/** Folder next to the server's log that keeps the item icons downloaded from the wiki, for example `deer-hide.png`. */
export const ICON_FOLDER_NAME = 'item-icons';

/** Valheim wiki API, which gives the image address of an uploaded file. */
export const WIKI_API_URL = 'https://valheim.fandom.com/api.php';

/** Most items one wiki API request asks about: up to 3 file titles each, within the wiki's limit of 50 titles. */
export const WIKI_ITEMS_PER_REQUEST = 16;

/** How long browsers may keep an icon before asking again, in seconds. */
export const ICON_CACHE_SECONDS = SECONDS_PER_DAY;

/** Shape of an icon file name the icon route serves, so a request cannot reach other files. */
export const ICON_FILE_PATTERN = /^[a-z0-9-]+\.png$/;

/** Wiki icon files whose name is not the item name, by item name. */
export const WIKI_ICON_FILES: Record<string, string> = {
  'Flint arrow': 'Flinthead Arrow.png',
  'Fine wood': 'Finewood.png',
  'Core wood': 'Corewood.png',
  'Wolf armor chest': 'Wolf Hide Chestpiece.png',
  'Wolf armor legs': 'Wolf Hide Trousers.png',
  'Minor healing mead base': 'Mead Base - Minor Healing.png',
  'Minor stamina mead base': 'Mead Base - Minor Stamina.png',
  'Poison resistance mead base': 'Mead Base - Poison Resistance.png',
  'Frost resistance mead base': 'Mead Base - Frost Resistance.png',
  'Blackmetal sword': 'Black Metal Sword.png',
  'Blackmetal axe': 'Black Metal Axe.png',
  'Blackmetal shield': 'Black Metal Shield.png',
  'Finewood bow': 'Finewood Bow.png',
  'Rag tunic': 'Rag Tunic.png',
  'Rag pants': 'Rag Pants.png',
  'Pulled bear': 'Pulled Bear.png',
  'Bear hide': 'Bear Hide.png',
  'Bear paw': 'Bear Paw.png',
  'Bear trophy': 'Bear Trophy.png',
  'Troll trophy': 'Troll Trophy.png',
  'Greydwarf shaman trophy': 'Greydwarf Shaman Trophy.png',
  'Greydwarf brute trophy': 'Greydwarf Brute Trophy.png',
  'Wood stairs': 'Wood Stair.png',
  'Forge tool rack': 'Forge Toolrack.png',
  'Beech sapling': 'Sapling beech.png',
  'Fir sapling': 'Sapling fir.png',
  'Pine sapling': 'Sapling pine.png',
};

/** How often the log file is checked for new lines. */
export const POLL_INTERVAL_MS = 2_000;

/** Start of the content types sent gzip-compressed: pages, and the data the page fetches on a tab change. */
export const COMPRESSED_TYPES = ['text/html', 'application/json'] as const;

/** How often an idle live stream sends a comment, so proxies keep it open. */
export const KEEP_ALIVE_MS = 25_000;

/** Most game events kept. */
export const MAX_EVENTS = 1_000;

/** Most world saves kept. One every 10 minutes is 144 a day. */
export const MAX_SAVES = 300;

/** Most backups kept. */
export const MAX_BACKUPS = 50;

/** Most server runs and Steam drops kept. */
export const MAX_RUNS = 50;

/** Most stretches of activity kept, such as building or kills. */
export const MAX_ACTIVITIES = 500;

/** Longest pause between two actions of one stretch of activity. */
export const ACTIVITY_GAP_MS = 10 * MS_PER_MINUTE;

/** Most log lines kept behind one number or item. */
export const MAX_SOURCE_LINES = 50;

/** Most chat messages and pings kept. */
export const MAX_CHAT = 300;

/** Host names that mean a request came from this PC, not through the tunnel. */
export const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]'];

/** Header a tunnel such as zrok adds to every request it passes on. */
export const FORWARDED_HEADER = 'x-forwarded-for';

/**
 * Addresses that only mean something inside a network: `10.`, `172.16.` to `172.31.`, `192.168.`, loopback, link-local and
 * their IPv6 kin. zrok adds one of these after the visitor's address, for example `38.172.237.44, 10.42.0.47`.
 */
export const PRIVATE_ADDRESS_PATTERN = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i;

/** Cookie that remembers a friend typed the right password. */
export const PASSWORD_COOKIE = 'dashboard_pass';

/** Cookie that remembers the owner typed the owner password. Only the owner's browser has it. */
export const OWNER_COOKIE = 'dashboard_owner';

/** How long a friend stays in after typing the password, in seconds (30 days). */
export const PASSWORD_COOKIE_SECONDS = 30 * SECONDS_PER_DAY;

/** Pause before answering a wrong password, in milliseconds, so guessing many is slow. */
export const WRONG_PASSWORD_DELAY_MS = MS_PER_SECOND;

/** Text for live data requests without the password. */
export const PASSWORD_NEEDED_TEXT = 'Type the password on the dashboard page first.';

/** Page text when the dashboard is reached from outside but has no password set. */
export const NO_PASSWORD_SET_TEXT = 'This page only opens on the server PC until the host sets a password.';

/** Dashboard settings, read from environment variables. */
export type Config = {
  /** Path of the server's `logs.txt`. From `LOG_FILE`. */
  logFile: string;
  /** Offset of the server's clock from UTC, in minutes. From `SERVER_UTC_OFFSET_MINUTES`. */
  serverUtcOffsetMinutes: number;
  /** Password friends type to open the page from outside this PC, or null when none is set. From `DASHBOARD_PASSWORD`. */
  password: string | null;
  /** Folder with `start_headless_server.bat`, or null when `SERVER_DIR` is not set. */
  serverDir: string | null;
  /** Checkout of this repo, so a restart can run `scripts/start-valheim.ps1`, or null when `REPO_ROOT` is not set. */
  repoRoot: string | null;
};

/** The owner's settings: the owner password and the IP address the owner browses from, each null when not set. */
export type OwnerSettings = { password: string | null; ip: string | null };

/**
 * Whether a request counts as the owner's, and if not why not: `local` is made on this PC, `owner` typed the owner
 * password and comes from the owner's IP, `no-owner-settings` means the owner file has no password or IP,
 * `not-signed-in` lacks the owner cookie, and `wrong-ip` has the cookie but comes from another address.
 */
export type OwnerVerdict = 'local' | 'owner' | 'no-owner-settings' | 'not-signed-in' | 'wrong-ip';

/** Paths the browser fetches by the dozen, which are left out of the request log. */
export const UNLOGGED_PATH_PREFIXES = ['/_app/', '/icons/', '/favicon', '/api/stream'];

/** Paths whose request log line also says whether the request counted as the owner's. */
export const OWNER_LOGGED_PATHS = ['/api/admins', '/api/world-settings', '/password'];

/** Longest forwarded address kept in a log line, since a visitor can send any text there. */
export const MAX_LOGGED_ADDRESS_LENGTH = 100;

/** Name of the file next to the log that asks for a restart once nobody is online, so saved world settings take effect. */
export const SETTINGS_RESTART_FILE_NAME = 'settings-restart.txt';

/** Name of the batch file Valheim ships to start the dedicated server. */
export const GAME_SERVER_START_FILE_NAME = 'start_headless_server.bat';

/** Name of the file next to the server's log that holds the owner's settings, one `password:` or `ip:` line each. */
export const OWNER_FILE_NAME = 'owner.txt';

/** One line of the owner file, for example `ip: 198.51.100.4`. The value is everything after the key, trimmed. */
export const OWNER_LINE_PATTERN = /^(?<key>password|ip):\s*(?<value>.*?)\s*$/;

/**
 * What happens to a request: `allowed` serves it, `needsPassword` sends it to the password page and
 * `refused` turns it away because it came from outside and no password is set.
 */
export type AccessDecision = 'allowed' | 'needsPassword' | 'refused';

/** What a tail sends to its listener. */
export type TailListener = {
  /** Called with each new complete line, in order. */
  onLine: (line: string) => void;
  /** Called when the file was replaced by a new one, before its first line. */
  onNewFile: () => void;
};

/** What the server knows, built one log line at a time. */
export type ServerState = {
  /** Reads timestamps of the current log. */
  reader: LogReader;
  /** Turns events into player sessions. */
  sessionState: SessionState;
  /** Save number of the save in progress, from its first step. */
  pendingSaveNumber: number | null;
  /** What the page shows. Its `sessions` is the session state's list. */
  snapshot: Snapshot;
  /** The world's terrain from the plugin's terrain file, once read. */
  terrain: Terrain | null;
  /** What building each piece takes, by piece prefab, from the plugin's piece costs file, for example `{ wood_floor: { Wood: 2 } }`. */
  pieceCosts: Record<string, Record<string, number>>;
  /** What crafting each item takes, by item prefab and level, from the plugin's craft costs file. */
  craftCosts: Record<string, Record<number, CraftCost>>;
  /** IDs of the items on the ground whose pickup already went into a bag this run, so each counts once. */
  pickedUpItemIds: Set<string>;
  /** Who dropped each item now on the ground this run, by item ID, so a pickup by someone else can name them. */
  droppers: Map<string, string>;
  /**
   * The health each food or drink gives, by item, from the plugin's foods file, for example `{ CookedMeat: 30 }`:
   * 0 for a mead, and for every food when an older plugin wrote the file without the health.
   */
  foods: Record<string, number>;
  /** The item each fire burns, by fire prefab, from the plugin's fire fuels file, for example `{ piece_groundtorch_wood: 'Resin' }`. */
  fireFuels: Record<string, string>;
  /** When each character last ate each food, as UTC ISO times, by character and food. */
  lastMeals: Record<string, Record<string, string>>;
  /**
   * What each character took back from their tombstone, whose contents the log gives exactly, by character: how many
   * of each item and when, as a UTC ISO time. Trusted over counted pickups for [SURE_ITEMS_MINUTES].
   */
  sureItems: Record<string, { timeUtc: string; items: Record<string, number> }>;
  /**
   * How many of each item each character was guessed to have crafted unseen, by character and item, so a later
   * `Made` line for them does not take the cost out again.
   */
  unseenCrafts: Record<string, Record<string, number>>;
  /** Each character's last drop of each item, by character and item: when, as a UTC ISO time, and how many. */
  lastDrops: Record<string, Record<string, { timeUtc: string; count: number }>>;
};

/** What one craft of an item at one level makes and takes, for example 20 wood arrows from `{ Wood: 8 }`. */
export type CraftCost = {
  /** How many items one craft makes, or 1 for an upgrade. */
  yields: number;
  /** What one craft takes, by item prefab. */
  items: Record<string, number>;
};

/**
 * The world's terrain, one letter per map square, as the plugin writes it: `M` Meadows, `B` Black Forest, `S`
 * Swamp, `O` Mountains, `P` Plains, `I` Mistlands, `A` Ashlands, `N` Deep North, `~` water and `.` past the edge.
 */
export type Terrain = {
  /** Number of the westmost square, and of the southmost one, for example `-329`. */
  first: number;
  /** Rows of letters from west to east, northmost row first. */
  rows: string[];
};

/** Start of the terrain file's name, followed by the world name and `.txt`, for example `terrain-Cotil.txt`. */
export const TERRAIN_FILE_PREFIX = 'terrain-';

/**
 * Start of the map table file's name, followed by the world name and `.txt`, for example `map-table-Cotil.txt`. It
 * has the terrain file's header and rows, then one line per pin.
 */
export const MAP_TABLE_FILE_PREFIX = 'map-table-';

/** Letter of a square a map table shows as explored, in the map table file. */
export const MAP_TABLE_EXPLORED = '#';

/** Start of a pin line in the map table file, for example `pin 120 -340 3 0 Home`. */
export const MAP_TABLE_PIN_PREFIX = 'pin ';

/** First line of the terrain file, with the number of the westmost and southmost square. */
export const TERRAIN_HEADER_PATTERN = /^squareMeters (?<squareMeters>\d+) first (?<first>-?\d+)$/;

/**
 * Name of the game's admin list, in the folder the server saves to (`-savedir`), which is the log's folder here. It has
 * one platform ID per line, such as `Steam_76561198000000001`, and lines that start with `//` are comments.
 */
export const ADMIN_LIST_FILE_NAME = 'adminlist.txt';

/** First line of an admin list the dashboard creates, as the game writes it. */
export const ADMIN_LIST_HEADER = '// List admin players ID  ONE per line';

/** Start of a comment line in the game's player lists. */
export const LIST_COMMENT_PREFIX = '//';

/** A Steam account number written without the `Steam_` the game's lists now use: 17 digits. */
export const LEGACY_STEAM_ID_PATTERN = /^\d{17}$/;

/** Prefix of a Steam ID in the game's lists and in the log. */
export const STEAM_ID_PREFIX = 'Steam_';

/** Name of the plugin's file next to the log with how many of each item fit in one slot. */
export const ITEM_STACKS_FILE_NAME = 'item-stacks.txt';

/** One line of the item stacks file, for example `Wood 50`. */
export const ITEM_STACK_LINE_PATTERN = /^(?<item>\S+) (?<stack>\d+)$/;

/** Name of the plugin's file next to the log with what each buildable piece costs. */
export const PIECE_COSTS_FILE_NAME = 'piece-costs.txt';

/** One line of the piece costs file, for example `wood_floor Wood x2`. */
export const PIECE_COST_LINE_PATTERN = /^(?<piece>\S+) (?<items>.+)$/;

/** Name of the plugin's file next to the log with what crafting and upgrading each item takes. */
export const CRAFT_COSTS_FILE_NAME = 'craft-costs.txt';

/** One line of the craft costs file, for example `ArrowWood 1 20 Wood x8`: item, level, how many one craft makes, cost. */
export const CRAFT_COST_LINE_PATTERN = /^(?<item>\S+) (?<level>\d+) (?<yields>\d+) (?<items>.+)$/;

/** Name of the plugin's file next to the log with every food, one per line. */
export const FOODS_FILE_NAME = 'foods.txt';

/**
 * One line of the foods file, for example `CookedMeat 30` with the health it gives, `MeadHealthMinor 0` for a mead,
 * or `CookedMeat` from older plugins.
 */
export const FOOD_LINE_PATTERN = /^(?<item>\S+)(?: (?<health>\d+))?$/;

/** Name of the plugin's file next to the log with the item each fire burns. */
export const FIRE_FUELS_FILE_NAME = 'fire-fuels.txt';

/** One line of the fire fuels file, for example `piece_groundtorch_wood Resin`. */
export const FIRE_FUEL_LINE_PATTERN = /^(?<fire>\S+) (?<item>\S+)$/;

/** Name of the plugin's file next to the log with the English name the game shows for each item, piece, creature and raid. */
export const GAME_NAMES_FILE_NAME = 'game-names.txt';

/** One line of the game names file, for example `AtgeirIron Iron atgeir` or `army_theelder The ground is shaking`. */
export const GAME_NAME_LINE_PATTERN = /^(?<id>\S+) (?<name>.+)$/;

/**
 * How long a food stays in effect after it is eaten, in minutes, about the shortest any food lasts. A player can not
 * eat the same food again while it is in effect.
 */
export const MEAL_MINUTES = 20;

/**
 * How far a food's health may be from the max health a meal added and still be the food eaten, since the plugin
 * rounds and food already eaten wears off a little while the player eats.
 */
export const MEAL_HEALTH_TOLERANCE = 2;

/**
 * Minutes after eating a food before a player can eat it again to top it up: half the time of the shortest foods.
 * The game lets a food be eaten again once half its time is gone.
 */
export const EAT_AGAIN_MINUTES = 5;

/**
 * Smallest share of a food's health that eating it again adds back. With half its time left, a food still gives
 * 0.5 to the power of 0.3 of its health, about four fifths, so it lost about a fifth.
 */
export const EATEN_AGAIN_MIN_SHARE = 0.19;

/**
 * Minutes after a player empties their tombstone during which its exact items are kept over guessed ones when the
 * bag guess is too full. Later, crafting the server never saw has likely used some of them up.
 */
export const SURE_ITEMS_MINUTES = 60;

/**
 * Seconds after a player drops an item in which a `Made` or `Upgraded` line for it by them is the drop again, not a
 * craft. Plugins before 3.0.0 counted a crafted item dropped on the ground as made, in the same scan as the drop.
 * Since then a craft is only logged once two scans of the chests, 5 seconds apart, hold it.
 */
export const DROPPED_NOT_MADE_SECONDS = 5;

/** Name of the plugin's file next to the log with each player's health, stamina and eitr now. */
export const PLAYER_VITALS_FILE_NAME = 'player-vitals.txt';

/** One line of the player vitals file, tab separated, for example `Ragnar\t45\t110\t60\t0`. */
export const PLAYER_VITALS_LINE_PATTERN = /^(?<character>[^\t]+)\t(?<health>\d+)\t(?<maxHealth>\d+)\t(?<stamina>\d+)\t(?<eitr>\d+)$/;

/** A log being followed and what was read from it. */
export type Follower = {
  /** Path of the log, for error messages. */
  logFile: string;
  /** Folder of the log, where the plugin writes its files and the history is kept. */
  folder: string;
  /** Reads the new lines. */
  tail: LogTail;
  /** What the lines built so far. */
  state: ServerState;
  /** True when lines arrived since the listeners were last told. */
  hasNewLines: boolean;
  /** Copy of the snapshot as the listeners were last told, which a new live stream starts from. */
  sentSnapshot: Snapshot;
  /** World and time of the save whose global keys were read last, for example `Cotil 2026-10-31T23:30:45.000Z`. */
  worldSaveRead: string | null;
  /** World and run start whose terrain file was read, for example `Cotil 2026-11-01T10:43:52.000Z`. */
  terrainRead: string | null;
  /** Run start whose item stacks, piece costs and craft costs files were read, for example `2026-11-01T10:43:52.000Z`. */
  gameDataRead: string | null;
  /** Time the player vitals file was last changed when it was read, in milliseconds, or null before a read or while it is missing. */
  vitalsChangedMs: number | null;
  /** Time the map table file was last changed when it was read, in milliseconds, or null before a read or while it is missing. */
  mapTableChangedMs: number | null;
  /** Missing files already reported, by a key such as `terrain Cotil 2026-11-01T10:43:52.000Z`, so each is reported once. */
  reportedMissing: Set<string>;
};

/** Part of the wiki API's answer to an image address query, for example for `File:Deer_hide.png`. */
export type WikiImageResponse = {
  query: {
    /** Titles the wiki rewrote, such as `File:Deer_hide.png` to `File:Deer hide.png`. */
    normalized?: { from: string; to: string }[];
    /** Files by page id, with `imageinfo` only when the file exists. */
    pages: Record<string, { title: string; imageinfo?: { url: string }[] }>;
  };
};
