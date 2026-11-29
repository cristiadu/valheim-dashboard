using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// The grid of map squares that the terrain file and the map table file both write, one letter per square. The
    /// dashboard reads both files by the first line, <c>squareMeters 32 first -314</c>.
    /// </summary>
    internal static class MapGrid
    {
        /// <summary>Side of one map square, in meters. Matches the dashboard's explored squares.</summary>
        public const int SquareMeters = 32;

        /// <summary>Distance from the world's center to its outer edge, in meters.</summary>
        public const float WorldRadiusMeters = WorldGenerator.waterEdge;

        /// <summary>Returns the number of the westmost and southmost square, which the world's edge decides.</summary>
        public static int FirstSquare()
        {
            return -Mathf.CeilToInt(WorldRadiusMeters / SquareMeters);
        }

        /// <summary>Returns the first line of a grid file, with the square size and the number of the first square [first].</summary>
        public static string Header(int first)
        {
            return $"squareMeters {SquareMeters} first {first}\n";
        }
    }
}
