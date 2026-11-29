using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>
    /// What the terrain file and the map table file share. The dashboard reads both by the first line, and finds a
    /// square by the number of the first one, so a different size or edge would put every square in the wrong place.
    /// </summary>
    public class MapGridTests
    {
        [Fact]
        public void Header_GivesTheSquareSizeAndTheFirstSquare()
        {
            Assert.Equal("squareMeters 32 first -329\n", MapGrid.Header(-329));
        }

        [Fact]
        public void FirstSquare_IsTheSquareAtTheWorldsWestAndSouthEdge()
        {
            // The world is 10500 meters from its center to its edge: 328.125 squares of 32 meters, so square -329 is the last that touches it.
            Assert.Equal(-329, MapGrid.FirstSquare());
        }
    }
}
