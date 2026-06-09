import { rectOverlap, landOn } from "./collision.js";
import { createInput } from "./input.js";
import { Renderer } from "./renderer.js";

const GRAVITY = 0.65;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class Game {
  constructor({ canvas, onLevelComplete, onFinalRestart }) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.onLevelComplete = onLevelComplete;
    this.onFinalRestart = onFinalRestart;
    this.levelIndex = 0;
    this.finalWin = false;
    this.hintTimer = 0;
    this.frameId = null;
    this.player = this.createPlayer({ x: 60, y: 348 });
    this.keys = createInput(() => this.player, () => this.restartIfStopped());
  }

  createPlayer(start) {
    return {
      x: start.x,
      y: start.y,
      w: 18,
      h: 22,
      vx: 0,
      vy: 0,
      grounded: false,
      trail: []
    };
  }

  loadLevel(level, levelIndex = 0) {
    this.level = clone(level);
    this.levelIndex = levelIndex;
    this.player = this.createPlayer(this.level.playerStart);
    this.keys = this.keys || {};
    this.dead = false;
    this.win = false;
    this.finalWin = false;
    this.trapCount = 0;
    this.camera = { x: 0 };
    this.groundSegs = clone(this.level.grounds);
    this.spikes = clone(this.level.spikes).map(s => ({ active: false, triggered: false, ...s }));
    this.fallingBlocks = clone(this.level.fallingBlocks).map(b => ({
      y: b.startY,
      speed: 0,
      falling: false,
      landed: false,
      ...b
    }));
    this.fakePlatforms = clone(this.level.fakePlatforms).map(fp => ({ alive: true, flash: 0, ...fp }));
    this.crusher = {
      x: -80,
      y: 0,
      w: 50,
      h: this.canvas.height,
      active: false,
      speed: this.level.crusher.speed,
      triggerX: this.level.crusher.triggerX,
      hint: this.level.crusher.hint
    };
    this.collapseTriggered = false;
    this.hintTimer = 0;
    document.getElementById("hud-hint").textContent = "";
    document.getElementById("hud-level").textContent = `LEVEL: ${levelIndex + 1}`;
    document.getElementById("hud-traps").textContent = "TRAPS: 0";
  }

  start() {
    const loop = () => {
      this.update();
      this.tickHint();
      this.draw();
      this.frameId = requestAnimationFrame(loop);
    };
    loop();
  }

  restartIfStopped() {
    if (this.dead) {
      this.loadLevel(this.level, this.levelIndex);
    } else if (this.win && this.finalWin) {
      this.onFinalRestart(this);
    }
  }

  showHint(msg) {
    document.getElementById("hud-hint").textContent = msg;
    this.hintTimer = 180;
  }

  tickHint() {
    if (this.hintTimer > 0) {
      this.hintTimer--;
      if (this.hintTimer === 0) {
        document.getElementById("hud-hint").textContent = "";
      }
    }
  }

  update() {
    if (this.dead || this.win) return;

    if (this.keys.d || this.keys.ArrowRight) this.player.vx = 4.5;
    else if (this.keys.a || this.keys.ArrowLeft) this.player.vx = -4.5;
    else this.player.vx = 0;

    this.player.x += this.player.vx;
    this.player.vy += GRAVITY;
    this.player.y += this.player.vy;
    this.player.grounded = false;

    this.player.trail.push({
      x: this.player.x + this.player.w / 2,
      y: this.player.y + this.player.h / 2
    });
    if (this.player.trail.length > 8) this.player.trail.shift();

    this.updateCollapseTrap();
    this.updateGroundCollision();
    this.updateSpikes();
    this.updateFallingBlocks();
    this.updateFakePlatforms();
    this.updateCrusher();

    if (this.player.x < 0) this.player.x = 0;
    if (this.player.y > this.canvas.height + 60) this.dead = true;
    if (rectOverlap(this.player, this.level.exit)) this.completeLevel();

    const targetCam = this.player.x - this.canvas.width * 0.3;
    this.camera.x += (targetCam - this.camera.x) * 0.12;
    this.camera.x = Math.max(0, Math.min(this.camera.x, this.level.worldWidth - this.canvas.width));

    document.getElementById("hud-traps").textContent = "TRAPS: " + this.trapCount;
  }

  updateCollapseTrap() {
    const trap = this.level.collapseTrap;
    if (!trap || this.collapseTriggered || this.player.x <= trap.triggerX) return;

    this.collapseTriggered = true;
    for (const replacement of trap.replacements) {
      this.groundSegs[replacement.index] = clone(replacement.segment);
    }
    this.trapCount++;
    this.showHint(trap.hint);
  }

  updateGroundCollision() {
    for (const g of this.groundSegs) {
      if (landOn(this.player, g)) {
        this.player.y = g.y - this.player.h;
        this.player.vy = 0;
        this.player.grounded = true;
      }
      if (rectOverlap(this.player, g)) {
        if (this.player.x + this.player.w > g.x && this.player.x < g.x && this.player.vx > 0) {
          this.player.x = g.x - this.player.w;
          this.player.vx = 0;
        }
        if (this.player.x < g.x + g.w && this.player.x + this.player.w > g.x + g.w && this.player.vx < 0) {
          this.player.x = g.x + g.w;
          this.player.vx = 0;
        }
      }
    }
  }

  updateSpikes() {
    for (const s of this.spikes) {
      if (!s.triggered && this.player.x + this.player.w > s.triggerX - 60 && this.player.x < s.triggerX + 60) {
        s.triggered = true;
        s.active = true;
        this.trapCount++;
        this.showHint(s.hint);
      }
      if (s.active && rectOverlap(this.player, { x: s.x + 4, y: s.y, w: s.w - 8, h: s.h })) {
        this.dead = true;
      }
    }
  }

  updateFallingBlocks() {
    for (const b of this.fallingBlocks) {
      if (!b.falling && !b.landed && this.player.x + this.player.w > b.triggerX && this.player.x < b.triggerX + 60) {
        b.falling = true;
        this.trapCount++;
        this.showHint(b.hint);
      }
      if (b.falling && !b.landed) {
        b.speed += 0.7;
        b.y += b.speed;
        const floorY = this.level.groundY - b.h;
        if (b.y >= floorY) {
          b.y = floorY;
          b.landed = true;
          b.falling = false;
        }
      }
      if ((!b.landed || b.falling) && rectOverlap(this.player, b)) {
        this.dead = true;
      }
    }
  }

  updateFakePlatforms() {
    for (const fp of this.fakePlatforms) {
      if (!fp.alive) continue;
      if (landOn(this.player, fp)) {
        this.player.y = fp.y - this.player.h;
        this.player.vy = 0;
        this.player.grounded = true;
        fp.flash++;
        if (fp.flash > 6) {
          fp.alive = false;
          this.trapCount++;
          this.showHint(fp.hint);
        }
      }
    }
  }

  updateCrusher() {
    if (this.player.x > this.crusher.triggerX && !this.crusher.active) {
      this.crusher.active = true;
      this.crusher.x = this.camera.x - 40;
      this.trapCount++;
      this.showHint(this.crusher.hint);
    }
    if (this.crusher.active) {
      this.crusher.x += this.crusher.speed;
      if (rectOverlap(this.player, this.crusher)) this.dead = true;
    }
  }

  completeLevel() {
    this.win = true;
    this.onLevelComplete(this);
  }

  markFinalWin() {
    this.finalWin = true;
  }

  draw() {
    this.renderer.draw({
      player: this.player,
      camera: this.camera,
      groundSegs: this.groundSegs,
      spikes: this.spikes,
      fallingBlocks: this.fallingBlocks,
      fakePlatforms: this.fakePlatforms,
      crusher: this.crusher,
      exit: this.level.exit,
      dead: this.dead,
      win: this.win,
      finalWin: this.finalWin,
      trapCount: this.trapCount
    });
  }
}
