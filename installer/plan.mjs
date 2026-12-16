import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Release zips, and the key each one uses in the installed state. */
export const PACKAGES = [
  { file: 'dashboard.zip', key: 'dashboard' },
  { file: 'event-log.zip', key: 'plugin' },
];

/**
 * Value of `-<name>` in a dedicated server launch line. Quotes may be straight or the curly ones a
 * local copy of the start file sometimes has.
 * @param {string} text
 * @param {string} name
 */
const flagValue = (text, name) => {
  const match = new RegExp(`-${name}\\s+(?:"(?<value>[^"]*)"|“(?<value>[^”]*)”|(?<value>\\S+))`, 'i').exec(text);
  return match?.groups?.value ?? null;
};

/**
 * World name, save folder, log path and password from a start_headless_server.bat.
 * @param {string} text
 */
export const launchFromText = (text) => ({
  world: flagValue(text, 'world'),
  savedir: flagValue(text, 'savedir'),
  logFile: flagValue(text, 'logFile'),
  password: flagValue(text, 'password'),
});

/**
 * Same launch line, with the save folder and log path pointed at the new server folder.
 * @param {string} text
 * @param {string} savedir
 * @param {string} logFile
 */
export const relocatedLaunch = (text, savedir, logFile) => {
  const replaceFlag = (source, name, value) =>
    source.replace(new RegExp(`-${name}\\s+(?:"[^"]*"|“[^”]*”|\\S+)`, 'i'), `-${name} "${value}"`);
  return replaceFlag(replaceFlag(text, 'savedir', savedir), 'logFile', logFile);
};

/**
 * Names inside worlds_local that belong to [world]: the world itself, its .db/.fwl files and its backups.
 * @param {string[]} entryNames
 * @param {string} world
 */
export const worldSaveNames = (entryNames, world) =>
  entryNames.filter((name) => name === world || name.startsWith(`${world}.`) || name.startsWith(`${world}_backup`));

/**
 * Files next to the saves that the dashboard keeps for [world].
 * @param {string[]} entryNames
 * @param {string} world
 */
export const worldSideNames = (entryNames, world) =>
  entryNames.filter((name) => name === `terrain-${world}.txt` || name === `map-table-${world}.txt`);

/**
 * Parses SHA256SUMS.txt lines of "<hash>  <file>".
 * @param {string} text
 * @returns {Record<string, string>}
 */
export const parseSums = (text) => {
  /** @type {Record<string, string>} */
  const sums = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+(\S+)\s*$/i.exec(line.trim());
    if (match) {
      sums[match[2]] = match[1].toLowerCase();
    }
  }
  return sums;
};

/**
 * Installed package hashes from a sums file. A missing line is an empty hash, so the updater downloads it.
 * @param {string} text
 */
export const stateFromSums = (text) => {
  const sums = parseSums(text);
  return {
    dashboard: sums['dashboard.zip'] ?? '',
    plugin: sums['event-log.zip'] ?? '',
  };
};

/**
 * Package zips whose published hash differs from [installed]. A zip with no published hash is left out.
 * @param {{ dashboard?: string, plugin?: string }} installed
 * @param {string} sumsText
 */
export const packagesToUpdate = (installed, sumsText) => {
  const sums = parseSums(sumsText);
  return PACKAGES.filter((item) => sums[item.file] && sums[item.file] !== (installed?.[item.key] ?? '')).map(
    (item) => item.file,
  );
};

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const [command, ...rest] = process.argv.slice(2);
  const fail = (message) => {
    process.stderr.write(`${message}\n`);
    process.exit(1);
  };

  if (command === 'launch') {
    process.stdout.write(`${JSON.stringify(launchFromText(readFileSync(rest[0], 'utf8')))}\n`);
  } else if (command === 'relocate') {
    const text = readFileSync(rest[0], 'utf8');
    writeFileSync(rest[0], relocatedLaunch(text, rest[1], rest[2]));
  } else if (command === 'worlds') {
    const names = worldSaveNames(readdirSync(rest[1]), rest[0]);
    if (names.length) process.stdout.write(`${names.join('\n')}\n`);
  } else if (command === 'sides') {
    const names = worldSideNames(readdirSync(rest[1]), rest[0]);
    if (names.length) process.stdout.write(`${names.join('\n')}\n`);
  } else if (command === 'updates') {
    const installed = JSON.parse(readFileSync(rest[0], 'utf8'));
    const names = packagesToUpdate(installed, readFileSync(rest[1], 'utf8'));
    if (names.length) process.stdout.write(`${names.join('\n')}\n`);
  } else if (command === 'state') {
    writeFileSync(rest[1], `${JSON.stringify(stateFromSums(readFileSync(rest[0], 'utf8')))}\n`);
  } else if (command === 'hash') {
    const hash = parseSums(readFileSync(rest[0], 'utf8'))[rest[1]];
    if (!hash) {
      fail(`No hash for ${rest[1]}`);
    }
    process.stdout.write(hash);
  } else {
    fail('Usage: node plan.mjs launch|relocate|worlds|sides|updates|state|hash');
  }
}
