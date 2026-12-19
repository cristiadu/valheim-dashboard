import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

/** Value of a --flag in the arguments. */
const value = (flag) => {
  const index = args.indexOf(flag);
  if (index === -1 || !args[index + 1]) {
    throw new Error(`Missing ${flag}`);
  }
  return resolve(args[index + 1]);
};

/** Little-endian unsigned integers used by the zip headers. */
const u16 = (n) => {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(n);
  return bytes;
};
/** Four little-endian bytes for a zip header field. */
const u32 = (n) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(n >>> 0);
  return bytes;
};

/**
 * Files and folders inside [folder]. Paths use forward slashes, and a folder path ends with /.
 * @param {string} folder
 */
export const zipEntries = (folder) => {
  /** @type {{ path: string, data: Buffer | null }[]} */
  const entries = [];
  /** Adds [dir] and everything under it to the zip entry list. */
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const path = relative(folder, full).replaceAll('\\', '/');
      if (statSync(full).isDirectory()) {
        entries.push({ path: `${path}/`, data: null });
        walk(full);
      } else {
        entries.push({ path, data: readFileSync(full) });
      }
    }
  };
  walk(folder);
  return entries;
};

/**
 * Writes a zip of [folder] that Windows Explorer can list. Each entry is a DOS file with the
 * archive attribute set, which is what Explorer needs in order to show the files.
 * @param {string} folder
 * @param {string} file
 */
export const writeZip = (folder, file) => {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const entry of zipEntries(folder)) {
    const name = Buffer.from(entry.path, 'utf8');
    const directory = entry.data === null;
    const raw = directory ? Buffer.alloc(0) : entry.data;
    const compressed = directory ? raw : deflateRawSync(raw);
    const method = directory ? 0 : 8;
    const crc = crc32(raw) >>> 0;
    const attributes = directory ? 0x10 : 0x20;
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(method),
      u16(time),
      u16(date),
      u32(crc),
      u32(compressed.length),
      u32(raw.length),
      u16(name.length),
      u16(0),
      name,
      compressed,
    ]);
    const central = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(method),
      u16(time),
      u16(date),
      u32(crc),
      u32(compressed.length),
      u32(raw.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(attributes),
      u32(offset),
      name,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }

  if (locals.length > 0xffff) {
    throw new Error(`Too many files to pack into ${file}`);
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(locals.length),
    u16(locals.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ]);
  writeFileSync(file, Buffer.concat([...locals, centralDir, end]));
};

/** Files from BepInExPack_Valheim that the Windows dedicated server needs beside valheim_server.exe. */
export const BEPINEX_RUNTIME = ['BepInEx', 'winhttp.dll', 'doorstop_config.ini'];

/**
 * Copies the Windows BepInEx runtime from an unpacked BepInExPack_Valheim folder into [dest].
 * The pack has no plugins folder. Setup creates that and copies the event log plugin into it.
 * @param {string} packDir
 * @param {string} dest
 */
export const stageBepInEx = (packDir, dest) => {
  mkdirSync(dest, { recursive: true });
  for (const name of BEPINEX_RUNTIME) {
    const from = join(packDir, name);
    if (!existsSync(from)) throw new Error(`BepInEx pack is missing ${name}`);
    cpSync(from, join(dest, name), { recursive: true });
  }
};

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const dashboardBuild = value('--dashboard');
  const pluginDll = value('--plugin');
  const bepinexPack = value('--bepinex');
  const out = value('--out');

  rmSync(out, { recursive: true, force: true });
  const stage = join(out, 'stage');
  const dashboardStage = join(out, 'dashboard-stage');
  mkdirSync(join(stage, 'dashboard'), { recursive: true });
  mkdirSync(join(dashboardStage, 'dashboard'), { recursive: true });
  mkdirSync(join(stage, 'plugin'), { recursive: true });
  mkdirSync(join(stage, 'scripts'), { recursive: true });
  mkdirSync(join(dashboardStage, 'scripts'), { recursive: true });
  mkdirSync(join(out, 'plugin-stage'), { recursive: true });

  cpSync(dashboardBuild, join(stage, 'dashboard', 'build'), { recursive: true });
  cpSync(dashboardBuild, join(dashboardStage, 'dashboard', 'build'), { recursive: true });

  /** Files the running install keeps, copied into both the setup zip and the dashboard package. */
  const shared = ['run.ps1', 'run.cmd', 'plan.mjs', 'readme.txt', 'readme.html', 'export.ps1', 'export.cmd'];
  for (const name of shared) {
    cpSync(join(root, 'installer', name), join(stage, name));
    cpSync(join(root, 'installer', name), join(dashboardStage, name));
  }
  /** Pictures used by readme.html. */
  const pictures = ['unzipped.png', 'setup.png', 'shortcuts.png', 'windows.png', 'window-server-status.png', 'window-game.png', 'window-dashboard.png', 'window-link.png'];
  for (const dest of [stage, dashboardStage]) {
    mkdirSync(join(dest, 'readme'), { recursive: true });
    for (const name of pictures) {
      cpSync(join(root, 'installer', 'readme', name), join(dest, 'readme', name));
    }
  }
  for (const name of ['start-valheim.ps1', 'start-valheim.cmd']) {
    cpSync(join(root, 'scripts', name), join(stage, 'scripts', name));
    cpSync(join(root, 'scripts', name), join(dashboardStage, 'scripts', name));
  }
  cpSync(join(root, 'installer', 'install.ps1'), join(stage, 'install.ps1'));
  cpSync(join(root, 'installer', 'install.cmd'), join(stage, 'install.cmd'));
  execFileSync('dotnet', ['build', join(root, 'installer', 'setup', 'Setup.csproj'), '-c', 'Release', '--nologo'], {
    stdio: 'inherit',
  });
  cpSync(join(root, 'installer', 'setup', 'bin', 'Release', 'net472', 'Valheim Dashboard Setup.exe'), join(stage, 'Valheim Dashboard Setup.exe'));
  cpSync(join(root, 'installer', 'setup', 'setup.ico'), join(stage, 'setup.ico'));
  cpSync(join(root, 'installer', 'setup', 'server.ico'), join(stage, 'server.ico'));
  cpSync(join(root, 'installer', 'setup', 'export.ico'), join(stage, 'export.ico'));
  cpSync(pluginDll, join(stage, 'plugin', 'ValheimDashboard.EventLog.dll'));
  cpSync(pluginDll, join(out, 'plugin-stage', 'ValheimDashboard.EventLog.dll'));
  stageBepInEx(bepinexPack, join(stage, 'bepinex'));

  const dashboardZip = join(out, 'dashboard.zip');
  const pluginZip = join(out, 'event-log.zip');
  writeZip(dashboardStage, dashboardZip);
  writeZip(join(out, 'plugin-stage'), pluginZip);

  /** SHA-256 of [file], the hash the updater checks before it unpacks a package. */
  const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
  const sums = `${hash(dashboardZip)}  dashboard.zip\n${hash(pluginZip)}  event-log.zip\n`;
  writeFileSync(join(out, 'SHA256SUMS.txt'), sums);
  writeFileSync(join(stage, 'SHA256SUMS.txt'), sums);
  writeZip(stage, join(out, 'ValheimDashboard-Setup.zip'));
}
