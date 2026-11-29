using UnityEngine;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    public class NamesTests
    {
        [Fact]
        public void Character_ReturnsTheLearnedCharacterName()
        {
            Names.CharacterNames[1001L] = Sample.Thor;
            try
            {
                Assert.Equal(Sample.Thor, Names.Character(1001L));
            }
            finally
            {
                Names.CharacterNames.Remove(1001L);
            }
        }

        [Fact]
        public void Character_FallsBackToUnknownPlayerForAnUnknownOrBlankName()
        {
            Names.CharacterNames[1002L] = string.Empty;
            try
            {
                Assert.Equal(Names.UnknownPlayer, Names.Character(1002L));
                Assert.Equal(Names.UnknownPlayer, Names.Character(1003L));
            }
            finally
            {
                Names.CharacterNames.Remove(1002L);
            }
        }

        [Fact]
        public void MapPosition_RoundsToWholeMetersEastThenNorth()
        {
            Assert.Equal("1235 -567", Names.MapPosition(new Vector3(1234.6f, 80f, -566.8f)));
        }
    }
}
