import { describe, expect, it } from 'vitest';

import { type Terrain } from '#/lib/server/models';
import { tableSquaresOf, terrainOf } from '#/lib/server/terrain';

describe('terrainOf', () => {
  it('reads the westmost square and the rows, with Windows line ends', () => {
    // GIVEN a terrain file of two by two squares
    const text = 'squareMeters 32 first -1\r\nMB\r\n~S\r\n';

    // WHEN it is read
    const terrain = terrainOf(text);

    // THEN the rows come northmost first
    expect(terrain).toEqual({ first: -1, rows: ['MB', '~S'] });
  });

  it('refuses a file without the header', () => {
    // GIVEN a file that starts with a row
    const text = 'MB\n~S\n';

    // WHEN it is read
    const read = (): Terrain => terrainOf(text);

    // THEN it says what the first line should be
    expect(read).toThrow('The terrain file starts with "MB", not "squareMeters <meters> first <square>".');
  });
});

describe('tableSquaresOf', () => {
  it('reads the squares a map table shows as explored, leaving its pins out', () => {
    // GIVEN a map table file of two by two squares with the northwest and southeast ones explored, and one pin
    const text = 'squareMeters 32 first -1\n#.\n.#\npin 120 -340 3 0 Home\n';

    // WHEN it is read
    const squares = tableSquaresOf(text);

    // THEN the northwest square is -1,0 and the southeast one 0,-1
    expect(squares).toEqual(['-1,0', '0,-1']);
  });
});
