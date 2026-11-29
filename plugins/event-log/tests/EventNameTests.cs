using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>
    /// The other tests build their expected lines from <see cref="EventName"/>, so they pass when a word changes. This
    /// pins the words themselves, which the dashboard's patterns in packages/valheim-log/src/patterns.ts match. Change
    /// a word there and here together.
    /// </summary>
    public class EventNameTests
    {
        [Theory]
        [InlineData(EventName.Stored, "Stored")]
        [InlineData(EventName.Taken, "Taken")]
        [InlineData(EventName.Obliterated, "Obliterated")]
        [InlineData(EventName.Smelting, "Smelting")]
        [InlineData(EventName.Offered, "Offered")]
        [InlineData(EventName.ItemHung, "Item hung")]
        [InlineData(EventName.Cooked, "Cooked")]
        [InlineData(EventName.AteSomething, "Ate something")]
        [InlineData(EventName.Chat, "Chat")]
        [InlineData(EventName.PickedUp, "Picked up")]
        [InlineData(EventName.PickedUpAgain, "Picked up again")]
        public void EventName_IsTheWordTheDashboardReads(string name, string word)
        {
            Assert.Equal(word, name);
        }

        [Fact]
        public void LineWords_AreTheWordsTheDashboardReads()
        {
            Assert.Equal("nothing", LineWords.Nothing);
            Assert.Equal("on", LineWords.OnOff(true));
            Assert.Equal("off", LineWords.OnOff(false));
        }
    }
}
