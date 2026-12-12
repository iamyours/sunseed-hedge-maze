import { BEST_TIMES_KEY, DIRECTIONS, LEVELS, THORN_PENALTY_SECONDS } from './config.js';
import { cutHedgeWall, generateGarden } from './maze.js';
import { cellKey, directionBetween, findPath } from './pathfind.js';
import { SoundKit } from './audio.js';
import { cellCenter, drawMinimap, drawScene, mazeGeometry } from './render.js';
import { bindKeyboard, bindPointer, directionNamed } from './input.js';

// Game orchestration: garden state, smooth step movement, tools, scoring,
// overlays, and the heads-up display that keeps time, steps, seeds, key,
// and the filling explorer map in view at all times.
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');
const overlay = document.getElementById('overlay');
const toast = document.getElementById('toast');
const sound = new SoundKit();

const ui = {
  levelName: document.getElementById('levelName'),
  goalPill: document.getElementById('goalPill'),
  time: document.getElementById('timeValue'),
  steps: document.getElementById('stepValue'),
  seeds: document.getElementById('seedValue'),
  key: document.getElementById('keyValue'),
  goalFill: document.getElementById('goalFill'),
  goalText: document.getElementById('goalText'),
  best: document.getElementById('bestText'),
  compassButton: document.getElementById('compassButton'),
  compassCharges: document.getElementById('compassCharges'),
  shearsButton: document.getElementById('shearsButton'),
  shearsCharges: document.getElementById('shearsCharges'),
  pauseButton: document.getElementById('pauseButton'),
  restartButton: document.getElementById('restartButton'),
  soundButton: document.getElementById('soundButton'),
  helpButton: document.getElementById('helpButton'),
};

let state = null;
let toastTimer = 0;
let lastFrame = performance.now();
const heldDirections = [];

export function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function readBestTimes() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_TIMES_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBestTime(levelIndex, seconds) {
  const best = readBestTimes();
  if (!best[levelIndex] || seconds < best[levelIndex]) {
    best[levelIndex] = Math.round(seconds);
    try {
      window.localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(best));
    } catch {
      // Private browsing can refuse storage; the run still counts.
    }
  }
  return best[levelIndex];
}

function showToast(message, milliseconds = 2400) {
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), milliseconds);
}

function revealAround(x, y) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) > 2) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= state.maze.cols || ny >= state.maze.rows) continue;
      state.seen.add(cellKey(nx, ny));
    }
  }
}

function burstAtCell(cell, colors, count = 22, speed = 2.6) {
  const geometry = mazeGeometry(canvas, state.maze);
  const { px, py } = cellCenter(geometry, cell.x, cell.y);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = (0.4 + Math.random()) * speed;
    state.particles.push({
      x: px,
      y: py,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 1.1,
      size: 2 + Math.random() * 3.4,
      color: colors[i % colors.length],
      life: 620 + Math.random() * 520,
      maxLife: 1140,
    });
  }
}

function startGarden(levelIndex, seedText = null) {
  const level = LEVELS[levelIndex];
  const maze = generateGarden(level, levelIndex, seedText);
  state = {
    levelIndex,
    level,
    maze,
    mode: 'menu',
    player: {
      x: maze.start.x,
      y: maze.start.y,
      px: maze.start.x,
      py: maze.start.y,
      facing: DIRECTIONS[1],
    },
    moveTween: null,
    autoPath: [],
    visited: new Set([cellKey(maze.start.x, maze.start.y)]),
    seen: new Set(),
    trail: [{ ...maze.start }],
    hasKey: false,
    gateOpen: false,
    seedsTaken: 0,
    steps: 0,
    elapsed: 0,
    penaltySeconds: 0,
    timerStarted: false,
    compassCharges: level.compass,
    shearsCharges: level.shears,
    compassPath: null,
    compassUntil: 0,
    shearsArmed: false,
    particles: [],
    shakeUntil: 0,
    thornFlashUntil: 0,
    lockedToastAt: 0,
    finishedStars: 0,
  };
  revealAround(maze.start.x, maze.start.y);
  ui.levelName.textContent = `Garden ${levelIndex + 1} of ${LEVELS.length} · ${level.name}`;
  updateHud();
}

