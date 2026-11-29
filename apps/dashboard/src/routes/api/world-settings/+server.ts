import { json, text, type RequestEvent } from '@sveltejs/kit';

import { worldSettingsOf } from '#/lib/models/world-settings';
import { changeRefusal, configuredOwner, isOwnerRequest } from '#/lib/server/access';
import { OWNER_COOKIE } from '#/lib/server/models';
import { saveWorldSettings, SettingsUnavailable, worldSettingsView } from '#/lib/server/settings-apply';

/** The page's answer for a missing start file, which is the dashboard's setup and not the visitor's fault. */
const unavailable = (error: unknown): Response | null =>
  error instanceof SettingsUnavailable ? text(error.message, { status: 503 }) : null;

/** Returns the world settings the server will use the next time it starts. */
export const GET = async ({ request, cookies }: RequestEvent): Promise<Response> => {
  try {
    return json(await worldSettingsView(isOwnerRequest(request, configuredOwner, cookies.get(OWNER_COOKIE)), null));
  } catch (error) {
    const response = unavailable(error);
    if (response !== null) {
      return response;
    }
    throw error;
  }
};

/** Saves world settings into the start file. Only the owner may. The server restarts for them only when nobody is online. */
export const PUT = async ({ request, url, cookies }: RequestEvent): Promise<Response> => {
  const refusal = changeRefusal(request, url.origin, configuredOwner, cookies.get(OWNER_COOKIE));
  if (refusal !== null) {
    return text(refusal.text, { status: refusal.status });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const settings = worldSettingsOf(body);
  if (settings === null) {
    return text('Those are not world settings the server accepts. There is no day-only option.', { status: 400 });
  }
  try {
    return json(await saveWorldSettings(settings, true));
  } catch (error) {
    const response = unavailable(error);
    if (response !== null) {
      return response;
    }
    if (error instanceof Error && error.message.includes('valheim_server')) {
      return text(error.message, { status: 422 });
    }
    throw error;
  }
};
