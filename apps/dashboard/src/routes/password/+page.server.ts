import { setTimeout } from 'node:timers/promises';

import { fail, redirect, type Cookies } from '@sveltejs/kit';

import { configuredOwner, configuredPassword, isSameSecret, ownerTokenOf, passwordToken } from '#/lib/server/access';
import { OWNER_COOKIE, PASSWORD_COOKIE, PASSWORD_COOKIE_SECONDS, WRONG_PASSWORD_DELAY_MS } from '#/lib/server/models';

/** Only addresses on this site, so a link cannot send a friend elsewhere. */
const nextPath = (url: URL): string => {
  const next = url.searchParams.get('next') ?? '/';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
};

/** Remembers a signed-in cookie for 30 days, readable only by the site. */
const remember = (cookies: Cookies, name: string, value: string): void => {
  cookies.set(name, value, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: PASSWORD_COOKIE_SECONDS });
};

export const actions = {
  /** Checks the typed server password and goes back to the page the friend wanted. */
  password: async ({ request, cookies, url }) => {
    const typed = String((await request.formData()).get('password') ?? '');
    if (configuredPassword === null || !isSameSecret(typed, configuredPassword)) {
      await setTimeout(WRONG_PASSWORD_DELAY_MS);
      return fail(401, { isWrong: true });
    }
    remember(cookies, PASSWORD_COOKIE, passwordToken(configuredPassword));
    redirect(303, nextPath(url));
  },

  /**
   * Checks the owner password. The owner also has to browse from the owner's IP to change anything, see `isOwnerRequest`,
   * so this only remembers that the owner typed the password.
   */
  owner: async ({ request, cookies, url }) => {
    const typed = String((await request.formData()).get('ownerPassword') ?? '');
    if (configuredOwner.password === null || !isSameSecret(typed, configuredOwner.password)) {
      await setTimeout(WRONG_PASSWORD_DELAY_MS);
      return fail(401, { isWrongOwner: true });
    }
    remember(cookies, OWNER_COOKIE, ownerTokenOf(configuredOwner.password));
    redirect(303, nextPath(url));
  },
};
