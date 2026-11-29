namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// The words that start each event line the plugin writes, such as <c>Stored</c> in
    /// <c>Stored: Wood x6 in piece_chest_wood by Ragnar</c>. The dashboard finds each event by them, so every line starts
    /// from one of these, never from a word typed out where it is written.
    /// </summary>
    internal static class EventName
    {
        // Players
        /// <summary>Something a player said, shouted or whispered in the chat.</summary>
        public const string Chat = "Chat";

        /// <summary>A player eating, when the plugin did not see what they ate.</summary>
        public const string AteSomething = "Ate something";

        /// <summary>A player ate food or drank mead.</summary>
        public const string Ate = "Ate";

        /// <summary>A player ate a portion of a feast.</summary>
        public const string Feasted = "Feasted";

        /// <summary>A player pinged the map.</summary>
        public const string Ping = "Ping";

        /// <summary>A player turned PvP on or off. The line adds on or off after these words.</summary>
        public const string PvPTurned = "PvP turned";

        /// <summary>A player went to bed.</summary>
        public const string WentToBed = "Went to bed";

        /// <summary>A player stayed in a new area.</summary>
        public const string AreaEntered = "Area entered";

        /// <summary>Where a player stands.</summary>
        public const string Position = "Position";

        /// <summary>A player died.</summary>
        public const string PlayerDied = "Player died";

        /// <summary>A player's health fell very low and came back without dying.</summary>
        public const string CloseCall = "Close call";

        /// <summary>A player came out of a portal.</summary>
        public const string Teleported = "Teleported";

        /// <summary>A player got a new piece of gear.</summary>
        public const string Gear = "Gear";

        /// <summary>What a player wears now.</summary>
        public const string Wearing = "Wearing";

        /// <summary>A player read a vegvisir or rune stone, which marks a place on the map.</summary>
        public const string LocationRevealed = "Location revealed";

        /// <summary>A player used a forsaken power.</summary>
        public const string PowerUsed = "Power used";

        /// <summary>A player opened a crafting station.</summary>
        public const string Crafting = "Crafting";

        /// <summary>A player did an emote.</summary>
        public const string Emote = "Emote";

        /// <summary>A player got on a saddled tame.</summary>
        public const string Riding = "Riding";

        /// <summary>A player put a saddle on a tame.</summary>
        public const string Saddled = "Saddled";

        /// <summary>A tame started following a player.</summary>
        public const string TameFollowing = "Tame following";

        /// <summary>A player started pulling a cart.</summary>
        public const string PullingCart = "Pulling cart";

        /// <summary>A player walked up to a place of the world, such as a trader, a boss altar or a crypt.</summary>
        public const string PlaceFound = "Place found";

        /// <summary>A player took the helm of a raft or ship.</summary>
        public const string Sailing = "Sailing";

        /// <summary>The weapon hits, dodge rolls, jumps and staggers of a player in the last minute.</summary>
        public const string Moves = "Moves";

        // Items
        /// <summary>Items put into a chest, cart or ship.</summary>
        public const string Stored = "Stored";

        /// <summary>Items taken out of a chest, cart, ship or tombstone.</summary>
        public const string Taken = "Taken";

        /// <summary>Items an obliterator destroyed.</summary>
        public const string Obliterated = "Obliterated";

        /// <summary>Items put into a smelter, kiln or similar station.</summary>
        public const string Smelting = "Smelting";

        /// <summary>Items given up at an altar, such as a boss offering.</summary>
        public const string Offered = "Offered";

        /// <summary>An item hung on an item stand or armor stand.</summary>
        public const string ItemHung = "Item hung";

        /// <summary>An item picked up off the ground for the first time.</summary>
        public const string PickedUp = "Picked up";

        /// <summary>An item picked up off the ground after a player had carried it before.</summary>
        public const string PickedUpAgain = "Picked up again";

        /// <summary>A player dropped an item on the ground.</summary>
        public const string Dropped = "Dropped";

        /// <summary>A player harvested a plant.</summary>
        public const string Harvested = "Harvested";

        /// <summary>A player made items.</summary>
        public const string Made = "Made";

        /// <summary>An item a player made showed up at a higher level.</summary>
        public const string Upgraded = "Upgraded";

        /// <summary>A player shot an arrow, bolt or other ammo.</summary>
        public const string Shot = "Shot";

        /// <summary>A player loaded ammo into a turret, such as the ballista.</summary>
        public const string Loaded = "Loaded";

        /// <summary>A player cut down a tree.</summary>
        public const string TreeCut = "Tree cut";

        /// <summary>A player mined out a rock.</summary>
        public const string RockMined = "Rock mined";

        /// <summary>A fish took a player's bait.</summary>
        public const string BaitUsed = "Bait used";

        /// <summary>A player wrote on a sign.</summary>
        public const string SignWritten = "Sign written";

        /// <summary>A player put raw food on a cooking station.</summary>
        public const string Cooking = "Cooking";

        /// <summary>Food a cooking station finished cooking.</summary>
        public const string Cooked = "Cooked";

        /// <summary>Food on a cooking station burnt to coal.</summary>
        public const string Burnt = "Burnt";

        /// <summary>A player put a mead base into a fermenter.</summary>
        public const string Fermenting = "Fermenting";

        /// <summary>Mead in a fermenter is ready.</summary>
        public const string MeadReady = "Mead ready";

        /// <summary>A player tapped mead from a fermenter.</summary>
        public const string MeadTapped = "Mead tapped";

        /// <summary>What a chest, cart or ship holds.</summary>
        public const string Chest = "Chest";

        /// <summary>A chest, cart or ship was destroyed.</summary>
        public const string ChestRemoved = "Chest removed";

        /// <summary>A sign right against a chest names it.</summary>
        public const string ChestLabel = "Chest label";

        /// <summary>The sign that named a chest is gone or blank.</summary>
        public const string ChestUnlabeled = "Chest unlabeled";

        /// <summary>What a player carried when they died.</summary>
        public const string Tombstone = "Tombstone";

        /// <summary>A tombstone is gone, with the player who took its last items.</summary>
        public const string TombstoneGone = "Tombstone gone";

        // Building
        /// <summary>A player claimed a bed.</summary>
        public const string BedClaimed = "Bed claimed";

        /// <summary>A player named a portal.</summary>
        public const string PortalNamed = "Portal named";

        /// <summary>A ward turned on or off. The line adds on or off after these words.</summary>
        public const string WardTurned = "Ward turned";

        /// <summary>A player gave themselves access to a ward that was off.</summary>
        public const string WardAccessGiven = "Ward access given";

        /// <summary>A player took away their access to a ward that was off.</summary>
        public const string WardAccessRemoved = "Ward access removed";

        /// <summary>A player put fuel on a fire.</summary>
        public const string Fueled = "Fueled";

        /// <summary>A player repaired a built piece.</summary>
        public const string Repaired = "Repaired";

        /// <summary>A player added what they explored to a map table.</summary>
        public const string MapShared = "Map shared";

        // Creatures
        /// <summary>A creature was killed by players.</summary>
        public const string CreatureKilled = "Creature killed";

        /// <summary>A creature was tamed.</summary>
        public const string Tamed = "Tamed";

        /// <summary>A tame was born.</summary>
        public const string TameBorn = "Tame born";

        /// <summary>A tame grew up.</summary>
        public const string TameGrewUp = "Tame grew up";

        /// <summary>A tame died.</summary>
        public const string TameDied = "Tame died";

        /// <summary>A player named a tame.</summary>
        public const string PetNamed = "Pet named";

        /// <summary>A summoned boss dropped to 75, 50 or 25 percent of its health.</summary>
        public const string BossHurt = "Boss hurt";

        /// <summary>A summoned boss died.</summary>
        public const string BossDefeated = "Boss defeated";

        /// <summary>Where a Leviathan is.</summary>
        public const string Leviathan = "Leviathan";

        /// <summary>A Leviathan dived away.</summary>
        public const string LeviathanGone = "Leviathan gone";

        // World
        /// <summary>A player built a piece.</summary>
        public const string PieceBuilt = "Piece built";

        /// <summary>A player planted a crop or sapling.</summary>
        public const string Planted = "Planted";

        /// <summary>A piece was destroyed or removed.</summary>
        public const string PieceDestroyed = "Piece destroyed";

        /// <summary>A player's offering summoned a boss.</summary>
        public const string BossSummoned = "Boss summoned";

        /// <summary>A new in-game day started.</summary>
        public const string DayStarted = "Day started";

        /// <summary>The game set a global key, which marks world progress.</summary>
        public const string GlobalKeySet = "Global key set";

        /// <summary>The game removed a global key.</summary>
        public const string GlobalKeyRemoved = "Global key removed";

        /// <summary>A raid ended.</summary>
        public const string RaidEnded = "Raid ended";

        /// <summary>A player shaped the ground with the hoe or the cultivator.</summary>
        public const string Terrain = "Terrain";

        /// <summary>The terrain file was written.</summary>
        public const string TerrainWritten = "Terrain written";

        /// <summary>The map table file was written.</summary>
        public const string MapTableWritten = "Map table written";

        /// <summary>The item stacks file was written.</summary>
        public const string ItemStacksWritten = "Item stacks written";

        /// <summary>The piece costs file was written.</summary>
        public const string PieceCostsWritten = "Piece costs written";

        /// <summary>The craft costs file was written.</summary>
        public const string CraftCostsWritten = "Craft costs written";

        /// <summary>The foods file was written.</summary>
        public const string FoodsWritten = "Foods written";

        /// <summary>The fire fuels file was written.</summary>
        public const string FireFuelsWritten = "Fire fuels written";

        /// <summary>The game names file was written.</summary>
        public const string GameNamesWritten = "Game names written";
    }
}
