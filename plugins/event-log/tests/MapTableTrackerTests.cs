using System.Collections.Generic;
using System.IO;
using System.Linq;
using Xunit;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>Reading the map a map table keeps, and writing the file the dashboard shows explored squares and pins from.</summary>
    public class MapTableTrackerTests
    {
        /// <summary>Squares of the test area, west to east and south to north from square -2.</summary>
        private const int First = -2;

        /// <summary>Squares on a side of the test area.</summary>
        private const int Side = 4;

        private record Pin(string Name, float X, float Z, int Type, bool IsChecked);

        /// <summary>Returns map data as a table saves it: [pixels], then for version 2 and up the pins, compressed.</summary>
        private static byte[] MapData(int version, byte[] pixels, params Pin[] pins)
        {
            MemoryStream stream = new MemoryStream();
            using (BinaryWriter writer = new BinaryWriter(stream))
            {
                writer.Write(version);
                writer.Write(pixels.Length);
                writer.Write(pixels);
                if (version >= 2)
                {
                    writer.Write(pins.Length);
                    foreach (Pin pin in pins)
                    {
                        writer.Write(0L);
                        writer.Write(pin.Name);
                        writer.Write(pin.X);
                        writer.Write(0f);
                        writer.Write(pin.Z);
                        writer.Write(pin.Type);
                        writer.Write(pin.IsChecked);
                        if (version >= 3)
                        {
                            writer.Write(string.Empty);
                        }
                    }
                }
            }
            return Utils.Compress(stream.ToArray());
        }

        /// <summary>Returns a 4 by 4 pixel map with the pixels at [explored] (x, y) set.</summary>
        private static byte[] Pixels(params (int X, int Y)[] explored)
        {
            byte[] pixels = new byte[16];
            foreach ((int x, int y) in explored)
            {
                pixels[y * 4 + x] = 1;
            }
            return pixels;
        }

        [Fact]
        public void Read_MarksTheSquareEachExploredPixelsCenterFallsIn()
        {
            bool[] explored = new bool[Side * Side];

            // 16 meters a pixel on 32 meter squares: pixel 0 centers 24 m west and south of the middle, pixel 3 centers 24 m east and north.
            MapTableTracker.Read(MapData(1, Pixels((0, 0), (3, 3))), 16f, First, Side, explored, new Dictionary<string, string>());

            Assert.Equal(new[] { 1 * Side + 1, 2 * Side + 2 }, Enumerable.Range(0, explored.Length).Where(i => explored[i]).ToArray());
        }

        [Fact]
        public void Read_UsesThePixelsCenterNotItsCorner()
        {
            bool[] explored = new bool[Side * Side];

            // 64 meters a pixel: pixel 2 centers 32 m east of the middle, which is the start of square 1, and pixel 1 centers 32 m west, in square -1.
            MapTableTracker.Read(MapData(1, Pixels((1, 1), (2, 2))), 64f, First, Side, explored, new Dictionary<string, string>());

            Assert.Equal(new[] { 1 * Side + 1, 3 * Side + 3 }, Enumerable.Range(0, explored.Length).Where(i => explored[i]).ToArray());
        }

        [Fact]
        public void Read_IgnoresPixelsOutsideTheArea()
        {
            bool[] explored = new bool[Side * Side];

            // 64 meters a pixel puts pixel 3 in square 3, past the 4 squares from -2 that the area covers.
            MapTableTracker.Read(MapData(1, Pixels((3, 3))), 64f, First, Side, explored, new Dictionary<string, string>());

            Assert.DoesNotContain(true, explored);
        }

        [Theory]
        [InlineData(2)]
        [InlineData(3)]
        public void Read_ReadsPinsByPlaceFromVersion2On(int version)
        {
            Dictionary<string, string> pins = new Dictionary<string, string>();

            MapTableTracker.Read(
                MapData(version, Pixels(), new Pin("Home\nbase", 120.4f, -339.6f, 3, true), new Pin("Mine", 5f, 6f, 1, false)),
                16f, First, Side, new bool[Side * Side], pins);

            Assert.Equal("pin 120 -340 3 1 Home base", pins["120 -340"]);
            Assert.Equal("pin 5 6 1 0 Mine", pins["5 6"]);
        }

        [Fact]
        public void Read_KeepsOnePinPerPlaceAcrossTables()
        {
            Dictionary<string, string> pins = new Dictionary<string, string>();

            MapTableTracker.Read(MapData(2, Pixels(), new Pin("Old", 10f, 10f, 0, false)), 16f, First, Side, new bool[Side * Side], pins);
            MapTableTracker.Read(MapData(2, Pixels(), new Pin("New", 10f, 10f, 0, true)), 16f, First, Side, new bool[Side * Side], pins);

            Assert.Equal(new[] { "pin 10 10 0 1 New" }, pins.Values.ToArray());
        }

        [Fact]
        public void Write_WritesTheHeaderThenOneRowPerSquareNorthmostFirstThenThePins()
        {
            string path = Path.GetTempFileName();
            try
            {
                // 32 meters a pixel on a 2 by 2 map puts pixel (1, 1) in the square just northeast of the world's center.
                byte[] map = MapData(2, new byte[] { 0, 0, 0, 1 }, new Pin("Home", 10f, 20f, 3, false));

                MapTableTracker.Write(new List<byte[]> { map }, 32f, path);

                string[] lines = File.ReadAllLines(path);
                int first = int.Parse(lines[0].Substring("squareMeters 32 first ".Length));
                int side = -2 * first;
                Assert.Equal($"squareMeters 32 first {first}", lines[0]);
                Assert.Equal(1 + side + 1, lines.Length);
                Assert.Equal("pin 10 20 3 0 Home", lines[^1]);
                Assert.Equal(1, lines.Skip(1).Take(side).Sum(row => row.Count(letter => letter == '#')));
                // The square is column and row -first (squares east and north of the first square), and the rows are written northmost first.
                Assert.Equal('#', lines[1 + (side - 1 - -first)][-first]);
            }
            finally
            {
                File.Delete(path);
            }
        }
    }
}
