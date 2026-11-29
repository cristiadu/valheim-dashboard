import { describe, expect, it } from 'vitest';

import { requestLogLine, type RequestLogEntry } from '#/lib/server/request-log';

/** A request for the admin list from the owner, answered at 11:17:05 local time on 2026-11-29. */
const ENTRY: RequestLogEntry = {
  at: new Date(2026, 10, 29, 11, 17, 5),
  method: 'GET',
  pathname: '/api/admins',
  search: '',
  status: 200,
  durationMs: 3,
  forwardedFor: '198.51.100.4',
  verdict: 'wrong-ip',
};

describe('requestLogLine', () => {
  it('says when, what, how it went, who from and whether they counted as the owner', () => {
    // GIVEN a request for the admin list
    const entry = ENTRY;

    // WHEN its line is made
    const line = requestLogLine(entry);

    // THEN it has the time, request, status, duration, address and owner verdict
    expect(line).toBe('2026-11-29 11:17:05 GET /api/admins 200 3ms from=198.51.100.4 owner=wrong-ip');
  });

  it('keeps the query, such as which form action ran', () => {
    // GIVEN the owner sign-in on the password page
    const entry: RequestLogEntry = { ...ENTRY, method: 'POST', pathname: '/password', search: '?/owner', status: 303 };

    // WHEN its line is made
    const line = requestLogLine(entry);

    // THEN the action is in it
    expect(line).toContain('POST /password?/owner 303');
  });

  it('says this PC when the request came with no forwarded address', () => {
    // GIVEN a request made on this PC
    const entry: RequestLogEntry = { ...ENTRY, forwardedFor: null, verdict: 'local' };

    // WHEN its line is made
    const line = requestLogLine(entry);

    // THEN it says so
    expect(line).toContain('from=this PC owner=local');
  });

  it('leaves the owner verdict off pages that do not care', () => {
    // GIVEN a request for the front page
    const entry: RequestLogEntry = { ...ENTRY, pathname: '/' };

    // WHEN its line is made
    const line = requestLogLine(entry);

    // THEN there is no owner part
    expect(line).not.toContain('owner=');
  });

  it('leaves out the files and streams the browser fetches by the dozen', () => {
    // GIVEN requests for a script, an icon, the favicon and the live stream
    const paths = ['/_app/immutable/entry/app.js', '/icons/adze.png', '/favicon.ico', '/api/stream'];

    // WHEN their lines are made
    const lines = paths.map((pathname) => requestLogLine({ ...ENTRY, pathname }));

    // THEN none is logged
    expect(lines).toEqual([null, null, null, null]);
  });

  it('cuts and cleans a forwarded address a visitor made up', () => {
    // GIVEN a header with a control character and far too much text
    const entry: RequestLogEntry = { ...ENTRY, forwardedFor: `1.2.3.4\u0007${'x'.repeat(500)}` };

    // WHEN its line is made
    const line = requestLogLine(entry) ?? '';

    // THEN the control character is gone and the address is cut to 100 characters
    expect(line).toContain(`from=1.2.3.4?${'x'.repeat(92)} `);
    expect(line).not.toContain('\u0007');
  });
});
