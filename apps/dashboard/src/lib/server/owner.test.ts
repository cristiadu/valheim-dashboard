import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ownerSettingsOf, readOwnerSettings } from '#/lib/server/owner';

describe('ownerSettingsOf', () => {
  it('reads the password and the IP, with Windows line ends and extra spaces', () => {
    // GIVEN an owner file with both lines, a blank line and a comment-like line
    const text = 'password:   ownerpass  \r\n\r\nip: 198.51.100.4\r\nnote: ignore me\r\n';

    // WHEN it is read
    const settings = ownerSettingsOf(text);

    // THEN both values are there, trimmed
    expect(settings).toEqual({ password: 'ownerpass', ip: '198.51.100.4' });
  });

  it('keeps colons inside the password', () => {
    // GIVEN a password with a colon in it
    const settings = ownerSettingsOf('password: pass:word\n');

    // WHEN it is read
    // THEN the colon stays
    expect(settings.password).toBe('pass:word');
  });

  it('counts a blank value as not set', () => {
    // GIVEN the template with both values left empty
    const settings = ownerSettingsOf('password:\nip:\n');

    // WHEN it is read
    // THEN nothing is set, so the owner can't sign in yet
    expect(settings).toEqual({ password: null, ip: null });
  });
});

describe('readOwnerSettings', () => {
  /** Folder that stands in for the server's folder, with the log and the owner file. */
  let folder: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'owner-'));
    await writeFile(join(folder, 'owner.txt'), 'password: ownerpass\nip: 198.51.100.4\n');
  });

  afterAll(async () => {
    await rm(folder, { recursive: true });
  });

  it('reads the owner file next to the log', () => {
    // GIVEN a log in the folder with the owner file
    const logFile = join(folder, 'logs.txt');

    // WHEN the settings are read
    const settings = readOwnerSettings(logFile);

    // THEN they come from that file
    expect(settings).toEqual({ password: 'ownerpass', ip: '198.51.100.4' });
  });

  it('sets nothing when the owner file is missing', () => {
    // GIVEN a log in a folder with no owner file
    const logFile = join(tmpdir(), 'no-such-folder-for-owner', 'logs.txt');

    // WHEN the settings are read
    const settings = readOwnerSettings(logFile);

    // THEN nothing is set
    expect(settings).toEqual({ password: null, ip: null });
  });
});
