import { describe, expect, it } from 'vitest';

import { restartPlan, type WorldSettings, worldSettingsOf } from '#/lib/models/world-settings';
import { launchLineWith, startFileWith, worldSettingsOn } from '#/lib/server/world-settings';

/** A start file like the dedicated server's, with a quoted save folder and password. */
const START_FILE = [
  '@echo off',
  'echo "Starting server PRESS CTRL-C to exit"',
  'valheim_server -nographics -savedir "C:\\Valheim Server" -public 1 -preset normal -name "FlanServer" -password "secret" -crossplay -modifier raids more -setkey nomap -modifier custom keep',
  '',
].join('\r\n');

/** Every slider off and no preset, as a save that clears the options this dashboard owns. */
const CLEARED: WorldSettings = {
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

describe('worldSettingsOn', () => {
  it('reads the preset, the known modifiers and the known keys', () => {
    // GIVEN the launch line from the start file
    const line = START_FILE.split(/\r?\n/).find((entry) => entry.startsWith('valheim_server')) ?? '';

    // WHEN the settings are read
    const settings = worldSettingsOn(line);

    // THEN the ones this dashboard knows are set, and the unknown modifier is not one of them
    expect(settings.preset).toBe('normal');
    expect(settings.raids).toBe('more');
    expect(settings.nomap).toBe(true);
    expect(settings.combat).toBeNull();
  });
});

describe('launchLineWith', () => {
  it('writes the preset before the modifiers and keeps the password and unknown flags', () => {
    // GIVEN the launch line, changed to hard with raids off and passive enemies
    const line = START_FILE.split(/\r?\n/).find((entry) => entry.startsWith('valheim_server')) ?? '';
    const settings: WorldSettings = { ...CLEARED, preset: 'hard', raids: 'none', passivemobs: true };

    // WHEN the line is rewritten
    const rewritten = launchLineWith(line, settings);

    // THEN the password and the unknown modifier stay, raids are none, and the preset comes before the modifiers
    expect(rewritten).toContain('-password secret');
    expect(rewritten).toContain('-modifier custom keep');
    expect(rewritten).toContain('-modifier raids none');
    expect(rewritten).toContain('-setkey passivemobs');
    expect(rewritten).not.toContain('nomap');
    expect(rewritten.indexOf('-preset hard')).toBeLessThan(rewritten.indexOf('-modifier raids none'));
    expect(rewritten).toContain('-savedir "C:\\Valheim Server"');
  });

  it('drops a preset and a modifier that the save turns off', () => {
    // GIVEN the launch line
    const line = START_FILE.split(/\r?\n/).find((entry) => entry.startsWith('valheim_server')) ?? '';

    // WHEN every owned option is cleared
    const rewritten = launchLineWith(line, CLEARED);

    // THEN the preset, raids and nomap are gone, and the password remains
    expect(rewritten).not.toContain('-preset');
    expect(rewritten).not.toContain('raids');
    expect(rewritten).not.toContain('nomap');
    expect(rewritten).toContain('-password secret');
  });
});

describe('startFileWith', () => {
  it('changes only the launch line and keeps the Windows line breaks', () => {
    // GIVEN the start file
    const text = START_FILE;

    // WHEN raids are turned off
    const rewritten = startFileWith(text, { ...CLEARED, raids: 'none' });

    // THEN the echo line is untouched and the file still uses CRLF
    expect(rewritten).toContain('echo "Starting server PRESS CTRL-C to exit"\r\n');
    expect(rewritten).toContain('-modifier raids none');
  });

  it('refuses a start file with no launch line', () => {
    // GIVEN a file that never starts the server
    const text = '@echo off\r\n';

    // WHEN / THEN rewriting it fails with a clear message
    expect(() => startFileWith(text, CLEARED)).toThrow('no valheim_server line');
  });
});

describe('worldSettingsOf', () => {
  it('accepts a full set of the server values', () => {
    // GIVEN a save from the page
    const body = { ...CLEARED, preset: 'hammer', raids: 'none', nobuildcost: true };

    // WHEN it is read
    const settings = worldSettingsOf(body);

    // THEN the values are kept
    expect(settings).toMatchObject({ preset: 'hammer', raids: 'none', nobuildcost: true });
  });

  it('refuses a value the server does not have, such as day only', () => {
    // GIVEN a slider set to something the dedicated server has no option for
    const body = { ...CLEARED, raids: 'day' };

    // WHEN it is read
    const settings = worldSettingsOf(body);

    // THEN it is rejected
    expect(settings).toBeNull();
  });
});

describe('restartPlan', () => {
  it('leaves a stopped server stopped', () => {
    expect(restartPlan(false, 0)).toBe('save');
  });

  it('restarts a running server only when nobody is online', () => {
    expect(restartPlan(true, 0)).toBe('restart');
    expect(restartPlan(true, 2)).toBe('wait');
  });
});
