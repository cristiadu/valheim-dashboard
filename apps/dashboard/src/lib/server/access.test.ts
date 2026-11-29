import { describe, expect, it } from 'vitest';

import { changeRefusal, checkAccess, clientIpOf, isSameSecret, ownerTokenOf, ownerVerdict, passwordToken } from '#/lib/server/access';
import type { OwnerSettings } from '#/lib/server/models';
import { requestTo, TUNNEL_HOST } from '#/lib/test-common';

/** Cookie value for the password `skol`. */
const SKOL_TOKEN = '368a3b15864d6e32f5c02567aadc497bdec1974f47625a426a7031a9f315f67b';

/** Header zrok adds with the friend's address. */
const FORWARDED = { 'x-forwarded-for': '203.0.113.7' };

describe('passwordToken', () => {
  it('gives the same cookie value for the same password', () => {
    // GIVEN the password skol
    const password = 'skol';

    // WHEN its token is made
    const token = passwordToken(password);

    // THEN it is the known value
    expect(token).toBe(SKOL_TOKEN);
  });

  it('gives another value when the password changes', () => {
    // GIVEN a new password
    const password = 'skol2';

    // WHEN its token is made
    const token = passwordToken(password);

    // THEN the old cookie no longer matches
    expect(token).not.toBe(SKOL_TOKEN);
  });
});

describe('isSameSecret', () => {
  it('matches the same text', () => {
    // GIVEN / WHEN the right password is compared
    const isRight = isSameSecret('skol', 'skol');

    // THEN it matches
    expect(isRight).toBe(true);
  });

  it('does not match other text, even a longer one', () => {
    // GIVEN / WHEN a wrong password is compared
    const isRight = isSameSecret('skol!', 'skol');

    // THEN it does not match
    expect(isRight).toBe(false);
  });
});

describe('changeRefusal', () => {
  /** Header of a JSON request. */
  const JSON_BODY = { 'content-type': 'application/json' };

  /** The dashboard's address on this PC. */
  const ORIGIN = 'http://localhost:3000';

  /** The owner's settings in these tests: password ownerpass, from the address 198.51.100.4. */
  const OWNER: OwnerSettings = { password: 'ownerpass', ip: '198.51.100.4' };

  /** Cookie the owner's browser holds after typing ownerpass. */
  const OWNER_TOKEN = ownerTokenOf('ownerpass');

  /** Headers of the owner's browser over the tunnel, from the owner's address. */
  const OWNER_FORWARDED = { 'x-forwarded-for': '198.51.100.4' };

  it('lets the page on this PC change the settings, with no owner sign-in', () => {
    // GIVEN a JSON request made on this PC from the dashboard's own page
    const request = requestTo('localhost:3000', { ...JSON_BODY, origin: ORIGIN });

    // WHEN it is checked
    const refusal = changeRefusal(request, ORIGIN, OWNER, undefined);

    // THEN it may
    expect(refusal).toBeNull();
  });

  it('lets the owner change settings over the tunnel, with the owner password and from the owner IP', () => {
    // GIVEN the owner's JSON request through the tunnel, with the owner cookie
    const request = requestTo(TUNNEL_HOST, { ...JSON_BODY, ...OWNER_FORWARDED });

    // WHEN it is checked
    const refusal = changeRefusal(request, `https://${TUNNEL_HOST}`, OWNER, OWNER_TOKEN);

    // THEN it may
    expect(refusal).toBeNull();
  });

  it('refuses the owner cookie from any other address, since the cookie alone is not enough', () => {
    // GIVEN the owner's cookie, sent from a friend's address
    const request = requestTo(TUNNEL_HOST, { ...JSON_BODY, 'x-forwarded-for': '203.0.113.7' });

    // WHEN it is checked
    const refusal = changeRefusal(request, `https://${TUNNEL_HOST}`, OWNER, OWNER_TOKEN);

    // THEN it is refused as forbidden
    expect(refusal?.status).toBe(403);
  });

  it('refuses the owner address without the owner password, since the address alone is not enough', () => {
    // GIVEN the owner's address and no owner cookie
    const request = requestTo(TUNNEL_HOST, { ...JSON_BODY, ...OWNER_FORWARDED });

    // WHEN it is checked
    const refusal = changeRefusal(request, `https://${TUNNEL_HOST}`, OWNER, undefined);

    // THEN it is refused as forbidden
    expect(refusal?.status).toBe(403);
  });

  it('refuses everyone over the tunnel when no owner password or IP is set', () => {
    // GIVEN the owner's cookie and address, but the owner settings are not configured
    const request = requestTo(TUNNEL_HOST, { ...JSON_BODY, ...OWNER_FORWARDED });

    // WHEN it is checked with no owner password and no IP
    const refusal = changeRefusal(request, `https://${TUNNEL_HOST}`, { password: null, ip: null }, OWNER_TOKEN);

    // THEN it is refused as forbidden
    expect(refusal?.status).toBe(403);
  });

  it('refuses a request that claims to be local but came through the tunnel', () => {
    // GIVEN a tunnel request whose host says localhost
    const request = requestTo('localhost:3000', { ...JSON_BODY, ...FORWARDED });

    // WHEN it is checked
    const refusal = changeRefusal(request, ORIGIN, OWNER, undefined);

    // THEN it is refused as forbidden
    expect(refusal?.status).toBe(403);
  });

  it('refuses a page on another site that reaches this PC', () => {
    // GIVEN a local request sent by a web page from another address
    const request = requestTo('localhost:3000', { ...JSON_BODY, origin: 'https://example.com' });

    // WHEN it is checked
    const refusal = changeRefusal(request, ORIGIN, OWNER, undefined);

    // THEN it is refused as forbidden
    expect(refusal?.status).toBe(403);
  });

  it('refuses a request that is not JSON', () => {
    // GIVEN a local request sent as plain text, which any page can send without asking the browser first
    const request = requestTo('localhost:3000', { 'content-type': 'text/plain' });

    // WHEN it is checked
    const refusal = changeRefusal(request, ORIGIN, OWNER, undefined);

    // THEN it is refused as an unsupported type
    expect(refusal?.status).toBe(415);
  });
});

