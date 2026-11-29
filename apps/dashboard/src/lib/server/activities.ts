import type { LogEvent } from 'valheim-log';

import { ACTIVITY_STORY_KINDS, type ActivityKind, HIT_ON, UNKNOWN_FOOD, UNKNOWN_STATION } from '#/lib/models/activities';
import { TOMBSTONE_PREFAB } from '#/lib/models/chests';
import type { Snapshot } from '#/lib/models/snapshot';
import { characterOfSteamName } from '#/lib/players';
import { shotItemOf } from '#/lib/server/bags';
import { pushCapped } from '#/lib/server/lists';
import { addLineUnder, addSourceLine } from '#/lib/server/log-sources';
import { ACTIVITY_GAP_MS, MAX_ACTIVITIES, type ServerState } from '#/lib/server/models';
import { sourceKey } from '#/lib/sources';

/**
/** Adds [count] and the log [line] to the total of [kind] on [player]'s card in [snapshot]. */
const addTotal = (snapshot: Snapshot, line: string, timeUtc: string, player: string, kind: ActivityKind, count: number): void => {
  const totals = (snapshot.activityTotals[player] ??= {});
  totals[kind] = (totals[kind] ?? 0) + count;
  addLineUnder(snapshot, sourceKey('activity', player, kind), timeUtc, line, ACTIVITY_STORY_KINDS[kind]);
};

/**
 * Adds [count] of [thing] and its log [line] to the player's latest stretch of the same [kind] in [snapshot], or
 * starts a new stretch when the player paused longer than [ACTIVITY_GAP_MS]. Also adds them to the player's totals.
 * [from] is who dropped the items, for items picked up that another player dropped.
 */
const addActivity = (
  snapshot: Snapshot,
  line: string,
  timeUtc: string,
  player: string | null,
  kind: ActivityKind,
  thing: string,
  count: number,
  from?: string,
): void => {
  if (player !== null) {
    addTotal(snapshot, line, timeUtc, player, kind, count);
  }
  const { activities } = snapshot;
  const stretch = activities.findLast((activity) => activity.player === player && activity.kind === kind && activity.from === from);
  if (stretch && Date.parse(timeUtc) - Date.parse(stretch.endUtc) <= ACTIVITY_GAP_MS) {
    stretch.endUtc = timeUtc;
    stretch.things[thing] = (stretch.things[thing] ?? 0) + count;
    addSourceLine(stretch.source, timeUtc, line, ACTIVITY_STORY_KINDS[kind]);
    return;
  }
  const source = { total: 1, lines: [{ timeUtc, line, kind: ACTIVITY_STORY_KINDS[kind] }] };
  const stretchFrom = from === undefined ? {} : { from };
  pushCapped(activities, { player, kind, startUtc: timeUtc, endUtc: timeUtc, things: { [thing]: count }, ...stretchFrom, source }, MAX_ACTIVITIES);
};

/**
 * Adds the activity [event] stands for, such as a piece built or a creature killed, read from [line], to the
 * activities of [state]. An item counts as gathered only the first time anyone picks it up. An item picked up again
 * counts as received when another player dropped it. Jumps only add to the player's total, with no story line. Older
 * plugins named every station sharing an animation, joined by `/`, which counts as a station not known.
 */
