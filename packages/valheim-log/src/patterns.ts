import type { ChatKind, JoinRefusedReason, MoveKind, TameChange } from '#/models';

/**
 * The words of one closed set, listed from the union type that names them. The object has to hold every
 * word of the union and nothing else, so the list a regex is built from can't drift from its type.
 */
const wordsOf = <Word extends string>(words: Record<Word, true>): Word[] => Object.keys(words) as Word[];

const CHAT_KINDS = wordsOf<ChatKind>({ said: true, shouted: true, whispered: true });

/** A player joined the server, or the connection was lost. */
export type PlayerCountChange = 'joined' | 'connection lost';
const PLAYER_COUNT_CHANGES = wordsOf<PlayerCountChange>({ joined: true, 'connection lost': true });

/** A global key set, or removed. */
export type GlobalKeyChange = 'set' | 'removed';
const GLOBAL_KEY_CHANGES = wordsOf<GlobalKeyChange>({ set: true, removed: true });

/** Something turned on or off: PvP for a player, or a ward. */
export type OnOff = 'on' | 'off';
const ON_OFF_STATES = wordsOf<OnOff>({ on: true, off: true });

/** Whether items went into a chest, cart or ship, or came out of one. */
export type ChestChange = 'Stored' | 'Taken';
const CHEST_CHANGES = wordsOf<ChestChange>({ Stored: true, Taken: true });

/** Trees cut or rocks mined, as the depleted line names them. */
export type DepletedKind = 'Tree cut' | 'Rock mined';
const DEPLETED_KINDS = wordsOf<DepletedKind>({ 'Tree cut': true, 'Rock mined': true });

/** Food put on a cooking station, or a mead base put in a fermenter. */
export type FoodStartKind = 'Cooking' | 'Fermenting';
const FOOD_START_KINDS = wordsOf<FoodStartKind>({ Cooking: true, Fermenting: true });

/** Food on a cooking station that got cooked, or burnt to coal. */
export type FoodDoneKind = 'Cooked' | 'Burnt';
const FOOD_DONE_KINDS = wordsOf<FoodDoneKind>({ Cooked: true, Burnt: true });

/** Mead in a fermenter that is ready, or was tapped. */
export type MeadState = 'ready' | 'tapped';
const MEAD_STATES = wordsOf<MeadState>({ ready: true, tapped: true });

/** How a tombstone ended: emptied by its owner, or gone. */
export type TombstoneEnd = 'emptied' | 'gone';
const TOMBSTONE_ENDS = wordsOf<TombstoneEnd>({ emptied: true, gone: true });

/** A player given access to a ward, or access taken away. */
export type WardAccessChange = 'given' | 'removed';
const WARD_ACCESS_CHANGES = wordsOf<WardAccessChange>({ given: true, removed: true });

/** Whether the game server connected to the network. */
export type GameServerState = 'connected' | 'disconnected';
const GAME_SERVER_STATES = wordsOf<GameServerState>({ connected: true, disconnected: true });

/** A move a player's game shows on its own line, as opposed to a weapon hit that landed on something. */
export type PlainMove = Exclude<MoveKind, 'landed'>;
const PLAIN_MOVES = wordsOf<PlainMove>({ dodged: true, jumped: true, staggered: true });

/** Start of a timestamped line: `10/29/2026 02:43:13: message`. Month comes first. */
export const TIMESTAMP_PATTERN =
  /^(?<month>\d{2})\/(?<day>\d{2})\/(?<year>\d{4}) (?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2}): (?<message>.*)$/;

/** A player the server knew at startup. */
export const KNOWN_PLAYER_PATTERN =
  /^Player history entry with index \d+:\s+(?<steamName>.+) \((?<steamId>\w+_\d+), [0-9A-F]+\)$/;

/** Crossplay: a new connection opened. */
export const PLAYFAB_CONNECTED_PATTERN = /^PlayFab listen socket child connected to remote player (?<playFabId>[0-9A-F]+)$/;