function overlayCard(html) {
  overlay.innerHTML = `<div class="overlayCard">${html}</div>`;
  overlay.classList.add('show');
}

function hideOverlay() {
  overlay.classList.remove('show');
  overlay.innerHTML = '';
}

function showStartCard() {
  state.mode = 'menu';
  overlayCard(`
    <h2>🌻 Sunseed Hedge Maze</h2>
    <p>Twelve flowering hedge gardens hide a <b>brass key</b>, three glowing
    <b>sunseeds</b>, and one locked <b>fountain gate</b>.</p>
    <p>Move with <b>WASD</b>, arrow keys, a click, or a swipe. Spend pollen
    compass charges to reveal the way, and hedge shears to cut a wall and
    invent a shortcut. Thorn patches add <b>+${THORN_PENALTY_SECONDS} seconds</b>.</p>
    <button class="bigButton" id="playButton" type="button">Start gardening</button>
  `);
  document.getElementById('playButton').addEventListener('click', beginPlay);
}

function beginPlay() {
  if (state.mode === 'complete') {
    startGarden(Math.min(state.levelIndex + 1, LEVELS.length - 1));
  }
  state.mode = 'playing';
  hideOverlay();
  sound.ensureContext();
  showToast('Find the brass key hidden in a dead end');
}

function showHelpCard() {
  const wasPlaying = state.mode === 'playing';
  state.mode = 'paused';
  overlayCard(`
    <h2>How to play</h2>
    <p><b>Goal:</b> take the brass key, then step through the fountain gate.
    Sunseeds are optional, but all three earn a brighter star rating.</p>
    <p><b>Pollen compass (C)</b> draws the route to the key, or to the gate
    once you hold the key. <b>Hedge shears (X)</b> arm, then a direction or
    a tap on a glowing wall cuts it open for good.</p>
    <p>Your explorer map fills in gold as you visit paths. Time and steps
    are counted on every run, and thorns add ${THORN_PENALTY_SECONDS} seconds.</p>
    <button class="bigButton" id="resumeButton" type="button">${wasPlaying ? 'Back to the garden' : 'Start gardening'}</button>
  `);
  document.getElementById('resumeButton').addEventListener('click', () => {
    state.mode = 'playing';
    hideOverlay();
  });
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    overlayCard(`
      <h2>Paused</h2>
      <p>The hedges wait. Your time is held at <b>${formatTime(totalSeconds())}</b>
      after <b>${state.steps} steps</b>.</p>
      <button class="bigButton" id="resumeButton" type="button">Keep exploring</button>
    `);
    document.getElementById('resumeButton').addEventListener('click', togglePause);
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    hideOverlay();
  }
  updateHud();
}

function totalSeconds() {
  return state.elapsed + state.penaltySeconds;
}

function goalProgress() {
  const exploredShare = state.visited.size / (state.maze.cols * state.maze.rows);
  let progress = exploredShare * 0.34 + state.seedsTaken * 0.08;
  if (state.hasKey) progress += 0.34;
  if (state.gateOpen) progress = 1;
  return Math.min(1, progress);
}

