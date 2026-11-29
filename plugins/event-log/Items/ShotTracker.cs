using System.Collections.Generic;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs arrows, bolts and other ammo players shoot, bombs and other items they throw away, and items a catapult
    /// launches. Each shot is a flying object the shooter's game makes, so its object ID starts with the shooter's ID,
    /// and the game destroys it once it lands. A catapult's loader takes it over before it shoots, and each item it
    /// launches names itself on its flying object. Some ammo shares its flying object, as wood arrows do with other
    /// arrows, so the object can't tell which one was shot: the line then names each one it may be, as in
    /// <c>Shot: ArrowWood/ArrowBronze by Ragnar</c>.
    /// </summary>
    internal static class ShotTracker
    {
        /// <summary>Between the names of ammo that share a flying object, in a line.</summary>
        private const string AmmoSeparator = "/";

        /// <summary>
        /// Item names by the prefab hash of the flying object they shoot, joined by <see cref="AmmoSeparator"/> when
        /// more than one shoots it, read from the game's items once.
        /// </summary>
        private static Dictionary<int, string> itemsByProjectile;

        /// <summary>Logs the shot [zdo] stands for, as the server destroys it, when it is a flying object of a known item.</summary>
        public static void Destroyed(ZDO zdo)
        {
            if (ObjectDB.instance == null)
            {
                return;
            }
            itemsByProjectile ??= ReadShotItems();
            string launched = Names.Has<Projectile>(zdo) ? zdo.GetString(ZDOVars.s_visual) : string.Empty;
            if (launched != string.Empty || itemsByProjectile.TryGetValue(zdo.GetPrefab(), out launched))
            {
                GameEventLog.Write($"{EventName.Shot}: {launched} by {Names.Peer(zdo.m_uid.UserID)}");
            }
        }

        /// <summary>
        /// Returns the items that shoot each flying object, by the object's prefab hash: ammo a player's weapon takes,
        /// and items an attack throws away, such as bombs. Ammo no player's weapon takes, such as ballista bolts, is
        /// left out, since a turret shoots it. So is a thrown item that lands as an item again, such as a spear, which
        /// the drop line covers, and a fishing float, whose bait <see cref="FishingTracker"/> covers.
        /// </summary>
        private static Dictionary<int, string> ReadShotItems()
        {
            HashSet<string> weaponAmmo = new HashSet<string>();
            foreach (GameObject prefab in ObjectDB.instance.m_items)
            {
                ItemDrop.ItemData.SharedData item = prefab.GetComponent<ItemDrop>()?.m_itemData.m_shared;
                if (item != null && item.m_itemType != ItemDrop.ItemData.ItemType.Ammo && !string.IsNullOrEmpty(item.m_ammoType))
                {
                    weaponAmmo.Add(item.m_ammoType);
                }
            }
            Dictionary<int, List<string>> items = new Dictionary<int, List<string>>();
            foreach (GameObject prefab in ObjectDB.instance.m_items)
            {
                ItemDrop.ItemData.SharedData item = prefab.GetComponent<ItemDrop>()?.m_itemData.m_shared;
                if (item == null)
                {
                    continue;
                }
                bool isAmmo = item.m_itemType == ItemDrop.ItemData.ItemType.Ammo && weaponAmmo.Contains(item.m_ammoType);
                foreach (Attack attack in new[] { item.m_attack, item.m_secondaryAttack })
                {
                    GameObject projectile = attack?.m_attackProjectile;
                    bool isShot = (isAmmo && attack == item.m_attack) || (attack != null && attack.m_consumeItem);
                    bool isLeftOut = projectile == null || projectile.GetComponent<Projectile>()?.m_respawnItemOnHit == true || projectile.GetComponent<FishingFloat>() != null;
                    if (!isShot || isLeftOut)
                    {
                        continue;
                    }
                    int hash = projectile.name.GetStableHashCode();
                    if (!items.TryGetValue(hash, out List<string> names))
                    {
                        items[hash] = names = new List<string>();
                    }
                    if (!names.Contains(prefab.name))
                    {
                        names.Add(prefab.name);
                    }
                }
            }
            Dictionary<int, string> joined = new Dictionary<int, string>();
            foreach (KeyValuePair<int, List<string>> entry in items)
            {
                joined[entry.Key] = string.Join(AmmoSeparator, entry.Value);
            }
            return joined;
        }
    }
}
