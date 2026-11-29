using System.Collections.Generic;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs items players pick up, drop, put in or take out of chests and tombstones, and harvest. The player who
    /// changed a chest or tombstone is the one whose game sent the change, and the one who picked up an item is the one
    /// whose game destroyed it, both seen by <see cref="NetworkSenders"/>. An item on the ground is made by the game of
    /// the player who dropped it, and its object ID starts with that player's ID. A player harvesting a plant another
    /// game owns asks that game through the server, so the server sees who asked.
    /// </summary>
    internal static class ItemTracker
    {
        /// <summary>Hash of the call a player sends to harvest a plant another player's game owns.</summary>
        private static readonly int PickHash = "RPC_Pick".GetStableHashCode();

        /// <summary>Hash of the call an obliterator's game sends to every player when its lever is pulled.</summary>
        private static readonly int LeverHash = "RPC_AnimateLever".GetStableHashCode();

        /// <summary>Hash of the call a player sends to pull the lever of an obliterator another player's game owns.</summary>
        private static readonly int IncinerateHash = "RPC_RequestIncinerate".GetStableHashCode();

        /// <summary>Seconds after a lever pull in which items leaving an obliterator count as destroyed.</summary>
        private const float ObliterateSeconds = 15f;

        /// <summary>Farthest a player stands from an item they pick up, in meters. Items left alone despawn instead.</summary>
        private const float PickupRangeMeters = 10f;

        /// <summary>Farthest an item lands from the chest or item stand that let go of it, in meters.</summary>
        private const float SpillRangeMeters = 3f;

        /// <summary>How long a chest or item stand that let go of its items is remembered, in seconds, longer than a scan.</summary>
        private const float SpillMemorySeconds = 15f;

        /// <summary>
        /// Farthest apart two items on the ground merge into one stack, in meters, with room for them rolling. A game
        /// with many items around merges piles of the same item that its player owns.
        /// </summary>
        private const float MergeRangeMeters = 4.5f;

        /// <summary>
        /// Shortest wait, in seconds, before a pickup that may have been a merge is logged. The game sends the destroy
        /// of the merged pile first and the bigger stack of the other pile a moment later.
        /// </summary>
        private const float MergeWaitSeconds = 1f;

        /// <summary>Width and height of the inventory chest contents are read into, larger than any chest.</summary>
        private const int ChestReadSize = 16;

        /// <summary>
        /// Contents of each chest and tombstone at the last scan, by object ID, kept with the data they came from and the
        /// chest line last logged, which a tombstone has none of.
        /// </summary>
        private static readonly Dictionary<ZDOID, (byte[] Data, Dictionary<string, int> Counts, string Line)> ChestContents =
            new Dictionary<ZDOID, (byte[] Data, Dictionary<string, int> Counts, string Line)>();

        /// <summary>Tombstones that appeared since the server started, until their contents are logged.</summary>
        private static readonly HashSet<ZDOID> NewTombstones = new HashSet<ZDOID>();

        /// <summary>Items on the ground a scan saw, by object ID, with how many each held then.</summary>
        private static readonly Dictionary<ZDOID, int> GroundItems = new Dictionary<ZDOID, int>();

        /// <summary>Items that appeared on the ground during the scan in progress, checked for drops once it ends.</summary>
        private static readonly List<ZDO> NewGroundItems = new List<ZDO>();

        /// <summary>Where chests and item stands let go of their items lately, with the game time in seconds.</summary>
        private static readonly List<(Vector3 Position, float Time)> Spills = new List<(Vector3 Position, float Time)>();

        /// <summary>Pickups that may have been a pile on the ground merging into another, until a scan tells which.</summary>
        private static readonly List<PendingPickup> PendingPickups = new List<PendingPickup>();

        /// <summary>Whether each plant was harvested at the last scan, by object ID.</summary>
        private static readonly Dictionary<ZDOID, bool> PickedStates = new Dictionary<ZDOID, bool>();

        /// <summary>Player who asked to harvest each plant, by object ID, until the harvest is logged.</summary>
        private static readonly Dictionary<ZDOID, string> PickedBy = new Dictionary<ZDOID, string>();

        /// <summary>When each obliterator's lever was last pulled, and who asked for it if the call came through the server.</summary>
        private static readonly Dictionary<ZDOID, (float Time, string Player)> LeverPulls = new Dictionary<ZDOID, (float Time, string Player)>();

        /// <summary>
        /// Remembers who asked to harvest a plant or to pull an obliterator's lever, and when a lever was pulled, when
        /// [data] is such a call.
        /// </summary>
        public static void Read(ZRoutedRpc.RoutedRPCData data)
        {
            if (data.m_methodHash == PickHash)
            {
                PickedBy[data.m_targetZDO] = Names.Peer(data.m_senderPeerID);
            }
            else if (data.m_methodHash == IncinerateHash)
            {
                LeverPulls[data.m_targetZDO] = (float.MinValue, Names.Peer(data.m_senderPeerID));
            }
            else if (data.m_methodHash == LeverHash)
            {
                ZDO lever = ZDOMan.instance.GetZDO(data.m_targetZDO);
                bool isAsked = LeverPulls.TryGetValue(data.m_targetZDO, out (float Time, string Player) asked) && asked.Time == float.MinValue;
                LeverPulls[data.m_targetZDO] = (Time.time, isAsked ? asked.Player : Names.Peer(lever == null ? data.m_senderPeerID : lever.GetOwner()));
            }
        }

        /// <summary>
        /// Logs each pickup that waited long enough and was not a merge, before the scan, so it comes before what
        /// the scan sees the player do next, such as storing what they picked up.
        /// </summary>
        public static void BeforeScan()
        {
            foreach (PendingPickup pickup in PendingPickups.ToArray())
            {
                if (!IsMerged(pickup) && Time.time - pickup.DestroyTime >= MergeWaitSeconds)
                {
                    PendingPickups.Remove(pickup);
                    GameEventLog.Write(pickup.Line);
                }
            }
        }

        /// <summary>
        /// Logs a chest whose contents changed, a plant harvested, or what a new tombstone holds, since the last
        /// scan, and notes items new on the ground. [isNew] is true when the object appeared since the last scan.
        /// </summary>
        public static void See(ZDO zdo, bool isNew)
        {
            if (Names.Has<TombStone>(zdo))
            {
                SeeTombstone(zdo, isNew);
                SeeChest(zdo);
            }
            else if (Names.HasInParts<Container>(zdo))
            {
                SeeChest(zdo);
            }
            else if (Names.Has<Pickable>(zdo))
            {
                bool isPicked = zdo.GetBool(ZDOVars.s_picked);
                if (PickedStates.TryGetValue(zdo.m_uid, out bool wasPicked) && isPicked && !wasPicked)
                {
                    LogHarvest(zdo);
                }
                PickedStates[zdo.m_uid] = isPicked;
            }
            else if (Names.Has<ItemDrop>(zdo))
            {
                SeeGroundItem(zdo, isNew);
            }
        }

        /// <summary>
        /// Notes an item on the ground new since the last scan, and logs part of a pile picked up by a player whose bag
        /// had room for only some of it. Only a pickup or a creature eating takes from a pile without destroying it.
        /// </summary>
        private static void SeeGroundItem(ZDO item, bool isNew)
        {
            int stack = item.GetInt(ZDOVars.s_stack, -1);
            bool isKnown = GroundItems.TryGetValue(item.m_uid, out int before);
            GroundItems[item.m_uid] = stack;
            if (!isKnown && isNew)
            {
                NewGroundItems.Add(item);
            }
            if (!isKnown || stack < 0 || before < 0 || stack >= before)
            {
                return;
            }
            ZNetPeer peer = ZNet.instance.GetPeer(NetworkSenders.Writer(item));
            if (!IsPickedUpBy(peer, item))
            {
                return;
            }
            string pickedUp = PickupName(LoadItem(item).m_pickedUp);
            GameEventLog.Write($"{pickedUp}: {Names.PrefabName(item)} x{before - stack} by {peer.m_playerName} (item {item.m_uid}+{stack})");
        }

        /// <summary>
        /// Logs each item that appeared on the ground during the scan and was dropped by a player, after the scan,
        /// once every chest and item stand that let go of items in it is known.
        /// </summary>
        public static void AfterScan()
        {
            Spills.RemoveAll(spill => Time.time - spill.Time > SpillMemorySeconds);
            foreach (ZDO item in NewGroundItems)
            {
                LogDrop(item, LoadItem(item));
            }
            NewGroundItems.Clear();
        }

        /// <summary>Remembers that a chest or item stand at [position] let go of its items, so they are not logged as dropped.</summary>
        public static void NoteSpill(Vector3 position)
        {
            Spills.Add((position, Time.time));
        }

        /// <summary>
        /// Logs an item picked up, a plant harvested away, a tombstone gone or a chest removed, as the server destroys
        /// it. An item no scan saw was dropped and picked up between two scans, so its drop is logged first.
        /// </summary>
        public static void Destroyed(ZDO zdo)
        {
            if (ChestContents.TryGetValue(zdo.m_uid, out (byte[] Data, Dictionary<string, int> Counts, string Line) chest))
            {
                ChestContents.Remove(zdo.m_uid);
                NoteSpill(zdo.GetPosition());
                if (chest.Line != null)
                {
                    GameEventLog.Write($"{EventName.ChestRemoved}: {zdo.m_uid}");
                }
            }
            PickedStates.Remove(zdo.m_uid);
            NewTombstones.Remove(zdo.m_uid);
            if (Names.Has<ItemDrop>(zdo))
            {
                SettlePickupsBefore(zdo.m_uid);
                ItemDrop.ItemData itemData = LoadItem(zdo);
                if (!GroundItems.Remove(zdo.m_uid))
                {
                    LogDrop(zdo, itemData);
                }
                if (!zdo.GetBool(ZDOVars.s_piece) && !IsHatched(zdo))
                {
                    LogPickup(zdo, itemData);
                }
            }
            else if (Names.Has<Pickable>(zdo))
            {
                LogHarvest(zdo);
            }
            else if (Names.Has<TombStone>(zdo))
            {
                LogTombstoneGone(zdo, chest.Counts);
            }
            PickedBy.Remove(zdo.m_uid);
            LeverPulls.Remove(zdo.m_uid);
        }

        /// <summary>
        /// Logs what [chest] holds and where it stands when the scan first sees it and whenever that line would change,
        /// and each item that went into or out of it since the last scan. Ships and carts resend the same contents as
        /// they move, so unchanged contents are not logged again. A chest, cart or ship that never held anything has
        /// no contents yet.
        /// </summary>
        private static void SeeChest(ZDO chest)
        {
            byte[] data = chest.GetByteArray(ZDOVars.s_items);
            if (data == null)
            {
                return;
            }
            bool isKnown = ChestContents.TryGetValue(chest.m_uid, out (byte[] Data, Dictionary<string, int> Counts, string Line) before);
            if (isKnown && before.Data == data)
            {
                return;
            }
            Dictionary<string, int> counts = CountItems(data);
            bool isTombstone = Names.Has<TombStone>(chest);
            string line = isTombstone ? null : $"{EventName.Chest}: {chest.m_uid} {Names.PrefabName(chest)} at {Names.MapPosition(chest.GetPosition())} built by {Names.Builder(chest)} holds {ItemList(counts)}";
            ChestContents[chest.m_uid] = (data, counts, line);
            if (line != null && line != before.Line)
            {
                GameEventLog.Write(line);
            }
            if (!isKnown)
            {
                return;
            }
            string player = Names.Peer(NetworkSenders.Writer(chest));
            string chestName = Names.PrefabName(chest);
            if (LeverPulls.TryGetValue(chest.m_uid, out (float Time, string Player) pull) && Time.time - pull.Time <= ObliterateSeconds)
            {
                LogObliterated(chestName, pull.Player, before.Counts, counts);
                return;
            }
            LogChanges(chestName, player, before.Counts, counts);
        }

        /// <summary>Logs each item [player] put into or took out of chest [chestName], from [before] to [now].</summary>
        internal static void LogChanges(string chestName, string player, Dictionary<string, int> before, Dictionary<string, int> now)
        {
            foreach (KeyValuePair<string, int> item in now)
            {
                before.TryGetValue(item.Key, out int oldCount);
                if (item.Value > oldCount)
                {
                    GameEventLog.Write($"{EventName.Stored}: {item.Key} x{item.Value - oldCount} in {chestName} by {player}");
                }
            }
            foreach (KeyValuePair<string, int> item in before)
            {
                now.TryGetValue(item.Key, out int newCount);
                if (item.Value > newCount)
                {
                    GameEventLog.Write($"{EventName.Taken}: {item.Key} x{item.Value - newCount} from {chestName} by {player}");
                }
            }
        }

        /// <summary>
        /// Logs tombstone [tombstone] gone, for example <c>Tombstone gone: Ragnar by Bjorn</c>. A tombstone goes once it
        /// is empty, but the last items taken may not have reached the server before it went, so whatever it still held
        /// at the last scan, [left], was taken by the player whose game destroyed it.
        /// </summary>
        private static void LogTombstoneGone(ZDO tombstone, Dictionary<string, int> left)
        {
            string player = Names.Peer(NetworkSenders.Destroyer != 0L ? NetworkSenders.Destroyer : tombstone.GetOwner());
            LogChanges(Names.PrefabName(tombstone), player, left ?? new Dictionary<string, int>(), new Dictionary<string, int>());
            GameEventLog.Write($"{EventName.TombstoneGone}: {tombstone.GetString(ZDOVars.s_ownerName, Names.UnknownPlayer)} by {player}");
        }

        /// <summary>
        /// Logs each item that left obliterator [chestName] after [player] pulled its lever, from [before] to [now].
        /// What it makes from them, such as coal, is left out, since nobody put it there.
        /// </summary>
        internal static void LogObliterated(string chestName, string player, Dictionary<string, int> before, Dictionary<string, int> now)
        {
            foreach (KeyValuePair<string, int> item in before)
            {
                now.TryGetValue(item.Key, out int newCount);
                if (item.Value > newCount)
                {
                    GameEventLog.Write($"{EventName.Obliterated}: {item.Key} x{item.Value - newCount} in {chestName} by {player}");
                }
            }
        }

        /// <summary>
        /// Logs everything a tombstone that appeared since the server started holds, once the dying player's game
        /// has filled it. That is the player's whole inventory when they died.
        /// </summary>
        private static void SeeTombstone(ZDO tombstone, bool isNew)
        {
            if (isNew)
            {
                NewTombstones.Add(tombstone.m_uid);
            }
            byte[] data = tombstone.GetByteArray(ZDOVars.s_items);
            if (data == null || !NewTombstones.Remove(tombstone.m_uid))
            {
                return;
            }
            string owner = tombstone.GetString(ZDOVars.s_ownerName, Names.UnknownPlayer);
            GameEventLog.Write($"{EventName.Tombstone}: {owner} at {Names.MapPosition(tombstone.GetPosition())} holds {ItemList(CountItems(data))}");
        }

        /// <summary>Returns [counts] as a line, for example <c>Wood x20, Stone x3</c>, or <c>nothing</c>.</summary>
        internal static string ItemList(Dictionary<string, int> counts)
        {
            List<string> items = new List<string>();
            foreach (KeyValuePair<string, int> item in counts)
            {
                items.Add($"{item.Key} x{item.Value}");
            }
            return items.Count == 0 ? LineWords.Nothing : string.Join(", ", items);
        }

        /// <summary>Returns the event name for an item pickup, depending on whether a player carried the item before.</summary>
        private static string PickupName(bool wasCarried)
        {
            return wasCarried ? EventName.PickedUpAgain : EventName.PickedUp;
        }

        /// <summary>Returns true when the chest, cart or ship [uid] has had its contents logged.</summary>
        public static bool IsLogged(ZDOID uid)
        {
            return ChestContents.TryGetValue(uid, out (byte[] Data, Dictionary<string, int> Counts, string Line) chest) && chest.Line != null;
        }

        /// <summary>Returns the items in chest contents [data].</summary>
        public static List<ItemDrop.ItemData> LoadItems(byte[] data)
        {
            Inventory inventory = new Inventory(string.Empty, null, ChestReadSize, ChestReadSize);
            inventory.Load(new ZPackage(data));
            return inventory.GetAllItems();
        }

        /// <summary>Returns how many of each item the chest contents in [data] hold, by item name.</summary>
        private static Dictionary<string, int> CountItems(byte[] data)
        {
            Dictionary<string, int> counts = new Dictionary<string, int>();
            foreach (ItemDrop.ItemData item in LoadItems(data))
            {
                string name = item.m_dropPrefab == null ? item.m_shared.m_name : item.m_dropPrefab.name;
                counts.TryGetValue(name, out int count);
                counts[name] = count + item.m_stack;
            }
            return counts;
        }

        /// <summary>Returns what the item on the ground [item] is, with its stack and whether anyone carried it before.</summary>
        private static ItemDrop.ItemData LoadItem(ZDO item)
        {
            ItemDrop.ItemData itemData = new ItemDrop.ItemData();
            ItemDrop.LoadFromZDO(itemData, item);
            return itemData;
        }

        /// <summary>
        /// Logs [item] as dropped by the player whose game made it, when someone carried it before. Items a chest
        /// or item stand let go of were not in anyone's bag, so they are skipped. The line ends with the item's
        /// object ID, which its pickup line repeats.
        /// </summary>
        private static void LogDrop(ZDO item, ItemDrop.ItemData itemData)
        {
            ZNetPeer dropper = ZNet.instance.GetPeer(item.m_uid.UserID);
            Vector3 position = item.GetPosition();
            bool isSpilled = Spills.Exists(spill => Vector3.Distance(spill.Position, position) <= SpillRangeMeters);
            if (!itemData.m_pickedUp || dropper == null || isSpilled)
            {
                return;
            }
            GameEventLog.Write($"{EventName.Dropped}: {Names.PrefabName(item)} x{itemData.m_stack} by {dropper.m_playerName} (item {item.m_uid})");
        }

        /// <summary>
        /// Logs [item] as picked up by the player whose game owns it, if that player stands next to it. An item
        /// next to a creature that eats food off the ground is skipped, since the creature may have eaten it. The
        /// game marks an item the first time it reaches anyone's inventory, so an item that was already carried,
        /// such as one a player dropped, is logged as picked up again. The line ends with the item's object ID.
        /// </summary>
        private static void LogPickup(ZDO item, ItemDrop.ItemData itemData)
        {
            ZNetPeer peer = ZNet.instance.GetPeer(NetworkSenders.Destroyer != 0L ? NetworkSenders.Destroyer : item.GetOwner());
            if (!IsPickedUpBy(peer, item))
            {
                return;
            }
            string pickedUp = PickupName(itemData.m_pickedUp);
            string line = $"{pickedUp}: {Names.PrefabName(item)} x{itemData.m_stack} by {peer.m_playerName} (item {item.m_uid})";
            Dictionary<ZDOID, int> piles = MergePilesOf(item, itemData);
            if (piles.Count == 0)
            {
                GameEventLog.Write(line);
                return;
            }
            PendingPickups.Add(new PendingPickup(line, itemData.m_stack, Time.time, piles));
        }

        /// <summary>
        /// Returns true when player [peer] can have picked up [item]: they stand next to it, and no creature that eats
        /// food off the ground does.
        /// </summary>
        private static bool IsPickedUpBy(ZNetPeer peer, ZDO item)
        {
            return peer != null && Vector3.Distance(peer.GetRefPos(), item.GetPosition()) <= PickupRangeMeters
                && !CreatureTracker.IsEaterNear(item.GetPosition());
        }

        /// <summary>Returns true when egg [item] hatched rather than being picked up: it was kept warm long enough to grow.</summary>
        private static bool IsHatched(ZDO item)
        {
            EggGrow egg = Names.Prefab(item)?.GetComponent<EggGrow>();
            float growStart = item.GetFloat(ZDOVars.s_growStart);
            return egg != null && growStart > 0f && ZNet.instance.GetTimeSeconds() >= growStart + egg.m_growTime;
        }

        /// <summary>
        /// Returns the piles on the ground that [item] may have merged into, with each one's stack now: the same item
        /// at the same level, owned by the same game, close enough, and with room for it. Empty when the item never
        /// merges.
        /// </summary>
        private static Dictionary<ZDOID, int> MergePilesOf(ZDO item, ItemDrop.ItemData itemData)
        {
            Dictionary<ZDOID, int> piles = new Dictionary<ZDOID, int>();
            ItemDrop.ItemData.SharedData shared = Names.Prefab(item)?.GetComponent<ItemDrop>()?.m_itemData.m_shared;
            if (shared == null || !shared.m_autoStack || shared.m_maxStackSize <= 1)
            {
                return piles;
            }
            foreach (ZDOID uid in GroundItems.Keys)
            {
                ZDO pile = ZDOMan.instance.GetZDO(uid);
                if (pile == null || pile.GetPrefab() != item.GetPrefab() || pile.GetOwner() != item.GetOwner())
                {
                    continue;
                }
                int stack = pile.GetInt(ZDOVars.s_stack, 1);
                bool isClose = Vector3.Distance(pile.GetPosition(), item.GetPosition()) <= MergeRangeMeters;
                if (isClose && pile.GetInt(ZDOVars.s_quality, 1) == itemData.m_quality && stack + itemData.m_stack <= shared.m_maxStackSize)
                {
                    piles[uid] = stack;
                }
            }
            return piles;
        }

        /// <summary>
        /// Returns true when a pile [pickup] may have merged into grew by its stack, and drops it from the waiting
        /// pickups. The growth it used is not counted again for other pickups waiting on that pile.
        /// </summary>
        private static bool IsMerged(PendingPickup pickup)
        {
            foreach (KeyValuePair<ZDOID, int> pile in pickup.Piles)
            {
                ZDO zdo = ZDOMan.instance.GetZDO(pile.Key);
                if (zdo == null || zdo.GetInt(ZDOVars.s_stack, 1) - pile.Value < pickup.Stack)
                {
                    continue;
                }
                PendingPickups.Remove(pickup);
                foreach (PendingPickup other in PendingPickups)
                {
                    if (other.Piles.ContainsKey(pile.Key))
                    {
                        other.Piles[pile.Key] += pickup.Stack;
                    }
                }
                return true;
            }
            return false;
        }

        /// <summary>
        /// Settles the waiting pickups that may have merged into pile [uid] as the server destroys it, while its data
        /// still holds the stack it grew to. A pickup with no pile left to grow is logged.
        /// </summary>
        private static void SettlePickupsBefore(ZDOID uid)
        {
            foreach (PendingPickup pickup in PendingPickups.ToArray())
            {
                if (!pickup.Piles.ContainsKey(uid) || IsMerged(pickup))
                {
                    continue;
                }
                pickup.Piles.Remove(uid);
                if (pickup.Piles.Count == 0)
                {
                    PendingPickups.Remove(pickup);
                    GameEventLog.Write(pickup.Line);
                }
            }
        }

        /// <summary>A pickup waiting to tell whether it was a merge, with the piles it may have merged into.</summary>
        private sealed class PendingPickup
        {
            /// <summary>Line to log if it was a pickup.</summary>
            public readonly string Line;

            /// <summary>How many items the picked up pile held.</summary>
            public readonly int Stack;

            /// <summary>Game time of the destroy, in seconds.</summary>
            public readonly float DestroyTime;

            /// <summary>Stack each pile it may have merged into held before the merge, by object ID.</summary>
            public readonly Dictionary<ZDOID, int> Piles;

            /// <summary>Creates a pickup waiting with [line], [stack], [destroyTime] and [piles].</summary>
            public PendingPickup(string line, int stack, float destroyTime, Dictionary<ZDOID, int> piles)
            {
                Line = line;
                Stack = stack;
                DestroyTime = destroyTime;
                Piles = piles;
            }
        }

        /// <summary>Logs [plant] as harvested by the player who asked for it, or else by the player whose game owns it.</summary>
        private static void LogHarvest(ZDO plant)
        {
            if (!PickedBy.TryGetValue(plant.m_uid, out string player))
            {
                player = Names.Peer(plant.GetOwner());
            }
            PickedBy.Remove(plant.m_uid);
            GameEventLog.Write($"{EventName.Harvested}: {Names.PrefabName(plant)} by {player}");
        }
    }
}