/** Crossplay: links a connection's PlayFab ID to a Steam ID. */
export const STEAM_LINKED_PATTERN =
  /^PlayFab socket with remote ID playfab\/(?<playFabId>[0-9A-F]+) received local Platform ID (?<steamId>\w+_\d+)$/;

/** Steam only: a new connection opened. */
export const STEAM_CONNECTED_PATTERN = /^Got connection SteamID (?<steamId>\d+)$/;

/** A connection finished its handshake: `playfab/<PlayFab ID>` or a Steam ID. */
export const HANDSHAKE_PATTERN = /^Got handshake from client (?:playfab\/)?(?<connectionId>\S+)$/;

/** A character spawned. Peer ID `0` and object ID `0` mean the character died. */
export const CHARACTER_PATTERN = /^Got character ZDOID from (?<character>.+) : (?<peerId>-?\d+):(?<objectId>\d+)$/;

/** A player's objects were removed after they left. */
export const OBJECTS_REMOVED_PATTERN = /^Destroying abandoned non persistent zdo -?\d+:\d+ owner (?<peerId>-?\d+)$/;

/** Crossplay: player count after a join or a leave. */
export const PLAYER_COUNT_PATTERN =
  new RegExp(String.raw`^Player (?<change>${PLAYER_COUNT_CHANGES.join('|')}) server ".+" that has join code \d*, now (?<players>\d+) player\(s\)$`);

/** A player is disconnecting: a request, or a timeout when `ZRpc timeout detected`. */
export const DISCONNECT_PATTERN = /^(?:RPC_Disconnect$|(?<timeout>ZRpc timeout detected))/;

/** Steam only: a connection closed. Socket `0` is not a player. */
export const SOCKET_CLOSED_PATTERN = /^Closing socket (?<steamId>[1-9]\d*)$/;

/** Text in a refused join line, mapped to its reason. */
export const REFUSED_JOIN_REASONS: ReadonlyMap<string, JoinRefusedReason> = new Map([
  ['has wrong password', 'wrongPassword'],
  ['has incompatible version', 'incompatibleVersion'],
  ['is blacklisted or not in whitelist', 'notPermitted'],
  ['has invalid session ticket', 'invalidSessionTicket'],
  ['server is full', 'serverFull'],
  ['is blocked by the server owner', 'blockedByHost'],
  ['were not authenticated', 'notAuthenticated'],
  ['disallowing crossplay', 'crossplayNotAllowed'],
]);

/** A join the server refused, matched by the text that gives the reason. */
export const REFUSED_JOIN_PATTERN = new RegExp([...REFUSED_JOIN_REASONS.keys()].join('|'));

/** The connection a refused join names, a PlayFab or Steam ID, for example `Peer playfab/6F6C3330B7FD733E has wrong password`. */
export const REFUSED_PEER_PATTERN = /^Peer (?:playfab\/)?(?<connectionId>[0-9A-F]+) /i;

/** How many raids can start at this check. */
export const POSSIBLE_RAIDS_PATTERN = /^Possible events:(?<count>\d+)$/;

/** A raid started. */
export const RAID_PATTERN = /^Random event set:(?<raid>\w+)$/;

/** A player built a piece. Written by the event log plugin in `plugins/event-log`. */
export const PIECE_BUILT_PATTERN = /^Piece built: (?<piece>\S+) by (?<builder>.+)$/;

/** A built piece was destroyed or removed. Written by the event log plugin in `plugins/event-log`. */
export const PIECE_DESTROYED_PATTERN = /^Piece destroyed: (?<piece>\S+) built by (?<builder>.+)$/;

/** Player the event log plugin writes when it does not know who it was. */
export const UNKNOWN_PLAYER = 'an unknown player';

/** A chat message. Checked first, since the text can hold anything. Written by the event log plugin. */
export const CHAT_PATTERN = new RegExp(String.raw`^Chat: (?<character>.+?) (?<kind>${CHAT_KINDS.join('|')}): (?<text>.*)$`);

