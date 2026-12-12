import { DIRECTIONS, SEEDS_PER_GARDEN } from './config.js';
import { makeRandom, shuffleWith } from './random.js';
import { cellKey, distanceMap, findPath, openNeighbours } from './pathfind.js';

// Maze growing: a recursive-backtracker hedge, a few loops braided in so
// route choices exist, then the key, sunseeds, and thorns planted where a
// detour is rewarded and a careless shortcut is taxed.
function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    const row = [];
    for (let x = 0; x < cols; x += 1) {
      row.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    }
    cells.push(row);
  }
  return cells;
}

function carvePassage(maze, from, direction) {
  const to = { x: from.x + direction.dx, y: from.y + direction.dy };
  maze.cells[from.y][from.x].walls[direction.wall] = false;
  maze.cells[to.y][to.x].walls[direction.opposite] = false;
  return to;
}

function growHedgeMaze(maze, random) {
  const visited = new Set([cellKey(0, 0)]);
  const stack = [{ x: 0, y: 0 }];
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRECTIONS.filter((direction) => {
      const nx = current.x + direction.dx;
      const ny = current.y + direction.dy;
      return nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows
        && !visited.has(cellKey(nx, ny));
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const direction = options[Math.floor(random() * options.length)];
    const next = carvePassage(maze, current, direction);
    visited.add(cellKey(next.x, next.y));
    stack.push(next);
  }
}

function braidLoops(maze, random, loopCount) {
  const candidates = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      for (const direction of [DIRECTIONS[1], DIRECTIONS[2]]) {
        const nx = x + direction.dx;
        const ny = y + direction.dy;
        if (nx >= maze.cols || ny >= maze.rows) continue;
        if (maze.cells[y][x].walls[direction.wall]) {
          candidates.push({ x, y, direction });
        }
      }
    }
  }
  for (const candidate of shuffleWith(random, candidates).slice(0, loopCount)) {
    carvePassage(maze, candidate, candidate.direction);
  }
}

function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (openNeighbours(maze, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

function farthestCell(maze, from, banned) {
  const distances = distanceMap(maze, from);
  let best = null;
  let bestDistance = -1;
  for (const [key, distance] of distances) {
    if (banned.has(key) || distance <= bestDistance) continue;
    const [x, y] = key.split(',').map(Number);
    best = { x, y };
    bestDistance = distance;
  }
  return best;
}

function plantPickups(maze, level, random) {
  const banned = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
  const ends = shuffleWith(random, deadEnds(maze))
    .filter((cell) => !banned.has(cellKey(cell.x, cell.y)));
  const fromStart = distanceMap(maze, maze.start);

  // The key hides in a deep dead end, far from both the entrance and the
  // fountain, so earning it and then crossing back are two real journeys.
  const fromExit = distanceMap(maze, maze.exit);
  const keyScore = (cell) => (fromStart.get(cellKey(cell.x, cell.y)) || 0)
    + (fromExit.get(cellKey(cell.x, cell.y)) || 0) * 0.8;
  ends.sort((a, b) => keyScore(b) - keyScore(a));
  maze.key = ends.shift() || farthestCell(maze, maze.start, banned);
  banned.add(cellKey(maze.key.x, maze.key.y));

  // Sunseeds spread across separate dead ends: collecting all three is a
  // route-planning choice, never a straight line.
  maze.seeds = [];
  for (const end of ends) {
    if (maze.seeds.length >= SEEDS_PER_GARDEN) break;
    const tooClose = maze.seeds.some(
      (seed) => Math.abs(seed.x - end.x) + Math.abs(seed.y - end.y) < 4,
    );
    if (tooClose) continue;
    maze.seeds.push({ ...end, taken: false });
    banned.add(cellKey(end.x, end.y));
  }
  while (maze.seeds.length < SEEDS_PER_GARDEN) {
    const cell = farthestCell(maze, maze.seeds[0] || maze.start, banned);
    if (!cell) break;
    maze.seeds.push({ ...cell, taken: false });
    banned.add(cellKey(cell.x, cell.y));
  }

  // Thorns sit on tempting paths, never on the start, key, seeds, or exit.
  const solution = new Set(
    (findPath(maze, maze.start, maze.exit) || []).map((cell) => cellKey(cell.x, cell.y)),
  );
  const thornGround = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const key = cellKey(x, y);
      if (banned.has(key)) continue;
      thornGround.push({ x, y, onSolution: solution.has(key) });
    }
  }
  const shuffled = shuffleWith(random, thornGround);
  shuffled.sort((a, b) => Number(b.onSolution) - Number(a.onSolution));
  maze.thorns = new Set(
    shuffled.slice(0, level.thorns).map((cell) => cellKey(cell.x, cell.y)),
  );
  maze.spentThorns = new Set();
}

export function generateGarden(level, levelIndex, seedText) {
  const random = makeRandom(seedText || `sunseed-garden-${levelIndex + 1}`);
  const maze = {
    cols: level.cols,
    rows: level.rows,
    cells: blankCells(level.cols, level.rows),
    start: { x: 0, y: level.rows - 1 },
    exit: { x: level.cols - 1, y: 0 },
    key: null,
    seeds: [],
    thorns: new Set(),
    spentThorns: new Set(),
    cutWalls: [],
  };
  growHedgeMaze(maze, random);
  braidLoops(maze, random, level.loops);
  plantPickups(maze, level, random);

  const solution = findPath(maze, maze.start, maze.key) || [];
  const toExit = findPath(maze, maze.key, maze.exit) || [];
  maze.parSteps = Math.max(1, solution.length + toExit.length - 2);
  maze.parSeconds = Math.round(maze.parSteps * 1.15) + 12;
  return maze;
}

export function cutHedgeWall(maze, x, y, direction) {
  const nx = x + direction.dx;
  const ny = y + direction.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  if (!maze.cells[y][x].walls[direction.wall]) return false;
  carvePassage(maze, { x, y }, direction);
  maze.cutWalls.push({ x, y, direction: direction.name });
  return true;
}
