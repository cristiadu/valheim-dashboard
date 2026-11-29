import { describe, expect, it } from 'vitest';

import { daySummaryParts, storyOf } from '#/lib/story';
import { NO_LINES, sessionWith, snapshotWith } from '#/lib/test-common';

describe('storyOf', () => {
  it('mixes joins, leaves and game events, newest first', () => {
    // GIVEN a session that timed out, a death and a raid
    const snapshot = snapshotWith({
      sessions: [sessionWith({ endUtc: '2026-10-29T11:00:00.000Z', endReason: 'timedOut' })],
      events: [
        { type: 'playerDied', timeUtc: '2026-10-29T10:10:00.000Z', character: 'Ragnar', line: 'test line' },
        { type: 'raidStarted', timeUtc: '2026-10-29T10:20:00.000Z', raid: 'army_eikthyr', line: 'test line' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN every line reads plainly, newest first
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['left', 'Ragnar lost connection'],
      ['raid', 'A raid started: "army eikthyr"'],
      ['died', 'Ragnar died'],
      ['joined', 'Ragnar joined'],
    ]);
  });

  it('joins a player retrieving their own tombstone with the items into one line', () => {
    // GIVEN Ragnar retrieved 55 coins from his tombstone, and the tombstone went at the same time
    const snapshot = snapshotWith({
      activities: [
        {
          player: 'Ragnar',
          kind: 'retrieved',
          startUtc: '2026-10-29T10:01:00.000Z',
          endUtc: '2026-10-29T10:01:55.000Z',
          things: { Coins: 55 },
          source: { total: 1, lines: [{ timeUtc: '2026-10-29T10:01:55.000Z', line: 'Taken line', kind: 'items' }] },
        },
      ],
      events: [
        { type: 'tombstoneEmptied', timeUtc: '2026-10-29T10:01:58.000Z', owner: 'Ragnar', player: 'Ragnar', isTakenLogged: true, line: 'Tombstone gone line' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN one line says what was retrieved, with both log lines behind it
    expect(story.map((item) => [item.kind, item.text, item.source.total])).toEqual([
      ['items', 'Ragnar retrieved 55 items from a tombstone', 2],
    ]);
  });

  it('tells building in one line per stretch, naming every piece, most first', () => {
    // GIVEN Ragnar built five kinds of pieces, then one of his pieces and one of an unknown builder were destroyed
    const snapshot = snapshotWith({
      activities: [
        {
          player: 'Ragnar',
          kind: 'built',
          startUtc: '2026-10-29T10:00:00.000Z',
          endUtc: '2026-10-29T10:05:00.000Z',
          things: { wood_fence: 8, wood_floor_1x1: 14, piece_groundtorch_wood: 3, stake_wall: 2, wood_stair: 1 },
          source: NO_LINES,
        },
        {
          player: 'Ragnar',
          kind: 'destroyed',
          startUtc: '2026-10-29T10:06:00.000Z',
          endUtc: '2026-10-29T10:06:00.000Z',
          things: { wood_fence: 1 },
          source: NO_LINES,
        },
        {
          player: null,
          kind: 'destroyed',
          startUtc: '2026-10-29T10:07:00.000Z',
          endUtc: '2026-10-29T10:07:00.000Z',
          things: { stake_wall: 2 },
          source: NO_LINES,
        },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each stretch reads plainly, newest first
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['wrecked', '2 pieces were destroyed: 2 stake wall'],
      ['wrecked', '1 piece Ragnar built was destroyed: 1 wood fence'],
      ['built', 'Ragnar built 28 pieces: 14 wood floor 1x1, 8 wood fence, 3 groundtorch wood, 2 stake wall, 1 wood stair'],
    ]);
  });

  it('tells plugin events in plain sentences and replaces the plain death line with its details', () => {
    // GIVEN Ragnar died fighting a troll and Bjorn, then a few things happened in the world
    const timeUtc = (minute: number): string => `2026-10-29T10:${String(minute).padStart(2, '0')}:00.000Z`;
    const snapshot = snapshotWith({
      sessions: [sessionWith({}), sessionWith({ character: 'Bjorn' })],
      events: [
        { type: 'playerDied', timeUtc: timeUtc(1), character: 'Ragnar', line: 'test line' },
        { type: 'deathDetails', timeUtc: timeUtc(1), character: 'Ragnar', area: 'BlackForest', fighting: ['Troll', 'Bjorn'], line: 'test line' },
        { type: 'bossSummoned', timeUtc: timeUtc(2), boss: 'gd_king', summoner: 'Ragnar', line: 'test line' },
        { type: 'globalKey', timeUtc: timeUtc(3), key: 'defeated_gdking', isSet: true, line: 'test line' },
        { type: 'areaEntered', timeUtc: timeUtc(4), character: 'Ragnar', area: 'Swamp', line: 'test line' },
        { type: 'teleported', timeUtc: timeUtc(5), character: 'Ragnar', portal: 'Home', line: 'test line' },
        { type: 'gearSeen', timeUtc: timeUtc(6), character: 'Ragnar', item: 'SwordIron', quality: 2, line: 'test line' },
        { type: 'tameChanged', timeUtc: timeUtc(7), creature: 'Wolf', change: 'tamed', name: null, line: 'test line' },
        { type: 'tameChanged', timeUtc: timeUtc(8), creature: 'Wolf', change: 'died', name: 'Fluffy', line: 'test line' },
        { type: 'signWritten', timeUtc: timeUtc(9), author: 'Bjorn', text: 'Keep out', line: 'test line' },
        { type: 'tombstoneEmptied', timeUtc: timeUtc(10), owner: 'Ragnar', player: 'Bjorn', isTakenLogged: false, line: 'test line' },
      ],
      chat: [{ timeUtc: timeUtc(11), character: 'Bjorn', kind: 'said', text: 'sorry', line: 'test line' }],
    });

    // WHEN the story is made
    const story = storyOf(snapshot).filter((item) => item.kind !== 'joined');

    // THEN each event reads as a sentence, newest first, with one death line
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['chat', 'Bjorn: sorry'],
      ['items', "Bjorn emptied Ragnar's tombstone"],
      ['chat', 'Bjorn wrote on a sign: "Keep out"'],
      ['tame', 'Fluffy the wolf died'],
      ['tame', 'A wolf was tamed'],
      ['items', 'Ragnar has new gear: sword iron (level 2)'],
      ['travel', 'Ragnar took the portal to Home'],
      ['travel', 'Ragnar reached the Swamp for the first time'],
      ['boss', 'The Elder was defeated'],
      ['boss', 'Ragnar summoned The Elder'],
      ['died', 'Ragnar died in the Black Forest fighting a troll and Bjorn'],
    ]);
  });

  it('tells places found and names the dungeon a player went into', () => {
    // GIVEN Ragnar found Haldor and a troll cave, went into the cave, and went into a dungeon an older plugin did not name
    const snapshot = snapshotWith({
      events: [
        { type: 'placeFound', timeUtc: '2026-10-29T10:00:00.000Z', character: 'Ragnar', place: 'Vendor_BlackForest', x: 900, z: -1200, line: '' },
        { type: 'placeFound', timeUtc: '2026-10-29T10:01:00.000Z', character: 'Ragnar', place: 'TrollCave02', x: 120, z: -340, line: '' },
        { type: 'areaEntered', timeUtc: '2026-10-29T10:02:00.000Z', character: 'Ragnar', area: 'Dungeon', place: 'TrollCave02', line: '' },
        { type: 'areaEntered', timeUtc: '2026-10-29T10:03:00.000Z', character: 'Ragnar', area: 'Dungeon', line: '' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each reads plainly, newest first
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['travel', 'Ragnar went into a dungeon'],
      ['travel', 'Ragnar went into a troll cave'],
      ['travel', 'Ragnar found a troll cave'],
      ['travel', 'Ragnar found Haldor the trader'],
    ]);
  });

  it('tells a boss fight and a close call in plain sentences', () => {
    // GIVEN Eikthyr hurt to half and defeated after 187 seconds with its global key, two more defeats, and two close calls
    const snapshot = snapshotWith({
      sessions: [sessionWith({}), sessionWith({ character: 'Bjorn' })],
      events: [
        { type: 'bossHurt', timeUtc: '2026-10-29T10:01:00.000Z', boss: 'Eikthyr', percent: 50, line: 'test line' },
        { type: 'bossDefeated', timeUtc: '2026-10-29T10:02:00.000Z', boss: 'Eikthyr', seconds: 187, attackers: ['Ragnar', 'Bjorn'], line: 'test line' },
        { type: 'globalKey', timeUtc: '2026-10-29T10:02:01.000Z', key: 'defeated_eikthyr', isSet: true, line: 'test line' },
        { type: 'bossDefeated', timeUtc: '2026-10-29T10:03:00.000Z', boss: 'gd_king', seconds: 4000, attackers: ['Ragnar'], line: 'test line' },
        { type: 'bossDefeated', timeUtc: '2026-10-29T10:04:00.000Z', boss: 'Bonemass', seconds: 40, attackers: ['Bjorn'], line: 'test line' },
        {
          type: 'closeCall',
          timeUtc: '2026-10-29T10:05:00.000Z',
          character: 'Ragnar',
          health: 4,
          maxHealth: 110,
          area: 'BlackForest',
          fighting: ['Troll', 'gd_king'],
          line: 'test line',
        },
        { type: 'closeCall', timeUtc: '2026-10-29T10:06:00.000Z', character: 'Bjorn', health: 3, maxHealth: 25, area: 'Meadows', fighting: [], line: 'test line' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot).filter((item) => item.kind !== 'joined');

    // THEN each reads as a sentence, newest first, with one line for Eikthyr's defeat and bosses by name
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['fight', 'Bjorn nearly died in the Meadows, with 3 of 25 health left'],
      ['fight', 'Ragnar nearly died in the Black Forest fighting a troll and The Elder, with 4 of 110 health left'],
      ['boss', 'Bonemass was defeated by Bjorn, less than a minute after being summoned'],
      ['boss', 'The Elder was defeated by Ragnar, 1h 6m after being summoned'],
      ['boss', 'Eikthyr was defeated by Ragnar and Bjorn, 3 minutes after being summoned'],
      ['boss', 'Eikthyr was brought down to half of its health'],
    ]);
  });

  it('tells beds, portals and wards in plain sentences', () => {
    // GIVEN Inge Dragonchow claims a bed, names a portal and turns her ward off
    const snapshot = snapshotWith({
      events: [
        { type: 'bedClaimed', timeUtc: '2026-10-29T10:01:00.000Z', character: 'Inge Dragonchow', line: 'test line' },
        { type: 'portalNamed', timeUtc: '2026-10-29T10:02:00.000Z', portal: 'Swamp camp', player: 'Inge Dragonchow', line: 'test line' },
        { type: 'wardChanged', timeUtc: '2026-10-29T10:03:00.000Z', ward: 'guard_stone', builder: 'Inge Dragonchow', isOn: false, line: 'test line' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each reads as a sentence, newest first
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['built', 'Inge Dragonchow turned their ward off'],
      ['travel', 'Inge Dragonchow named a portal "Swamp camp"'],
      ['night', 'Inge Dragonchow claimed a bed'],
    ]);
  });

  it('tells stones, saddles, tames following, ward access, maps, powers, carts and rides in plain sentences', () => {
    // GIVEN Inge Dragonchow reads a stone, saddles a lox, a wolf follows her, she joins Yan's ward, shares her map and rides
    const snapshot = snapshotWith({
      events: [
        { type: 'locationRevealed', timeUtc: '2026-10-29T10:01:00.000Z', location: 'Eikthyrnir', player: 'Inge Dragonchow', line: 'test line' },
        { type: 'saddled', timeUtc: '2026-10-29T10:02:00.000Z', creature: 'Lox', saddle: null, player: 'Inge Dragonchow', line: 'test line' },
        { type: 'tameFollowing', timeUtc: '2026-10-29T10:03:00.000Z', creature: 'Wolf', player: 'Inge Dragonchow', line: 'test line' },
        { type: 'wardAccess', timeUtc: '2026-10-29T10:04:00.000Z', player: 'Inge Dragonchow', ward: 'guard_stone', builder: 'Yan', isGiven: true, line: 'test line' },
        { type: 'mapShared', timeUtc: '2026-10-29T10:04:30.000Z', player: 'Inge Dragonchow', table: 'piece_cartographertable', line: 'test line' },
      ],
      activities: [
        { player: 'Inge Dragonchow', kind: 'powered', startUtc: '2026-10-29T10:05:00.000Z', endUtc: '2026-10-29T10:05:00.000Z', things: { power: 2 }, source: NO_LINES },
        { player: 'Inge Dragonchow', kind: 'pulled', startUtc: '2026-10-29T10:06:00.000Z', endUtc: '2026-10-29T10:06:00.000Z', things: { Cart: 1 }, source: NO_LINES },
        { player: 'Inge Dragonchow', kind: 'rode', startUtc: '2026-10-29T10:07:00.000Z', endUtc: '2026-10-29T10:17:00.000Z', things: { Lox: 2 }, source: NO_LINES },
        { player: 'Inge Dragonchow', kind: 'ate', startUtc: '2026-10-29T10:18:00.000Z', endUtc: '2026-10-29T10:18:00.000Z', things: { something: 1, CookedMeat: 1 }, source: NO_LINES },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each reads as a sentence, newest first, and food the server never learned stays out of the item list
    expect(story.map((item) => [item.kind, item.text, item.things])).toEqual([
      ['items', 'Inge Dragonchow ate or drank 2 things', { CookedMeat: 1 }],
      ['travel', 'Inge Dragonchow rode the lox for 10m', undefined],
      ['travel', 'Inge Dragonchow pulled a cart', undefined],
      ['boss', 'Inge Dragonchow used a forsaken power 2 times', undefined],
      ['travel', 'Inge Dragonchow added what they explored to a map table', undefined],
      ['built', "Inge Dragonchow got access to Yan's ward", undefined],
      ['tame', 'A wolf started following Inge Dragonchow', undefined],
      ['tame', 'Inge Dragonchow put a saddle on a lox', undefined],
      ['travel', 'Inge Dragonchow read a stone that shows where Eikthyr is', undefined],
    ]);
  });

  it('tells crafting by station, most visits first, and leaves a station not known unnamed', () => {
    // GIVEN Ragnar opened the workbench 3 times, the forge once and a station the plugin could not tell once
    const snapshot = snapshotWith({
      activities: [
        { player: 'Ragnar', kind: 'crafted', startUtc: '2026-10-29T10:00:00.000Z', endUtc: '2026-10-29T10:05:00.000Z', things: { forge: 1, piece_workbench: 3, crafting_station: 1 }, source: NO_LINES },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN the line names each station with its visits
    expect(story.map((item) => item.text)).toEqual(['Ragnar worked at the workbench 3 times, the forge and a crafting station']);
  });

  it('tells hits landed as weapon on creature, and dodge rolls and staggers without a list', () => {
    // GIVEN Ragnar landed hits on greylings with an axe and on a troll with a club, rolled 4 times and was staggered once
    const at = { startUtc: '2026-10-29T10:00:00.000Z', source: NO_LINES };
    const snapshot = snapshotWith({
      activities: [
        { player: 'Ragnar', kind: 'landed', endUtc: '2026-10-29T10:03:00.000Z', things: { 'Club on Troll': 3, 'AxeBronze on Greyling': 42 }, ...at },
        { player: 'Ragnar', kind: 'dodged', endUtc: '2026-10-29T10:02:00.000Z', things: { dodged: 4 }, ...at },
        { player: 'Ragnar', kind: 'staggered', endUtc: '2026-10-29T10:01:00.000Z', things: { staggered: 1 }, ...at },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each reads as a sentence, newest first
    expect(story.map((item) => [item.kind, item.text])).toEqual([
      ['fight', 'Ragnar landed 45 hits: 42 axe bronze on greyling, 3 club on troll'],
      ['fight', 'Ragnar rolled out of the way 4 times'],
      ['fight', 'Ragnar was staggered'],
    ]);
  });

  it('counts hits and kills whose names read the same as one entry', () => {
    // GIVEN Ragnar hit and killed two kinds of greyling that read as the same name
    const at = { player: 'Ragnar', startUtc: '2026-10-29T10:00:00.000Z', source: NO_LINES };
    const snapshot = snapshotWith({
      activities: [
        { kind: 'landed', endUtc: '2026-10-29T10:02:00.000Z', things: { 'AxeBronze on Greyling': 2, 'AxeBronze on greyling': 3 }, ...at },
        { kind: 'killed', endUtc: '2026-10-29T10:01:00.000Z', things: { Greyling: 1, Neck: 2, greyling: 2 }, ...at },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each name shows once with the counts added up
    expect(story.map((item) => item.text)).toEqual([
      'Ragnar landed 5 hits: 5 axe bronze on greyling',
      'Ragnar killed 5 creatures: 3 greyling, 2 neck',
    ]);
  });

  it('leaves the time out when a player took the wheel only once', () => {
    // GIVEN Ragnar took the wheel of a longship once
    const snapshot = snapshotWith({
      activities: [
        { player: 'Ragnar', kind: 'sailed', startUtc: '2026-10-29T10:12:00.000Z', endUtc: '2026-10-29T10:12:00.000Z', things: { VikingShip: 1 }, source: NO_LINES },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN it says only which ship he steered
    expect(story.map((item) => item.text)).toEqual(['Ragnar steered the viking ship']);
  });

  it('tells kills and items in one line per stretch', () => {
    // GIVEN Ragnar killed creatures, moved items, cooked, brewed, steered a karve for 25 minutes and dropped coins Bjorn picked up
    const snapshot = snapshotWith({
      activities: [
        { player: 'Ragnar', kind: 'killed', startUtc: '2026-10-29T10:00:00.000Z', endUtc: '2026-10-29T10:05:00.000Z', things: { Greydwarf: 3, Troll: 1 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'taken', startUtc: '2026-10-29T10:06:00.000Z', endUtc: '2026-10-29T10:06:00.000Z', things: { Wood: 20 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'gathered', startUtc: '2026-10-29T10:07:00.000Z', endUtc: '2026-10-29T10:07:00.000Z', things: { Turnip: 2 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'ate', startUtc: '2026-10-29T10:08:00.000Z', endUtc: '2026-10-29T10:08:00.000Z', things: { CookedMeat: 1 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'planted', startUtc: '2026-10-29T10:09:00.000Z', endUtc: '2026-10-29T10:09:00.000Z', things: { sapling_carrot: 3 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'cooked', startUtc: '2026-10-29T10:10:00.000Z', endUtc: '2026-10-29T10:10:00.000Z', things: { RawMeat: 2 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'brewed', startUtc: '2026-10-29T10:11:00.000Z', endUtc: '2026-10-29T10:11:00.000Z', things: { MeadBaseTasty: 1 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'sailed', startUtc: '2026-10-29T09:47:00.000Z', endUtc: '2026-10-29T10:12:00.000Z', things: { Karve: 3 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'made', startUtc: '2026-10-29T10:13:00.000Z', endUtc: '2026-10-29T10:13:00.000Z', things: { ArrowFlint: 20 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'foodCooked', startUtc: '2026-10-29T10:13:10.000Z', endUtc: '2026-10-29T10:13:10.000Z', things: { CookedMeat: 2 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'burnt', startUtc: '2026-10-29T10:13:20.000Z', endUtc: '2026-10-29T10:13:20.000Z', things: { RawMeat: 1 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'tapped', startUtc: '2026-10-29T10:13:30.000Z', endUtc: '2026-10-29T10:13:30.000Z', things: { MeadTasty: 6 }, source: NO_LINES },
        { player: 'Ragnar', kind: 'dropped', startUtc: '2026-10-29T10:14:00.000Z', endUtc: '2026-10-29T10:14:00.000Z', things: { Coins: 115 }, source: NO_LINES },
        { player: 'Bjorn', kind: 'received', startUtc: '2026-10-29T10:15:00.000Z', endUtc: '2026-10-29T10:15:00.000Z', things: { Coins: 115 }, from: 'Ragnar', source: NO_LINES },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN each stretch reads plainly, and item lines leave the list to their item icons
    expect(story.map((item) => [item.kind, item.text, item.things])).toEqual([
      ['items', 'Bjorn picked up 115 items that Ragnar dropped', { Coins: 115 }],
      ['items', 'Ragnar dropped 115 items', { Coins: 115 }],
      ['items', 'Ragnar tapped 6 meads from fermenters', { MeadTasty: 6 }],
      ['items', 'Ragnar burnt 1 thing on the fire', { RawMeat: 1 }],
      ['items', 'Ragnar finished cooking 2 things', { CookedMeat: 2 }],
      ['items', 'Ragnar made 20 items', { ArrowFlint: 20 }],
      ['travel', 'Ragnar steered the karve for 25m', undefined],
      ['items', 'Ragnar started brewing 1 mead', { MeadBaseTasty: 1 }],
      ['items', 'Ragnar started cooking 2 things', { RawMeat: 2 }],
      ['built', 'Ragnar planted 3 plants: 3 sapling carrot', undefined],
      ['items', 'Ragnar ate or drank 1 thing', { CookedMeat: 1 }],
      ['items', 'Ragnar gathered 2 items', { Turnip: 2 }],
      ['items', 'Ragnar took 20 items from chests', { Wood: 20 }],
      ['fight', 'Ragnar killed 4 creatures: 3 greydwarf, 1 troll', undefined],
    ]);
  });
});

describe('daySummaryParts', () => {
  it('counts players, deaths and raids in the last 24 hours only', () => {
    // GIVEN one player today, one two days ago, a death today and an old raid
    const snapshot = snapshotWith({
      sessions: [
        sessionWith({ steamId: 'Steam_1', endUtc: '2026-10-29T11:00:00.000Z' }),
        sessionWith({ character: 'Astrid', startUtc: '2026-10-27T09:00:00.000Z', endUtc: '2026-10-27T10:00:00.000Z' }),
      ],
      events: [
        { type: 'playerDied', timeUtc: '2026-10-29T10:10:00.000Z', character: 'Ragnar', line: 'death line' },
        { type: 'raidStarted', timeUtc: '2026-10-27T09:30:00.000Z', raid: 'army_eikthyr', line: 'raid line' },
      ],
      sources: {
        'visits:Ragnar': { total: 1, lines: [{ timeUtc: '2026-10-29T09:43:13.000Z', line: 'join line', kind: 'joined' }] },
      },
    });

    // WHEN the summary is made at noon
    const parts = daySummaryParts(snapshot, Date.parse('2026-10-29T12:00:00.000Z'));

    // THEN only today counts, each part with its lines
    expect(parts.map((part) => [part.text, part.source.lines.map((record) => record.line)])).toEqual([
      ['1 player in the last 24 hours', ['join line']],
      ['1 death', ['death line']],
      ['0 raids', []],
    ]);
  });

  it('adds the pieces built in the last 24 hours when there are any', () => {
    // GIVEN Ragnar played and built three pieces today, and a piece of his was destroyed
    const snapshot = snapshotWith({
      sessions: [sessionWith({ endUtc: '2026-10-29T11:00:00.000Z' })],
      activities: [
        {
          player: 'Ragnar',
          kind: 'built',
          startUtc: '2026-10-29T10:00:00.000Z',
          endUtc: '2026-10-29T10:05:00.000Z',
          things: { wood_floor_1x1: 3 },
          source: NO_LINES,
        },
        {
          player: 'Ragnar',
          kind: 'destroyed',
          startUtc: '2026-10-29T10:06:00.000Z',
          endUtc: '2026-10-29T10:06:00.000Z',
          things: { wood_floor_1x1: 1 },
          source: NO_LINES,
        },
      ],
    });

    // WHEN the summary is made at noon
    const parts = daySummaryParts(snapshot, Date.parse('2026-10-29T12:00:00.000Z'));

    // THEN only built pieces count
    expect(parts.map((part) => part.text)).toEqual(['1 player in the last 24 hours', '0 deaths', '0 raids', '3 pieces built']);
  });

  it('has no parts when nobody played', () => {
    // GIVEN no sessions
    // WHEN / THEN there is nothing to count
    expect(daySummaryParts(snapshotWith({}), 0)).toEqual([]);
  });
});

describe('story sources', () => {
  it('backs each line with the log lines it was told from', () => {
    // GIVEN Ragnar joined, and the game and the plugin both logged his death
    const joinLine = { timeUtc: '2026-10-29T09:43:13.000Z', line: 'join line', kind: 'joined' as const };
    const snapshot = snapshotWith({
      sessions: [sessionWith({})],
      sources: { 'visits:Ragnar': { total: 1, lines: [joinLine] } },
      events: [
        { type: 'playerDied', timeUtc: '2026-10-29T10:10:00.000Z', character: 'Ragnar', line: 'game death line' },
        { type: 'deathDetails', timeUtc: '2026-10-29T10:10:01.000Z', character: 'Ragnar', area: 'Swamp', fighting: [], line: 'plugin death line' },
      ],
    });

    // WHEN the story is made
    const story = storyOf(snapshot);

    // THEN the death shows both lines and the join shows its own
    expect(story.map((item) => [item.text, item.source.lines.map((record) => record.line)])).toEqual([
      ['Ragnar died in the Swamp', ['game death line', 'plugin death line']],
      ['Ragnar joined', ['join line']],
    ]);
    expect(story[0]!.source.lines.map((record) => record.kind)).toEqual(['died', 'died']);
  });
});
