import { DIRECTIONS } from './config.js';

// Breadth-first search over open hedge passages. The compass, click-to-walk,
// par scores, and pickup placement all share this one honest map reader.
export function cellKey(x, y) {
  return `${x},${y}`;
}

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[y][x];
  const neighbours = [];
  for (const direction of DIRECTIONS) {
    if (cell.walls[direction.wall]) continue;
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    neighbours.push({ x: nx, y: ny, direction });
  }
  return neighbours;
}

export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const queue = [{ ...from }];
  const cameFrom = new Map([[cellKey(from.x, from.y), null]]);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (cameFrom.has(key)) continue;
      cameFrom.set(key, current);
      if (next.x === to.x && next.y === to.y) {
        const path = [{ x: next.x, y: next.y }];
        let cursor = current;
        while (cursor) {
          path.unshift({ x: cursor.x, y: cursor.y });
          cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
        }
        return path;
      }
      queue.push({ x: next.x, y: next.y });
    }
  }
  return null;
}

export function distanceMap(maze, from) {
  const distances = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [{ ...from }];
  while (queue.length > 0) {
    const current = queue.shift();
    const distance = distances.get(cellKey(current.x, current.y));
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (distances.has(key)) continue;
      distances.set(key, distance + 1);
      queue.push({ x: next.x, y: next.y });
    }
  }
  return distances;
}

export function directionBetween(from, to) {
  return DIRECTIONS.find(
    (direction) => from.x + direction.dx === to.x && from.y + direction.dy === to.y,
  ) || null;
}
