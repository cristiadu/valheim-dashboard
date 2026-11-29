using System.Collections.Generic;
using CraftedItem = (string Item, int Level, string Crafter);
using ItemCounts = System.Collections.Generic.Dictionary<(string Item, int Level, string Crafter), int>;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs items players made or upgraded. Crafting happens on the player's game, but every crafted item keeps the
    /// name of who made it and its level. When more of an item made by someone sits in chests than ever before, the
    /// new ones were just made. The first scan only counts what the world already holds.
    /// </summary>
    /// <remarks>
    /// Items on the ground are left out: a crafted item there came out of someone's bag, as a drop or a thrown spear,
    /// so it was not just made. Dragging an item out of a chest makes the item on the ground before the chest changes,
    /// so a count only counts once two scans in a row hold it. A stack added to another in a bag takes that stack's
    /// maker, so picked up items can take the name of whoever carries them: a maker's new items only count up to how
    /// many more of the item, by any maker, the chests hold than ever before.
    /// </remarks>
    internal static class CraftedItemTracker
    {
        /// <summary>Crafted items each chest holds, by object ID, kept with the data revision they came from.</summary>
        private static readonly Dictionary<ZDOID, (uint Revision, ItemCounts Counts)> Held =
            new Dictionary<ZDOID, (uint Revision, ItemCounts Counts)>();

        /// <summary>Most of each crafted item the world ever held at once, over two scans in a row.</summary>
        private static readonly ItemCounts MostHeld = new ItemCounts();

        /// <summary>Most of each crafted item at each level, by any maker, the world ever held at once, over two scans in a row.</summary>
        private static readonly Dictionary<(string Item, int Level), int> MostHeldByAnyone = new Dictionary<(string Item, int Level), int>();

        /// <summary>How many of each crafted item the chests held at the last scan.</summary>
        private static ItemCounts lastTotals = new ItemCounts();

        /// <summary>False until the first scan has counted the crafted items already in the world.</summary>
        private static bool hasSeenWorld;

        /// <summary>Counts the crafted items chest [zdo] holds when they changed since the last scan.</summary>
        public static void See(ZDO zdo)
        {
            if (!Names.HasInParts<Container>(zdo) || Names.Has<TombStone>(zdo))
            {
                return;
            }
            if (Held.TryGetValue(zdo.m_uid, out (uint Revision, ItemCounts Counts) before) && before.Revision == zdo.DataRevision)
            {
                return;
            }
            ItemCounts counts = new ItemCounts();
            byte[] data = zdo.GetByteArray(ZDOVars.s_items);
            foreach (ItemDrop.ItemData item in data == null ? new List<ItemDrop.ItemData>() : ItemTracker.LoadItems(data))
            {
                Count(counts, item.m_dropPrefab == null ? item.m_shared.m_name : item.m_dropPrefab.name, item);
            }
            Held[zdo.m_uid] = (zdo.DataRevision, counts);
        }

        /// <summary>Forgets the chest [uid] when the server destroys it.</summary>
        public static void Forget(ZDOID uid)
        {
            Held.Remove(uid);
        }

        /// <summary>
        /// Logs each crafted item the chests held more of, at this scan and the one before, than ever before, up to
        /// how many more of it they held by any maker. The first scan only counts.
        /// </summary>
        public static void AfterScan()
        {
            ItemCounts totals = new ItemCounts();
            foreach ((uint Revision, ItemCounts Counts) held in Held.Values)
            {
                foreach (KeyValuePair<CraftedItem, int> item in held.Counts)
                {
                    totals.TryGetValue(item.Key, out int total);
                    totals[item.Key] = total + item.Value;
                }
            }
            ItemCounts steady = new ItemCounts();
            Dictionary<(string Item, int Level), int> steadyByAnyone = new Dictionary<(string Item, int Level), int>();
            foreach (KeyValuePair<CraftedItem, int> item in totals)
            {
                lastTotals.TryGetValue(item.Key, out int last);
                int count = hasSeenWorld ? System.Math.Min(item.Value, last) : item.Value;
                steady[item.Key] = count;
                steadyByAnyone.TryGetValue((item.Key.Item, item.Key.Level), out int byAnyone);
                steadyByAnyone[(item.Key.Item, item.Key.Level)] = byAnyone + count;
            }
            Dictionary<(string Item, int Level), int> newByAnyone = new Dictionary<(string Item, int Level), int>();
            foreach (KeyValuePair<(string Item, int Level), int> item in steadyByAnyone)
            {
                MostHeldByAnyone.TryGetValue(item.Key, out int most);
                newByAnyone[item.Key] = System.Math.Max(0, item.Value - most);
                MostHeldByAnyone[item.Key] = System.Math.Max(most, item.Value);
            }
            foreach (KeyValuePair<CraftedItem, int> item in steady)
            {
                MostHeld.TryGetValue(item.Key, out int most);
                if (item.Value <= most)
                {
                    continue;
                }
                MostHeld[item.Key] = item.Value;
                int count = System.Math.Min(item.Value - most, newByAnyone[(item.Key.Item, item.Key.Level)]);
                newByAnyone[(item.Key.Item, item.Key.Level)] -= count;
                if (hasSeenWorld && count > 0)
                {
                    Log(item.Key, count);
                }
            }
            lastTotals = totals;
            hasSeenWorld = true;
        }

        /// <summary>Adds [item] to [counts] under [name] when a player crafted it.</summary>
        private static void Count(ItemCounts counts, string name, ItemDrop.ItemData item)
        {
            if (string.IsNullOrEmpty(item.m_crafterName))
            {
                return;
            }
            CraftedItem key = (name, item.m_quality, item.m_crafterName);
            counts.TryGetValue(key, out int count);
            counts[key] = count + item.m_stack;
        }

        /// <summary>
        /// Logs [count] new crafted [item]s. An item above level 1 was upgraded, which only happens one item at a
        /// time.
        /// </summary>
        private static void Log(CraftedItem item, int count)
        {
            if (item.Level <= 1)
            {
                GameEventLog.Write($"{EventName.Made}: {item.Item} x{count} by {item.Crafter}");
                return;
            }
            for (int i = 0; i < count; i++)
            {
                GameEventLog.Write($"{EventName.Upgraded}: {item.Item} to level {item.Level} by {item.Crafter}");
            }
        }
    }
}
