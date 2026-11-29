import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { KnownPlayer } from '#/lib/models/admins';
import { addAdmin, adminIdsOf, adminsView, knownPlayersOf, readAdminList, removeAdmin, withAdmin, withoutAdmin } from '#/lib/server/admins';
import { sessionWith } from '#/lib/test-common';

/** Header the game writes in a new admin list. */
const HEADER = '// List admin players ID  ONE per line';

/** Steam ID of Tony, who is in the player history and has played. */
const TONY = 'Steam_76561197984647657';

/** Steam ID of Yan, who is only in the player history. */
const YAN = 'Steam_76561198025323876';

/** The players the server has seen in these tests. */
const PLAYERS: KnownPlayer[] = [
  { steamId: TONY, steamName: 'Tony Almeida', character: 'wynnyarD' },
  { steamId: YAN, steamName: 'YanFlandre', character: null },
];

describe('adminIdsOf', () => {
  it('reads one ID per line and skips comments and blank lines', () => {
    // GIVEN a list with its header, a blank line, an ID with spaces around it and a Windows line end
    const text = `${HEADER}\r\n\r\n  ${TONY} \r\n${YAN}\r\n`;

    // WHEN the IDs are read
    const ids = adminIdsOf(text);

    // THEN only the two IDs are there
    expect(ids).toEqual([TONY, YAN]);
  });

  it('reads a bare Steam number as the Steam ID the log uses', () => {
    // GIVEN a list an older game wrote, with the account number alone
    const text = '76561197984647657\n';

    // WHEN the IDs are read
    const ids = adminIdsOf(text);

    // THEN it is the same ID as in the log
    expect(ids).toEqual([TONY]);
  });
});

describe('withAdmin', () => {
  it('starts a list that has nothing in it with the header', () => {
    // GIVEN no list yet
    const text = '';

    // WHEN Tony is added
    const changed = withAdmin(text, TONY);

    // THEN the list has the header and Tony
    expect(changed).toBe(`${HEADER}\n${TONY}\n`);
  });

  it('adds under the existing lines and keeps the file\'s Windows line ends', () => {
    // GIVEN a list with the header and one admin, whose last line has no line end
    const text = `${HEADER}\r\n${TONY}`;

    // WHEN Yan is added
    const changed = withAdmin(text, YAN);

    // THEN Yan is on a new line, with the same line ends
    expect(changed).toBe(`${HEADER}\r\n${TONY}\r\n${YAN}\r\n`);
  });

  it('leaves the list as it is when the player is already an admin, even as a bare number', () => {
    // GIVEN a list that has Tony as a bare number
    const text = '76561197984647657\n';

    // WHEN Tony is added
    const changed = withAdmin(text, TONY);

    // THEN nothing changes
    expect(changed).toBe(text);
  });
});

describe('withoutAdmin', () => {
  it('removes the player and keeps the comments and the other admins', () => {
    // GIVEN a list with the header and two admins
    const text = `${HEADER}\r\n${TONY}\r\n${YAN}\r\n`;

    // WHEN Tony is removed
    const changed = withoutAdmin(text, TONY);

    // THEN the header and Yan stay
    expect(changed).toBe(`${HEADER}\r\n${YAN}\r\n`);
  });
});

describe('knownPlayersOf', () => {
  it('lists everyone in the player history, with the character of those who played, by name', () => {
    // GIVEN a history of two players, and a session for the one who played, who also has an older session
    const steamNames = new Map([
      [YAN, 'YanFlandre'],
      [TONY, 'Tony Almeida'],
    ]);
    const sessions = [
      sessionWith({ steamId: TONY, steamName: 'Tony Almeida', character: 'Old name' }),
      sessionWith({ steamId: TONY, steamName: 'Tony Almeida', character: 'wynnyarD' }),
      sessionWith({ steamId: null, character: 'Nobody' }),
    ];

    // WHEN the players are listed
    const players = knownPlayersOf({ steamNames, sessions });

    // THEN Tony has his latest character, Yan has none, and a session without an ID adds nobody
    expect(players).toEqual(PLAYERS.toSorted((a, b) => a.steamName!.localeCompare(b.steamName!)));
    expect(players.map((player) => player.character)).toEqual(['wynnyarD', null]);
  });

  it('includes a player with a session who is missing from the history', () => {
    // GIVEN a session of a player the history never listed
    const sessions = [sessionWith({ steamId: TONY, steamName: null, character: 'wynnyarD' })];

    // WHEN the players are listed
    const players = knownPlayersOf({ steamNames: new Map(), sessions });

    // THEN they are known by their ID
    expect(players).toEqual([{ steamId: TONY, steamName: null, character: 'wynnyarD' }]);
  });
});

describe('adminsView', () => {
  it('names the admins the server knows and offers everyone else', () => {
    // GIVEN Tony in the list and an unknown ID too
    const ids = [TONY, 'Steam_76561198000000009'];

    // WHEN the view is made
    const view = adminsView(ids, PLAYERS, true);

    // THEN Tony has his names, the stranger has none, and only Yan can be added
    expect(view).toEqual({
      admins: [
        { steamId: TONY, steamName: 'Tony Almeida', character: 'wynnyarD' },
        { steamId: 'Steam_76561198000000009', steamName: null, character: null },
      ],
      candidates: [PLAYERS[1]],
      canEdit: true,
    });
  });
});

describe('the admin list file', () => {
  /** Folder holding the server's files for each test. */
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'admins-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true });
  });

  it('reads a missing list as empty', async () => {
    // GIVEN a server that has no admin list yet

    // WHEN it is read
    const text = await readAdminList(folder);

    // THEN it is empty
    expect(text).toBe('');
  });

  it('adds a player the server has seen, once', async () => {
    // GIVEN the game's empty list
    await writeFile(join(folder, 'adminlist.txt'), `${HEADER}\n`);

    // WHEN Tony is added twice
    const first = await addAdmin(folder, PLAYERS, TONY);
    const second = await addAdmin(folder, PLAYERS, TONY);

    // THEN he is in the file once
    expect([first, second]).toEqual(['added', 'alreadyAdmin']);
    expect(await readFile(join(folder, 'adminlist.txt'), 'utf8')).toBe(`${HEADER}\n${TONY}\n`);
  });

  it('refuses a player the server never saw, and anything that is not an ID', async () => {
    // GIVEN the game's empty list
    await writeFile(join(folder, 'adminlist.txt'), `${HEADER}\n`);

    // WHEN a stranger and a line with an extra ID after a line break are added
    const stranger = await addAdmin(folder, PLAYERS, 'Steam_76561198000000009');
    const injected = await addAdmin(folder, PLAYERS, `${TONY}\nSteam_76561198000000009`);

    // THEN both are refused and the file is untouched
    expect([stranger, injected]).toEqual(['unknownPlayer', 'unknownPlayer']);
    expect(await readFile(join(folder, 'adminlist.txt'), 'utf8')).toBe(`${HEADER}\n`);
  });

  it('removes an admin, and says so when the player was not one', async () => {
    // GIVEN a list with Tony
    await writeFile(join(folder, 'adminlist.txt'), `${HEADER}\n${TONY}\n`);

    // WHEN Tony is removed, then Yan, then a blank ID
    const tony = await removeAdmin(folder, TONY);
    const yan = await removeAdmin(folder, YAN);
    const blank = await removeAdmin(folder, '');

    // THEN only Tony was in it, and the header is still there
    expect([tony, yan, blank]).toEqual([true, false, false]);
    expect(await readFile(join(folder, 'adminlist.txt'), 'utf8')).toBe(`${HEADER}\n`);
  });
});
