import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { readConfig } from '#/lib/server/config';
import { type AccessDecision, FORWARDED_HEADER, LOCAL_HOSTNAMES, type OwnerSettings, type OwnerVerdict } from '#/lib/server/models';
import { readOwnerSettings } from '#/lib/server/owner';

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

/** Owner settings from the owner file next to the log, read once when the dashboard starts. */
export const configuredOwner: OwnerSettings = readOwnerSettings(readConfig(process.env).logFile);

/** Returns the cookie value that proves the owner typed [ownerPassword]. Different from the friends' cookie. */
export const ownerTokenOf = (ownerPassword: string): string =>
  createHmac('sha256', ownerPassword).update('valheim-dashboard-owner').digest('hex');

/**
 * Returns the address the visitor came from as the tunnel reports it. The tunnel adds its entry last in `X-Forwarded-For`,
 * so that is the last one, since anything a visitor sent ahead of it is theirs to make up. Null when there is none.
 */
export const clientIpOf = (request: Request): string | null => {
  const forwarded = request.headers.get(FORWARDED_HEADER);
  return forwarded === null ? null : (forwarded.split(',').at(-1)?.trim() ?? null);
};

/**
 * Says whether [request] counts as the owner's and, when it does not, why not. The owner both typed the owner password
 * (the [cookieToken] holds it) and comes from the owner's IP address. Friends with the server password are neither.
 */
export const ownerVerdict = (request: Request, owner: OwnerSettings, cookieToken: string | undefined): OwnerVerdict => {
  if (isLocalRequest(request)) {
    return 'local';
  }
  if (owner.password === null || owner.ip === null) {
    return 'no-owner-settings';
  }
  if (cookieToken === undefined || !isSameSecret(cookieToken, ownerTokenOf(owner.password))) {
    return 'not-signed-in';
  }
  return clientIpOf(request) === owner.ip ? 'owner' : 'wrong-ip';
};

/** True when [request] may change admins and settings: it is made on this PC or it is the owner's, see [ownerVerdict]. */
export const isOwnerRequest = (request: Request, owner: OwnerSettings, cookieToken: string | undefined): boolean => {
  const verdict = ownerVerdict(request, owner, cookieToken);
  return verdict === 'local' || verdict === 'owner';
};

/**
 * Returns why [request] may not change admins or settings, or null when it may. Only the owner may, see [isOwnerRequest].
 * The request must also be JSON, which a web page on another site can't send without the browser asking first, and must
 * come from this dashboard's own address when it names one.
 */
export const changeRefusal = (
  request: Request,
  origin: string,
  owner: OwnerSettings,
  cookieToken: string | undefined,
): { status: number; text: string } | null => {
  if (!isOwnerRequest(request, owner, cookieToken)) {
    return { status: 403, text: 'Only the owner can change admins and settings.' };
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
