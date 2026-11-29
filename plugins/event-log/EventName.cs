namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// The words that start an event line, for the events that more than one place writes or checks, such as
    /// <c>Stored</c> in <c>Stored: Wood x6 in piece_chest_wood by Ragnar</c>. The dashboard finds each event by them.
    /// </summary>
    internal static class EventName
    {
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

        /// <summary>Food a cooking station finished cooking.</summary>
        public const string Cooked = "Cooked";

        /// <summary>A player eating, when the plugin did not see what they ate.</summary>
        public const string AteSomething = "Ate something";

        /// <summary>Something a player said, shouted or whispered in the chat.</summary>
        public const string Chat = "Chat";

        /// <summary>An item picked up off the ground for the first time.</summary>
        public const string PickedUp = "Picked up";

        /// <summary>An item picked up off the ground after a player had carried it before.</summary>
        public const string PickedUpAgain = "Picked up again";
    }
}