/** A player wrote on a sign. Checked early, since the text can hold anything. Written by the event log plugin. */
export const SIGN_PATTERN = /^Sign written: (?<author>.+?): (?<text>.*)$/;

/** A player pinged the map at a spot in world coordinates. Written by the event log plugin. */
export const PING_PATTERN = /^Ping: (?<character>.+) at (?<x>-?\d+) (?<z>-?\d+)$/;

/** A global key was set or removed, such as `defeated_eikthyr` when a boss dies. Written by the event log plugin. */
export const GLOBAL_KEY_PATTERN = new RegExp(String.raw`^Global key (?<change>${GLOBAL_KEY_CHANGES.join('|')}): (?<key>.+)$`);

/** A raid ended. Written by the event log plugin. */
export const RAID_ENDED_PATTERN = /^Raid ended: (?<raid>\w+)$/;

/** A player summoned a boss. Written by the event log plugin. */
export const BOSS_SUMMONED_PATTERN = /^Boss summoned: (?<boss>\S+) by (?<summoner>.+)$/;

/** A summoned boss's health dropped to a share of its full health, in percent. Written by the event log plugin. */
export const BOSS_HURT_PATTERN = /^Boss hurt: (?<boss>\S+) (?<percent>\d+)$/;

/** A summoned boss died, with the seconds since the summon and everyone who hit it. Written by the event log plugin. */
export const BOSS_DEFEATED_PATTERN = /^Boss defeated: (?<boss>\S+) after (?<seconds>\d+) seconds by (?<attackers>.+)$/;

/** A player's health dropped very low and they got away alive. Written by the event log plugin. */
export const CLOSE_CALL_PATTERN =
  /^Close call: (?<character>.+?) down to (?<health>\d+) of (?<maxHealth>\d+) health in (?<area>\w+)(?: while fighting (?<fighting>.+))?$/;

/** Where and fighting what a player died. Written by the event log plugin, next to the game's own death line. */
export const DEATH_DETAILS_PATTERN = /^Player died: (?<character>.+?) in (?<area>\w+)(?: while fighting (?<fighting>.+))?$/;

/**
 * A player entered a biome, or `Dungeon` inside one, followed since plugin 2.25.0 by the place the dungeon belongs to.
 * Written by the event log plugin.
 */
export const AREA_ENTERED_PATTERN = /^Area entered: (?<character>.+?) (?<area>\w+)(?: in (?<place>\S+))?$/;

/** A player walked up to a place of the world, such as a trader or a crypt, at a map position. Written by the event log plugin. */
export const PLACE_FOUND_PATTERN = /^Place found: (?<place>\S+) at (?<x>-?\d+) (?<z>-?\d+) by (?<character>.+)$/;

/** A player came out of a portal. Written by the event log plugin. */
export const TELEPORTED_PATTERN = /^Teleported: (?<character>.+?) to (?<portal>.+)$/;

/** A player turned PvP on or off. Written by the event log plugin. */
export const PVP_PATTERN = new RegExp(String.raw`^PvP turned (?<state>${ON_OFF_STATES.join('|')}): (?<character>.+)$`);

/** A player lay down in a bed. Written by the event log plugin. */
export const BED_PATTERN = /^Went to bed: (?<character>.+)$/;

/** A player wore or held a piece of gear for the first time since the server started. Written by the event log plugin. */
export const GEAR_PATTERN = /^Gear: (?<character>.+?) (?<item>\S+)(?: quality (?<quality>\d+))?$/;

/** Every piece a player wears, holds or carries on the back now, logged when it changes. Written by the event log plugin. */
export const WEARING_PATTERN = /^Wearing: (?<character>.+?) has (?<items>.+)$/;

/** A creature died after players hit it, with everyone who hit it. Written by the event log plugin. */
export const CREATURE_KILLED_PATTERN = /^Creature killed: (?<creature>\S+) level (?<level>\d+) by (?<attackers>.+)$/;

