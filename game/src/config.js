// Garden ladder: every garden is wider, thornier, or stingier with tools
// than the one before it, so the hedge maze keeps asking new questions.
export const LEVELS = [
  { name: 'First Sprouts', cols: 9, rows: 7, loops: 2, thorns: 1, compass: 2, shears: 1 },
  { name: 'Clover Corners', cols: 11, rows: 7, loops: 3, thorns: 2, compass: 2, shears: 1 },
  { name: 'The Bee Detour', cols: 11, rows: 9, loops: 3, thorns: 3, compass: 2, shears: 1 },
  { name: 'Bramble Bend', cols: 13, rows: 9, loops: 4, thorns: 4, compass: 2, shears: 1 },
  { name: 'Sunseed Hollow', cols: 13, rows: 11, loops: 4, thorns: 5, compass: 2, shears: 2 },
  { name: 'The Long Trellis', cols: 15, rows: 11, loops: 5, thorns: 6, compass: 1, shears: 2 },
  { name: 'Thornwick Rows', cols: 15, rows: 11, loops: 5, thorns: 8, compass: 1, shears: 2 },
  { name: 'Fountain Approach', cols: 17, rows: 11, loops: 6, thorns: 9, compass: 1, shears: 2 },
  { name: 'The Gardener’s Knot', cols: 17, rows: 13, loops: 6, thorns: 10, compass: 1, shears: 2 },
  { name: 'Moonpetal Maze', cols: 19, rows: 13, loops: 7, thorns: 12, compass: 1, shears: 2 },
  { name: 'The Deep Hedge', cols: 19, rows: 15, loops: 8, thorns: 14, compass: 1, shears: 3 },
  { name: 'Heart of the Garden', cols: 21, rows: 15, loops: 9, thorns: 16, compass: 1, shears: 3 },
];

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export const THORN_PENALTY_SECONDS = 3;
export const SEEDS_PER_GARDEN = 3;
export const BEST_TIMES_KEY = 'sunseed-hedge-maze-best-times';

export const PALETTE = {
  path: '#f6e7c8',
  pathExplored: '#f7d488',
  pathSeen: '#f3e2ba',
  hedgeDark: '#1f5c3d',
  hedge: '#2e7d4f',
  hedgeLight: '#46a35e',
  hedgeLeaf: '#6fbf73',
  flowerPink: '#ff8fab',
  flowerWhite: '#fff6e5',
  coral: '#ff7a59',
  gold: '#ffc94d',
  brass: '#c98a2d',
  water: '#39b8c4',
  waterDeep: '#1d7f96',
  stone: '#cfc4a5',
  ink: '#17352e',
};
