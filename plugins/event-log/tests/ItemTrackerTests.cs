using System.Collections.Generic;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>The chest, tombstone and obliterator lines the dashboard reads to follow items in and out of storage.</summary>
    [Collection(EventLines.Collection)]
    public class ItemTrackerTests
    {
        [Fact]
        public void LogChanges_LogsWhatWasStoredAndWhatWasTaken()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { ["Wood"] = 10, ["RawMeat"] = 3, ["Stone"] = 2 };
            Dictionary<string, int> now = new Dictionary<string, int> { ["Wood"] = 16, ["Stone"] = 2, ["Coal"] = 4 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogChanges("piece_chest_wood", "Ragnar", before, now));

            Assert.Equal(
                new[]
                {
                    "Stored: Wood x6 in piece_chest_wood by Ragnar",
                    "Stored: Coal x4 in piece_chest_wood by Ragnar",
                    "Taken: RawMeat x3 from piece_chest_wood by Ragnar",
                },
                lines);
        }

        [Fact]
        public void LogChanges_LogsNothingWhenTheContentsAreTheSame()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { ["Wood"] = 10 };
            Dictionary<string, int> now = new Dictionary<string, int> { ["Wood"] = 10 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogChanges("piece_chest_wood", "Ragnar", before, now));

            Assert.Empty(lines);
        }

        [Fact]
        public void LogChanges_LogsAWholeChestTakenAsOneLinePerItem()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { ["Coins"] = 55, ["SwordBronze"] = 1 };

            List<string> lines = EventLines.Capture(
                () => ItemTracker.LogChanges("Player_tombstone", "Bjorn", before, new Dictionary<string, int>()));

            Assert.Equal(
                new[] { "Taken: Coins x55 from Player_tombstone by Bjorn", "Taken: SwordBronze x1 from Player_tombstone by Bjorn" },
                lines);
        }

        [Fact]
        public void LogObliterated_LogsOnlyTheItemsThatLeftNotWhatTheObliteratorMade()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { ["Wood"] = 5, ["Stone"] = 2 };
            Dictionary<string, int> now = new Dictionary<string, int> { ["Wood"] = 3, ["Coal"] = 10 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogObliterated("obliterator", "Bjorn", before, now));

            Assert.Equal(
                new[] { "Obliterated: Wood x2 in obliterator by Bjorn", "Obliterated: Stone x2 in obliterator by Bjorn" },
                lines);
        }

        [Fact]
        public void ItemList_JoinsItemsWithTheirCounts()
        {
            Dictionary<string, int> counts = new Dictionary<string, int> { ["Wood"] = 20, ["Stone"] = 3 };

            Assert.Equal("Wood x20, Stone x3", ItemTracker.ItemList(counts));
        }

        [Fact]
        public void ItemList_SaysNothingForAnEmptyChest()
        {
            Assert.Equal("nothing", ItemTracker.ItemList(new Dictionary<string, int>()));
        }
    }
}