function updateHud() {
  ui.time.textContent = formatTime(totalSeconds());
  ui.steps.textContent = String(state.steps);
  ui.seeds.textContent = state.maze.seeds.map((seed) => (seed.taken ? '●' : '○')).join(' ');
  ui.key.textContent = state.hasKey ? 'in hand ✓' : 'not yet';
  ui.key.classList.toggle('held', state.hasKey);
  ui.goalFill.style.width = `${Math.round(goalProgress() * 100)}%`;
  ui.compassCharges.textContent = `×${state.compassCharges}`;
  ui.shearsCharges.textContent = `×${state.shearsCharges}`;
  ui.compassButton.disabled = state.compassCharges <= 0;
  ui.shearsButton.disabled = state.shearsCharges <= 0;
  ui.shearsButton.classList.toggle('armed', state.shearsArmed);
  ui.pauseButton.textContent = state.mode === 'paused' ? 'Resume' : 'Pause';
  ui.soundButton.textContent = sound.enabled ? 'Sound: on' : 'Sound: off';

  if (state.gateOpen) {
    ui.goalPill.textContent = 'The fountain gate is open — garden complete!';
    ui.goalText.textContent = 'You found the way out. The next hedge is already growing.';
  } else if (state.hasKey) {
    ui.goalPill.textContent = 'Key in hand — reach the fountain gate (EXIT)';
    ui.goalText.textContent = `Par is ${formatTime(state.maze.parSeconds)} in ${state.maze.parSteps} steps. Seeds left: ${3 - state.seedsTaken}.`;
  } else {
    ui.goalPill.textContent = 'Find the brass key, then reach the fountain gate';
    ui.goalText.textContent = 'Explore the hedge paths. The map fills in as you go.';
  }
  const best = readBestTimes()[state.levelIndex];
  ui.best.textContent = best
    ? `Best on this garden: ${formatTime(best)} · Par ${formatTime(state.maze.parSeconds)}`
    : `Par on this garden: ${formatTime(state.maze.parSeconds)} · ${state.maze.parSteps} steps`;
}

function arriveAtCell() {
  const { x, y } = state.player;
  const key = cellKey(x, y);
  state.steps += 1;
  state.visited.add(key);
  state.trail.push({ x, y });
  revealAround(x, y);
  sound.step();

  const seed = state.maze.seeds.find((item) => !item.taken && item.x === x && item.y === y);
  if (seed) {
    seed.taken = true;
    state.seedsTaken += 1;
    burstAtCell(seed, ['#ffc94d', '#fff3cf', '#ff8fab'], 26);
    sound.seed();
    showToast(`Sunseed ${state.seedsTaken} of 3 collected`);
  }

  if (!state.hasKey && state.maze.key.x === x && state.maze.key.y === y) {
    state.hasKey = true;
    burstAtCell(state.maze.key, ['#c98a2d', '#ffc94d', '#fff3cf'], 30);
    sound.key();
    showToast('Brass key found — now reach the fountain gate!');
  }

  if (state.maze.thorns.has(key) && !state.maze.spentThorns.has(key)) {
    state.maze.spentThorns.add(key);
    state.penaltySeconds += THORN_PENALTY_SECONDS;
    state.shakeUntil = performance.now() + 260;
    state.thornFlashUntil = performance.now() + 420;
    burstAtCell({ x, y }, ['#a63d40', '#5d4326'], 14, 1.8);
    sound.thorn();
    showToast(`Thorns! +${THORN_PENALTY_SECONDS} seconds`);
  }

  if (state.maze.exit.x === x && state.maze.exit.y === y && state.hasKey) {
    finishGarden();
  }
  updateHud();
}

function tryMove(direction) {
  if (!direction || state.mode !== 'playing' || state.moveTween) return false;
  state.player.facing = direction;
  if (state.shearsArmed) {
    cutWithShears(direction);
    return true;
  }
  const { x, y } = state.player;
  if (state.maze.cells[y][x].walls[direction.wall]) {
    state.shakeUntil = performance.now() + 130;
    sound.bump();
    return false;
  }
  const target = { x: x + direction.dx, y: y + direction.dy };
  if (target.x === state.maze.exit.x && target.y === state.maze.exit.y && !state.hasKey) {
    sound.locked();
    const now = performance.now();
    if (now - state.lockedToastAt > 1600) {
      state.lockedToastAt = now;
      showToast('The fountain gate is locked — find the brass key first');
    }
    return false;
  }
  state.timerStarted = true;
  state.moveTween = {
    fromX: x,
    fromY: y,
    toX: target.x,
    toY: target.y,
    startedAt: performance.now(),
    duration: 138,
  };
  return true;
}

