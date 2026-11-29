/** A player the server has seen, who can be made an admin. */
export type KnownPlayer = {
  /** Platform ID the game's lists use, for example `Steam_76561198000000001`. */
  steamId: string;
  /** Steam profile name, from the server's player history. Null when the log never gave it. */
  steamName: string | null;
  /** Character they played most recently, or null when they are in the player history but never joined while this dashboard read the logs. */
  character: string | null;
};

/** One ID in the server's admin list. */
export type AdminEntry = {
  /** Platform ID as written in the list, for example `Steam_76561198000000001`. */
  steamId: string;
  /** Steam profile name when the server knows the player, otherwise null. */
  steamName: string | null;
  /** Character they played most recently, when known. */
  character: string | null;
};

/** What the admins panel shows. */
export type AdminsView = {
  /** Everyone in the server's admin list. */
  admins: AdminEntry[];
  /** Players the server has seen who are not admins yet. Only they can be added. */
  candidates: KnownPlayer[];
  /** True when this request may change the list: only requests made on the server PC may. */
  canEdit: boolean;
};

/** What a request to add or remove an admin carries. */
export type AdminChange = {
  /** Platform ID to add or remove. */
  steamId: string;
};
