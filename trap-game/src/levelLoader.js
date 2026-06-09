import settings from "./levels/settings.json";

const levelModules = import.meta.glob("./levels/*.json", {
  eager: true,
  import: "default"
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function parseTileMap(level) {
  if (!level.tileMap) return level;

  const tileSize = level.tileSize || 24;
  const tileWidth = level.tileWidth || tileSize;
  const tileHeight = level.tileHeight || tileSize;
  const playerSize = level.playerSize || { w: 18, h: 22 };
  const rows = level.tileMap;
  const rowCount = rows.length;
  const colCount = Math.max(...rows.map(row => row.length));
  const grounds = [];
  const invisibleWalls = [];
  const spikes = [];
  const fallingBlocks = [];
  const fakeDoors = [];
  const exitCandidates = [];
  let playerStart = level.playerStart;
  let exit = level.exit;

  for (let row = 0; row < rowCount; row++) {
    const line = rows[row].padEnd(colCount, " ");
    let col = 0;

    while (col < colCount) {
      if (line[col] !== "#") {
        col++;
        continue;
      }

      const start = col;
      while (col < colCount && line[col] === "#") col++;
      grounds.push({
        x: start * tileWidth,
        y: row * tileHeight,
        w: (col - start) * tileWidth,
        h: tileHeight
      });
    }

    for (let c = 0; c < colCount; c++) {
      const symbol = line[c];
      const x = c * tileWidth;
      const y = row * tileHeight;

      if (symbol === "p" || symbol === "P") {
        playerStart = {
          x: x + 3,
          y: y + tileHeight - playerSize.h
        };
      } else if (symbol === "^") {
        const spikeHeight = Math.min(16, tileHeight);
        spikes.push({
          x,
          y: y + tileHeight - spikeHeight,
          w: tileWidth,
          h: spikeHeight,
          triggerX: x,
          active: true,
          triggered: true,
          hint: "WATCH YOUR STEP"
        });
      } else if (symbol === "B") {
        const block = {
          x: x + 1,
          startY: y + 1,
          w: tileWidth - 2,
          h: tileHeight - 2,
          triggerX: x - tileWidth
        };
        const hint = level.fallingBlockHint ?? "ABOVE YOU";
        if (hint) block.hint = hint;
        fallingBlocks.push(block);
      } else if (symbol === "F") {
        fakeDoors.push({
          x: x + 2,
          y,
          w: tileWidth - 4,
          h: tileHeight * 2,
          hint: "WRONG DOOR"
        });
      } else if (symbol === "E") {
        const candidate = {
          x: x + 2,
          y,
          w: tileWidth - 4,
          h: tileHeight * 2
        };
        exitCandidates.push(candidate);
        exit = exit || candidate;
      } else if (symbol === "I") {
        invisibleWalls.push({
          x,
          y,
          w: tileWidth,
          h: tileHeight
        });
      }
    }
  }

  for (const block of fallingBlocks) {
    const blockCenterX = block.x + block.w / 2;
    const nearestGround = grounds
      .filter(g => blockCenterX >= g.x && blockCenterX <= g.x + g.w && g.y > block.startY)
      .sort((a, b) => a.y - b.y)[0];

    block.landY = nearestGround ? nearestGround.y - block.h : (rowCount - 1) * tileHeight - block.h;
  }

  return {
    ...level,
    worldWidth: level.worldWidth || colCount * tileWidth,
    groundY: level.groundY || (rowCount - 1) * tileHeight,
    playerStart,
    exit,
    exitCandidates,
    grounds,
    invisibleWalls,
    spikes,
    fallingBlocks,
    fakePlatforms: level.fakePlatforms || [],
    fakeDoors,
    crusher: level.crusher || null
  };
}

export async function loadSettings() {
  return clone(settings);
}

export async function loadLevel(levelId) {
  const path = `./levels/${levelId}.json`;
  const level = levelModules[path];

  if (!level) {
    throw new Error(`Could not load ${levelId}.json. Check src/levels/settings.json.`);
  }

  return clone(parseTileMap(level));
}
