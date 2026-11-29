using System.Collections.Generic;
using HarmonyLib;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Remembers which player's game sent each change of a chest or an item on the ground, and which one destroyed the
    /// object being destroyed. A game only sends objects it changed itself, so the sender is the player who did it, even
    /// when another game took the object over before the next scan. The server destroys an object again itself when a
    /// game sends data for one already destroyed; such a destroy is no new event.
    /// </summary>
    [HarmonyPatch]
    internal static class NetworkSenders
    {
        /// <summary>Name of the game's call that reads the object data a connection sends.</summary>
        private const string DataCall = "RPC_ZDOData";

        /// <summary>Name of the game's call that destroys an object a connection asks to destroy.</summary>
        private const string DestroyCall = "RPC_DestroyZDO";

        /// <summary>Connection that last sent each chest or item on the ground, by object ID.</summary>
        private static readonly Dictionary<ZDOID, long> Writers = new Dictionary<ZDOID, long>();

        /// <summary>Connection whose object data the server is reading, or 0.</summary>
        private static long dataSender;

        /// <summary>Connection whose destroy the server is handling, or 0 when it is not handling a destroy call.</summary>
        public static long Destroyer { get; private set; }

        /// <summary>True while the server handles a destroy it sent itself.</summary>
        public static bool IsServerDestroy => Destroyer != 0L && Destroyer == ZDOMan.GetSessionID();

        /// <summary>Returns the connection of the player whose game last changed [zdo], or else the one that owns it.</summary>
        public static long Writer(ZDO zdo)
        {
            return Writers.TryGetValue(zdo.m_uid, out long writer) ? writer : zdo.GetOwner();
        }

        /// <summary>Forgets [uid] when the server destroys it.</summary>
        public static void Forget(ZDOID uid)
        {
            Writers.Remove(uid);
        }

        /// <summary>Notes the connection of the object data the server starts reading.</summary>
        [HarmonyPrefix]
        [HarmonyPatch(typeof(ZDOMan), DataCall)]
        private static void BeforeData(ZRpc rpc)
        {
            dataSender = 0L;
            foreach (ZNetPeer peer in ZNet.instance.GetConnectedPeers())
            {
                if (peer.m_rpc == rpc)
                {
                    dataSender = peer.m_uid;
                }
            }
        }

        /// <summary>Stops crediting object data once the server read it.</summary>
        [HarmonyPostfix]
        [HarmonyPatch(typeof(ZDOMan), DataCall)]
        private static void AfterData()
        {
            dataSender = 0L;
        }

        /// <summary>
        /// Remembers who sent a chest or an item on the ground that the server just read, and hands a player's update to
        /// <see cref="ActionTracker"/> before a later one replaces it.
        /// </summary>
        [HarmonyPostfix]
        [HarmonyPatch(typeof(ZDO), nameof(ZDO.Deserialize))]
        private static void AfterDeserialize(ZDO __instance)
        {
            if (dataSender == 0L)
            {
                return;
            }
            if (Names.HasInParts<Container>(__instance) || Names.Has<ItemDrop>(__instance))
            {
                Writers[__instance.m_uid] = dataSender;
            }
            else if (Names.Has<Player>(__instance))
            {
                ActionTracker.SeeUpdate(__instance);
            }
        }

        /// <summary>Notes the connection whose destroy the server starts handling.</summary>
        [HarmonyPrefix]
        [HarmonyPatch(typeof(ZDOMan), DestroyCall)]
        private static void BeforeDestroy(long sender)
        {
            Destroyer = sender;
        }

        /// <summary>Stops crediting destroys once the server handled them.</summary>
        [HarmonyPostfix]
        [HarmonyPatch(typeof(ZDOMan), DestroyCall)]
        private static void AfterDestroy()
        {
            Destroyer = 0L;
        }
    }
}
