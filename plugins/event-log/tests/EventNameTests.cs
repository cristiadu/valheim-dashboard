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
        [InlineData(EventName.Chat, "Chat")]
        [InlineData(EventName.AteSomething, "Ate something")]
        [InlineData(EventName.Ate, "Ate")]
        [InlineData(EventName.Feasted, "Feasted")]
        [InlineData(EventName.Ping, "Ping")]
        [InlineData(EventName.PvPTurned, "PvP turned")]
        [InlineData(EventName.WentToBed, "Went to bed")]
        [InlineData(EventName.AreaEntered, "Area entered")]
        [InlineData(EventName.Position, "Position")]
        [InlineData(EventName.PlayerDied, "Player died")]
        [InlineData(EventName.CloseCall, "Close call")]
        [InlineData(EventName.Teleported, "Teleported")]
        [InlineData(EventName.Gear, "Gear")]
        [InlineData(EventName.Wearing, "Wearing")]
        [InlineData(EventName.LocationRevealed, "Location revealed")]
        [InlineData(EventName.PowerUsed, "Power used")]
        [InlineData(EventName.Crafting, "Crafting")]
        [InlineData(EventName.Emote, "Emote")]
        [InlineData(EventName.Riding, "Riding")]
        [InlineData(EventName.Saddled, "Saddled")]
        [InlineData(EventName.TameFollowing, "Tame following")]
        [InlineData(EventName.PullingCart, "Pulling cart")]
        [InlineData(EventName.PlaceFound, "Place found")]
        [InlineData(EventName.Sailing, "Sailing")]
        [InlineData(EventName.Moves, "Moves")]
        [InlineData(EventName.Stored, "Stored")]
        [InlineData(EventName.Taken, "Taken")]
        [InlineData(EventName.Obliterated, "Obliterated")]
        [InlineData(EventName.Smelting, "Smelting")]
        [InlineData(EventName.Offered, "Offered")]
        [InlineData(EventName.ItemHung, "Item hung")]
        [InlineData(EventName.PickedUp, "Picked up")]
        [InlineData(EventName.PickedUpAgain, "Picked up again")]
        [InlineData(EventName.Dropped, "Dropped")]
        [InlineData(EventName.Harvested, "Harvested")]
        [InlineData(EventName.Made, "Made")]
        [InlineData(EventName.Upgraded, "Upgraded")]
        [InlineData(EventName.Shot, "Shot")]
        [InlineData(EventName.Loaded, "Loaded")]
        [InlineData(EventName.TreeCut, "Tree cut")]
        [InlineData(EventName.RockMined, "Rock mined")]
        [InlineData(EventName.BaitUsed, "Bait used")]
        [InlineData(EventName.SignWritten, "Sign written")]
        [InlineData(EventName.Cooking, "Cooking")]
        [InlineData(EventName.Cooked, "Cooked")]
        [InlineData(EventName.Burnt, "Burnt")]
        [InlineData(EventName.Fermenting, "Fermenting")]
        [InlineData(EventName.MeadReady, "Mead ready")]
        [InlineData(EventName.MeadTapped, "Mead tapped")]
        [InlineData(EventName.Chest, "Chest")]
        [InlineData(EventName.ChestRemoved, "Chest removed")]
        [InlineData(EventName.ChestLabel, "Chest label")]
        [InlineData(EventName.ChestUnlabeled, "Chest unlabeled")]
        [InlineData(EventName.Tombstone, "Tombstone")]
        [InlineData(EventName.TombstoneGone, "Tombstone gone")]
        [InlineData(EventName.BedClaimed, "Bed claimed")]
        [InlineData(EventName.PortalNamed, "Portal named")]
        [InlineData(EventName.WardTurned, "Ward turned")]
        [InlineData(EventName.WardAccessGiven, "Ward access given")]
        [InlineData(EventName.WardAccessRemoved, "Ward access removed")]
        [InlineData(EventName.Fueled, "Fueled")]
        [InlineData(EventName.Repaired, "Repaired")]
        [InlineData(EventName.MapShared, "Map shared")]
        [InlineData(EventName.CreatureKilled, "Creature killed")]
        [InlineData(EventName.Tamed, "Tamed")]
        [InlineData(EventName.TameBorn, "Tame born")]
        [InlineData(EventName.TameGrewUp, "Tame grew up")]
        [InlineData(EventName.TameDied, "Tame died")]
        [InlineData(EventName.PetNamed, "Pet named")]
        [InlineData(EventName.BossHurt, "Boss hurt")]
        [InlineData(EventName.BossDefeated, "Boss defeated")]
        [InlineData(EventName.Leviathan, "Leviathan")]
        [InlineData(EventName.LeviathanGone, "Leviathan gone")]
        [InlineData(EventName.PieceBuilt, "Piece built")]
        [InlineData(EventName.Planted, "Planted")]
        [InlineData(EventName.PieceDestroyed, "Piece destroyed")]
        [InlineData(EventName.BossSummoned, "Boss summoned")]
        [InlineData(EventName.DayStarted, "Day started")]
        [InlineData(EventName.GlobalKeySet, "Global key set")]
        [InlineData(EventName.GlobalKeyRemoved, "Global key removed")]
        [InlineData(EventName.RaidEnded, "Raid ended")]
        [InlineData(EventName.Terrain, "Terrain")]
        [InlineData(EventName.TerrainWritten, "Terrain written")]
        [InlineData(EventName.MapTableWritten, "Map table written")]
        [InlineData(EventName.ItemStacksWritten, "Item stacks written")]
        [InlineData(EventName.PieceCostsWritten, "Piece costs written")]
        [InlineData(EventName.CraftCostsWritten, "Craft costs written")]
        [InlineData(EventName.FoodsWritten, "Foods written")]
        [InlineData(EventName.FireFuelsWritten, "Fire fuels written")]
        [InlineData(EventName.GameNamesWritten, "Game names written")]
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
