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
            Dictionary<string, int> before = new Dictionary<string, int> { [Sample.Wood] = 10, [Sample.RawMeat] = 3, [Sample.Stone] = 2 };
            Dictionary<string, int> now = new Dictionary<string, int> { [Sample.Wood] = 16, [Sample.Stone] = 2, [Sample.Coal] = 4 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogChanges(Sample.Chest, Sample.Ragnar, before, now));

            Assert.Equal(
                new[]
                {
                    $"{EventName.Stored}: {Sample.Wood} x6 in {Sample.Chest} by {Sample.Ragnar}",
                    $"{EventName.Stored}: {Sample.Coal} x4 in {Sample.Chest} by {Sample.Ragnar}",
                    $"{EventName.Taken}: {Sample.RawMeat} x3 from {Sample.Chest} by {Sample.Ragnar}",
                },
                lines);
        }

        [Fact]
        public void LogChanges_LogsNothingWhenTheContentsAreTheSame()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { [Sample.Wood] = 10 };
            Dictionary<string, int> now = new Dictionary<string, int> { [Sample.Wood] = 10 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogChanges(Sample.Chest, Sample.Ragnar, before, now));

            Assert.Empty(lines);
        }

        [Fact]
        public void LogChanges_LogsAWholeChestTakenAsOneLinePerItem()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { [Sample.Coins] = 55, [Sample.SwordBronze] = 1 };

            List<string> lines = EventLines.Capture(
                () => ItemTracker.LogChanges(Sample.Tombstone, Sample.Bjorn, before, new Dictionary<string, int>()));

            Assert.Equal(
                new[]
                {
                    $"{EventName.Taken}: {Sample.Coins} x55 from {Sample.Tombstone} by {Sample.Bjorn}",
                    $"{EventName.Taken}: {Sample.SwordBronze} x1 from {Sample.Tombstone} by {Sample.Bjorn}",
                },
                lines);
        }

        [Fact]
        public void LogObliterated_LogsOnlyTheItemsThatLeftNotWhatTheObliteratorMade()
        {
            Dictionary<string, int> before = new Dictionary<string, int> { [Sample.Wood] = 5, [Sample.Stone] = 2 };
            Dictionary<string, int> now = new Dictionary<string, int> { [Sample.Wood] = 3, [Sample.Coal] = 10 };

            List<string> lines = EventLines.Capture(() => ItemTracker.LogObliterated(Sample.Obliterator, Sample.Bjorn, before, now));

            Assert.Equal(
                new[]
                {
                    $"{EventName.Obliterated}: {Sample.Wood} x2 in {Sample.Obliterator} by {Sample.Bjorn}",
                    $"{EventName.Obliterated}: {Sample.Stone} x2 in {Sample.Obliterator} by {Sample.Bjorn}",
                },
                lines);
        }

        [Fact]
        public void ItemList_JoinsItemsWithTheirCounts()
        {
            Dictionary<string, int> counts = new Dictionary<string, int> { [Sample.Wood] = 20, [Sample.Stone] = 3 };

            Assert.Equal($"{Sample.Wood} x20, {Sample.Stone} x3", ItemTracker.ItemList(counts));
        }

        [Fact]
        public void ItemList_SaysNothingForAnEmptyChest()
        {
            Assert.Equal(LineWords.Nothing, ItemTracker.ItemList(new Dictionary<string, int>()));
        }
    }
}
