const COLS = 10;
const ROWS = 20;
const MINI_SIZE = 4;
const LINE_POINTS = [0, 100, 300, 500, 800];
const PIECES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

const boardEl = document.querySelector("#board");
const holdEl = document.querySelector("#hold");
const nextEl = document.querySelector("#next");
const scoreEl = document.querySelector("#score");
const levelEl = document.querySelector("#level");
const linesEl = document.querySelector("#lines");
const messageEl = document.querySelector("#message");
const startButton = document.querySelector("#start-button");
const pauseButton = document.querySelector("#pause-button");

const state = {
  board: createBoard(),
  current: null,
  nextQueue: [],
  holdType: null,
  canHold: true,
  score: 0,
  level: 1,
  lines: 0,
  running: false,
  paused: false,
  gameOver: false,
  dropCounter: 0,
  lastTime: 0,
};

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(""));
}

function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

function shuffleBag() {
  const bag = Object.keys(PIECES);
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function refillQueue() {
  while (state.nextQueue.length < 7) {
    state.nextQueue.push(...shuffleBag());
  }
}

function createPiece(type) {
  const matrix = cloneMatrix(PIECES[type]);
  return {
    type,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: type === "I" ? -1 : 0,
  };
}

function spawnPiece() {
  refillQueue();
  state.current = createPiece(state.nextQueue.shift());
  state.canHold = true;

  if (collides(state.current)) {
    endGame();
  }
}

function collides(piece, offsetX = 0, offsetY = 0, matrix = piece.matrix) {
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (!matrix[y][x]) {
        continue;
      }

      const boardX = piece.x + x + offsetX;
      const boardY = piece.y + y + offsetY;

      if (boardX < 0 || boardX >= COLS || boardY >= ROWS) {
        return true;
      }

      if (boardY >= 0 && state.board[boardY][boardX]) {
        return true;
      }
    }
  }

  return false;
}

function mergePiece() {
  const { matrix, x: pieceX, y: pieceY, type } = state.current;
  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      const boardY = pieceY + y;
      const boardX = pieceX + x;
      if (value && boardY >= 0) {
        state.board[boardY][boardX] = type;
      }
    });
  });
}

function clearLines() {
  let cleared = 0;

  for (let y = ROWS - 1; y >= 0; y -= 1) {
    if (state.board[y].every(Boolean)) {
      state.board.splice(y, 1);
      state.board.unshift(Array(COLS).fill(""));
      cleared += 1;
      y += 1;
    }
  }

  if (cleared > 0) {
    state.lines += cleared;
    state.level = Math.floor(state.lines / 10) + 1;
    state.score += LINE_POINTS[cleared] * state.level;
  }
}

function movePiece(direction) {
  if (!canPlay()) {
    return;
  }

  if (!collides(state.current, direction, 0)) {
    state.current.x += direction;
    render();
  }
}

function softDrop() {
  if (!canPlay()) {
    return;
  }

  if (!collides(state.current, 0, 1)) {
    state.current.y += 1;
    state.score += 1;
  } else {
    lockPiece();
  }

  state.dropCounter = 0;
  render();
}

function hardDrop() {
  if (!canPlay()) {
    return;
  }

  let dropped = 0;
  while (!collides(state.current, 0, 1)) {
    state.current.y += 1;
    dropped += 1;
  }

  state.score += dropped * 2;
  lockPiece();
  render();
}

function rotate(matrix) {
  const size = matrix.length;
  const rotated = Array.from({ length: size }, () => Array(size).fill(0));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      rotated[x][size - 1 - y] = matrix[y][x];
    }
  }
  return rotated;
}

function rotatePiece() {
  if (!canPlay() || state.current.type === "O") {
    return;
  }

  const rotated = rotate(state.current.matrix);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collides(state.current, kick, 0, rotated)) {
      state.current.x += kick;
      state.current.matrix = rotated;
      render();
      return;
    }
  }
}

function holdPiece() {
  if (!canPlay() || !state.canHold) {
    return;
  }

  const currentType = state.current.type;
  if (state.holdType) {
    state.current = createPiece(state.holdType);
    state.holdType = currentType;
    if (collides(state.current)) {
      endGame();
    }
  } else {
    state.holdType = currentType;
    spawnPiece();
  }

  state.canHold = false;
  render();
}

function lockPiece() {
  mergePiece();
  clearLines();
  spawnPiece();
}

