import { readFile } from 'node:fs/promises';

import { exploredSquares, squareOf } from '#/lib/map';
import type { Snapshot } from '#/lib/models/snapshot';
import {
  MAP_TABLE_EXPLORED,
  MAP_TABLE_PIN_PREFIX,
  type ServerState,
  TERRAIN_HEADER_PATTERN,
  type Terrain,
} from '#/lib/server/models';

/** Reads the plugin's terrain file [text]: a header with the westmost square, then one row of letters per line. */
export const terrainOf = (text: string): Terrain => {
  const [header, ...rows] = text.split(/\r?\n/);
  const groups = TERRAIN_HEADER_PATTERN.exec(header ?? '')?.groups;
  if (groups === undefined) {
    throw new Error(`The terrain file starts with "${header}", not "squareMeters <meters> first <square>".`);
  }
  return { first: Number(groups.first), rows: rows.filter((row) => row.length > 0) };
};

/** Returns the `x,z` squares the plugin's map table file [text] shows as explored, leaving its pins out. */
export const tableSquaresOf = (text: string): string[] => {
  const grid = text
    .split(/\r?\n/)
    .filter((line) => !line.startsWith(MAP_TABLE_PIN_PREFIX))
    .join('\n');
  const { first, rows } = terrainOf(grid);
  return rows.flatMap((letters, index) =>
    [...letters].flatMap((letter, offset) => (letter === MAP_TABLE_EXPLORED ? [`${first + offset},${-first - 1 - index}`] : [])),
  );
};

/** Reads the terrain file at [path]. */
export const readTerrain = async (path: string): Promise<Terrain> => terrainOf(await readFile(path, 'utf8'));

/** Returns the terrain letter of the square with [key], such as `3,-11`, or null when [terrain] has none there. */
const terrainLetter = (terrain: Terrain, key: string): string | null => {
  const [column, row] = squareOf(key);
  const letter = terrain.rows[-terrain.first - 1 - row]?.[column - terrain.first];
  return letter === undefined ? null : letter;
};

/** Adds the terrain letter of the explored square [key] to [snapshot], when [terrain] is known and has one. */
export const addTerrainOf = (snapshot: Snapshot, terrain: Terrain | null, key: string): void => {
  const letter = terrain === null ? null : terrainLetter(terrain, key);
  if (letter !== null) {
    snapshot.terrain[key] = letter;
  }
};

/** Keeps the map table squares [squares] in [state] and adds the terrain letter of each. */
export const setTableExplored = (state: ServerState, squares: string[]): void => {
  state.snapshot.tableExplored = squares;
  for (const key of squares) {
    addTerrainOf(state.snapshot, state.terrain, key);
  }
};

/** Keeps [terrain] in [state] and adds its letter for every square explored so far. */
export const setTerrain = (state: ServerState, terrain: Terrain): void => {
  state.terrain = terrain;
  for (const key of exploredSquares(state.snapshot)) {
    addTerrainOf(state.snapshot, terrain, key);
  }
};