/** How a tame changed, by the words the event log plugin writes. */
export const TAME_CHANGES: ReadonlyMap<string, TameChange> = new Map([
  ['Tamed', 'tamed'],
  ['Tame born', 'born'],
  ['Tame grew up', 'grewUp'],
  ['Tame died', 'died'],
]);

/** A tame changed: tamed, born, grown up or died, with its name when it has one. Written by the event log plugin. */
export const TAME_PATTERN = new RegExp(
  String.raw`^(?<change>${[...TAME_CHANGES.keys()].join('|')}): (?<creature>\S+)(?: (?<name>.+))?$`,
);

/** A player named a tame. Written by the event log plugin. */
export const PET_NAMED_PATTERN = /^Pet named: (?<creature>\S+) (?<name>.+)$/;

/** A player hung an item, such as a trophy, on an item stand. Written by the event log plugin. */
export const ITEM_HUNG_PATTERN = /^Item hung: (?<item>\S+) by (?<player>.+)$/;

/**
 * A player picked up an item. `again` marks an item someone already carried, such as one a player dropped. Since
 * plugin 2.15.0 the line ends with the object ID the item had on the ground. Written by the event log plugin.
 */
export const PICKED_UP_PATTERN =
  /^Picked up(?<again> again)?: (?<item>\S+) x(?<count>\d+) by (?<player>.+?)(?: \(item (?<id>\S+)\))?$/;

/**
 * A player dropped an item they carried, with the object ID it has on the ground, which its pickup line repeats.
 * Written by the event log plugin.
 */
export const DROPPED_PATTERN = /^Dropped: (?<item>\S+) x(?<count>\d+) by (?<player>.+) \(item (?<id>\S+)\)$/;

/** A player put items in a chest or took them out. Written by the event log plugin. */
export const CHEST_PATTERN =
  new RegExp(String.raw`^(?<change>${CHEST_CHANGES.join('|')}): (?<item>\S+) x(?<count>\d+) (?:in|from) (?<chest>\S+) by (?<player>.+)$`);

/** A player harvested a plant, such as berries or a crop. Written by the event log plugin. */
export const HARVESTED_PATTERN = /^Harvested: (?<plant>\S+) by (?<player>.+)$/;

/** A player planted a crop or a sapling. Written by the event log plugin. */
export const PLANTED_PATTERN = /^Planted: (?<plant>\S+) by (?<player>.+)$/;

/** A player ate a food or drank a mead, read from what their character held in hand. Written by the event log plugin. */
export const ATE_PATTERN = /^Ate: (?<character>.+) (?<item>\S+)$/;

/** A player put items into a smelter, kiln or another station that turns them into something else. */
export const SMELTING_PATTERN = /^Smelting: (?<item>\S+) x(?<count>\d+) in (?<station>\S+) by (?<player>.+)$/;

/** A player put raw food on a cooking station or a mead base into a fermenter. Written by the event log plugin. */
export const FOOD_STARTED_PATTERN = new RegExp(String.raw`^(?<kind>${FOOD_START_KINDS.join('|')}): (?<item>\S+) (?:on|in) (?<station>\S+) by (?<player>.+)$`);

/**
 * Food on a cooking station got cooked, or burnt to coal, naming the raw food for burnt and who put it on. Written by
 * the event log plugin.
 */
export const FOOD_DONE_PATTERN = new RegExp(String.raw`^(?<kind>${FOOD_DONE_KINDS.join('|')}): (?<item>\S+) on (?<station>\S+) by (?<player>.+)$`);

/** Mead in a fermenter is ready, or a player tapped it, with the mead it makes and how many. Written by the event log plugin. */
export const MEAD_PATTERN = new RegExp(String.raw`^Mead (?<state>${MEAD_STATES.join('|')}): (?<item>\S+) x(?<count>\d+) (?:in|from) (?<station>\S+)(?: by (?<player>.+))?$`);

