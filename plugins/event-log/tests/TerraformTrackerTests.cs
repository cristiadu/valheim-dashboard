using System.Collections.Generic;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>How the plugin picks which ground shape a player placed from the size of the change.</summary>
    public class TerraformTrackerTests
    {
        private static readonly List<(string Piece, float Radius, byte[] Settings)> Shapes = new List<(string Piece, float Radius, byte[] Settings)>
        {
            ("raise", 4f, new byte[0]),
            ("level", 2f, new byte[0]),
            ("paved_road", 3f, new byte[0]),
        };

        [Theory]
        [InlineData(4.1f, "raise")]
        [InlineData(1.5f, "level")]
        [InlineData(3.2f, "paved_road")]
        public void ClosestRadius_PicksTheShapeWhoseSizeIsClosest(float radius, string expected)
        {
            Assert.Equal(expected, TerraformTracker.ClosestRadius(Shapes, radius));
        }

        [Fact]
        public void ClosestRadius_PicksTheFirstShapeWhenTwoAreEquallyClose()
        {
            Assert.Equal("level", TerraformTracker.ClosestRadius(
                new List<(string Piece, float Radius, byte[] Settings)> { ("level", 2f, new byte[0]), ("raise", 4f, new byte[0]) },
                3f));
        }
    }
}
