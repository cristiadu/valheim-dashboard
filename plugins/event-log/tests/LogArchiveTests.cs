using System.Text;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    public class LogArchiveTests
    {
        [Fact]
        public void RunKeyOf_NamesTheRunByItsFirstTimestampedLine()
        {
            byte[] log = Encoding.UTF8.GetBytes(
                "Starting server\n10/30/2026 15:43:44: Valheim version 0.220.4\n10/30/2026 15:44:00: Joined\n");

            Assert.Equal("20261030-154344", LogArchive.RunKeyOf(log));
        }

        [Fact]
        public void RunKeyOf_ReturnsNullUntilALineHasATimestamp()
        {
            byte[] log = Encoding.UTF8.GetBytes("Starting server\nLoading world\n");

            Assert.Null(LogArchive.RunKeyOf(log));
        }

        [Fact]
        public void RunKeyOf_IgnoresLinesWithoutTheServerTimestampSeparator()
        {
            byte[] log = Encoding.UTF8.GetBytes("10/30/2026 15:43:44 no colon here\n");

            Assert.Null(LogArchive.RunKeyOf(log));
        }
    }
}