function getDropInterval() {
  return Math.max(90, 850 - (state.level - 1) * 70);
}

function canPlay() {
  return state.running && !state.paused && !state.gameOver && state.current;
}

function startGame() {
  state.board = createBoard();
  state.current = null;
  state.nextQueue = [];
  state.holdType = null;
  state.canHold = true;
  state.score = 0;
  state.level = 1;
  state.lines = 0;
  state.running = true;
  state.paused = false;
  state.gameOver = false;
  state.dropCounter = 0;
  state.lastTime = 0;
  refillQueue();
  spawnPiece();
  render();
}

function togglePause() {
  if (!state.running || state.gameOver) {
    return;
  }

  state.paused = !state.paused;
  state.lastTime = 0;
  render();
}

function endGame() {
  state.running = false;
  state.gameOver = true;
  state.paused = false;
}

function drawBoard() {
  const cells = state.board.map((row) => row.slice());

  if (state.current) {
    state.current.matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        const boardY = state.current.y + y;
        const boardX = state.current.x + x;
        if (value && boardY >= 0 && boardY < ROWS && boardX >= 0 && boardX < COLS) {
          cells[boardY][boardX] = state.current.type;
        }
      });
    });
  }

  boardEl.innerHTML = "";
  cells.flat().forEach((type) => {
    const cell = document.createElement("div");
    cell.className = type ? `cell piece-${type.toLowerCase()}` : "cell";
    boardEl.appendChild(cell);
  });
}

function drawMiniGrid(element, type) {
  element.innerHTML = "";
  const mini = Array.from({ length: MINI_SIZE }, () => Array(MINI_SIZE).fill(""));

  if (type) {
    const matrix = PIECES[type];
    const offsetX = Math.floor((MINI_SIZE - matrix[0].length) / 2);
    const offsetY = Math.floor((MINI_SIZE - matrix.length) / 2);
    matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value) {
          mini[y + offsetY][x + offsetX] = type;
        }
      });
    });
  }

  mini.flat().forEach((cellType) => {
    const cell = document.createElement("div");
    cell.className = cellType ? `mini-cell piece-${cellType.toLowerCase()}` : "mini-cell";
    element.appendChild(cell);
  });
}

function updateMessage() {
  if (state.gameOver) {
    messageEl.classList.remove("hidden");
    messageEl.innerHTML = "<strong>Game Over</strong><span>Press Enter to restart</span>";
    return;
  }

  if (state.paused) {
    messageEl.classList.remove("hidden");
    messageEl.innerHTML = "<strong>Paused</strong><span>Press P to resume</span>";
    return;
  }

  if (!state.running) {
    messageEl.classList.remove("hidden");
    messageEl.innerHTML = "<strong>Press Enter</strong><span>or Start to play</span>";
    return;
  }

  messageEl.classList.add("hidden");
}

function render() {
  drawBoard();
  drawMiniGrid(holdEl, state.holdType);
  drawMiniGrid(nextEl, state.nextQueue[0]);
  scoreEl.textContent = String(state.score);
  levelEl.textContent = String(state.level);
  linesEl.textContent = String(state.lines);
  startButton.textContent = state.gameOver || !state.running ? "Start" : "Restart";
  pauseButton.textContent = state.paused ? "Resume" : "Pause";
  updateMessage();
}

function update(time = 0) {
  if (!state.lastTime) {
    state.lastTime = time;
  }

  const deltaTime = time - state.lastTime;
  state.lastTime = time;

  if (canPlay()) {
    state.dropCounter += deltaTime;
    if (state.dropCounter > getDropInterval()) {
      softDrop();
    }
  }

  requestAnimationFrame(update);
}

document.addEventListener("keydown", (event) => {
  const key = event.key;

  if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === "Enter") {
    startGame();
    return;
  }

  if (key.toLowerCase() === "p") {
    togglePause();
    return;
  }

  if (key === "ArrowLeft") {
    movePiece(-1);
  } else if (key === "ArrowRight") {
    movePiece(1);
  } else if (key === "ArrowDown") {
    softDrop();
  } else if (key === "ArrowUp" || key.toLowerCase() === "x") {
    rotatePiece();
  } else if (key === " ") {
    hardDrop();
  } else if (key.toLowerCase() === "c") {
    holdPiece();
  }
});

startButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", togglePause);

render();
requestAnimationFrame(update);
