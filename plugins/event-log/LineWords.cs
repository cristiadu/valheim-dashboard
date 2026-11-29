namespace ValheimDashboard.EventLog
{
    /// <summary>Words that fill event lines in more than one place.</summary>
    internal static class LineWords
    {
        /// <summary>Text for an empty list, such as a chest with no items or a character who wears nothing.</summary>
        public const string Nothing = "nothing";

        /// <summary>Returns <c>on</c> or <c>off</c> for [isOn], as in <c>PvP turned on</c>.</summary>
        public static string OnOff(bool isOn)
        {
            return isOn ? "on" : "off";
        }
    }
}
