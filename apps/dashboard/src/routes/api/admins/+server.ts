import { json, text, type RequestEvent } from '@sveltejs/kit';

import type { AdminChange, AdminsView } from '#/lib/models/admins';
import { changeRefusal, isLocalRequest } from '#/lib/server/access';
import { addAdmin, adminIdsOf, adminsView, knownPlayersOf, readAdminList, removeAdmin } from '#/lib/server/admins';
import { currentServer } from '#/lib/server/live';

/** Returns the admins panel's data: the server's admin list, the players who can be added, and whether this request may change it. */
const viewFor = async (request: Request): Promise<AdminsView> => {
  const { folder, sessionState } = await currentServer();
  return adminsView(adminIdsOf(await readAdminList(folder)), knownPlayersOf(sessionState), isLocalRequest(request));
};

/** Reads the player to change from the request's JSON, or null when it has none. */
const steamIdOf = async (request: Request): Promise<string | null> => {
  try {
    const { steamId } = (await request.json()) as Partial<AdminChange>;
    return typeof steamId === 'string' ? steamId : null;
  } catch {
    return null;
  }
};

/** Returns the admin list and who can be added. */
export const GET = async ({ request }: RequestEvent): Promise<Response> => json(await viewFor(request));

/** Makes a player the server has seen an admin. */
export const POST = async ({ request, url }: RequestEvent): Promise<Response> => {
  const refusal = changeRefusal(request, url.origin);
  if (refusal !== null) {
    return text(refusal.text, { status: refusal.status });
  }
  const steamId = await steamIdOf(request);
  if (steamId === null) {
    return text('Say which player with { "steamId": "Steam_..." }.', { status: 400 });
  }
  const { folder, sessionState } = await currentServer();
  if ((await addAdmin(folder, knownPlayersOf(sessionState), steamId)) === 'unknownPlayer') {
    return text('Only players who have been on the server can be admins.', { status: 422 });
  }
  return json(await viewFor(request));
};

/** Takes an admin off the list. */
export const DELETE = async ({ request, url }: RequestEvent): Promise<Response> => {
  const refusal = changeRefusal(request, url.origin);
  if (refusal !== null) {
    return text(refusal.text, { status: refusal.status });
  }
  const steamId = await steamIdOf(request);
  if (steamId === null) {
    return text('Say which player with { "steamId": "Steam_..." }.', { status: 400 });
  }
  const { folder } = await currentServer();
  await removeAdmin(folder, steamId);
  return json(await viewFor(request));
};