describe('clientIpOf', () => {
  it('takes the last address the tunnel added, not one a visitor sent ahead of it', () => {
    // GIVEN a visitor who claims to be the owner, with the tunnel's entry after the claim
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '198.51.100.4, 203.0.113.7' });

    // WHEN the address is read
    const ip = clientIpOf(request);

    // THEN it is the tunnel's entry, which is the friend's
    expect(ip).toBe('203.0.113.7');
  });

  it('skips the inside address zrok adds after the visitor, as in the real log', () => {
    // GIVEN the header as zrok sends it: the visitor, then zrok's inside address
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '38.172.237.44, 10.42.0.47' });

    // WHEN the address is read
    const ip = clientIpOf(request);

    // THEN it is the visitor's
    expect(ip).toBe('38.172.237.44');
  });

  it('still ignores an address a visitor claims ahead of the real one and the inside one', () => {
    // GIVEN a visitor who claims to be the owner, then the tunnel's entries
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '198.51.100.4, 203.0.113.7, 10.42.0.47' });

    // WHEN the address is read
    const ip = clientIpOf(request);

    // THEN it is the real visitor's, not the claim
    expect(ip).toBe('203.0.113.7');
  });

  it('gives nothing when every address is an inside one', () => {
    // GIVEN a header with only private addresses
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '10.0.0.5, 192.168.1.9, 172.20.0.1' });

    // WHEN the address is read
    const ip = clientIpOf(request);

    // THEN there is no visitor address to trust
    expect(ip).toBeNull();
  });

  it('does not treat a public address that starts like a private range as private', () => {
    // GIVEN a visitor whose address starts with 172.32, just outside the private range
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '172.32.1.1, 10.42.0.47' });

    // WHEN the address is read
    const ip = clientIpOf(request);

    // THEN it is that address
    expect(ip).toBe('172.32.1.1');
  });
});

