import { readFile, writeFile } from 'node:fs/promises';

import {
  COMBAT_OPTIONS,
  DEATH_PENALTY_OPTIONS,
  PORTALS_OPTIONS,
  PRESET_OPTIONS,
  RAIDS_OPTIONS,
  RESOURCES_OPTIONS,
  SETKEY_OPTIONS,
  type WorldSettings,
  worldSettingArguments,
} from '#/lib/models/world-settings';

/** Words the launch line uses for one modifier slider. */
const MODIFIER_VALUES = {
  combat: COMBAT_OPTIONS.map((option) => option.value),
  deathpenalty: DEATH_PENALTY_OPTIONS.map((option) => option.value),
  resources: RESOURCES_OPTIONS.map((option) => option.value),
  raids: RAIDS_OPTIONS.map((option) => option.value),
  portals: PORTALS_OPTIONS.map((option) => option.value),
};

/** Modifier sliders this dashboard writes. Any other `-modifier` on the line is left as it is. */
const KNOWN_MODIFIERS = new Set<string>(Object.keys(MODIFIER_VALUES));

/** Checkbox keys this dashboard writes. Any other `-setkey` on the line is left as it is. */
const KNOWN_SETKEYS = new Set<string>(SETKEY_OPTIONS.map((option) => option.key));

/** Settings when the launch line sets none of these options. */
const UNSET: WorldSettings = {
  preset: null,
  combat: null,
  deathpenalty: null,
  resources: null,
  raids: null,
  portals: null,
  nobuildcost: false,
  playerevents: false,
  passivemobs: false,
  nomap: false,
};

/** Splits a launch line into arguments, so a quoted path with a space stays one argument. */
export const launchTokensOf = (line: string): string[] => {
  const tokens: string[] = [];
  for (const match of line.matchAll(/"([^"]*)"|(\S+)/g)) {
    tokens.push(match[1] ?? match[2] ?? '');
  }
  return tokens;
};

/** Quotes [token] when the launch line would otherwise split it. */
const quoted = (token: string): string => (/[\s"]/.test(token) || token === '' ? `"${token}"` : token);

/** True when [value] is one of [allowed]. */
const isOneOf = <T extends string>(value: string, allowed: readonly T[]): value is T => allowed.includes(value as T);

/**
 * Returns the world settings written on [line], the `valheim_server` launch line. Options this dashboard does not
 * know are ignored here; writing the line back keeps them.
 */
export const worldSettingsOn = (line: string): WorldSettings => {
  const settings: WorldSettings = { ...UNSET };
  const tokens = launchTokensOf(line);
  for (let index = 0; index < tokens.length; index += 1) {
    const flag = tokens[index];
    if (flag === '-preset') {
      const value = tokens[index + 1] ?? '';
      settings.preset = isOneOf(value, PRESET_OPTIONS.map((option) => option.value)) ? value : null;
    }
    if (flag === '-modifier') {
      const name = tokens[index + 1] ?? '';
      const value = tokens[index + 2] ?? '';
      if (name === 'combat' && isOneOf(value, MODIFIER_VALUES.combat)) {
        settings.combat = value;
      } else if (name === 'deathpenalty' && isOneOf(value, MODIFIER_VALUES.deathpenalty)) {
        settings.deathpenalty = value;
      } else if (name === 'resources' && isOneOf(value, MODIFIER_VALUES.resources)) {
        settings.resources = value;
      } else if (name === 'raids' && isOneOf(value, MODIFIER_VALUES.raids)) {
        settings.raids = value;
      } else if (name === 'portals' && isOneOf(value, MODIFIER_VALUES.portals)) {
        settings.portals = value;
      }
    }
    if (flag === '-setkey') {
      const name = tokens[index + 1] ?? '';
      if (name === 'nobuildcost' || name === 'playerevents' || name === 'passivemobs' || name === 'nomap') {
        settings[name] = true;
      }
    }
  }
  return settings;
};

/**
 * Returns [line] with its preset, known modifiers and known keys replaced by [settings]. The preset is written
 * before the modifiers, and the name, password, world and every other argument stay where they are.
 */
export const launchLineWith = (line: string, settings: WorldSettings): string => {
  const kept: string[] = [];
  const tokens = launchTokensOf(line);
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? '';
    if (token === '-preset') {
      index += 1;
      continue;
    }
    if (token === '-modifier' && KNOWN_MODIFIERS.has(tokens[index + 1] ?? '')) {
      index += 2;
      continue;
    }
    if (token === '-setkey' && KNOWN_SETKEYS.has(tokens[index + 1] ?? '')) {
      index += 1;
      continue;
    }
    kept.push(token);
  }
  return [...kept, ...worldSettingArguments(settings)].map(quoted).join(' ');
};

/** Returns the start file [text] with its `valheim_server` line set to [settings]. Throws when there is no such line. */
export const startFileWith = (text: string, settings: WorldSettings): string => {
  const lineBreak = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const index = lines.findIndex((line) => /^\s*valheim_server\b/.test(line));
  if (index === -1) {
    throw new Error('The start file has no valheim_server line.');
  }
  lines[index] = launchLineWith(lines[index] ?? '', settings);
  return lines.join(lineBreak);
};

/** Reads the world settings from the start file at [path]. */
export const readWorldSettings = async (path: string): Promise<WorldSettings> => {
  const text = await readFile(path, 'utf8');
  const line = text.split(/\r?\n/).find((entry) => /^\s*valheim_server\b/.test(entry));
  if (line === undefined) {
    throw new Error('The start file has no valheim_server line.');
  }
  return worldSettingsOn(line);
};

/** Writes [settings] into the start file at [path], leaving the rest of the file as it is. */
export const writeWorldSettings = async (path: string, settings: WorldSettings): Promise<void> => {
  const text = await readFile(path, 'utf8');
  await writeFile(path, startFileWith(text, settings));
};
