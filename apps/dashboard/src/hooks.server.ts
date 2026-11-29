import type { RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

import { PASSWORD_PATH } from '#/lib/models/app';
import { checkAccess, configuredOwner, configuredPassword, ownerVerdict } from '#/lib/server/access';
import { compressed } from '#/lib/server/compression';
import { startIconDownload } from '#/lib/server/icons';
import { FORWARDED_HEADER, NO_PASSWORD_SET_TEXT, OWNER_COOKIE, PASSWORD_COOKIE, PASSWORD_NEEDED_TEXT } from '#/lib/server/models';
import { logRequest } from '#/lib/server/request-log';

/** Downloads any missing item icons when the dashboard starts. */
export const init: ServerInit = () => {
  startIconDownload();
};

/** Header of a plain text answer. */
const TEXT_HEADERS = { 'content-type': 'text/plain; charset=utf-8' };

/** Answers [event]: serves it, sends it to the password page, or turns it away, as the password rules say. */
const answer = async (event: RequestEvent, resolve: Parameters<Handle>[0]['resolve']): Promise<Response> => {
  const { pathname, search } = event.url;
  const access = checkAccess(event.request, configuredPassword, event.cookies.get(PASSWORD_COOKIE));
  if (access === 'refused') {
    return new Response(NO_PASSWORD_SET_TEXT, { status: 403, headers: TEXT_HEADERS });
  }
  if (access === 'allowed' || pathname === PASSWORD_PATH) {
    return compressed(event.request, await resolve(event));
  }
  if (pathname.startsWith('/api/')) {
    return new Response(PASSWORD_NEEDED_TEXT, { status: 401, headers: TEXT_HEADERS });
  }
  return new Response(null, { status: 303, headers: { location: `${PASSWORD_PATH}?next=${encodeURIComponent(pathname + search)}` } });
};

/** Sends friends from outside this PC to the password page until they type it, compresses pages, and logs each request. */
export const handle: Handle = async ({ event, resolve }) => {
  const startedAt = Date.now();
  const response = await answer(event, resolve);
  logRequest({
    at: new Date(),
    method: event.request.method,
    pathname: event.url.pathname,
    search: event.url.search,
    status: response.status,
    durationMs: Date.now() - startedAt,
    forwardedFor: event.request.headers.get(FORWARDED_HEADER),
    verdict: ownerVerdict(event.request, configuredOwner, event.cookies.get(OWNER_COOKIE)),
  });
  return response;
};
