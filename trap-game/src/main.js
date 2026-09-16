import { Game } from "./game.js";
import { loadLevel, loadSettings } from "./levelLoader.js";
import "./styles.css";

const canvas = document.getElementById("game");
const settings = await loadSettings();

const urlLevel = new URLSearchParams(window.location.search).get("level");
const startLevelId = settings.levels.includes(urlLevel) ? urlLevel : settings.startLevel;
const startLevelIndex = Math.max(0, settings.levels.indexOf(startLevelId));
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
  },
  isFinalLevel: () => currentLevelIndex >= settings.levels.length - 1
});

await loadCurrentLevel(game);
game.start();
