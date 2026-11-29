using System.Collections.Generic;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>How the plugin picks which ground shape a player placed from the size of the change.</summary>
    public class TerraformTrackerTests
    {
        private static readonly List<(string Piece, float Radius, byte[] Settings)> Shapes = new List<(string Piece, float Radius, byte[] Settings)>
        {
            (Sample.RaiseShape, 4f, new byte[0]),
            (Sample.LevelShape, 2f, new byte[0]),
            (Sample.PavedRoadShape, 3f, new byte[0]),
        };

        [Theory]
        [InlineData(4.1f, Sample.RaiseShape)]
        [InlineData(1.5f, Sample.LevelShape)]
        [InlineData(3.2f, Sample.PavedRoadShape)]
        public void ClosestRadius_PicksTheShapeWhoseSizeIsClosest(float radius, string expected)
        {
            Assert.Equal(expected, TerraformTracker.ClosestRadius(Shapes, radius));
        }

        [Fact]
        public void ClosestRadius_PicksTheFirstShapeWhenTwoAreEquallyClose()
        {
            Assert.Equal(Sample.LevelShape, TerraformTracker.ClosestRadius(
                new List<(string Piece, float Radius, byte[] Settings)> { (Sample.LevelShape, 2f, new byte[0]), (Sample.RaiseShape, 4f, new byte[0]) },
                3f));
        }
    }
}
