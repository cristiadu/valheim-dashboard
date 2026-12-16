import { readFileSync, writeFileSync } from 'node:fs';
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
    fail('Usage: node plan.mjs launch|updates|state|hash');
  }
}