function useCompass() {
  if (state.mode !== 'playing' || state.compassCharges <= 0) return;
  const target = state.hasKey ? state.maze.exit : state.maze.key;
  const path = findPath(state.maze, state.player, target);
  if (!path) return;
  state.compassCharges -= 1;
  state.compassPath = path;
  state.compassUntil = performance.now() + 4600;
  sound.compass();
  showToast(state.hasKey ? 'Pollen drifts toward the fountain gate' : 'Pollen drifts toward the brass key');
  updateHud();
}

function armShears() {
  if (state.mode !== 'playing' || state.shearsCharges <= 0) return;
  state.shearsArmed = !state.shearsArmed;
  showToast(state.shearsArmed
    ? 'Shears ready — press a direction or tap a glowing wall'
    : 'Shears put away');
  updateHud();
}

function cutWithShears(direction) {
  const { x, y } = state.player;
  if (cutHedgeWall(state.maze, x, y, direction)) {
    state.shearsCharges -= 1;
    state.shearsArmed = false;
    state.autoPath = [];
    burstAtCell(
      { x: x + direction.dx * 0.5, y: y + direction.dy * 0.5 },
      ['#46a35e', '#6fbf73', '#ff8fab'],
      30,
    );
    sound.snip();
    showToast('Snip! A new shortcut opens through the hedge');
  } else {
    showToast('No hedge wall that way — choose a glowing wall');
  }
  updateHud();
}

function walkToCell(target) {
  if (state.mode !== 'playing') return;
  if (state.shearsArmed) {
    const direction = directionBetween(state.player, target);
    if (direction) cutWithShears(direction);
    return;
  }
  const path = findPath(state.maze, state.player, target);
  if (!path || path.length < 2) return;
  if (target.x === state.maze.exit.x && target.y === state.maze.exit.y && !state.hasKey) {
    showToast('The fountain gate is locked — find the brass key first');
    sound.locked();
    return;
  }
  state.autoPath = path.slice(1);
}

function starRating() {
  let stars = 1;
  if (state.seedsTaken >= 2 || totalSeconds() <= state.maze.parSeconds * 1.3) stars += 1;
  if (state.seedsTaken === 3 && totalSeconds() <= state.maze.parSeconds * 1.55) stars += 1;
  return stars;
}

function finishGarden() {
  state.mode = 'complete';
  state.gateOpen = true;
  state.autoPath = [];
  state.finishedStars = starRating();
  const seconds = totalSeconds();
  const best = saveBestTime(state.levelIndex, seconds);
  burstAtCell(state.maze.exit, ['#ffc94d', '#ff7a59', '#39b8c4', '#ff8fab'], 70, 3.6);
  sound.unlock();
  window.setTimeout(() => sound.fanfare(), 220);
  const lastGarden = state.levelIndex === LEVELS.length - 1;
  const starText = '★★★'.slice(0, state.finishedStars) + '☆☆☆'.slice(0, 3 - state.finishedStars);
  overlayCard(`
    <h2>${lastGarden ? '🏆 Heart of the Garden reached!' : '⛲ Fountain gate opened!'}</h2>
    <div class="stars">${starText}</div>
    <div class="scoreLine">
      <span>Time ${formatTime(seconds)}</span>
      <span>${state.steps} steps</span>
      <span>Sunseeds ${state.seedsTaken}/3</span>
      <span>Best ${formatTime(best)}</span>
    </div>
    <p>${lastGarden
      ? 'All twelve gardens are mapped, seeded, and shining. Play again to beat your times.'
      : `Garden ${state.levelIndex + 1} complete. The next hedge grows taller, thornier, and less forgiving.`}</p>
    <button class="bigButton" id="nextButton" type="button">${lastGarden ? 'Play the gardens again' : 'Next garden →'}</button>
  `);
  document.getElementById('nextButton').addEventListener('click', () => {
    startGarden(lastGarden ? 0 : state.levelIndex + 1);
    state.mode = 'playing';
    hideOverlay();
    showToast(`Garden ${state.levelIndex + 1}: ${state.level.name}`);
  });
  updateHud();
}