/** A player took the helm of a raft or a ship. Written by the event log plugin. */
export const SAILING_PATTERN = /^Sailing: (?<character>.+) on (?<ship>\S+)$/;

/** A player opened a crafting station, such as a forge, or one of several stations that share an animation. */
export const CRAFTING_PATTERN = /^Crafting: (?<character>.+?) at (?<station>\S+)$/;

/** A player did an emote, such as wave. Written by the event log plugin. */
export const EMOTE_PATTERN = /^Emote: (?<character>.+) (?<emote>\S+)$/;

/** A player claimed a bed, where they come back after dying. Written by the event log plugin. */
export const BED_CLAIMED_PATTERN = /^Bed claimed: (?<character>.+)$/;

/** A player wrote a name on a portal. Written by the event log plugin. */
export const PORTAL_NAMED_PATTERN = /^Portal named: (?<portal>.+) by (?<player>.+)$/;

/** The player who built a ward turned it on or off. Written by the event log plugin. */
export const WARD_PATTERN = new RegExp(String.raw`^Ward turned (?<state>${ON_OFF_STATES.join('|')}): (?<ward>\S+) by (?<builder>.+)$`);

/**
 * More of an item a player crafted is in chests than ever before, by anyone's making. Before plugin 3.0.0 items on the
 * ground counted too. Written by the event log plugin.
 */
export const MADE_PATTERN = /^Made: (?<item>\S+) x(?<count>\d+) by (?<crafter>.+)$/;

/** An item a player crafted showed up at a new level. Written by the event log plugin. */
export const UPGRADED_PATTERN = /^Upgraded: (?<item>\S+) to level (?<level>\d+) by (?<crafter>.+)$/;

/**
 * A player started eating or drinking, but the food never showed in their hand. Since plugin 2.22.0 it says how much
 * their max health went up, which is the health the food gives, or 0 for a mead. Written by the event log plugin.
 */
export const ATE_SOMETHING_PATTERN = /^Ate something: (?<character>.+?)(?: \(max health \+(?<gain>\d+)\))?$/;

/** A player used their forsaken power. Written by the event log plugin. */
export const POWER_USED_PATTERN = /^Power used: (?<character>.+)$/;

/** A player read a vegvisir or rune stone, which marks a place on their map. Written by the event log plugin. */
export const LOCATION_REVEALED_PATTERN = /^Location revealed: (?<location>\S+) by (?<player>.+)$/;

/** A player got on a saddled tame. Written by the event log plugin. */
export const RIDING_PATTERN = /^Riding: (?<player>.+) on (?<creature>\S+)$/;

/** A player put a saddle on a tame, with the saddle item since plugin 3.0.0. Written by the event log plugin. */
export const SADDLED_PATTERN = /^Saddled: (?<creature>\S+)(?: with (?<saddle>\S+))? by (?<player>.+)$/;

/** A player loaded ammo into a turret, such as the ballista. Written by the event log plugin. */
export const LOADED_PATTERN = /^Loaded: (?<item>\S+) x(?<count>\d+) in (?<station>\S+) by (?<player>.+)$/;

/** A player gave items up at an altar, such as a boss offering. Written by the event log plugin. */
export const OFFERED_PATTERN = /^Offered: (?<item>\S+) x(?<count>\d+) at (?<altar>\S+) by (?<player>.+)$/;

/** A player ate a portion of a feast, which stays on its table. Written by the event log plugin. */
export const FEASTED_PATTERN = /^Feasted: (?<character>.+) (?<feast>\S+)$/;

/** A player shaped the ground with a tool, such as raising it with the hoe. Written by the event log plugin. */
export const TERRAIN_PATTERN = /^Terrain: (?<piece>\S+) x(?<count>\d+) by (?<player>.+)$/;

/** A fish took a player's bait, which used it up. Written by the event log plugin. */
export const BAIT_USED_PATTERN = /^Bait used: (?<item>\S+) by (?<player>.+)$/;

/** A tame started following a player. Written by the event log plugin. */
export const TAME_FOLLOWING_PATTERN = /^Tame following: (?<creature>\S+) follows (?<player>.+)$/;

