import { beforeEach, describe, expect, it } from 'vitest';

import type { ServerState } from '#/lib/server/models';
import { createServerState } from '#/lib/server/server-state';
import { logLine, readLines, RUN_START, TEST_OFFSET_MINUTES } from '#/lib/test-common';

describe('updateBags', () => {
  let state: ServerState;

  beforeEach(() => {
    state = createServerState(TEST_OFFSET_MINUTES);
  });

  it('adds pickups and chest takes, and takes out what is stored, smelted or eaten', () => {
    // GIVEN Ragnar picks up wood and ore, picks wood up again after dropping it, takes meat from a chest, stores
    // some wood, smelts the ore and eats one meat
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:01', 'Picked up again: Wood x2 by Ragnar'),
      logLine('03:00:02', 'Picked up: CopperOre x4 by Ragnar'),
      logLine('03:00:03', 'Taken: RawMeat x3 from piece_chest_wood by Ragnar'),
      logLine('03:00:04', 'Stored: Wood x6 in piece_chest_wood by Ragnar'),
      logLine('03:00:05', 'Smelting: CopperOre x4 in smelter by Ragnar'),
      logLine('03:00:06', 'Ate: Ragnar RawMeat'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN he has the wood he did not store and the meat he did not eat, and no ore
    expect(bag).toEqual({ Wood: 4, RawMeat: 2 });
  });

  it('takes out food put on to cook and mead bases put in a fermenter', () => {
    // GIVEN Inge Dragonchow takes meat and a mead base from a chest, cooks two meats and fills a fermenter
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: RawMeat x3 from piece_chest_wood by Inge Dragonchow'),
      logLine('03:00:01', 'Taken: MeadBaseHealthMinor x1 from piece_chest_wood by Inge Dragonchow'),
      logLine('03:00:02', 'Cooking: RawMeat on piece_cookingstation by Inge Dragonchow'),
      logLine('03:00:03', 'Cooking: RawMeat on piece_cookingstation by Inge Dragonchow'),
      logLine('03:00:04', 'Fermenting: MeadBaseHealthMinor in fermenter by Inge Dragonchow'),
    ]);

    // WHEN her bag is read
    const bag = state.snapshot.bags['Inge Dragonchow'];

    // THEN only the meat she did not cook is left
    expect(bag).toEqual({ RawMeat: 1 });
  });

  it('takes out each arrow shot and the coal put in a smelter', () => {
    // GIVEN Ragnar picks up fire arrows and coal, shoots two arrows and puts 5 coal in a smelter
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: ArrowFire x20 by Ragnar'),
      logLine('03:00:01', 'Picked up: Coal x12 by Ragnar'),
      logLine('03:00:02', 'Shot: ArrowFire by Ragnar'),
      logLine('03:00:03', 'Shot: ArrowFire by Ragnar'),
      logLine('03:00:04', 'Smelting: Coal x5 in smelter by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN 18 arrows and 7 coal are left
    expect(bag).toEqual({ ArrowFire: 18, Coal: 7 });
  });

  it('takes a shot that may be several kinds of arrow from the kind in the bag', () => {
    // GIVEN Ragnar takes 49 wood arrows from a chest and shoots twice, and wood, bronze and iron arrows may look the
    // same in flight
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: ArrowWood x49 from piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Shot: ArrowBronze/ArrowWood/ArrowIron by Ragnar'),
      logLine('03:00:02', 'Shot: ArrowBronze/ArrowWood/ArrowIron by Ragnar'),
    ]);

    // WHEN his bag and his arrows shot are read
    const bag = state.snapshot.bags['Ragnar'];
    const shot = state.snapshot.activities.find((activity) => activity.kind === 'shot')?.things;

    // THEN both shots were wood arrows
    expect(bag).toEqual({ ArrowWood: 47 });
    expect(shot).toEqual({ ArrowWood: 2 });
  });

  it('takes a shot that may be several kinds of arrow from the first kind named when the bag has none', () => {
    // GIVEN Ragnar shoots an arrow that may be bronze or iron with an empty bag, and no recipe is known
    readLines(state, [...RUN_START, logLine('03:00:00', 'Shot: ArrowBronze/ArrowIron by Ragnar')]);

    // WHEN his arrows shot are read
    const shot = state.snapshot.activities.find((activity) => activity.kind === 'shot')?.things;

    // THEN the shot counts as the first kind named
    expect(shot).toEqual({ ArrowBronze: 1 });
  });

  it('empties the bag into the tombstone on death and fills it again when the tombstone is emptied', () => {
    // GIVEN Ragnar carries stone, dies with a sword and coins, then empties his tombstone
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Stone x5 by Ragnar'),
      logLine('03:01:00', 'Tombstone: Ragnar at 70 20 holds SwordBronze x1, Coins x55'),
    ]);
    const afterDeath = structuredClone(state.snapshot.bags['Ragnar']);
    readLines(state, [logLine('03:02:00', 'Tombstone emptied: Ragnar by Ragnar')]);

    // WHEN his bag is read
    const afterTombstone = state.snapshot.bags['Ragnar'];

    // THEN the bag was empty after death and holds the tombstone's items after it
    expect(afterDeath).toEqual({});
    expect(afterTombstone).toEqual({ SwordBronze: 1, Coins: 55 });
  });

  it('keeps gear seen worn or held in the bag, once, until it is stored', () => {
    // GIVEN Ragnar is seen with a spear, then wears a helmet and the spear, then stores the helmet
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Gear: Ragnar SpearFlint quality 4'),
      logLine('03:00:01', 'Wearing: Ragnar has HelmetLeather, SpearFlint'),
      logLine('03:00:02', 'Stored: HelmetLeather x1 in piece_chest_wood by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN only the spear is left, once
    expect(bag).toEqual({ SpearFlint: 1 });
  });

  it('takes what building and planting cost out of the bag', () => {
    // GIVEN a floor costs 2 wood and a carrot costs one seed, and Ragnar picks up wood and seeds, then builds and plants
    state.pieceCosts = { wood_floor: { Wood: 2 }, sapling_carrot: { CarrotSeeds: 1 } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:01', 'Picked up: CarrotSeeds x3 by Ragnar'),
      logLine('03:00:02', 'Piece built: wood_floor by Ragnar'),
      logLine('03:00:03', 'Piece built: wood_floor by Ragnar'),
      logLine('03:00:04', 'Planted: sapling_carrot by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN 4 wood and one seed were used
    expect(bag).toEqual({ Wood: 6, CarrotSeeds: 2 });
  });

  it('keeps the bag within 32 slots by taking slots from the biggest pile of material, never gear or what is worn', () => {
    // GIVEN wood stacks to 50, trophies to 20 and a hammer to 1, Ragnar wears a spear and was seen with a hammer,
    // picks up 28 kinds of trophies, then 130 wood, one slot more than he has
    const trophies = Array.from({ length: 28 }, (_, index) => `Trophy${index}`);
    state.snapshot.itemStacks = { Wood: 50, Hammer: 1, ...Object.fromEntries(trophies.map((trophy) => [trophy, 20])) };
    readLines(state, [
      ...RUN_START,
      logLine('02:58:00', 'Gear: Ragnar Hammer quality 3'),
      logLine('02:59:00', 'Wearing: Ragnar has SpearFlint'),
      ...trophies.map((trophy) => logLine('03:00:00', `Picked up: ${trophy} x1 by Ragnar`)),
      logLine('03:01:00', 'Picked up: Wood x130 by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar']!;

    // THEN the part-filled wood slot of 30 is gone, and the hammer, the spear and every trophy stay
    expect(bag['Wood']).toBe(100);
    expect(bag['Hammer']).toBe(1);
    expect(bag['SpearFlint']).toBe(1);
    expect(bag['Trophy0']).toBe(1);
    expect(Object.keys(bag)).toHaveLength(31);
  });

  it('keeps what was just taken back from a tombstone over picked up items when the bag is full, for an hour', () => {
    // GIVEN wood and stone stack to 50 and trophies to 20, Ragnar dies holding 150 wood and 28 kinds of trophies, and
    // Bjorn the same, both empty their tombstones, then Ragnar picks up 60 stone right away and Bjorn 2 hours later,
    // one slot more than they have
    const trophies = Array.from({ length: 28 }, (_, index) => `Trophy${index}`);
    state.snapshot.itemStacks = { Wood: 50, Stone: 50, ...Object.fromEntries(trophies.map((trophy) => [trophy, 20])) };
    const holds = ['Wood x150', ...trophies.map((trophy) => `${trophy} x1`)].join(', ');
    readLines(state, [
      ...RUN_START,
      logLine('03:01:00', `Tombstone: Ragnar at 70 20 holds ${holds}`),
      logLine('03:01:00', `Tombstone: Bjorn at 80 20 holds ${holds}`),
      logLine('03:02:00', 'Tombstone emptied: Ragnar by Ragnar'),
      logLine('03:02:00', 'Tombstone emptied: Bjorn by Bjorn'),
      logLine('03:03:00', 'Picked up: Stone x60 by Ragnar'),
      logLine('05:03:00', 'Picked up: Stone x60 by Bjorn'),
    ]);

    // WHEN their bags are read
    const { bags } = state.snapshot;

    // THEN Ragnar lost the part-filled stone slot and kept all the wood, and Bjorn's tombstone wood, trusted no
    // more, lost its part-filled slot as the biggest pile
    expect([bags['Ragnar']!['Wood'], bags['Ragnar']!['Stone']]).toEqual([150, 50]);
    expect([bags['Bjorn']!['Wood'], bags['Bjorn']!['Stone']]).toEqual([100, 60]);
  });

  it('moves a dropped item to whoever picks it up, and counts each item ID once', () => {
    // GIVEN Ragnar carries 30 wood and drops 20, Bjorn picks them up, and the same pickup line is read twice
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x30 by Ragnar (item 52731986:1400)'),
      logLine('03:00:01', 'Dropped: Wood x20 by Ragnar (item 52731986:1420)'),
      logLine('03:00:02', 'Picked up again: Wood x20 by Bjorn (item 52731986:1420)'),
      logLine('03:00:03', 'Picked up again: Wood x20 by Bjorn (item 52731986:1420)'),
    ]);

    // WHEN their bags are read
    const { bags } = state.snapshot;

    // THEN Ragnar has the 10 he kept and Bjorn the 20 he picked up
    expect(bags['Ragnar']).toEqual({ Wood: 10 });
    expect(bags['Bjorn']).toEqual({ Wood: 20 });
  });

  it('takes what crafting and upgrading cost out of the crafter\'s bag', () => {
    // GIVEN 20 wood arrows take 8 wood, upgrading a club to level 2 takes 3 wood, and Ragnar picks up 40 wood, then
    // makes 40 arrows and upgrades a club
    state.craftCosts = {
      ArrowWood: { 1: { yields: 20, items: { Wood: 8 } } },
      Club: { 2: { yields: 1, items: { Wood: 3 } } },
    };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x40 by Ragnar'),
      logLine('03:00:01', 'Made: ArrowWood x40 by Ragnar'),
      logLine('03:00:02', 'Upgraded: Club to level 2 by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN two crafts took 16 wood and the upgrade 3
    expect(bag).toEqual({ Wood: 21 });
  });

  it('takes no cost and counts nothing made for a made line that only repeats a drop', () => {
    // GIVEN a flint spear takes 5 wood, and Ragnar picks up 10 wood and a spear, then drops the spear, and an older
    // plugin logs it as made in the same second, and again 6 seconds later
    state.craftCosts = { SpearFlint: { 1: { yields: 1, items: { Wood: 5 } } } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:00', 'Picked up again: SpearFlint x1 by Ragnar (item 52731986:1400)'),
      logLine('03:00:01', 'Dropped: SpearFlint x1 by Ragnar (item 52731986:1420)'),
      logLine('03:00:01', 'Made: SpearFlint x1 by Ragnar'),
      logLine('03:00:07', 'Made: SpearFlint x1 by Ragnar'),
    ]);

    // WHEN his bag and what he made are read
    const bag = state.snapshot.bags['Ragnar'];
    const made = state.snapshot.activities.filter((activity) => activity.kind === 'made').map((activity) => activity.things);

    // THEN only the made line after the drop's 5 seconds took wood and counts as made
    expect(bag).toEqual({ Wood: 5 });
    expect(made).toEqual([{ SpearFlint: 1 }]);
  });

  it('takes the cost of arrows shot that the bag never had, as they were crafted unseen', () => {
    // GIVEN 20 wood arrows take 8 wood, and Ragnar picks up 10 wood, then shoots 2 wood arrows nobody saw him make
    state.craftCosts = { ArrowWood: { 1: { yields: 20, items: { Wood: 8 } } } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:01', 'Shot: ArrowWood by Ragnar'),
      logLine('03:00:02', 'Shot: ArrowWood by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN one craft took 8 wood and made 20 arrows, and 18 are left
    expect(bag).toEqual({ Wood: 2, ArrowWood: 18 });
  });

  it('keeps no leftover of a craft nobody saw when what it made is stored', () => {
    // GIVEN 20 bronze nails take 1 bronze, and Ragnar takes 10 bronze from a chest, then stores 141 nails nobody saw
    // him make
    state.craftCosts = { BronzeNails: { 1: { yields: 20, items: { Bronze: 1 } } } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: Bronze x10 from piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Stored: BronzeNails x141 in piece_chest_wood by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN 8 crafts took 8 bronze, and none of the 19 nails they made on top of the 141 stay in the bag
    expect(bag).toEqual({ Bronze: 2 });
  });

  it('does not pay again when the made line comes after the crafted items were stored', () => {
    // GIVEN 20 wood arrows take 8 wood, and Ragnar picks up 16 wood, stores 20 arrows the bag never had, and then
    // the plugin sees those 20 arrows as made
    state.craftCosts = { ArrowWood: { 1: { yields: 20, items: { Wood: 8 } } } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x16 by Ragnar'),
      logLine('03:00:01', 'Stored: ArrowWood x20 in piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Made: ArrowWood x20 by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN only one craft took 8 wood
    expect(bag).toEqual({ Wood: 8 });
  });

  it('takes the cost of gear first seen worn that the bag never had, but not of gear it had', () => {
    // GIVEN a club takes 6 wood and a torch 1 wood and 1 resin, and Ragnar picks up 10 wood, 2 resin and a torch,
    // then is seen holding the club and the torch
    state.craftCosts = {
      Club: { 1: { yields: 1, items: { Wood: 6 } } },
      Torch: { 1: { yields: 1, items: { Wood: 1, Resin: 1 } } },
    };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:01', 'Picked up: Resin x2 by Ragnar'),
      logLine('03:00:02', 'Picked up: Torch x1 by Ragnar'),
      logLine('03:00:03', 'Wearing: Ragnar has Club, Torch'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN only the club was crafted, taking 6 wood
    expect(bag).toEqual({ Wood: 4, Resin: 2, Torch: 1, Club: 1 });
  });

  it('puts worn gear back after a spare is stored, but not gear stored and taken off', () => {
    // GIVEN Ragnar wears a sword and a helmet, stores a spare sword, picks up stone, then stores the helmet and takes it off
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Wearing: Ragnar has HelmetLeather, SwordBronze'),
      logLine('03:00:01', 'Stored: SwordBronze x1 in piece_chest_wood by Ragnar'),
      logLine('03:00:02', 'Picked up: Stone x2 by Ragnar'),
      logLine('03:00:03', 'Stored: HelmetLeather x1 in piece_chest_wood by Ragnar'),
      logLine('03:00:04', 'Wearing: Ragnar has SwordBronze'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN the worn sword is there and the helmet is not
    expect(bag).toEqual({ SwordBronze: 1, Stone: 2 });
  });

  it('takes off worn gear on death, so the emptied tombstone does not bring it back twice', () => {
    // GIVEN Ragnar holds a hammer, dies with it, builds a floor in the same second, then empties his tombstone
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Wearing: Ragnar has Hammer'),
      logLine('03:01:00', 'Tombstone: Ragnar at 70 20 holds Hammer x1, Wood x10'),
      logLine('03:01:00', 'Piece built: wood_floor by Ragnar'),
      logLine('03:01:00', 'Wearing: Ragnar has nothing'),
      logLine('03:02:00', 'Tombstone emptied: Ragnar by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN the hammer is there once
    expect(bag).toEqual({ Hammer: 1, Wood: 10 });
  });

  it('keeps gear still worn after death that the tombstone does not hold, as when the world keeps equipment', () => {
    // GIVEN Ragnar wears a helmet and holds a sword, carries wood, and dies with only the wood in his tombstone
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:00:01', 'Wearing: Ragnar has HelmetBronze, SwordBronze'),
      logLine('03:01:00', 'Tombstone: Ragnar at 70 20 holds Wood x10'),
    ]);

    // WHEN his bag and what he wears are read
    const bag = state.snapshot.bags['Ragnar'];
    const worn = state.snapshot.worn['Ragnar'];

    // THEN the helmet and sword stayed on him and the wood is in the tombstone
    expect(bag).toEqual({ HelmetBronze: 1, SwordBronze: 1 });
    expect(worn).toEqual(['HelmetBronze', 'SwordBronze']);
  });

  it('takes out ammo loaded, offerings, bait, saddles and the stone the hoe raised ground with', () => {
    // GIVEN raising ground takes 4 stone, and Ragnar takes bolts, trophies, bait, a saddle and stone from a chest, then
    // loads two bolts, offers two trophies, loses one bait, saddles a lox and raises ground twice
    state.pieceCosts = { raise: { Stone: 4 } };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: TurretBolt x5 from piece_chest_wood by Ragnar'),
      logLine('03:00:00', 'Taken: TrophyDeer x2 from piece_chest_wood by Ragnar'),
      logLine('03:00:00', 'Taken: FishingBait x10 from piece_chest_wood by Ragnar'),
      logLine('03:00:00', 'Taken: SaddleLox x1 from piece_chest_wood by Ragnar'),
      logLine('03:00:00', 'Taken: Stone x10 from piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Loaded: TurretBolt x2 in piece_turret by Ragnar'),
      logLine('03:00:02', 'Offered: TrophyDeer x2 at offeraltar_deer by Ragnar'),
      logLine('03:00:03', 'Bait used: FishingBait by Ragnar'),
      logLine('03:00:04', 'Saddled: Lox with SaddleLox by Ragnar'),
      logLine('03:00:05', 'Terrain: raise x2 by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN what he used is gone
    expect(bag).toEqual({ TurretBolt: 3, FishingBait: 9, Stone: 2 });
  });

  it('gives each player what they took from a tombstone, and nothing more when it is gone', () => {
    // GIVEN Ragnar dies with a sword and coins, Bjorn takes the coins and Ragnar the sword, and the tombstone goes
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Tombstone: Ragnar at 70 20 holds SwordBronze x1, Coins x55'),
      logLine('03:01:00', 'Taken: Coins x55 from Player_tombstone by Bjorn'),
      logLine('03:01:05', 'Taken: SwordBronze x1 from Player_tombstone by Ragnar'),
      logLine('03:01:05', 'Tombstone gone: Ragnar by Ragnar'),
    ]);

    // WHEN their bags are read
    const { bags } = state.snapshot;

    // THEN each has only what they took
    expect(bags['Ragnar']).toEqual({ SwordBronze: 1 });
    expect(bags['Bjorn']).toEqual({ Coins: 55 });
  });

  it('takes out the food carried most when the log does not say which, but not one still in effect', () => {
    // GIVEN cooked meat and honey are foods, and Ragnar carries 5 meat and 3 honey, eats three times in a row, then
    // once more 25 minutes later
    state.foods = { CookedMeat: 0, Honey: 0 };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: CookedMeat x5 by Ragnar'),
      logLine('03:00:01', 'Picked up: Honey x3 by Ragnar'),
      logLine('03:00:02', 'Picked up: Wood x10 by Ragnar'),
      logLine('03:10:00', 'Ate something: Ragnar'),
      logLine('03:10:05', 'Ate something: Ragnar'),
      logLine('03:10:10', 'Ate something: Ragnar'),
      logLine('03:35:00', 'Ate something: Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN one meat and one honey went in the first meal, the third bite found no food that was not in effect, and
    // one more meat went later
    expect(bag).toEqual({ CookedMeat: 3, Honey: 2, Wood: 10 });
  });

  it('takes out the food giving the health a meal added, a mead when it added none, and nothing for a food it does not carry', () => {
    // GIVEN cooked meat gives 30 health, honey 8 and meads none, and Ragnar carries 5 meat, 3 honey, 9 healing meads
    // and 2 stamina meads, eats something that adds 8 max health, drinks a mead, then eats something adding 50, which
    // no food he carries gives
    state.foods = { CookedMeat: 30, Honey: 8, MeadHealthMinor: 0, MeadStaminaMinor: 0 };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: CookedMeat x5 by Ragnar'),
      logLine('03:00:01', 'Picked up: Honey x3 by Ragnar'),
      logLine('03:00:02', 'Taken: MeadHealthMinor x9 from piece_chest_wood by Ragnar'),
      logLine('03:00:03', 'Taken: MeadStaminaMinor x2 from piece_chest_wood by Ragnar'),
      logLine('03:10:00', 'Ate something: Ragnar (max health +8)'),
      logLine('03:11:00', 'Ate something: Ragnar (max health +0)'),
      logLine('03:12:00', 'Ate something: Ragnar (max health +50)'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN honey went though he carries more meat, the mead he carries most of went, and the unknown food took nothing
    expect(bag).toEqual({ CookedMeat: 5, Honey: 2, MeadHealthMinor: 8, MeadStaminaMinor: 2 });
  });

  it('takes out two foods when one meal adds the health of both', () => {
    // GIVEN deer stew gives 45 health, boar jerky 23 and honey 8, and Ragnar carries all three and eats something
    // that adds 68 max health
    state.foods = { DeerStew: 45, BoarJerky: 23, Honey: 8 };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: DeerStew x4 from piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Taken: BoarJerky x3 from piece_chest_wood by Ragnar'),
      logLine('03:00:02', 'Taken: Honey x9 from piece_chest_wood by Ragnar'),
      logLine('03:10:00', 'Ate something: Ragnar (max health +68)'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN one stew and one jerky went, and no honey though he carries most of it
    expect(bag).toEqual({ DeerStew: 3, BoarJerky: 2, Honey: 9 });
  });

  it('takes out a food eaten again when a meal adds only part of its health', () => {
    // GIVEN deer stew gives 45 health and honey 8, and Ragnar carries both, eats a stew, and 14 minutes later eats
    // something that adds 12 max health
    state.foods = { DeerStew: 45, Honey: 8 };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Taken: DeerStew x4 from piece_chest_wood by Ragnar'),
      logLine('03:00:01', 'Taken: Honey x9 from piece_chest_wood by Ragnar'),
      logLine('03:10:00', 'Ate something: Ragnar (max health +45)'),
      logLine('03:24:00', 'Ate something: Ragnar (max health +12)'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN both meals were stew: the second topped the first one up, and honey gives too little
    expect(bag).toEqual({ DeerStew: 2, Honey: 9 });
  });

  it('takes out what a fire burns each time it is fueled', () => {
    // GIVEN a ground torch burns resin, and Ragnar picks up 5 resin and puts 2 in a torch
    state.fireFuels = { piece_groundtorch_wood: 'Resin' };
    readLines(state, [
      ...RUN_START,
      logLine('03:00:00', 'Picked up: Resin x5 by Ragnar'),
      logLine('03:00:01', 'Fueled: piece_groundtorch_wood by Ragnar'),
      logLine('03:00:01', 'Fueled: piece_groundtorch_wood by Ragnar'),
    ]);

    // WHEN his bag is read
    const bag = state.snapshot.bags['Ragnar'];

    // THEN 3 resin are left
    expect(bag).toEqual({ Resin: 3 });
  });
});
