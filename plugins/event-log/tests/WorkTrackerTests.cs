using System.Collections.Generic;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>How the plugin tells what a smelter or kiln was given, from the queue it held before and the one it holds now.</summary>
    public class WorkTrackerTests
    {
        [Fact]
        public void IsPrefix_IsTrueWhenTheOldQueueLeadsTheNewOne()
        {
            Assert.True(WorkTracker.IsPrefix(
                new List<string> { Sample.CopperOre, Sample.TinOre },
                0,
                new List<string> { Sample.CopperOre, Sample.TinOre, Sample.Coal }));
        }

        [Fact]
        public void IsPrefix_IsFalseWhenTheOldQueueIsLongerOrDiffers()
        {
            Assert.False(WorkTracker.IsPrefix(
                new List<string> { Sample.CopperOre, Sample.TinOre }, 0, new List<string> { Sample.CopperOre }));
            Assert.False(WorkTracker.IsPrefix(
                new List<string> { Sample.CopperOre, Sample.TinOre }, 0, new List<string> { Sample.CopperOre, Sample.Coal }));
        }

        [Fact]
        public void AddedTo_CountsOnlyWhatWasQueuedAfterTheStationProcessedItsFront()
        {
            List<string> before = new List<string> { Sample.CopperOre, Sample.CopperOre };
            List<string> now = new List<string> { Sample.CopperOre, Sample.TinOre, Sample.TinOre };

            Assert.Equal(new Dictionary<string, int> { [Sample.TinOre] = 2 }, WorkTracker.AddedTo(before, now));
        }

        [Fact]
        public void AddedTo_CountsTheWholeQueueWhenTheStationEmptiedItself()
        {
            Assert.Equal(
                new Dictionary<string, int> { [Sample.TinOre] = 1 },
                WorkTracker.AddedTo(new List<string> { Sample.CopperOre }, new List<string> { Sample.TinOre }));
        }

        [Fact]
        public void AddedTo_CountsNothingWhenNothingWasAdded()
        {
            List<string> queue = new List<string> { Sample.CopperOre, Sample.TinOre };

            Assert.Empty(WorkTracker.AddedTo(queue, new List<string>(queue)));
        }

        [Fact]
        public void AddedTo_CountsItemsAddedToAQueueThatStartedEmpty()
        {
            Assert.Equal(
                new Dictionary<string, int> { [Sample.Coal] = 2, [Sample.CopperOre] = 1 },
                WorkTracker.AddedTo(new List<string>(), new List<string> { Sample.Coal, Sample.CopperOre, Sample.Coal }));
        }
    }
}