/** A player started pulling a cart. Written by the event log plugin. */
export const PULLING_CART_PATTERN = /^Pulling cart: (?<player>.+) with (?<cart>\S+)$/;

/** Items a player destroyed in an obliterator. Written by the event log plugin. */
export const OBLITERATED_PATTERN = /^Obliterated: (?<item>\S+) x(?<count>\d+) in (?<station>\S+) by (?<player>.+)$/;

/**
 * How many times a player dodged, jumped, was staggered or landed a hit with a weapon on a kind of creature in the last
 * minute. Written by the event log plugin. Plugin 2.27.0 logged the hit that killed a creature on the sound or effect
 * that took its place, such as `sfx_sword_swing`. Those lines are left out.
 */
export const MOVES_PATTERN = new RegExp(
  String.raw`^Moves: (?<character>.+?) (?:(?<move>${PLAIN_MOVES.join('|')})|landed (?<item>\S+) on (?<target>(?!(?:s|v)?fx_)\S+)) x(?<count>\d+)$`,
);

/**
 * A player shot an arrow, a bolt or other ammo. When several kinds of ammo look the same in flight, the line names
 * each one it may be, as in `Shot: ArrowWood/ArrowBronze by Ragnar`. Written by the event log plugin.
 */
export const SHOT_PATTERN = /^Shot: (?<items>\S+) by (?<player>.+)$/;

/** Between the kinds of ammo a shot may be, in a `Shot` line. */
export const SHOT_ITEM_SEPARATOR = '/';

/** A player put fuel on a fire. Written by the event log plugin. */
export const FUELED_PATTERN = /^Fueled: (?<fire>\S+) by (?<player>.+)$/;

/** A player repaired a built piece. Written by the event log plugin. */
export const REPAIRED_PATTERN = /^Repaired: (?<piece>\S+) by (?<player>.+)$/;

/** A player added what they explored to a map table. Written by the event log plugin. */
export const MAP_SHARED_PATTERN = /^Map shared: (?<player>.+) at (?<table>\S+)$/;

/** A player gave themselves access to a ward, or took it away. Written by the event log plugin. */
export const WARD_ACCESS_PATTERN = new RegExp(String.raw`^Ward access (?<change>${WARD_ACCESS_CHANGES.join('|')}): (?<player>.+) on (?<ward>\S+) built by (?<builder>.+)$`);

/** A player cut down a tree or mined out a rock. Written by the event log plugin. */
export const DEPLETED_PATTERN = new RegExp(String.raw`^(?<kind>${DEPLETED_KINDS.join('|')}): (?<thing>\S+) by (?<player>.+)$`);

/** Where a player stands, in whole meters east and north of the world's center. Written by the event log plugin. */
export const POSITION_PATTERN = /^Position: (?<character>.+) (?<x>-?\d+) (?<z>-?\d+)$/;

/**
 * Everything a chest, cart or ship holds, where it stands and who built it, with the ID the server gives it until
 * it stops. Written by the event log plugin.
 */
export const CHEST_CONTENTS_PATTERN =
  /^Chest: (?<id>\S+) (?<chest>\S+) at (?<x>-?\d+) (?<z>-?\d+) built by (?<builder>.*?) holds (?<items>.+)$/;

/** A chest, cart or ship was destroyed. Written by the event log plugin. */
export const CHEST_REMOVED_PATTERN = /^Chest removed: (?<id>\S+)$/;

/** Text of the sign put right against a chest, which names that chest. Written by the event log plugin. */
export const CHEST_LABEL_PATTERN = /^Chest label: (?<id>\S+) (?<label>.+)$/;

/** The sign that named a chest is gone or blank now. Written by the event log plugin. */
export const CHEST_UNLABELED_PATTERN = /^Chest unlabeled: (?<id>\S+)$/;

