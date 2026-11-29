using System.Collections.Generic;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs bait used up fishing. A cast takes one bait out of the bag, and reeling in gives it back unless a fish took
    /// the hook. The fisher's game makes the float, which names the bait and the fish on the hook, and destroys it when
    /// the cast ends. A caught fish is picked up by the fisher's game as the float goes, after the float lets go of it.
    /// </summary>
    internal static class FishingTracker
    {
        /// <summary>Seconds between a float going and a fish picked up by the same player in which the fish was caught on it.</summary>
        private const float CatchSeconds = 3f;

        /// <summary>Floats a scan saw with a fish on the hook, by object ID.</summary>
        private static readonly HashSet<ZDOID> Hooked = new HashSet<ZDOID>();

        /// <summary>When each player last picked up a fish, by connection.</summary>
        private static readonly Dictionary<long, float> FishCaught = new Dictionary<long, float>();

        /// <summary>Floats gone with no fish seen yet, by connection: the bait and when the float went.</summary>
        private static readonly Dictionary<long, (string Bait, float Time)> Unhooked = new Dictionary<long, (string Bait, float Time)>();

        /// <summary>Notes float [zdo] with a fish on the hook.</summary>
        public static void See(ZDO zdo)
        {
            if (Names.Has<FishingFloat>(zdo) && !zdo.GetZDOID(ZDOVars.s_sessionCatchID).IsNone())
            {
                Hooked.Add(zdo.m_uid);
            }
        }

        /// <summary>
        /// Logs the bait of float [zdo] used up as the server destroys it, when a fish was on its hook, or notes a fish
        /// [zdo] picked up, which tells a float that just went had caught it.
        /// </summary>
        public static void Destroyed(ZDO zdo)
        {
            long player = NetworkSenders.Destroyer != 0L ? NetworkSenders.Destroyer : zdo.GetOwner();
            if (Names.Has<Fish>(zdo))
            {
                FishCaught[player] = Time.time;
                if (Unhooked.TryGetValue(player, out (string Bait, float Time) cast) && Time.time - cast.Time <= CatchSeconds)
                {
                    LogBait(cast.Bait, player);
                }
                Unhooked.Remove(player);
                return;
            }
            if (!Names.Has<FishingFloat>(zdo))
            {
                return;
            }
            string bait = zdo.GetString(ZDOVars.s_bait);
            bool wasHooked = Hooked.Remove(zdo.m_uid) || !zdo.GetZDOID(ZDOVars.s_sessionCatchID).IsNone()
                || FishCaught.TryGetValue(player, out float caught) && Time.time - caught <= CatchSeconds;
            if (wasHooked)
            {
                LogBait(bait, player);
            }
            else if (bait != string.Empty)
            {
                Unhooked[player] = (bait, Time.time);
            }
        }

        /// <summary>Logs [bait] used up by the player on connection [player].</summary>
        private static void LogBait(string bait, long player)
        {
            if (bait != string.Empty)
            {
                GameEventLog.Write($"{EventName.BaitUsed}: {bait} by {Names.Peer(player)}");
            }
        }
    }
}
