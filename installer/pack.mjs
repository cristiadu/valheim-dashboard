import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const dashboardBuild = value('--dashboard');
const pluginDll = value('--plugin');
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
const shared = ['run.ps1', 'run.cmd', 'plan.mjs', 'EXPOSE.txt'];
for (const name of shared) {
  cpSync(join(root, 'installer', name), join(stage, name));
  cpSync(join(root, 'installer', name), join(dashboardStage, name));
}
for (const name of ['start-valheim.ps1', 'start-valheim.cmd']) {
  cpSync(join(root, 'scripts', name), join(stage, 'scripts', name));
  cpSync(join(root, 'scripts', name), join(dashboardStage, 'scripts', name));
}
cpSync(join(root, 'installer', 'install.ps1'), join(stage, 'install.ps1'));
cpSync(join(root, 'installer', 'install.cmd'), join(stage, 'install.cmd'));
cpSync(pluginDll, join(stage, 'plugin', 'ValheimDashboard.EventLog.dll'));
cpSync(pluginDll, join(out, 'plugin-stage', 'ValheimDashboard.EventLog.dll'));

/** Writes a zip whose entries are the contents of [folder]. */
const zip = (folder, file) => {
  execFileSync('tar', ['-a', '-cf', file, '-C', folder, '.'], { stdio: 'inherit' });
};

const dashboardZip = join(out, 'dashboard.zip');
const pluginZip = join(out, 'event-log.zip');
zip(dashboardStage, dashboardZip);
zip(join(out, 'plugin-stage'), pluginZip);

const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sums = `${hash(dashboardZip)}  dashboard.zip\n${hash(pluginZip)}  event-log.zip\n`;
writeFileSync(join(out, 'SHA256SUMS.txt'), sums);
writeFileSync(join(stage, 'SHA256SUMS.txt'), sums);
zip(stage, join(out, 'ValheimDashboard-Setup.zip'));
