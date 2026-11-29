using System;
using System.Collections.Generic;

namespace ValheimDashboard.EventLog.Tests
{
    /// <summary>Collects the event lines the plugin writes while an action runs, instead of the game's log.</summary>
    internal static class EventLines
    {
        /// <summary>Name of the xUnit collection for tests that capture lines. Its tests run one at a time, since the capture is shared.</summary>
        public const string Collection = "Event lines";

        /// <summary>Returns every line [action] writes to the event log.</summary>
        public static List<string> Capture(Action action)
        {
            List<string> lines = new List<string>();
            GameEventLog.Output = lines.Add;
            try
            {
                action();
            }
            finally
            {
                GameEventLog.Output = null;
            }
            return lines;
        }
    }
}
