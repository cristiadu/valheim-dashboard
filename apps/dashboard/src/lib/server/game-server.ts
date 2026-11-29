import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

/** Runs a program and captures its text. */
const run = promisify(execFile);

/** How long a stop may take. The start script waits up to five minutes for the server to save and exit. */
const STOP_TIMEOUT_MS = 360_000;

/** How long asking Windows for the process may take. */
const LOOKUP_TIMEOUT_MS = 15_000;

/** Runs powershell [args] and returns its text. */
const powershell = async (args: string[], timeout: number): Promise<string> => {
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', ...args], { windowsHide: true, timeout });
  return String(stdout);
};

/** Returns the running game server's process id, or null when it is not running. */
export const gameServerProcessId = async (): Promise<number | null> => {
  const stdout = await powershell(
    ['-Command', '(Get-Process -Name valheim_server -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Id)'],
    LOOKUP_TIMEOUT_MS,
  );
  const id = Number(stdout.trim());
  return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * Stops the game server from [repoRoot] the way Ctrl+C in its window does, so it saves first, then starts it again
 * from [serverDir]. Does nothing when it is not running, so a server that was already stopped stays stopped.
 */
export const restartGameServer = async (repoRoot: string, serverDir: string): Promise<void> => {
  const id = await gameServerProcessId();
  if (id === null) {
    return;
  }
  const script = join(repoRoot, 'scripts', 'start-valheim.ps1');
  await powershell(['-ExecutionPolicy', 'Bypass', '-File', script, '-ProcessId', String(id)], STOP_TIMEOUT_MS);
  await powershell(['-ExecutionPolicy', 'Bypass', '-File', script, '-Part', 'GameServer', '-ServerDir', serverDir], LOOKUP_TIMEOUT_MS);
};
