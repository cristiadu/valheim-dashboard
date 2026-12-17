import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
 * The world to run, from names inside worlds_local. Backup folders are not a world. More than one world has no
 * single choice.
 * @param {string[]} entryNames
 */
export const selectedWorld = (entryNames) => {
  const worlds = [
    ...new Set(
      entryNames
        .filter((name) => !/_backup/i.test(name) && !name.startsWith('.'))
        .map((name) => name.replace(/\.(db|fwl)(\.old)?$/i, ''))
        .filter(Boolean),
    ),
  ];
  return worlds.length === 1 ? worlds[0] : null;
};

/**
 * Points the dedicated server launch line at [savedir], [logFile] and [world]. Other arguments stay as they are.
 * A launch line that lacks one of those arguments gains it.
 * @param {string} text
 * @param {string} savedir
 * @param {string} logFile
 * @param {string} world
 */
export const withServerLocation = (text, savedir, logFile, world) => {
  /** Replaces `-<name>` on [source], or adds it when the launch line does not have it. */
  const setFlag = (source, name, value) => {
    const pattern = new RegExp(`-${name}\\s+(?:"[^"]*"|“[^”]*”|\\S+)`, 'i');
    if (pattern.test(source)) return source.replace(pattern, `-${name} "${value}"`);
    return `${source} -${name} "${value}"`;
  };
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  return text
    .split(/\r?\n/)
    .map((line) =>
      /valheim_server\b/i.test(line) ? setFlag(setFlag(setFlag(line, 'savedir', savedir), 'logFile', logFile), 'world', world) : line,
    )
    .join(newline);
};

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
 * The name zrok keeps in the friends' link. Letters, digits and dashes, so the link stays one address.
 * @param {string} text
 */
export const shareLinkName = (text) => {
  const cleaned = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length < 3 || cleaned.length > 32) return null;
  return cleaned;
};

/**
 * True when zrok status text shows an enabled environment. status exits 0 even when this PC was never
 * enabled and only tells you to run enable, so the exit code cannot be used.
 * @param {string} text
 */
export const zrokEnvironmentEnabled = (text) => {
  const body = String(text ?? '');
  if (/To create a local environment/.test(body)) return false;
  return /EnvZId/.test(body);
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
  /** Prints [message] and stops the command. */
  const fail = (message) => {
    process.stderr.write(`${message}\n`);
    process.exit(1);
  };

  if (command === 'launch') {
    process.stdout.write(`${JSON.stringify(launchFromText(readFileSync(rest[0], 'utf8')))}\n`);
  } else if (command === 'world') {
    const world = selectedWorld(readdirSync(rest[0]));
    if (!world) fail(`Could not choose one world in ${rest[0]}`);
    process.stdout.write(world);
  } else if (command === 'locate') {
    const text = readFileSync(rest[0], 'utf8');
    writeFileSync(rest[0], withServerLocation(text, rest[1], rest[2], rest[3]));
  } else if (command === 'updates') {
    const installed = JSON.parse(readFileSync(rest[0], 'utf8'));
    const names = packagesToUpdate(installed, readFileSync(rest[1], 'utf8'));
    if (names.length) process.stdout.write(`${names.join('\n')}\n`);
  } else if (command === 'state') {
    writeFileSync(rest[1], `${JSON.stringify(stateFromSums(readFileSync(rest[0], 'utf8')))}\n`);
  } else if (command === 'link-name') {
    const name = shareLinkName(rest[0] ?? '');
    if (!name) fail('Use a short link name: letters, digits and dashes.');
    process.stdout.write(name);
  } else if (command === 'zrok-enabled') {
    process.stdout.write(zrokEnvironmentEnabled(readFileSync(rest[0], 'utf8')) ? 'yes' : 'no');
  } else if (command === 'hash') {
    const hash = parseSums(readFileSync(rest[0], 'utf8'))[rest[1]];
    if (!hash) {
      fail(`No hash for ${rest[1]}`);
    }
    process.stdout.write(hash);
  } else {
    fail('Usage: node plan.mjs launch|world|locate|updates|state|hash|link-name|zrok-enabled');
  }
}