function restartGarden() {
  const levelIndex = state.levelIndex;
  startGarden(levelIndex);
  state.mode = 'playing';
  hideOverlay();
  showToast('Fresh paths, same garden — the map starts blank');
}

function updateParticles(deltaMs) {
  const step = deltaMs / 16.7;
  state.particles = state.particles.filter((particle) => {
    particle.life -= deltaMs;
    particle.x += particle.vx * step;
    particle.y += particle.vy * step;
    particle.vy += 0.045 * step;
    return particle.life > 0;
  });
}

function updateMovement(now) {
  if (state.moveTween) {
    const tween = state.moveTween;
    const progress = Math.min(1, (now - tween.startedAt) / tween.duration);
    const eased = progress * progress * (3 - 2 * progress);
    state.player.px = tween.fromX + (tween.toX - tween.fromX) * eased;
    state.player.py = tween.fromY + (tween.toY - tween.fromY) * eased;
    if (progress >= 1) {
      state.player.x = tween.toX;
      state.player.y = tween.toY;
      state.player.px = tween.toX;
      state.player.py = tween.toY;
      state.moveTween = null;
      arriveAtCell();
    }
    return;
  }
  if (state.mode !== 'playing') return;
  if (state.autoPath.length > 0) {
    const next = state.autoPath[0];
    const direction = directionBetween(state.player, next);
    if (direction && tryMove(direction)) {
      state.autoPath.shift();
    } else {
      state.autoPath = [];
    }
    return;
  }
  const held = heldDirections[heldDirections.length - 1];
  if (held) tryMove(held);
}

