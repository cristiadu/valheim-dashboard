using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Writes what the map tables hold to a file next to the server's log whenever one changes: every map square any
    /// table shows as explored, and the pins on them. A table keeps the map players added to it in its own data, which
    /// the server holds even with nobody near. Reading it is slow, so it runs off the game's thread.
    /// </summary>
    internal static class MapTableTracker
    {
        /// <summary>Side of one map square, in meters. Matches the terrain file and the dashboard's explored squares.</summary>
        private const int SquareMeters = 32;

        /// <summary>Meters one pixel of the game's map covers, when the server has no map of its own to ask.</summary>
        private const float DefaultPixelMeters = 12f;

        /// <summary>Letter for a square a table shows as explored.</summary>
        private const char ExploredLetter = '#';

        /// <summary>Letter for a square no table shows as explored.</summary>
        private const char HiddenLetter = '.';

        /// <summary>Data of each map table at the last scan, by object ID.</summary>
        private static readonly Dictionary<ZDOID, byte[]> Maps = new Dictionary<ZDOID, byte[]>();

        /// <summary>True when a table changed since the file was last written.</summary>
        private static bool isChanged;

        /// <summary>File being written off the game's thread, with its path, or null.</summary>
        private static Task<string> writing;

        /// <summary>Notes map table [zdo] when its map changed since the last scan.</summary>
        public static void See(ZDO zdo)
        {
            if (!Names.Has<MapTable>(zdo))
            {
                return;
            }
            byte[] data = zdo.GetByteArray(ZDOVars.s_data);
            if (data != null && (!Maps.TryGetValue(zdo.m_uid, out byte[] before) || before != data))
            {
                Maps[zdo.m_uid] = data;
                isChanged = true;
            }
        }

        /// <summary>Forgets map table [uid] when the server destroys it.</summary>
        public static void Forget(ZDOID uid)
        {
            isChanged |= Maps.Remove(uid);
        }

        /// <summary>
        /// Logs the file written since the last scan, and starts writing it again when a table changed and no write is
        /// running, after each scan.
        /// </summary>
        public static void AfterScan()
        {
            string logPath = Application.consoleLogPath;
            if (writing != null && writing.IsCompleted)
            {
                if (writing.Exception == null)
                {
                    GameEventLog.Write($"{EventName.MapTableWritten}: {writing.Result}");
                }
                writing = null;
            }
            if (!isChanged || writing != null || ZNet.instance == null || string.IsNullOrEmpty(logPath))
            {
                return;
            }
            isChanged = false;
            List<byte[]> maps = new List<byte[]>(Maps.Values);
            float pixelMeters = Minimap.instance != null ? Minimap.instance.m_pixelSize : DefaultPixelMeters;
            string path = Path.Combine(Path.GetDirectoryName(logPath), $"map-table-{ZNet.instance.GetWorldName()}.txt");
            writing = Task.Run(() => Write(maps, pixelMeters, path));
        }

        /// <summary>
        /// Writes the squares and pins of [maps], each pixel [pixelMeters] wide, to [path], and returns the path. The first
        /// line matches the terrain file's; each line after it is one row of squares from west to east, northmost row
        /// first, then one line per pin: <c>pin x z type checked name</c>.
        /// </summary>
        internal static string Write(List<byte[]> maps, float pixelMeters, string path)
        {
            int first = -Mathf.CeilToInt(WorldGenerator.waterEdge / SquareMeters);
            int side = -2 * first;
            bool[] explored = new bool[side * side];
            Dictionary<string, string> pins = new Dictionary<string, string>();
            foreach (byte[] map in maps)
            {
                Read(map, pixelMeters, first, side, explored, pins);
            }
            StringBuilder text = new StringBuilder($"squareMeters {SquareMeters} first {first}\n");
            for (int row = side - 1; row >= 0; row--)
            {
                for (int column = 0; column < side; column++)
                {
                    text.Append(explored[row * side + column] ? ExploredLetter : HiddenLetter);
                }
                text.Append('\n');
            }
            foreach (string pin in pins.Values)
            {
                text.Append(pin).Append('\n');
            }
            File.WriteAllText(path, text.ToString());
            return path;
        }

        /// <summary>
        /// Marks in [explored] each square of [side] by [side], starting at square [first], that table data [map] shows as
        /// explored, and adds its pins to [pins] by place. A pixel marks the square its center falls in.
        /// </summary>
        internal static void Read(byte[] map, float pixelMeters, int first, int side, bool[] explored, Dictionary<string, string> pins)
        {
            using BinaryReader reader = new BinaryReader(new MemoryStream(Utils.Decompress(map)));
            int version = reader.ReadInt32();
            int count = reader.ReadInt32();
            int size = (int)Math.Round(Math.Sqrt(count));
            byte[] pixels = reader.ReadBytes(count);
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    if (pixels[y * size + x] == 0)
                    {
                        continue;
                    }
                    int column = Mathf.FloorToInt((x - size / 2 + 0.5f) * pixelMeters / SquareMeters) - first;
                    int row = Mathf.FloorToInt((y - size / 2 + 0.5f) * pixelMeters / SquareMeters) - first;
                    if (column >= 0 && column < side && row >= 0 && row < side)
                    {
                        explored[row * side + column] = true;
                    }
                }
            }
            if (version < 2)
            {
                return;
            }
            int pinCount = reader.ReadInt32();
            for (int i = 0; i < pinCount; i++)
            {
                reader.ReadInt64();
                string name = reader.ReadString().Replace('\n', ' ');
                float pinX = reader.ReadSingle();
                reader.ReadSingle();
                float pinZ = reader.ReadSingle();
                int type = reader.ReadInt32();
                bool isChecked = reader.ReadBoolean();
                if (version >= 3)
                {
                    reader.ReadString();
                }
                string place = $"{Mathf.RoundToInt(pinX)} {Mathf.RoundToInt(pinZ)}";
                pins[place] = $"pin {place} {type} {(isChecked ? 1 : 0)} {name}";
            }
        }
    }
}
