import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { SnapshotChange } from '#/lib/models/app';
import type { Snapshot } from '#/lib/models/snapshot';
import { readConfig } from '#/lib/server/config';
import { readCraftCosts, readFireFuels, readFoods, readGameNames, readItemStacks, readPieceCosts } from '#/lib/server/game-data';
import { firstRunKey, readHistory } from '#/lib/server/log-history';
import { LogTail } from '#/lib/server/log-tail';
import { logger } from '#/lib/server/logger';
import {
  CRAFT_COSTS_FILE_NAME,
  FIRE_FUELS_FILE_NAME,
  FOODS_FILE_NAME,
  GAME_NAMES_FILE_NAME,
  HISTORY_FOLDER_NAME,
  ITEM_STACKS_FILE_NAME,
  MAP_TABLE_FILE_PREFIX,
  PLAYER_VITALS_FILE_NAME,
  PIECE_COSTS_FILE_NAME,
  type ServerState,
  POLL_INTERVAL_MS,
  TERRAIN_FILE_PREFIX,
  WORLDS_FOLDER_NAME,
  type Follower,
} from '#/lib/server/models';
import { readVitals } from '#/lib/server/player-vitals';
import { addSavedBosses, createServerState, readLogLine, startNewLog } from '#/lib/server/server-state';
import { readTerrain, setTableExplored, setTerrain, tableSquaresOf } from '#/lib/server/terrain';
import { setGameNames } from '#/lib/text';
import { readSavedGlobalKeys } from '#/lib/server/world-save';
import { changeBetween } from '#/lib/snapshot-change';

/** Functions to call with what changed in the snapshot after new log lines. */
const listeners = new Set<(change: SnapshotChange) => void>();

/** Resolves with the follower once the log was read the first time. Null until the first request. */
let started: Promise<Follower> | null = null;

/** Logs [message] about the missing file [key] names only the first time, since the plugin writes its files late. */
const warnOnce = (follower: Follower, key: string, message: string): void => {
  if (!follower.reportedMissing.has(key)) {
    follower.reportedMissing.add(key);
    logger.warn(message);
  }
};

/**
 * Reads the bosses defeated from the world's newest save once the world is known and after each save, so
 * defeats from before the log was kept show too.
 */
const readSavedBosses = async (follower: Follower): Promise<void> => {
  const { snapshot } = follower.state;
  const saveRead = `${snapshot.world} ${snapshot.saves.at(-1)?.timeUtc ?? 'before the first save'}`;
  if (snapshot.world === null || saveRead === follower.worldSaveRead) {
    return;
  }
  follower.worldSaveRead = saveRead;
  const worldFolder = join(follower.folder, WORLDS_FOLDER_NAME, snapshot.world);
  try {
    if (addSavedBosses(snapshot, await readSavedGlobalKeys(worldFolder))) {
      follower.hasNewLines = true;
    }
  } catch (error) {
    logger.error(`Could not read the bosses defeated from the save in ${worldFolder}: ${String(error)}`);
  }
};

/**
 * Reads the terrain file the plugin writes next to the log on each server start, once per world and run. A
 * missing file is reported once, since the plugin writes it a few seconds after the start.
 */
const readWorldTerrain = async (follower: Follower): Promise<void> => {
  const { world, startedUtc } = follower.state.snapshot;
  const terrainKey = `${world} ${startedUtc}`;
  if (world === null || terrainKey === follower.terrainRead) {
    return;
  }
  const path = join(follower.folder, `${TERRAIN_FILE_PREFIX}${world}.txt`);
  try {
    setTerrain(follower.state, await readTerrain(path));
    follower.terrainRead = terrainKey;
    follower.hasNewLines = true;
  } catch (error) {
    if (follower.state.terrain === null) {
      warnOnce(follower, `terrain ${terrainKey}`, `No terrain in ${path} yet: ${String(error)}`);
    }
  }
};

/**
 * Reads the map table file the plugin writes next to the log whenever a map table changes, when it changed since the
 * last read. A world with no map table has no file.
 */
const readMapTable = async (follower: Follower): Promise<void> => {
  const { world } = follower.state.snapshot;
  if (world === null) {
    return;
  }
  const path = join(follower.folder, `${MAP_TABLE_FILE_PREFIX}${world}.txt`);
  try {
    const { mtimeMs } = await stat(path);
    if (mtimeMs !== follower.mapTableChangedMs) {
      setTableExplored(follower.state, tableSquaresOf(await readFile(path, 'utf8')));
      follower.mapTableChangedMs = mtimeMs;
      follower.hasNewLines = true;
    }
  } catch {
    follower.mapTableChangedMs = null;
  }
};

/** Reads the item stacks, piece costs, craft costs, foods and fire fuels files the plugin writes next to the log in [folder] into [state]. */
const loadGameData = async (state: ServerState, folder: string): Promise<void> => {
  state.snapshot.itemStacks = await readItemStacks(join(folder, ITEM_STACKS_FILE_NAME));
  state.pieceCosts = await readPieceCosts(join(folder, PIECE_COSTS_FILE_NAME));
  state.craftCosts = await readCraftCosts(join(folder, CRAFT_COSTS_FILE_NAME));
  state.foods = await readFoods(join(folder, FOODS_FILE_NAME));
  state.fireFuels = await readFireFuels(join(folder, FIRE_FUELS_FILE_NAME));
  state.snapshot.gameNames = await readGameNames(join(folder, GAME_NAMES_FILE_NAME));
  setGameNames(state.snapshot.gameNames);
};