function frame(now) {
  const deltaMs = Math.min(80, now - lastFrame);
  lastFrame = now;
  if (state.mode === 'playing' && state.timerStarted) {
    state.elapsed += deltaMs / 1000;
  }
  updateMovement(now);
  updateParticles(deltaMs);
  drawScene(ctx, canvas, state, now);
  drawMinimap(minimapCtx, minimap, state);
  if (state.mode === 'playing') updateHud();
  window.requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=1..4 opens a named garden mid-run so the maker
// can photograph real renders of exploration, tools, the gate, and a win.
function stageShot(shotNumber) {
  const plans = {
    1: { level: 4, seed: 'sunseed-cover', keyHeld: true, seeds: 2, towardExit: 0.45, compass: true, elapsed: 47, steps: 38 },
    2: { level: 7, seed: 'sunseed-tools', keyHeld: false, seeds: 1, towardExit: 0.3, compass: true, shears: true, elapsed: 63, steps: 51 },
    3: { level: 5, seed: 'sunseed-gate', keyHeld: true, seeds: 3, towardExit: 0.92, elapsed: 58, steps: 44 },
    4: { level: 2, seed: 'sunseed-win', keyHeld: true, seeds: 3, towardExit: 1, elapsed: 41, steps: 33, finish: true },
  };
  const plan = plans[shotNumber];
  if (!plan) return false;
  startGarden(plan.level, plan.seed);
  state.mode = 'playing';
  state.timerStarted = true;
  state.elapsed = plan.elapsed;
  state.steps = plan.steps;
  state.hasKey = plan.keyHeld;
  state.maze.seeds.forEach((seed, index) => { seed.taken = index < plan.seeds; });
  state.seedsTaken = plan.seeds;

  const toKey = findPath(state.maze, state.maze.start, state.maze.key) || [state.maze.start];
  const toExit = findPath(state.maze, state.maze.key, state.maze.exit) || [state.maze.exit];
  const exitIndex = Math.max(0, Math.min(
    toExit.length - 1,
    Math.floor((toExit.length - 1) * plan.towardExit),
  ));
  const walked = plan.keyHeld
    ? [...toKey, ...toExit.slice(1, exitIndex + 1)]
    : toKey.slice(0, Math.max(2, Math.floor(toKey.length * 0.62)));
  for (const cell of walked) {
    state.visited.add(cellKey(cell.x, cell.y));
    state.trail.push({ ...cell });
    revealAround(cell.x, cell.y);
  }
  const here = walked[walked.length - 1];
  state.player.x = here.x;
  state.player.y = here.y;
  state.player.px = here.x;
  state.player.py = here.y;
  state.player.facing = directionNamed('east');
  if (plan.compass) {
    const target = state.hasKey ? state.maze.exit : state.maze.key;
    state.compassPath = findPath(state.maze, state.player, target);
    state.compassUntil = performance.now() + 60000;
    state.compassCharges = Math.max(1, state.compassCharges - 1);
  }
  if (plan.shears) state.shearsArmed = true;
  burstAtCell(state.player, ['#ffc94d', '#ff8fab', '#fff3cf'], 18, 1.7);
  hideOverlay();
  if (plan.finish) {
    state.player.x = state.maze.exit.x;
    state.player.y = state.maze.exit.y;
    state.player.px = state.maze.exit.x;
    state.player.py = state.maze.exit.y;
    finishGarden();
  } else {
    showToast(plan.shears
      ? 'Shears ready — cut a glowing hedge wall'
      : plan.keyHeld && plan.compass
        ? 'Brass key in hand — pollen points to the fountain gate'
        : plan.keyHeld
          ? 'Brass key in hand — the fountain gate is just ahead'
          : 'Pollen compass reveals the way to the key', 60000);
  }
  updateHud();
  return true;
}

bindKeyboard({
  onDirection(direction) {
    if (!heldDirections.includes(direction)) heldDirections.push(direction);
    state.autoPath = [];
    if (state.mode === 'playing' && !state.moveTween) tryMove(direction);
  },
  onDirectionReleased(direction) {
    if (!direction) {
      heldDirections.length = 0;
      return;
    }
    const index = heldDirections.indexOf(direction);
    if (index >= 0) heldDirections.splice(index, 1);
  },
  onCompass: useCompass,
  onShears: armShears,
  onRestart() {
    if (state.mode === 'playing' || state.mode === 'paused') restartGarden();
  },
  onPause: togglePause,
  onConfirm() {
    if (state.mode === 'menu') beginPlay();
    else if (state.mode === 'complete') document.getElementById('nextButton')?.click();
  },
});

bindPointer(canvas, {
  onDirection(direction) {
    state.autoPath = [];
    tryMove(direction);
  },
  onTap(point) {
    const geometry = mazeGeometry(canvas, state.maze);
    const x = Math.floor((point.px - geometry.originX) / geometry.cell);
    const y = Math.floor((point.py - geometry.originY) / geometry.cell);
    if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return;
    walkToCell({ x, y });
  },
});

ui.compassButton.addEventListener('click', useCompass);
ui.shearsButton.addEventListener('click', armShears);
ui.pauseButton.addEventListener('click', togglePause);
ui.restartButton.addEventListener('click', restartGarden);
ui.helpButton.addEventListener('click', showHelpCard);
ui.soundButton.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  if (sound.enabled) sound.compass();
  updateHud();
});

const shotNumber = Number(new URLSearchParams(window.location.search).get('shot'));
if (!stageShot(shotNumber)) {
  startGarden(0);
  showStartCard();
}
window.requestAnimationFrame(frame);