describe('ownerVerdict', () => {
  /** The owner's settings in these tests: password ownerpass, from the address 198.51.100.4. */
  const OWNER: OwnerSettings = { password: 'ownerpass', ip: '198.51.100.4' };

  /** Cookie the owner's browser holds after typing ownerpass. */
  const OWNER_TOKEN = ownerTokenOf('ownerpass');

  it('says local for a request made on this PC', () => {
    // GIVEN a request made on this PC, with no owner sign-in
    const request = requestTo('localhost:3000');

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, OWNER, undefined);

    // THEN it is local
    expect(verdict).toBe('local');
  });

  it('says owner for the owner password and the owner IP', () => {
    // GIVEN the owner's cookie, sent from the owner's address
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '198.51.100.4' });

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, OWNER, OWNER_TOKEN);

    // THEN it is owner
    expect(verdict).toBe('owner');
  });

  it('says wrong-ip when the owner cookie comes from another address', () => {
    // GIVEN the owner's cookie, sent from an address that is not the owner's
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '203.0.113.7' });

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, OWNER, OWNER_TOKEN);

    // THEN it is wrong-ip
    expect(verdict).toBe('wrong-ip');
  });

  it('says wrong-ip when the tunnel sends no address at all', () => {
    // GIVEN the owner's cookie on a request whose host is the tunnel's but with no forwarded address
    const request = requestTo(TUNNEL_HOST);

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, OWNER, OWNER_TOKEN);

    // THEN it is wrong-ip, since there is no address to match
    expect(verdict).toBe('wrong-ip');
  });

  it('says not-signed-in without the owner cookie', () => {
    // GIVEN the owner's address and no cookie
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '198.51.100.4' });

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, OWNER, undefined);

    // THEN it is not-signed-in
    expect(verdict).toBe('not-signed-in');
  });

  it('says no-owner-settings when the owner file has no password or IP', () => {
    // GIVEN a tunnel request when nothing is set
    const request = requestTo(TUNNEL_HOST, { 'x-forwarded-for': '198.51.100.4' });

    // WHEN the verdict is made
    const verdict = ownerVerdict(request, { password: null, ip: null }, OWNER_TOKEN);

    // THEN it is no-owner-settings
    expect(verdict).toBe('no-owner-settings');
  });
});

describe('checkAccess', () => {
  it('lets requests made on this PC in without a password', () => {
    // GIVEN the updater asking for the status on this PC
    const request = requestTo('localhost:3000');

    // WHEN access is checked
    const access = checkAccess(request, 'skol', undefined);

    // THEN it is allowed
    expect(access).toBe('allowed');
  });

  it('lets local requests in when no password is set', () => {
    // GIVEN a request to 127.0.0.1 and no password
    const request = requestTo('127.0.0.1:3000');

    // WHEN access is checked
    const access = checkAccess(request, null, undefined);

    // THEN it is allowed
    expect(access).toBe('allowed');
  });

  it('asks for the password when a forwarded request claims to be local', () => {
    // GIVEN a tunnel request whose host says localhost
    const request = requestTo('localhost:3000', FORWARDED);

    // WHEN access is checked
    const access = checkAccess(request, 'skol', undefined);

    // THEN the password is needed
    expect(access).toBe('needsPassword');
  });

  it('turns tunnel requests away when no password is set', () => {
    // GIVEN a friend coming through zrok and no password
    const request = requestTo(TUNNEL_HOST, FORWARDED);

    // WHEN access is checked
    const access = checkAccess(request, null, SKOL_TOKEN);

    // THEN it is refused
    expect(access).toBe('refused');
  });

  it('asks for the password on a first visit', () => {
    // GIVEN a friend with no cookie yet
    const request = requestTo(TUNNEL_HOST, FORWARDED);

    // WHEN access is checked
    const access = checkAccess(request, 'skol', undefined);

    // THEN the password is needed
    expect(access).toBe('needsPassword');
  });

  it('asks again after the password changed', () => {
    // GIVEN a friend whose cookie is for the old password
    const request = requestTo(TUNNEL_HOST, FORWARDED);

    // WHEN access is checked with a new password
    const access = checkAccess(request, 'skol2', SKOL_TOKEN);

    // THEN the password is needed
    expect(access).toBe('needsPassword');
  });

  it('lets a friend in with the cookie from the password page', () => {
    // GIVEN a friend who typed the right password before
    const request = requestTo(TUNNEL_HOST, FORWARDED);

    // WHEN access is checked
    const access = checkAccess(request, 'skol', SKOL_TOKEN);

    // THEN it is allowed
    expect(access).toBe('allowed');
  });
});
