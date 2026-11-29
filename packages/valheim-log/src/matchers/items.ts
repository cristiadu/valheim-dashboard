import { heldItemsOf, playerOf } from '#/fields';
import type { Matcher } from '#/models';
import {
  ATE_PATTERN,
  ATE_SOMETHING_PATTERN,
  BAIT_USED_PATTERN,
  CHEST_PATTERN,
  DEPLETED_PATTERN,
  DROPPED_PATTERN,
  FEASTED_PATTERN,
  FOOD_DONE_PATTERN,
  FOOD_STARTED_PATTERN,
  HARVESTED_PATTERN,
  ITEM_HUNG_PATTERN,
  LOADED_PATTERN,
  MADE_PATTERN,
  MEAD_PATTERN,
  OBLITERATED_PATTERN,
  OFFERED_PATTERN,
  PICKED_UP_PATTERN,
  PLANTED_PATTERN,
  SHOT_ITEM_SEPARATOR,
  SHOT_PATTERN,
  SMELTING_PATTERN,
  TERRAIN_PATTERN,
  TOMBSTONE_EMPTIED_PATTERN,
  TOMBSTONE_PATTERN,
  UPGRADED_PATTERN,
} from '#/patterns';

/** Whether items went into a chest, cart or ship, or came out of one. */
export const ChestChange = { Stored: 'Stored', Taken: 'Taken' } as const;
export type ChestChange = (typeof ChestChange)[keyof typeof ChestChange];

/** Trees cut or rocks mined, as the depleted line names them. */
export const DepletedKind = { TreeCut: 'Tree cut', RockMined: 'Rock mined' } as const;
export type DepletedKind = (typeof DepletedKind)[keyof typeof DepletedKind];

/** Food put on a cooking station, or a mead base put in a fermenter. */
export const FoodStartKind = { Cooking: 'Cooking', Fermenting: 'Fermenting' } as const;
export type FoodStartKind = (typeof FoodStartKind)[keyof typeof FoodStartKind];

/** Food on a cooking station that got cooked, or burnt to coal. */
export const FoodDoneKind = { Cooked: 'Cooked', Burnt: 'Burnt' } as const;
export type FoodDoneKind = (typeof FoodDoneKind)[keyof typeof FoodDoneKind];

/** Mead in a fermenter that is ready, or was tapped. */
export const MeadState = { Ready: 'ready', Tapped: 'tapped' } as const;
export type MeadState = (typeof MeadState)[keyof typeof MeadState];

/** How a tombstone ended: emptied by its owner, or gone. */
export const TombstoneEnd = { Emptied: 'emptied', Gone: 'gone' } as const;
export type TombstoneEnd = (typeof TombstoneEnd)[keyof typeof TombstoneEnd];

/** Messages about items picked up, dropped, stored, grown, eaten, smelted, cooked, made and lost in tombstones. */
export const ITEM_MATCHERS: readonly Matcher[] = [
  {
    pattern: PICKED_UP_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'itemPickedUp',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      player: playerOf(groups.player),
      isFirstPickup: groups.again === undefined,
      itemId: groups.id ?? null,
    }),
  },
  {
    pattern: DROPPED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'itemDropped',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      player: playerOf(groups.player),
      itemId: groups.id!,
    }),
  },
  {
    pattern: ITEM_HUNG_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'itemHung', timeUtc, item: groups.item!, player: playerOf(groups.player) }),
  },
  {
    pattern: CHEST_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'chestChanged',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      chest: groups.chest!,
      player: playerOf(groups.player),
      isStored: groups.change === ChestChange.Stored,
    }),
  },
  {
    pattern: HARVESTED_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'harvested', timeUtc, plant: groups.plant!, player: playerOf(groups.player) }),
  },
  {
    pattern: PLANTED_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'planted', timeUtc, plant: groups.plant!, player: playerOf(groups.player) }),
  },
  {
    pattern: DEPLETED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'depleted',
      timeUtc,
      kind: groups.kind === DepletedKind.TreeCut ? 'tree' : 'rock',
      thing: groups.thing!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: ATE_SOMETHING_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'ate',
      timeUtc,
      character: groups.character!,
      item: null,
      maxHealthGain: groups.gain === undefined ? null : Number(groups.gain),
    }),
  },
  {
    pattern: ATE_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'ate', timeUtc, character: groups.character!, item: groups.item!, maxHealthGain: null }),
  },
  {
    pattern: SMELTING_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'smelting',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      station: groups.station!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: FOOD_STARTED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'foodStarted',
      timeUtc,
      kind: groups.kind === FoodStartKind.Cooking ? 'cooking' : 'fermenting',
      item: groups.item!,
      station: groups.station!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: FOOD_DONE_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'foodDone',
      timeUtc,
      isBurnt: groups.kind === FoodDoneKind.Burnt,
      item: groups.item!,
      station: groups.station!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: MEAD_PATTERN,
    toEvent: (groups, timeUtc) => {
      const mead = { timeUtc, item: groups.item!, count: Number(groups.count), station: groups.station! };
      return groups.state === MeadState.Ready ? { type: 'meadReady', ...mead } : { type: 'meadTapped', ...mead, player: playerOf(groups.player) };
    },
  },
  {
    pattern: MADE_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'itemMade',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      level: 1,
      crafter: groups.crafter!,
    }),
  },
  {
    pattern: UPGRADED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'itemMade',
      timeUtc,
      item: groups.item!,
      count: 1,
      level: Number(groups.level),
      crafter: groups.crafter!,
    }),
  },
  {
    pattern: OBLITERATED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'obliterated',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: SHOT_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'shot',
      timeUtc,
      items: groups.items!.split(SHOT_ITEM_SEPARATOR),
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: TOMBSTONE_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'tombstoneContents',
      timeUtc,
      owner: playerOf(groups.owner),
      x: Number(groups.x),
      z: Number(groups.z),
      items: heldItemsOf(groups.items!),
    }),
  },
  {
    pattern: TOMBSTONE_EMPTIED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'tombstoneEmptied',
      timeUtc,
      owner: playerOf(groups.owner),
      player: playerOf(groups.player),
      isTakenLogged: groups.kind === TombstoneEnd.Gone,
    }),
  },
  {
    pattern: LOADED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'loaded',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      station: groups.station!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: OFFERED_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'offered',
      timeUtc,
      item: groups.item!,
      count: Number(groups.count),
      altar: groups.altar!,
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: FEASTED_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'feasted', timeUtc, character: groups.character!, feast: groups.feast! }),
  },
  {
    pattern: TERRAIN_PATTERN,
    toEvent: (groups, timeUtc) => ({
      type: 'terrainShaped',
      timeUtc,
      piece: groups.piece!,
      count: Number(groups.count),
      player: playerOf(groups.player),
    }),
  },
  {
    pattern: BAIT_USED_PATTERN,
    toEvent: (groups, timeUtc) => ({ type: 'baitUsed', timeUtc, item: groups.item!, player: playerOf(groups.player) }),
  },
];