/**
 * Reads the game data files the plugin writes next to the log on each server start, once per run.
 * Missing files are reported once, since the plugin writes them a few seconds after the start.
 */
const readGameData = async (follower: Follower): Promise<void> => {
  const { startedUtc } = follower.state.snapshot;
  if (startedUtc === null || startedUtc === follower.gameDataRead) {
    return;
  }
  try {
    await loadGameData(follower.state, follower.folder);
    follower.gameDataRead = startedUtc;
    follower.hasNewLines = true;
  } catch (error) {
    warnOnce(follower, `game data ${startedUtc}`, `Not all game data files are in ${follower.folder} yet: ${String(error)}`);
  }
};

/**
 * Reads the player vitals file the plugin rewrites next to the log when a player's health, stamina or eitr changes.
 * Players missing from it keep the numbers they had when last seen. A missing file is reported once each time it goes.
 */
const readPlayerVitals = async (follower: Follower): Promise<void> => {
  const path = join(follower.folder, PLAYER_VITALS_FILE_NAME);
  try {
    const read = await readVitals(path, follower.vitalsChangedMs);
    if (read !== null) {
      Object.assign(follower.state.snapshot.vitals, read.vitals);
      follower.vitalsChangedMs = read.changedMs;
      follower.hasNewLines = true;
    }
    follower.reportedMissing.delete(PLAYER_VITALS_FILE_NAME);
  } catch (error) {
    follower.vitalsChangedMs = null;
    warnOnce(follower, PLAYER_VITALS_FILE_NAME, `No player vitals in ${path} yet: ${String(error)}`);
  }
};

/** Reads the new lines once, then tells the listeners what changed if any arrived. */
const poll = async (follower: Follower): Promise<void> => {
  try {
    await follower.tail.poll();
  } catch (error) {
    logger.error(`Could not read ${follower.logFile}: ${String(error)}`);
  }
  await readSavedBosses(follower);
  await readWorldTerrain(follower);
  await readMapTable(follower);
  await readGameData(follower);
  await readPlayerVitals(follower);
  if (follower.hasNewLines) {
    follower.hasNewLines = false;
    const { snapshot } = follower.state;
    const change = changeBetween(follower.sentSnapshot, snapshot);
    follower.sentSnapshot = structuredClone(snapshot);
    if (change !== null) {
      listeners.forEach((listener) => listener(change));
    }
  }
};

/** Polls again after the poll interval, and keeps doing so. */
const pollLater = (follower: Follower): void => {
  setTimeout(async () => {
    await poll(follower);
    pollLater(follower);
  }, POLL_INTERVAL_MS).unref();
};

/**
 * Starts following the log: reads the past runs in the history folder, then the live log once, then checks
 * it for new lines every few seconds.
 */
const start = async (): Promise<Follower> => {
  const config = readConfig(process.env);
  const state = createServerState(config.serverUtcOffsetMinutes);
  const folder = dirname(config.logFile);
  const historyFolder = join(folder, HISTORY_FOLDER_NAME);
  try {
    await loadGameData(state, folder);
  } catch {
    // The first poll reports missing files, once the run start is known.
  }
  await readHistory(historyFolder, await firstRunKey(config.logFile), {
    onLine: (line) => readLogLine(state, line),
    onNewFile: () => startNewLog(state),
  });
  if (state.snapshot.startedUtc !== null) {
    startNewLog(state);
  }
  const follower: Follower = {
    logFile: config.logFile,
    folder,
    state,
    hasNewLines: false,
    sentSnapshot: structuredClone(state.snapshot),
    worldSaveRead: null,
    terrainRead: null,
    gameDataRead: null,
    vitalsChangedMs: null,
    mapTableChangedMs: null,
    reportedMissing: new Set(),
    tail: new LogTail(config.logFile, {
      onLine: (line) => {
        readLogLine(state, line);
        follower.hasNewLines = true;
      },
      onNewFile: () => startNewLog(state),
    }),
  };
  await poll(follower);
  pollLater(follower);
  return follower;
};

/** Returns the follower, starting to follow the log on the first call. */
const follow = (): Promise<Follower> => (started ??= start());

/** Returns what the server knows now. The first call starts following the log. */
export const currentSnapshot = async (): Promise<Snapshot> => (await follow()).state.snapshot;

/** Returns the folder the server saves to and writes its log in, and the players the log has shown. The first call starts following the log. */
export const currentServer = async (): Promise<{ folder: string; sessionState: ServerState['sessionState'] }> => {
  const { folder, state } = await follow();
  return { folder, sessionState: state.sessionState };
};

/** Returns the snapshot as the live stream last sent it, which a new stream starts from before any change. */
export const sentSnapshot = async (): Promise<Snapshot> => (await follow()).sentSnapshot;

/** Calls [listener] with what changed in the snapshot after each batch of new log lines. Returns a function that stops it. */
export const subscribe = (listener: (change: SnapshotChange) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
