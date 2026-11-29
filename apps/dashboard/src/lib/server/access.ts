import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { readConfig } from '#/lib/server/config';
import { FORWARDED_HEADER, LOCAL_HOSTNAMES, type AccessDecision } from '#/lib/server/models';

/** Password friends type, read once when the dashboard starts. */
export const configuredPassword = readConfig(process.env).password;

/** Returns the cookie value that proves someone typed [password]. It changes when the password does. */
export const passwordToken = (password: string): string =>
  createHmac('sha256', password).update('valheim-dashboard').digest('hex');

/** True when [typed] matches [secret]. Hashes keep the time the same whatever was typed, so it gives no hint. */
export const isSameSecret = (typed: string, secret: string): boolean =>
  timingSafeEqual(createHash('sha256').update(typed).digest(), createHash('sha256').update(secret).digest());

/** True when [request] was made on this PC: it names a local host and did not come through the tunnel. */
export const isLocalRequest = (request: Request): boolean => {
  const hostname = new URL(`http://${request.headers.get('host') ?? ''}`).hostname;
  return LOCAL_HOSTNAMES.includes(hostname) && !request.headers.has(FORWARDED_HEADER);
};

/**
 * Returns why [request] may not change the server's settings, or null when it may. Only a request made on this PC may:
 * a friend with the password can read the dashboard, but must not be able to make themselves an admin. The request must
 * also be JSON, which a web page on another site can't send without the browser asking first, and must come from this
 * dashboard's own address when it names one.
 */
export const changeRefusal = (request: Request, origin: string): { status: number; text: string } | null => {
  if (!isLocalRequest(request)) {
    return { status: 403, text: 'Admins can only be changed on the server PC.' };
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return { status: 415, text: 'Send JSON.' };
  }
  const from = request.headers.get('origin');
  if (from !== null && from !== origin) {
    return { status: 403, text: 'Admins can only be changed from the dashboard page.' };
  }
  return null;
};

/**
 * Decides whether [request] may see the dashboard. Requests made on this PC, such as the updater's, need no
 * password. Requests through the tunnel need the cookie set by the password page, holding [cookieToken].
 */
export const checkAccess = (request: Request, password: string | null, cookieToken: string | undefined): AccessDecision => {
  if (isLocalRequest(request)) {
    return 'allowed';
  }
  if (password === null) {
    return 'refused';
  }
  return cookieToken !== undefined && isSameSecret(cookieToken, passwordToken(password)) ? 'allowed' : 'needsPassword';
};
