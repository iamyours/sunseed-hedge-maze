import { DIRECTIONS, PALETTE } from './config.js';
import { cellKey } from './pathfind.js';

// Canvas painting for the garden: sandy paths, thick flowering hedges, the
// brass-gated fountain, pickups, footprints, particles, and the gardener.
export function mazeGeometry(canvas, maze) {
  const pad = 30;
  const cell = Math.floor(Math.min(
    (canvas.width - pad * 2) / maze.cols,
    (canvas.height - pad * 2) / maze.rows,
  ));
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    width,
    height,
    originX: Math.round((canvas.width - width) / 2),
    originY: Math.round((canvas.height - height) / 2),
  };
}

export function cellCenter(geometry, x, y) {
  return {
    px: geometry.originX + (x + 0.5) * geometry.cell,
    py: geometry.originY + (y + 0.5) * geometry.cell,
  };
}

function speckle(seed) {
  let value = Math.imul(seed ^ 0x9e3779b9, 2654435761);
  value ^= value >>> 13;
  return ((value >>> 0) % 1000) / 1000;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawGround(ctx, canvas, geometry, state) {
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#dcecc0');
  gradient.addColorStop(1, '#c4dfa9');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let stripe = 0; stripe < 9; stripe += 1) {
    if (stripe % 2 === 0) ctx.fillRect(stripe * 118, 0, 58, canvas.height);
  }

  const { maze } = state;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const key = cellKey(x, y);
      const left = geometry.originX + x * geometry.cell;
      const top = geometry.originY + y * geometry.cell;
      ctx.fillStyle = state.visited.has(key)
        ? PALETTE.pathExplored
        : state.seen.has(key) ? PALETTE.pathSeen : PALETTE.path;
      ctx.fillRect(left, top, geometry.cell, geometry.cell);
      ctx.fillStyle = 'rgba(183,141,74,0.16)';
      const dotX = left + geometry.cell * (0.22 + speckle(x * 31 + y * 57) * 0.56);
      const dotY = top + geometry.cell * (0.22 + speckle(x * 73 + y * 19) * 0.56);
      ctx.beginPath();
      ctx.arc(dotX, dotY, Math.max(1.4, geometry.cell * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFootprints(ctx, geometry, state) {
  ctx.fillStyle = 'rgba(146,104,52,0.42)';
  const trail = state.trail.slice(-90);
  trail.forEach((cell, index) => {
    const { px, py } = cellCenter(geometry, cell.x, cell.y);
    const side = index % 2 === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.ellipse(
      px + side * geometry.cell * 0.1,
      py + geometry.cell * 0.14,
      geometry.cell * 0.07,
      geometry.cell * 0.11,
      side * 0.35,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  });
}

function drawCompassPath(ctx, geometry, state, now) {
  if (!state.compassPath || now > state.compassUntil) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,122,89,0.92)';
  ctx.lineWidth = Math.max(3, geometry.cell * 0.1);
  ctx.lineCap = 'round';
  ctx.setLineDash([1, geometry.cell * 0.34]);
  ctx.lineDashOffset = -now / 28;
  ctx.beginPath();
  const start = cellCenter(geometry, state.player.x, state.player.y);
  ctx.moveTo(start.px, start.py);
  for (const cell of state.compassPath.slice(1)) {
    const point = cellCenter(geometry, cell.x, cell.y);
    ctx.lineTo(point.px, point.py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawThorns(ctx, geometry, state) {
  for (const key of state.maze.thorns) {
    const [x, y] = key.split(',').map(Number);
    const { px, py } = cellCenter(geometry, x, y);
    const spent = state.maze.spentThorns.has(key);
    ctx.save();
    ctx.translate(px, py);
    ctx.strokeStyle = spent ? 'rgba(105,86,52,0.45)' : '#5d4326';
    ctx.lineWidth = Math.max(1.6, geometry.cell * 0.045);
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + speckle(x * 13 + y * 29 + i) * 0.7;
      const reach = geometry.cell * (0.24 + speckle(x + y * 7 + i * 3) * 0.13);
      ctx.beginPath();
      ctx.moveTo(0, geometry.cell * 0.12);
      ctx.quadraticCurveTo(
        Math.cos(angle) * reach * 0.5,
        Math.sin(angle) * reach * 0.5 - geometry.cell * 0.08,
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
      );
      ctx.stroke();
    }
    if (!spent) {
      ctx.fillStyle = '#a63d40';
      ctx.beginPath();
      ctx.arc(0, -geometry.cell * 0.05, geometry.cell * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSunseed(ctx, geometry, seed, now) {
  if (seed.taken) return;
  const { px, py } = cellCenter(geometry, seed.x, seed.y);
  const bob = Math.sin(now / 320 + seed.x * 1.7 + seed.y) * geometry.cell * 0.045;
  const radius = geometry.cell * 0.19;
  const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, radius * 2.5);
  glow.addColorStop(0, 'rgba(255,201,77,0.75)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py + bob, radius * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(now / 900 + seed.x);
  ctx.fillStyle = '#f0a832';
  for (let i = 0; i < 8; i += 1) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(radius * 0.95, 0, radius * 0.42, radius * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(-radius * 0.2, -radius * 0.22, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBrassKey(ctx, geometry, state, now) {
  if (state.hasKey) return;
  const { px, py } = cellCenter(geometry, state.maze.key.x, state.maze.key.y);
  const bob = Math.sin(now / 280) * geometry.cell * 0.05;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = Math.max(3, geometry.cell * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-geometry.cell * 0.14, 0, geometry.cell * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(geometry.cell * 0.3, 0);
  ctx.moveTo(geometry.cell * 0.2, 0);
  ctx.lineTo(geometry.cell * 0.2, geometry.cell * 0.14);
  ctx.moveTo(geometry.cell * 0.3, 0);
  ctx.lineTo(geometry.cell * 0.3, geometry.cell * 0.18);
  ctx.stroke();
  ctx.restore();
}

function drawFountainGate(ctx, geometry, state, now) {
  const { px, py } = cellCenter(geometry, state.maze.exit.x, state.maze.exit.y);
  const cell = geometry.cell;
  ctx.save();
  ctx.translate(px, py);

  // Stone basin and bright water make the exit readable from across the board.
  ctx.fillStyle = PALETTE.stone;
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.16, cell * 0.42, cell * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  const water = ctx.createRadialGradient(-cell * 0.1, cell * 0.05, 2, 0, cell * 0.14, cell * 0.4);
  water.addColorStop(0, '#9be7ee');
  water.addColorStop(1, PALETTE.waterDeep);
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.13, cell * 0.34, cell * 0.23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.6, cell * 0.04);
  for (let i = -1; i <= 1; i += 1) {
    const sway = Math.sin(now / 240 + i * 1.4) * cell * 0.035;
    ctx.beginPath();
    ctx.moveTo(i * cell * 0.08, -cell * 0.22);
    ctx.quadraticCurveTo(i * cell * 0.2 + sway, -cell * 0.02, i * cell * 0.24, cell * 0.13);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.stone;
  roundRect(ctx, -cell * 0.07, -cell * 0.3, cell * 0.14, cell * 0.34, cell * 0.05);
  ctx.fill();

  // Coral flag and label: the way out is never a guessing game.
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = Math.max(2, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(cell * 0.3, cell * 0.34);
  ctx.lineTo(cell * 0.3, -cell * 0.42);
  ctx.stroke();
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(cell * 0.3, -cell * 0.42);
  ctx.lineTo(cell * 0.58, -cell * 0.32);
  ctx.lineTo(cell * 0.3, -cell * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `900 ${Math.max(10, cell * 0.24)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', 0, cell * 0.52);

  // Brass bars stay across the fountain until the key turns.
  if (!state.gateOpen) {
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = Math.max(2.4, cell * 0.065);
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cell * 0.15, -cell * 0.4);
      ctx.lineTo(i * cell * 0.15, cell * 0.36);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-cell * 0.42, -cell * 0.34);
    ctx.lineTo(cell * 0.42, -cell * 0.34);
    ctx.moveTo(-cell * 0.42, cell * 0.3);
    ctx.lineTo(cell * 0.42, cell * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#8a5a17';
    roundRect(ctx, -cell * 0.11, -cell * 0.1, cell * 0.22, cell * 0.24, cell * 0.05);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(0, 0, cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHedgeSegment(ctx, x1, y1, x2, y2, thickness, seed) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.hedgeDark;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + thickness * 0.18);
  ctx.lineTo(x2, y2 + thickness * 0.18);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.hedge;
  ctx.lineWidth = thickness * 0.88;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const length = Math.hypot(x2 - x1, y2 - y1);
  const blobs = Math.max(3, Math.round(length / (thickness * 0.72)));
  for (let i = 0; i <= blobs; i += 1) {
    const t = blobs === 0 ? 0 : i / blobs;
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const wobble = (speckle(seed + i * 17) - 0.5) * thickness * 0.34;
    const horizontal = Math.abs(x2 - x1) > Math.abs(y2 - y1);
    ctx.fillStyle = i % 3 === 0 ? PALETTE.hedgeLight : PALETTE.hedgeLeaf;
    ctx.beginPath();
    ctx.arc(
      bx + (horizontal ? 0 : wobble),
      by + (horizontal ? wobble : 0) - thickness * 0.16,
      thickness * (0.24 + speckle(seed + i * 29) * 0.13),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    if (speckle(seed + i * 41) > 0.72) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.flowerPink : PALETTE.flowerWhite;
      ctx.beginPath();
      ctx.arc(bx, by - thickness * 0.3, thickness * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHedges(ctx, geometry, state) {
  const { maze } = state;
  const thickness = Math.max(8, geometry.cell * 0.3);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const cell = maze.cells[y][x];
      const left = geometry.originX + x * geometry.cell;
      const top = geometry.originY + y * geometry.cell;
      const right = left + geometry.cell;
      const bottom = top + geometry.cell;
      if (cell.walls.n) drawHedgeSegment(ctx, left, top, right, top, thickness, x * 101 + y * 307);
      if (cell.walls.w) drawHedgeSegment(ctx, left, top, left, bottom, thickness, x * 211 + y * 401);
      if (x === maze.cols - 1 && cell.walls.e) {
        drawHedgeSegment(ctx, right, top, right, bottom, thickness, x * 503 + y * 601);
      }
      if (y === maze.rows - 1 && cell.walls.s) {
        drawHedgeSegment(ctx, left, bottom, right, bottom, thickness, x * 701 + y * 809);
      }
    }
  }
}

function drawShearsTargets(ctx, geometry, state, now) {
  if (!state.shearsArmed) return;
  const { x, y } = state.player;
  ctx.save();
  ctx.strokeStyle = `rgba(255,122,89,${0.65 + Math.sin(now / 160) * 0.3})`;
  ctx.lineWidth = Math.max(3, geometry.cell * 0.09);
  ctx.lineCap = 'round';
  for (const direction of DIRECTIONS) {
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    if (nx < 0 || ny < 0 || nx >= state.maze.cols || ny >= state.maze.rows) continue;
    if (!state.maze.cells[y][x].walls[direction.wall]) continue;
    const left = geometry.originX + x * geometry.cell;
    const top = geometry.originY + y * geometry.cell;
    const right = left + geometry.cell;
    const bottom = top + geometry.cell;
    ctx.beginPath();
    if (direction.name === 'north') { ctx.moveTo(left, top); ctx.lineTo(right, top); }
    if (direction.name === 'south') { ctx.moveTo(left, bottom); ctx.lineTo(right, bottom); }
    if (direction.name === 'west') { ctx.moveTo(left, top); ctx.lineTo(left, bottom); }
    if (direction.name === 'east') { ctx.moveTo(right, top); ctx.lineTo(right, bottom); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawGardener(ctx, geometry, state, now) {
  const cell = geometry.cell;
  const moving = state.moveTween !== null;
  const bob = moving ? Math.abs(Math.sin(now / 85)) * cell * 0.055 : Math.sin(now / 420) * cell * 0.018;
  const px = geometry.originX + (state.player.px + 0.5) * cell;
  const py = geometry.originY + (state.player.py + 0.5) * cell;
  ctx.save();
  ctx.translate(px, py);

  ctx.fillStyle = 'rgba(60,45,20,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.34, cell * 0.27, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  const legSwing = moving ? Math.sin(now / 85) * cell * 0.11 : 0;
  ctx.strokeStyle = '#31556e';
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-cell * 0.09, cell * 0.12 - bob);
  ctx.lineTo(-cell * 0.11 + legSwing, cell * 0.34);
  ctx.moveTo(cell * 0.09, cell * 0.12 - bob);
  ctx.lineTo(cell * 0.11 - legSwing, cell * 0.34);
  ctx.stroke();

  // Teal overalls, coral scarf, and a straw hat: one glance finds the hero.
  ctx.fillStyle = '#247a78';
  roundRect(ctx, -cell * 0.2, -cell * 0.12 - bob, cell * 0.4, cell * 0.34, cell * 0.12);
  ctx.fill();
  ctx.fillStyle = '#f2b183';
  ctx.beginPath();
  ctx.arc(0, -cell * 0.27 - bob, cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(-cell * 0.18, -cell * 0.14 - bob);
  ctx.lineTo(cell * 0.18, -cell * 0.14 - bob);
  ctx.lineTo(cell * 0.05, cell * 0.02 - bob);
  ctx.lineTo(-cell * 0.08, -cell * 0.02 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath();
  ctx.ellipse(0, -cell * 0.4 - bob, cell * 0.31, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -cell * 0.45 - bob, cell * 0.18, cell * 0.13, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  const lookX = state.player.facing.dx * cell * 0.045;
  const lookY = state.player.facing.dy * cell * 0.03;
  ctx.beginPath();
  ctx.arc(-cell * 0.065 + lookX, -cell * 0.27 - bob + lookY, Math.max(1.4, cell * 0.028), 0, Math.PI * 2);
  ctx.arc(cell * 0.065 + lookX, -cell * 0.27 - bob + lookY, Math.max(1.4, cell * 0.028), 0, Math.PI * 2);
  ctx.fill();

  if (state.hasKey) {
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = Math.max(2, cell * 0.055);
    ctx.beginPath();
    ctx.arc(cell * 0.27, cell * 0.02 - bob, cell * 0.075, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cell * 0.32, cell * 0.06 - bob);
    ctx.lineTo(cell * 0.4, cell * 0.16 - bob);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawScene(ctx, canvas, state, now) {
  const geometry = mazeGeometry(canvas, state.maze);
  ctx.save();
  if (state.shakeUntil > now) {
    const strength = 5 * ((state.shakeUntil - now) / 260);
    ctx.translate((Math.random() - 0.5) * strength, (Math.random() - 0.5) * strength);
  }
  drawGround(ctx, canvas, geometry, state);
  drawFootprints(ctx, geometry, state);
  drawCompassPath(ctx, geometry, state, now);
  drawThorns(ctx, geometry, state);
  for (const seed of state.maze.seeds) drawSunseed(ctx, geometry, seed, now);
  drawBrassKey(ctx, geometry, state, now);
  drawFountainGate(ctx, geometry, state, now);
  drawHedges(ctx, geometry, state);
  drawShearsTargets(ctx, geometry, state, now);
  drawGardener(ctx, geometry, state, now);
  drawParticles(ctx, state);
  ctx.restore();

  if (state.thornFlashUntil > now) {
    const alpha = 0.22 * ((state.thornFlashUntil - now) / 420);
    const vignette = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.32,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.78,
    );
    vignette.addColorStop(0, 'rgba(166,61,64,0)');
    vignette.addColorStop(1, `rgba(166,61,64,${alpha})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return geometry;
}

export function drawMinimap(ctx, canvas, state) {
  const { maze } = state;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#dce8c8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const cell = Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
  const originX = (canvas.width - cell * maze.cols) / 2;
  const originY = (canvas.height - cell * maze.rows) / 2;

  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const key = cellKey(x, y);
      const left = originX + x * cell;
      const top = originY + y * cell;
      ctx.fillStyle = state.visited.has(key)
        ? '#f2c14e'
        : state.seen.has(key) ? '#f7ecd2' : 'rgba(46,125,79,0.24)';
      ctx.fillRect(left, top, cell, cell);
      if (!state.seen.has(key)) continue;
      ctx.strokeStyle = '#2e7d4f';
      ctx.lineWidth = Math.max(1.4, cell * 0.16);
      ctx.lineCap = 'round';
      const walls = maze.cells[y][x].walls;
      ctx.beginPath();
      if (walls.n) { ctx.moveTo(left, top); ctx.lineTo(left + cell, top); }
      if (walls.w) { ctx.moveTo(left, top); ctx.lineTo(left, top + cell); }
      if (walls.e && x === maze.cols - 1) { ctx.moveTo(left + cell, top); ctx.lineTo(left + cell, top + cell); }
      if (walls.s && y === maze.rows - 1) { ctx.moveTo(left, top + cell); ctx.lineTo(left + cell, top + cell); }
      ctx.stroke();
    }
  }

  const mark = (cellPos, color, radiusScale = 0.3) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(
      originX + (cellPos.x + 0.5) * cell,
      originY + (cellPos.y + 0.5) * cell,
      Math.max(2.4, cell * radiusScale),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  };
  for (const seed of maze.seeds) {
    if (!seed.taken && state.seen.has(cellKey(seed.x, seed.y))) mark(seed, '#f0a832', 0.24);
  }
  if (!state.hasKey && state.seen.has(cellKey(maze.key.x, maze.key.y))) {
    mark(maze.key, '#c98a2d', 0.3);
  }
  if (state.seen.has(cellKey(maze.exit.x, maze.exit.y)) || state.hasKey) {
    mark(maze.exit, '#1d7f96', 0.36);
  }
  mark(state.player, '#ff7a59', 0.34);
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(
    originX + (state.player.x + 0.5) * cell,
    originY + (state.player.y + 0.5) * cell,
    Math.max(3.4, cell * 0.42),
    0,
    Math.PI * 2,
  );
  ctx.stroke();
}
