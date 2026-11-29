import { access, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { Snapshot } from '#/lib/models/snapshot';
import { restartPlan, type SettingsOutcome, type WorldSettings, type WorldSettingsView } from '#/lib/models/world-settings';
import { readConfig } from '#/lib/server/config';
import { gameServerProcessId, restartGameServer } from '#/lib/server/game-server';
import { currentSnapshot } from '#/lib/server/live';
import { logger } from '#/lib/server/logger';
import { GAME_SERVER_START_FILE_NAME, SETTINGS_RESTART_FILE_NAME } from '#/lib/server/models';
import { readWorldSettings, writeWorldSettings } from '#/lib/server/world-settings';

/** Thrown when the dashboard was not given the server folder, so it cannot read the start file. */
export class SettingsUnavailable extends Error {}

/** True while a restart is in progress, so a second one does not start. */
let restarting = false;

/** The start file, the pending-restart file, and the folders a restart needs. Null when those folders were not configured. */
const pathsOf = (): { startFile: string; pending: string; repoRoot: string; serverDir: string } | null => {
  const { logFile, serverDir, repoRoot } = readConfig(process.env);
  if (serverDir === null || repoRoot === null) {
    return null;
  }
  return {
    startFile: join(serverDir, GAME_SERVER_START_FILE_NAME),
    pending: join(dirname(logFile), SETTINGS_RESTART_FILE_NAME),
    repoRoot,
    serverDir,
  };
};

/** How many players still have a session the log has not ended. */
const onlineOf = (snapshot: Snapshot): number => snapshot.sessions.filter((session) => session.endUtc === null).length;

/** True when the pending-restart file is there. */
const isWaiting = async (pending: string): Promise<boolean> => {
  try {
    await access(pending);
    return true;
  } catch {
    return false;
  }
};

/** Stops and starts the game server once, then clears the pending restart. */
const restartOnce = async (repoRoot: string, serverDir: string, pending: string): Promise<void> => {
  if (restarting) {
    return;
  }
  restarting = true;
  try {
    await restartGameServer(repoRoot, serverDir);
    await rm(pending, { force: true });
    logger.warn('Restarted the game server so the saved world settings take effect.');
  } finally {
    restarting = false;
  }
};

/** Returns the panel's data. [outcome] is set after a save and null when the page is only reading. */
export const worldSettingsView = async (canEdit: boolean, outcome: SettingsOutcome | null): Promise<WorldSettingsView> => {
  const paths = pathsOf();
  if (paths === null) {
    throw new SettingsUnavailable('The dashboard does not know where the server start file is.');
  }
  const [settings, processId, snapshot, waiting] = await Promise.all([
    readWorldSettings(paths.startFile),
    gameServerProcessId(),
    currentSnapshot(),
    isWaiting(paths.pending),
  ]);
  return { settings, canEdit, running: processId !== null, online: onlineOf(snapshot), waiting, outcome };
};

/**
 * Writes [settings] into the start file. When the server is running and nobody is online, restarts it so the new
 * options apply. When someone is online, remembers to restart once they leave. A stopped server stays stopped.
 */
export const saveWorldSettings = async (settings: WorldSettings, canEdit: boolean): Promise<WorldSettingsView> => {
  const paths = pathsOf();
  if (paths === null) {
    throw new SettingsUnavailable('The dashboard does not know where the server start file is.');
  }
  await writeWorldSettings(paths.startFile, settings);
  const processId = await gameServerProcessId();
  const online = onlineOf(await currentSnapshot());
  const plan = restartPlan(processId !== null, online);
  if (plan === 'restart') {
    await restartOnce(paths.repoRoot, paths.serverDir, paths.pending);
    return worldSettingsView(canEdit, 'restarted');
  }
  if (plan === 'wait') {
    await writeFile(paths.pending, 'Restart when nobody is online.\n');
    return worldSettingsView(canEdit, 'waiting');
  }
  await rm(paths.pending, { force: true });
  return worldSettingsView(canEdit, 'saved');
};

/** Restarts the game server when a save is waiting and nobody is online. Does nothing otherwise. */
export const applyWaitingRestart = async (): Promise<void> => {
  const paths = pathsOf();
  if (paths === null || restarting || !(await isWaiting(paths.pending))) {
    return;
  }
  const processId = await gameServerProcessId();
  const online = onlineOf(await currentSnapshot());
  if (restartPlan(processId !== null, online) !== 'restart') {
    return;
  }
  await restartOnce(paths.repoRoot, paths.serverDir, paths.pending);
};
