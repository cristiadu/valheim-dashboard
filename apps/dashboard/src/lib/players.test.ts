import { describe, expect, it } from 'vitest';

import { MS_PER_HOUR } from '#/lib/models/time';
import { playersOf, playerStats, profileAnchor, sessionEndMs } from '#/lib/players';
import { sessionWith, snapshotWith, TEST_NOON_MS } from '#/lib/test-common';

describe('playersOf', () => {
  it('joins sessions with the same Steam ID into one player', () => {
    // GIVEN two sessions of one Steam account under different characters, and a Steam-less player
    const snapshot = snapshotWith({
      lastLineUtc: '2026-10-29T11:59:00.000Z',
      sessions: [
        sessionWith({ steamId: 'Steam_1', steamName: 'Tony Example', character: 'Tony', endUtc: '2026-10-29T10:43:13.000Z', deaths: 1 }),
        sessionWith({ character: 'Astrid', peerId: '2' }),
        sessionWith({ steamId: 'Steam_1', character: 'wynnyarD', startUtc: '2026-10-29T11:00:00.000Z', deaths: 2 }),
      ],
    });

    // WHEN players are made at noon
    const players = playersOf(snapshot, TEST_NOON_MS);

    // THEN the Steam player has both sessions, the latest character and the summed numbers
    expect(players.map((player) => player.character)).toEqual(['wynnyarD', 'Astrid']);
    expect(players[0]).toMatchObject({
      steamName: 'Tony Example',
      color: 'var(--gold)',
      isOnline: true,
      sinceUtc: '2026-10-29T11:00:00.000Z',
      totalMs: 2 * MS_PER_HOUR,
      deaths: 3,
    });
  });

  it('adds what the plugin knows of all the player\'s characters', () => {
    // GIVEN one Steam account with two characters, their kills, areas, gear, activities and explored squares
    const snapshot = snapshotWith({
      lastLineUtc: '2026-10-29T11:59:00.000Z',
      sessions: [
        sessionWith({ steamId: 'Steam_1', character: 'Tony', endUtc: '2026-10-29T10:43:13.000Z' }),
        sessionWith({ steamId: 'Steam_1', character: 'wynnyarD', startUtc: '2026-10-29T11:00:00.000Z' }),
      ],
      kills: { Tony: { Greydwarf: 3 }, wynnyarD: { Greydwarf: 1, Troll: 2 } },
      visitedAreas: { Tony: ['Meadows'], wynnyarD: ['Meadows', 'Swamp'] },
      currentAreas: { Tony: 'Meadows', wynnyarD: 'Swamp' },
      gear: { Tony: ['Club'], wynnyarD: ['AxeBronze', 'SwordIron quality 2'] },
      worn: { Tony: ['Club'], wynnyarD: ['SwordIron'] },
      activityTotals: { Tony: { built: 5 }, wynnyarD: { built: 2, mined: 3 } },
      explored: { Tony: ['0,0', '0,1'], wynnyarD: ['0,1', '1,1'] },
    });

    // WHEN players are made at noon
    const [player] = playersOf(snapshot, TEST_NOON_MS);

    // THEN kills, areas, activities and squares cover both characters, and area and gear are the latest character's
    expect(player).toMatchObject({
      area: 'Swamp',
      kills: 6,
      topKill: 'Greydwarf',
      areas: ['Meadows', 'Swamp'],
      gear: ['SwordIron quality 2', 'AxeBronze'],
      worn: ['SwordIron'],
      activityTotals: { built: 7, mined: 3 },
      exploredSquares: 3,
    });
  });

  it('shows nobody online once the log went quiet', () => {
    // GIVEN an open session but a last log line 20 minutes ago
    const snapshot = snapshotWith({ lastLineUtc: '2026-10-29T11:40:00.000Z', sessions: [sessionWith({})] });

    // WHEN players are made at noon
    const [player] = playersOf(snapshot, TEST_NOON_MS);

    // THEN the player is offline, last seen at the last log line, and the quiet time is not counted
    expect(player).toMatchObject({ isOnline: false, lastSeenUtc: '2026-10-29T11:40:00.000Z' });
    expect(sessionEndMs(snapshot.sessions[0]!, snapshot, TEST_NOON_MS)).toBe(Date.parse('2026-10-29T11:40:00.000Z'));
  });
});

describe('playerStats', () => {
  it('lists the fixed numbers, the activities done at least once and the land explored', () => {
    // GIVEN Ragnar online for over 2 hours with one death line, 4 pieces built, no gathering and 10 squares of 32 m walked
    const deathLine = { timeUtc: '2026-10-29T10:00:00.000Z', line: 'Got character ZDOID from Ragnar : 0:0', kind: 'died' as const };
    const snapshot = snapshotWith({
      lastLineUtc: '2026-10-29T11:59:00.000Z',
      sessions: [sessionWith({ deaths: 1 })],
      sources: { 'deaths:Ragnar': { total: 1, lines: [deathLine] } },
      activityTotals: { Ragnar: { built: 4, gathered: 0 } },
      explored: { Ragnar: Array.from({ length: 10 }, (_, column) => `${column},0`) },
    });
    const [player] = playersOf(snapshot, TEST_NOON_MS);

    // WHEN the card's numbers are made
    const stats = playerStats(snapshot, player!);

    // THEN gathering is left out, deaths keep their line, and land explored has none, as it links to the map
    expect(stats.map(({ label, value, kind }) => ({ label, value, kind }))).toEqual([
      { label: 'Time played', value: '2h 16m', kind: 'night' },
      { label: 'Visits', value: '1', kind: 'joined' },
      { label: 'Deaths', value: '1', kind: 'died' },
      { label: 'Kills', value: '0', kind: 'fight' },
      { label: 'Pieces built', value: '4', kind: 'built' },
      { label: 'Land explored', value: '0.01 km²', kind: 'travel' },
    ]);
    expect(stats[2]!.source).toEqual({ total: 1, lines: [deathLine] });
    expect(stats.at(-1)!.source).toBeNull();
  });
});

describe('profileAnchor', () => {
  it('names the card after the Steam ID, so a link can find it', () => {
    // GIVEN a player known by their Steam ID
    const key = 'Steam_76561197984647657';

    // WHEN the anchor is made
    const anchor = profileAnchor(key);

    // THEN it is the ID with a prefix
    expect(anchor).toBe('viking-Steam_76561197984647657');
  });

  it('turns anything an address or an id can not hold into dashes, for a player known only by character', () => {
    // GIVEN a character name with a space and a symbol, and no Steam ID
    const key = 'Inge Dragonchow #1';

    // WHEN the anchor is made
    const anchor = profileAnchor(key);

    // THEN it holds no space or symbol
    expect(anchor).toBe('viking-Inge-Dragonchow--1');
  });
});