/** Where a Leviathan is, with the ID the server gives it until it stops. Written by the event log plugin. */
export const LEVIATHAN_PATTERN = /^Leviathan: (?<id>\S+) at (?<x>-?\d+) (?<z>-?\d+)$/;

/** A Leviathan dived away for good. Written by the event log plugin. */
export const LEVIATHAN_GONE_PATTERN = /^Leviathan gone: (?<id>\S+)$/;

/** Everything a player carried when they died, as their tombstone holds it. Written by the event log plugin. */
export const TOMBSTONE_PATTERN = /^Tombstone: (?<owner>.+?) at (?<x>-?\d+) (?<z>-?\d+) holds (?<items>.+)$/;

/** One item of a held items list, for example `Wood x20`. */
export const HELD_ITEM_PATTERN = /^(?<item>\S+) x(?<count>\d+)$/;

/** Held items list of an empty chest or tombstone. */
export const NOTHING_HELD = 'nothing';

/**
 * A tombstone is gone, credited to the player whose game destroyed it. Before plugin 3.0.0 it was `emptied`, and that
 * player took everything in it. Since then it is `gone`, and each item taken from it has its own `Taken` line.
 * Written by the event log plugin.
 */
export const TOMBSTONE_EMPTIED_PATTERN = new RegExp(String.raw`^Tombstone (?<kind>${TOMBSTONE_ENDS.join('|')}): (?<owner>.+?) by (?<player>.+)$`);

/** Portal name the event log plugin writes when the portal has no name. */
export const UNNAMED_PORTAL = 'an unnamed portal';

/** A new in-game day started, numbered as the game shows it. Written by the event log plugin. */
export const DAY_STARTED_PATTERN = /^Day started: (?<day>\d+)$/;

/** Players slept through the night. The day counts from 0. */
export const NIGHT_SKIPPED_PATTERN = /day:(?<day>\d+)/;

/** One step of a world save. Step 1 has the save number, step 5 the total time. */
export const WORLD_SAVE_STEP_PATTERN =
  /^World save \((?<step>\d)\/5\) (?:.+? )?done(?:\. Total time)? \[(?<ms>\d+)ms\](?: => Save number (?<saveNumber>\d+))?$/;

/** A finished world save before version 1.0. */
export const LEGACY_WORLD_SAVED_PATTERN = /^World saved \( ?(?<ms>[\d.]+)ms ?\)$/;

/** An auto backup was written. */
export const BACKUP_PATTERN = /^Backup created in (?<backup>\S+) \[[\d.]+ms\]$/;

/** Free disk space, checked before each save. */
export const DISK_SPACE_PATTERN =
  /^Available space to current user: (?<available>\d+)\. Saving is blocked if below: (?<blockedBelow>\d+) bytes\. Warnings are given if below: (?<warnBelow>\d+)$/;

/** Game version, written at startup. */
export const VERSION_PATTERN = /^Valheim version: ?(?<version>[\d.]+) \(network version (?<network>\d+)\)$/;

/** World loaded at startup: `ZNet.LoadWorld` since 1.0.7, `Load world` before. */
export const WORLD_LOADED_PATTERN =
  /^(?:ZNet\.LoadWorld|Load world): (?<world>.+?) \(.+?\)(?:, save number (?<saveNumber>\d+))?$/;

/** The server's link to Steam went up or down. */
export const GAME_SERVER_PATTERN = new RegExp(String.raw`^Game server (?<state>${GAME_SERVER_STATES.join('|')})$`);

/** Crossplay lost its link to PlayFab, such as when the internet went down. */
export const PLAYFAB_ERROR_PATTERN = /^PlayFab network error in session /;

/** The server stopped cleanly. This line may have no timestamp. */
export const SERVER_STOPPED_PATTERN = /OnApplicationQuit/;

/** Prefix the game uses for Steam IDs in crossplay lines and the player history. */
export const STEAM_ID_PREFIX = 'Steam_';

/** Milliseconds in one minute, to apply the server's UTC offset. */
export const MS_PER_MINUTE = 60_000;
