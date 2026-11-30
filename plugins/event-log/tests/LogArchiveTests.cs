using System.IO;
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

        [Fact]
        public void ReadWritten_StopsAtTheFirstEmptyByte()
        {
            // A server that started while the old one was still shutting down finds its log stretched with empty bytes.
            byte[] log = Bytes("first\n", new byte[10], "old run last line\n");

            using (MemoryStream stream = new MemoryStream(log))
            {
                Assert.Equal("first\n", Encoding.UTF8.GetString(LogArchive.ReadWritten(stream, 0)));
            }
        }

        [Fact]
        public void ReadWritten_StartsAtTheOffset()
        {
            byte[] log = Bytes("first\nsecond\n", new byte[10]);

            using (MemoryStream stream = new MemoryStream(log))
            {
                Assert.Equal("second\n", Encoding.UTF8.GetString(LogArchive.ReadWritten(stream, "first\n".Length)));
            }
        }

        [Fact]
        public void ReadWritten_ReturnsNothingWhileOnlyEmptyBytesFollow()
        {
            byte[] log = Bytes("first\n", new byte[10]);

            using (MemoryStream stream = new MemoryStream(log))
            {
                Assert.Empty(LogArchive.ReadWritten(stream, "first\n".Length));
            }
        }

        [Fact]
        public void ReadWritten_ReadsMoreThanOneChunk()
        {
            byte[] log = new byte[200000];
            for (int i = 0; i < log.Length; i++)
            {
                log[i] = (byte)'a';
            }

            using (MemoryStream stream = new MemoryStream(log))
            {
                Assert.Equal(log.Length, LogArchive.ReadWritten(stream, 0).Length);
            }
        }

        /// <summary>Joins text and raw bytes into one byte array, in order.</summary>
        private static byte[] Bytes(params object[] parts)
        {
            using (MemoryStream joined = new MemoryStream())
            {
                foreach (object part in parts)
                {
                    byte[] bytes = part is string text ? Encoding.UTF8.GetBytes(text) : (byte[])part;
                    joined.Write(bytes, 0, bytes.Length);
                }
                return joined.ToArray();
            }
        }
    }
}
