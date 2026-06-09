import { Game } from "./game.js";
import { loadLevel, loadSettings } from "./levelLoader.js";

const canvas = document.getElementById("game");
const settings = await loadSettings();

const startLevelIndex = Math.max(0, settings.levels.indexOf(settings.startLevel));
let currentLevelIndex = startLevelIndex;

async function loadCurrentLevel(game) {
  const levelId = settings.levels[currentLevelIndex];
  const level = await loadLevel(levelId);
  game.loadLevel(level, currentLevelIndex);
}

const game = new Game({
  canvas,
  onLevelComplete: async activeGame => {
    currentLevelIndex++;

    if (currentLevelIndex >= settings.levels.length) {
      currentLevelIndex = startLevelIndex;
      activeGame.markFinalWin();
      return;
    }

    const nextLevel = await loadLevel(settings.levels[currentLevelIndex]);
    activeGame.loadLevel(nextLevel, currentLevelIndex);
  },
  onFinalRestart: async activeGame => {
    currentLevelIndex = startLevelIndex;
    await loadCurrentLevel(activeGame);
  }
});

await loadCurrentLevel(game);
game.start();
