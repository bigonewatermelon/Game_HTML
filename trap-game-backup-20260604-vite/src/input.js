export function createInput(getPlayer, restart) {
  const keys = {};

  function jump() {
    const player = getPlayer();
    if (player.grounded) {
      player.vy = -14.5;
    }
  }

  function pressKey(k) {
    keys[k] = true;
  }

  function releaseKey(k) {
    keys[k] = false;
  }

  document.addEventListener("keydown", e => {
    keys[e.key] = true;
    if (e.key === " " || e.key === "w" || e.key === "ArrowUp") {
      jump();
    }
    restart();
  });

  document.addEventListener("keyup", e => {
    keys[e.key] = false;
  });

  document.getElementById("btn-left").addEventListener("touchstart", e => {
    e.preventDefault();
    pressKey("a");
  });
  document.getElementById("btn-left").addEventListener("touchend", e => {
    e.preventDefault();
    releaseKey("a");
  });
  document.getElementById("btn-right").addEventListener("touchstart", e => {
    e.preventDefault();
    pressKey("d");
  });
  document.getElementById("btn-right").addEventListener("touchend", e => {
    e.preventDefault();
    releaseKey("d");
  });
  document.getElementById("btn-jump").addEventListener("touchstart", e => {
    e.preventDefault();
    jump();
  });

  document.getElementById("btn-left").addEventListener("mousedown", () => pressKey("a"));
  document.getElementById("btn-left").addEventListener("mouseup", () => releaseKey("a"));
  document.getElementById("btn-right").addEventListener("mousedown", () => pressKey("d"));
  document.getElementById("btn-right").addEventListener("mouseup", () => releaseKey("d"));
  document.getElementById("btn-jump").addEventListener("mousedown", jump);

  return keys;
}
