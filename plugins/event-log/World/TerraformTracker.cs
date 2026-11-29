using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ValheimDashboard.EventLog
{
    /// <summary>
    /// Logs the ground players shape with the hoe or the cultivator, such as raising ground or paving a road, which can
    /// cost items. The shape's own object is gone before it reaches the server. Every piece a player places plays the swing of the tool in
    /// their hand on every game through the server, so each swing is one placement. A cultivator swing that planted a
    /// crop left a plant, which <see cref="WorldScanner"/> logs. Which shape it was comes from the call that asks the
    /// game running the ground to change it, which the server passes on when the player does not run it, or else from
    /// the size of the last change the ground near the player saved.
    /// </summary>
    internal static class TerraformTracker
    {
        /// <summary>Hash of the call that plays an animation on every player's game.</summary>
        private static readonly int SetTriggerHash = "SetTrigger".GetStableHashCode();

        /// <summary>Hash of the call a player sends to change ground another player's game runs.</summary>
        private static readonly int ApplyOperationHash = "ApplyOperation".GetStableHashCode();

        /// <summary>Seconds a swing waits before it is logged, so the plant it may have placed reaches the server first.</summary>
        private const float SwingWaitSeconds = 1f;

        /// <summary>Seconds a shape asked for through the server names the swings of the player who asked.</summary>
        private const float AskedSeconds = 10f;

        /// <summary>Farthest a player stands from ground they shape, in meters, with room for a large shape.</summary>
        private const float ReachMeters = 40f;

        /// <summary>
        /// Shapes each tool places, by the tool's item prefab hash: the tool's swing animation and, for each shape, its
        /// piece name, its size and its settings as the change call carries them. Read from the game's items once.
        /// </summary>
        private static Dictionary<int, (string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes)> tools;

        /// <summary>Swings of a shaping tool not logged yet: who, with which tool, where and when.</summary>
        private static readonly List<(string Player, int Tool, Vector3 Position, float Time)> Swings =
            new List<(string Player, int Tool, Vector3 Position, float Time)>();

        /// <summary>Plants each player placed that no cultivator swing used up yet, by character name.</summary>
        private static readonly Dictionary<string, int> Plants = new Dictionary<string, int>();

        /// <summary>Last shape each player asked for through the server, and when, by character name.</summary>
        private static readonly Dictionary<string, (string Piece, float Time)> AskedShapes = new Dictionary<string, (string Piece, float Time)>();

        /// <summary>Ground that saved a change since the last scan, by object ID, with the data revision the scan saw.</summary>
        private static readonly Dictionary<ZDOID, uint> GroundRevisions = new Dictionary<ZDOID, uint>();

        /// <summary>Ground whose data changed during the scan in progress.</summary>
        private static readonly List<ZDO> ChangedGround = new List<ZDO>();

        /// <summary>Notes a swing of a shaping tool, or the shape a player asked another game to make, when [data] is such a call.</summary>
        public static void Read(ZRoutedRpc.RoutedRPCData data)
        {
            if (data.m_methodHash != SetTriggerHash && data.m_methodHash != ApplyOperationHash || ObjectDB.instance == null)
            {
                return;
            }
            tools ??= ReadTools();
            ZPackage parameters = new ZPackage(data.m_parameters.GetArray());
            if (data.m_methodHash == ApplyOperationHash)
            {
                NoteAskedShape(Names.Peer(data.m_senderPeerID), parameters.ReadPackage());
                return;
            }
            ZDO player = ZDOMan.instance.GetZDO(data.m_targetZDO);
            int tool = player == null || !Names.Has<Player>(player) ? 0 : player.GetInt(ZDOVars.s_rightItem);
            if (tools.TryGetValue(tool, out (string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes) known) && parameters.ReadString() == known.Swing)
            {
                Swings.Add((player.GetString(ZDOVars.s_playerName, Names.UnknownPlayer), tool, player.GetPosition(), Time.time));
            }
        }

        /// <summary>Notes a plant [player] placed, which a cultivator swing of theirs made.</summary>
        public static void Planted(string player)
        {
            Plants.TryGetValue(player, out int count);
            Plants[player] = count + 1;
        }

        /// <summary>Notes ground [zdo] whose saved shape changed since the last scan.</summary>
        public static void See(ZDO zdo)
        {
            if (!Names.Has<TerrainComp>(zdo))
            {
                return;
            }
            bool isKnown = GroundRevisions.TryGetValue(zdo.m_uid, out uint revision);
            if (isKnown && revision != zdo.DataRevision)
            {
                ChangedGround.Add(zdo);
            }
            GroundRevisions[zdo.m_uid] = zdo.DataRevision;
        }

        /// <summary>Forgets ground [uid] when the server destroys it.</summary>
        public static void Forget(ZDOID uid)
        {
            GroundRevisions.Remove(uid);
        }

        /// <summary>
        /// Logs the shapes each player placed with the swings that waited long enough, after each scan, one line per
        /// player and shape, for example <c>Terrain: raise x3 by Ragnar</c>.
        /// </summary>
        public static void AfterScan()
        {
            Dictionary<(string Player, string Piece), int> shaped = new Dictionary<(string Player, string Piece), int>();
            foreach ((string Player, int Tool, Vector3 Position, float Time) swing in Swings.ToArray())
            {
                if (Time.time - swing.Time < SwingWaitSeconds)
                {
                    continue;
                }
                Swings.Remove(swing);
                if (Plants.TryGetValue(swing.Player, out int plants) && plants > 0)
                {
                    Plants[swing.Player] = plants - 1;
                    continue;
                }
                string piece = ShapeOf(swing.Player, tools[swing.Tool].Shapes, swing.Position);
                if (piece != null)
                {
                    shaped.TryGetValue((swing.Player, piece), out int count);
                    shaped[(swing.Player, piece)] = count + 1;
                }
            }
            foreach (KeyValuePair<(string Player, string Piece), int> shape in shaped)
            {
                GameEventLog.Write($"Terrain: {shape.Key.Piece} x{shape.Value} by {shape.Key.Player}");
            }
            ChangedGround.Clear();
            Plants.Clear();
        }

        /// <summary>
        /// Returns the shape [player] placed with a tool that places [shapes], standing at [position]: the one they asked
        /// another game for lately, or else the one whose size matches the last change of the ground near them, or the
        /// tool's only shape. Null when none fits.
        /// </summary>
        private static string ShapeOf(string player, List<(string Piece, float Radius, byte[] Settings)> shapes, Vector3 position)
        {
            if (AskedShapes.TryGetValue(player, out (string Piece, float Time) asked) && Time.time - asked.Time <= AskedSeconds && shapes.Exists(shape => shape.Piece == asked.Piece))
            {
                return asked.Piece;
            }
            foreach (ZDO ground in ChangedGround)
            {
                (Vector3 Point, float Radius)? last = LastChangeOf(ground);
                if (last != null && Vector3.Distance(last.Value.Point, position) <= ReachMeters)
                {
                    return ClosestRadius(shapes, last.Value.Radius);
                }
            }
            return shapes.Count == 1 ? shapes[0].Piece : null;
        }

        /// <summary>Returns the shape of [shapes] whose size is closest to [radius].</summary>
        internal static string ClosestRadius(List<(string Piece, float Radius, byte[] Settings)> shapes, float radius)
        {
            (string Piece, float Radius, byte[] Settings) closest = shapes[0];
            foreach ((string Piece, float Radius, byte[] Settings) shape in shapes)
            {
                if (Mathf.Abs(shape.Radius - radius) < Mathf.Abs(closest.Radius - radius))
                {
                    closest = shape;
                }
            }
            return closest.Piece;
        }

        /// <summary>
        /// Returns where the last change of [ground] was and how big it was, read from the head of its saved shape, or
        /// null when it has none.
        /// </summary>
        private static (Vector3 Point, float Radius)? LastChangeOf(ZDO ground)
        {
            byte[] data = ground.GetByteArray(ZDOVars.s_TCData);
            if (data == null)
            {
                return null;
            }
            ZPackage shape = new ZPackage(Utils.Decompress(data));
            shape.ReadInt();
            shape.ReadInt();
            return (shape.ReadVector3(), shape.ReadSingle());
        }

        /// <summary>Notes the shape [player] asked for in [operation]: where, then the settings of the shape.</summary>
        private static void NoteAskedShape(string player, ZPackage operation)
        {
            operation.ReadVector3();
            byte[] all = operation.GetArray();
            int start = operation.GetPos();
            foreach ((string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes) tool in tools.Values)
            {
                foreach ((string Piece, float Radius, byte[] Settings) shape in tool.Shapes)
                {
                    if (all.Length - start == shape.Settings.Length && IsSame(all, start, shape.Settings))
                    {
                        AskedShapes[player] = (shape.Piece, Time.time);
                        return;
                    }
                }
            }
        }

        /// <summary>Returns true when [all] from [start] on holds the same bytes as [part].</summary>
        private static bool IsSame(byte[] all, int start, byte[] part)
        {
            for (int i = 0; i < part.Length; i++)
            {
                if (all[start + i] != part[i])
                {
                    return false;
                }
            }
            return true;
        }

        /// <summary>Returns each tool that places shapes, by its item prefab hash, with its swing and its shapes.</summary>
        private static Dictionary<int, (string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes)> ReadTools()
        {
            Dictionary<int, (string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes)> found =
                new Dictionary<int, (string Swing, List<(string Piece, float Radius, byte[] Settings)> Shapes)>();
            foreach (GameObject prefab in ObjectDB.instance.m_items)
            {
                ItemDrop.ItemData.SharedData item = prefab.GetComponent<ItemDrop>()?.m_itemData.m_shared;
                List<(string Piece, float Radius, byte[] Settings)> shapes = new List<(string Piece, float Radius, byte[] Settings)>();
                foreach (GameObject piece in item?.m_buildPieces == null ? new List<GameObject>() : item.m_buildPieces.m_pieces)
                {
                    TerrainOp shape = piece == null ? null : piece.GetComponent<TerrainOp>();
                    if (shape != null)
                    {
                        ZPackage settings = new ZPackage();
                        shape.m_settings.Serialize(settings, piece);
                        shapes.Add((piece.name, shape.GetRadius(), settings.GetArray()));
                    }
                }
                if (shapes.Count > 0 && item.m_attack != null)
                {
                    found[prefab.name.GetStableHashCode()] = (item.m_attack.m_attackAnimation, shapes);
                }
            }
            return found;
        }
    }
}
