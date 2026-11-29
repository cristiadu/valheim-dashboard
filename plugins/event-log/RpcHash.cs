namespace ValheimDashboard.EventLog
{
    /// <summary>Hashes of the game's calls that more than one tracker reads.</summary>
    internal static class RpcHash
    {
        /// <summary>Hash of the call that plays an animation, such as a swing or an attack, on every player's game.</summary>
        public static readonly int SetTrigger = "SetTrigger".GetStableHashCode();

        /// <summary>Hash of the call a player sends to hit a tree, a rock, a creature or another object.</summary>
        public static readonly int Damage = "RPC_Damage".GetStableHashCode();
    }
}
