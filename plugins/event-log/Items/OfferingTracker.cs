using System.Collections.Generic;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs items players give up at altars, which leave their bag without reaching the world. A boss altar takes its
    /// offering once the game that runs the altar spawns the boss, so the summoner is the player who asked that game
    /// through the server, or else that game's own player. An altar that gives an item instead makes it on the
    /// offering player's game.
    /// </summary>
    internal static class OfferingTracker
    {
        /// <summary>Hash of the call a player sends to the game that runs a boss altar to spawn its boss.</summary>
        private static readonly int SpawnBossHash = "RPC_SpawnBoss".GetStableHashCode();

        /// <summary>Seconds after asking an altar for its boss in which the boss counts as that player's: the spawn delay with room for lag.</summary>
        private const float SummonSeconds = 30f;

        /// <summary>Farthest a boss appears from its altar, in meters: the altar's 40 m with room for its spawn point.</summary>
        private const float BossRangeMeters = 60f;

        /// <summary>Farthest an item an altar gives lands from the altar, in meters.</summary>
        private const float ItemRangeMeters = 5f;

        /// <summary>Boss altars the scans found, by object ID.</summary>
        private static readonly HashSet<ZDOID> Altars = new HashSet<ZDOID>();

        /// <summary>Player who last asked each altar for its boss through the server, and when, by altar object ID.</summary>
        private static readonly Dictionary<ZDOID, (long Peer, float Time)> SummonRequests = new Dictionary<ZDOID, (long Peer, float Time)>();

        /// <summary>Remembers who asked an altar for its boss when [data] is such a call.</summary>
        public static void Read(ZRoutedRpc.RoutedRPCData data)
        {
            if (data.m_methodHash == SpawnBossHash)
            {
                SummonRequests[data.m_targetZDO] = (data.m_senderPeerID, Time.time);
            }
        }

        /// <summary>Notes a boss altar, and logs the offering behind a new item an altar gave. [isNew] is true for a new object.</summary>
        public static void See(ZDO zdo, bool isNew)
        {
            if (Names.HasInParts<OfferingBowl>(zdo))
            {
                Altars.Add(zdo.m_uid);
            }
            else if (isNew && Names.Has<ItemDrop>(zdo))
            {
                LogItemOffering(zdo);
            }
        }

        /// <summary>Forgets the altar [uid] when the server destroys it.</summary>
        public static void Forget(ZDOID uid)
        {
            Altars.Remove(uid);
            SummonRequests.Remove(uid);
        }

        /// <summary>
        /// Logs the offering the altar of [boss] took, when it took items from the bag rather than off its item stands,
        /// and returns the player who summoned it.
        /// </summary>
        public static string Summoned(ZDO boss)
        {
            string bossName = Names.PrefabName(boss);
            (ZDO altar, OfferingBowl bowl) = ClosestAltar(boss.GetPosition(), BossRangeMeters, b => b.m_bossPrefab != null && b.m_bossPrefab.name == bossName);
            bool isAsked = altar != null && SummonRequests.TryGetValue(altar.m_uid, out (long Peer, float Time) request) && Time.time - request.Time <= SummonSeconds;
            string summoner = Names.Peer(isAsked ? SummonRequests[altar.m_uid].Peer : boss.GetOwner());
            if (altar != null && !bowl.m_useItemStands && bowl.m_bossItem != null)
            {
                GameEventLog.Write($"{EventName.Offered}: {bowl.m_bossItem.gameObject.name} x{bowl.m_bossItems} at {Names.PrefabName(altar)} by {summoner}");
            }
            return summoner;
        }

        /// <summary>
        /// Logs the offering behind [item] when it is what an altar close by gives. The offering player's game makes it,
        /// so its object ID starts with their ID.
        /// </summary>
        private static void LogItemOffering(ZDO item)
        {
            string itemName = Names.PrefabName(item);
            (ZDO altar, OfferingBowl bowl) = ClosestAltar(item.GetPosition(), ItemRangeMeters, b => b.m_itemPrefab != null && b.m_itemPrefab.name == itemName);
            if (altar != null && bowl.m_bossItem != null)
            {
                GameEventLog.Write($"{EventName.Offered}: {bowl.m_bossItem.gameObject.name} x{bowl.m_bossItems} at {Names.PrefabName(altar)} by {Names.Peer(item.m_uid.UserID)}");
            }
        }

        /// <summary>Returns the closest altar within [range] meters of [position] whose altar part fits [fits], or nulls.</summary>
        private static (ZDO Altar, OfferingBowl Bowl) ClosestAltar(Vector3 position, float range, System.Func<OfferingBowl, bool> fits)
        {
            (ZDO Altar, OfferingBowl Bowl) closest = (null, null);
            float closestDistance = range;
            foreach (ZDOID uid in Altars)
            {
                ZDO altar = ZDOMan.instance.GetZDO(uid);
                OfferingBowl bowl = altar == null ? null : Names.Prefab(altar)?.GetComponentInChildren<OfferingBowl>(true);
                float distance = altar == null ? float.MaxValue : Vector3.Distance(altar.GetPosition(), position);
                if (bowl != null && distance <= closestDistance && fits(bowl))
                {
                    closest = (altar, bowl);
                    closestDistance = distance;
                }
            }
            return closest;
        }
    }
}
