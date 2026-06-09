export function createInput(getPlayer, requestRestart, onJump = () => {}, requestNextLevel = () => {}) {
  const keys = {};
  const preventTouch = e => e.preventDefault();

  function jump() {
    const player = getPlayer();
    if (player.mountedHorseId) return;
    if (player.grounded) {
      player.vy = -14.5;
      onJump();
    }
  }

  function pressKey(k) {
    keys[k] = true;
  }

  function releaseKey(k) {
    keys[k] = false;
  }

  function bindHoldButton(id, key) {
    const button = document.getElementById(id);
    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      button.setPointerCapture?.(e.pointerId);
      pressKey(key);
    });
    const release = e => {
      e.preventDefault();
      releaseKey(key);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", () => releaseKey(key));
  }

  function bindTapButton(id, action) {
    const button = document.getElementById(id);
    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      action();
    });
  }

  document.addEventListener("contextmenu", preventTouch);

  document.addEventListener("keydown", e => {
    keys[e.key] = true;
    if (e.key.toLowerCase() === "r") {
      requestRestart();
      return;
    }
    if (e.key.toLowerCase() === "n" && !e.repeat) {
      requestNextLevel();
      return;
    }
    if (e.key === " " || e.key === "w" || e.key === "ArrowUp") {
      jump();
    }
  });

  document.addEventListener("keyup", e => {
    keys[e.key] = false;
  });

  bindHoldButton("btn-left", "a");
  bindHoldButton("btn-right", "d");
  bindTapButton("btn-jump", jump);
  bindTapButton("btn-restart", requestRestart);
  bindTapButton("btn-next", requestNextLevel);

  return keys;
}