export const addActivityOf = (state: ServerState, event: LogEvent, line: string): void => {
  const { snapshot } = state;
  const { timeUtc } = event;
  switch (event.type) {
    case 'pieceBuilt':
      addActivity(snapshot, line, timeUtc, characterOfSteamName(snapshot.sessions, event.builder), 'built', event.piece, 1);
      break;
    case 'pieceDestroyed':
      addActivity(snapshot, line, timeUtc, characterOfSteamName(snapshot.sessions, event.builder), 'destroyed', event.piece, 1);
      break;
    case 'creatureKilled':
      for (const attacker of event.attackers) {
        addActivity(snapshot, line, timeUtc, attacker, 'killed', event.creature, 1);
      }
      break;
    case 'itemPickedUp': {
      const dropper = event.itemId === null ? undefined : state.droppers.get(event.itemId);
      if (event.isFirstPickup) {
        addActivity(snapshot, line, timeUtc, event.player, 'gathered', event.item, event.count);
      } else if (dropper !== undefined && dropper !== event.player) {
        addActivity(snapshot, line, timeUtc, event.player, 'received', event.item, event.count, dropper);
      }
      if (event.itemId !== null) {
        state.droppers.delete(event.itemId);
      }
      break;
    }
    case 'itemDropped':
      addActivity(snapshot, line, timeUtc, event.player, 'dropped', event.item, event.count);
      if (event.player !== null) {
        state.droppers.set(event.itemId, event.player);
      }
      break;
    case 'chestChanged': {
      // Items taken from a tombstone are a player's own things back after a death, not chest takes.
      const kind = event.isStored ? 'stored' : event.chest === TOMBSTONE_PREFAB ? 'retrieved' : 'taken';
      addActivity(snapshot, line, timeUtc, event.player, kind, event.item, event.count);
      break;
    }
    case 'planted':
      addActivity(snapshot, line, timeUtc, event.player, 'planted', event.plant, 1);
      break;
    case 'ate':
      addActivity(snapshot, line, timeUtc, event.character, 'ate', event.item ?? UNKNOWN_FOOD, 1);
      break;
    case 'feasted':
      addActivity(snapshot, line, timeUtc, event.character, 'ate', event.feast, 1);
      break;
    case 'smelting':
      addActivity(snapshot, line, timeUtc, event.player, 'smelted', event.item, event.count);
      break;
    case 'foodStarted':
      addActivity(snapshot, line, timeUtc, event.player, event.kind === 'cooking' ? 'cooked' : 'brewed', event.item, 1);
      break;
    case 'foodDone':
      addActivity(snapshot, line, timeUtc, event.player, event.isBurnt ? 'burnt' : 'foodCooked', event.item, 1);
      break;
    case 'meadTapped':
      addActivity(snapshot, line, timeUtc, event.player, 'tapped', event.item, event.count);
      break;
    case 'sailing':
      addActivity(snapshot, line, timeUtc, event.character, 'sailed', event.ship, 1);
      break;
    case 'crafting':
      addActivity(snapshot, line, timeUtc, event.character, 'crafted', event.station.includes('/') ? UNKNOWN_STATION : event.station, 1);
      break;
    case 'emote':
      addActivity(snapshot, line, timeUtc, event.character, 'emoted', event.emote, 1);
      break;
    case 'itemMade':
      addActivity(snapshot, line, timeUtc, event.crafter, event.level === 1 ? 'made' : 'upgraded', event.item, event.count);
      break;
    case 'riding':
      addActivity(snapshot, line, timeUtc, event.player, 'rode', event.creature, 1);
      break;
    case 'powerUsed':
      addActivity(snapshot, line, timeUtc, event.character, 'powered', 'power', 1);
      break;
    case 'obliterated':
      addActivity(snapshot, line, timeUtc, event.player, 'obliterated', event.item, event.count);
      break;
    case 'shot':
      addActivity(snapshot, line, timeUtc, event.player, 'shot', shotItemOf(snapshot, event), 1);
      break;
    case 'moves':
      if (event.move === 'jumped') {
        addTotal(snapshot, line, timeUtc, event.character, 'jumped', event.count);
      } else {
        const thing = event.move === 'landed' ? `${event.item}${HIT_ON}${event.target}` : event.move;
        addActivity(snapshot, line, timeUtc, event.character, event.move, thing, event.count);
      }
      break;
    case 'fueled':
      addActivity(snapshot, line, timeUtc, event.player, 'fueled', event.fire, 1);
      break;
    case 'repaired':
      addActivity(snapshot, line, timeUtc, event.player, 'repaired', event.piece, 1);
      break;
    case 'cartPulled':
      addActivity(snapshot, line, timeUtc, event.player, 'pulled', event.cart, 1);
      break;
    case 'depleted':
      addActivity(snapshot, line, timeUtc, event.player, event.kind === 'tree' ? 'cut' : 'mined', event.thing, 1);
      break;
    default:
      break;
  }
};
