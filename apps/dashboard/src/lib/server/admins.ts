import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { SessionState } from 'valheim-log';

import type { AdminEntry, AdminsView, KnownPlayer } from '#/lib/models/admins';
import { ADMIN_LIST_FILE_NAME, ADMIN_LIST_HEADER, LEGACY_STEAM_ID_PATTERN, LIST_COMMENT_PREFIX, STEAM_ID_PREFIX } from '#/lib/server/models';

/** What adding an admin did: made them one, they already were, or the server never saw that player. */
export type AddResult = 'added' | 'alreadyAdmin' | 'unknownPlayer';

/** Returns [id] as the game's lists write it, so an old list with a bare Steam number matches the log's `Steam_` ID. */
const normalizedId = (id: string): string => (LEGACY_STEAM_ID_PATTERN.test(id) ? `${STEAM_ID_PREFIX}${id}` : id);

/** Returns the line break [text] uses, so a change keeps the file the way the game wrote it. */
const lineBreakOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');

/** Returns the IDs in the admin list [text], leaving out blank lines and `//` comments. */
export const adminIdsOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith(LIST_COMMENT_PREFIX))
    .map(normalizedId);

/** Returns the admin list [text] with [id] added as its last line, or [text] as it is when [id] is already in it. */
export const withAdmin = (text: string, id: string): string => {
  if (adminIdsOf(text).includes(normalizedId(id))) {
    return text;
  }
  const lineBreak = lineBreakOf(text);
  const base = text.trim() === '' ? `${ADMIN_LIST_HEADER}${lineBreak}` : text.endsWith('\n') ? text : `${text}${lineBreak}`;
  return `${base}${id}${lineBreak}`;
};

/** Returns the admin list [text] without the lines that are [id], keeping its comments and the rest. */
export const withoutAdmin = (text: string, id: string): string =>
  text
    .split(/\r?\n/)
    .filter((line) => normalizedId(line.trim()) !== normalizedId(id))
    .join(lineBreakOf(text));

/**
 * Returns every player the server has seen, by Steam name: those in the server's player history, which lists
 * everyone who ever joined, and those with a session. A player with a session has the character they played last.
 */
export const knownPlayersOf = ({ steamNames, sessions }: Pick<SessionState, 'steamNames' | 'sessions'>): KnownPlayer[] => {
  const players = new Map<string, KnownPlayer>();
  for (const [steamId, steamName] of steamNames) {
    players.set(steamId, { steamId, steamName, character: null });
  }
  for (const { steamId, steamName, character } of sessions) {
    if (steamId !== null) {
      players.set(steamId, { steamId, steamName: steamName ?? players.get(steamId)?.steamName ?? null, character });
    }
  }
  return [...players.values()].toSorted((a, b) => (a.steamName ?? a.steamId).localeCompare(b.steamName ?? b.steamId));
};

/** Returns what the admins panel shows for the IDs in [adminIds] and the [players] the server has seen. */
export const adminsView = (adminIds: string[], players: KnownPlayer[], canEdit: boolean): AdminsView => {
  const byId = new Map(players.map((player) => [player.steamId, player]));
  const admins: AdminEntry[] = adminIds.map((steamId) => ({
    steamId,
    steamName: byId.get(steamId)?.steamName ?? null,
    character: byId.get(steamId)?.character ?? null,
  }));
  return { admins, candidates: players.filter((player) => !adminIds.includes(player.steamId)), canEdit };
};

/** Returns the text of the admin list in [folder], or an empty text when the server has no list yet. */
export const readAdminList = async (folder: string): Promise<string> => {
  try {
    return await readFile(join(folder, ADMIN_LIST_FILE_NAME), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return '';
    }
    throw error;
  }
};

/**
 * Adds [steamId] to the admin list in [folder], when it is one of the [players] the server has seen. Nobody else can
 * be added, which also keeps anything but a real ID out of the file.
 */
export const addAdmin = async (folder: string, players: KnownPlayer[], steamId: string): Promise<AddResult> => {
  if (!players.some((player) => player.steamId === steamId)) {
    return 'unknownPlayer';
  }
  const text = await readAdminList(folder);
  const changed = withAdmin(text, steamId);
  if (changed === text) {
    return 'alreadyAdmin';
  }
  await writeFile(join(folder, ADMIN_LIST_FILE_NAME), changed);
  return 'added';
};

/** Removes [steamId] from the admin list in [folder]. Returns false when it was not in the list. */
export const removeAdmin = async (folder: string, steamId: string): Promise<boolean> => {
  const text = await readAdminList(folder);
  if (!adminIdsOf(text).includes(normalizedId(steamId))) {
    return false;
  }
  await writeFile(join(folder, ADMIN_LIST_FILE_NAME), withoutAdmin(text, steamId));
  return true;
};
