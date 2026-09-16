import { rectOverlap, landOn, hitCeiling } from "./collision.js";
import { createInput } from "./input.js";
import { Renderer } from "./renderer.js";

const GRAVITY = 0.65;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function smoothStep(t) {
  return t * t * (3 - 2 * t);
}

export class Game {
  constructor({ canvas, onLevelComplete, onFinalRestart, isFinalLevel }) {
    this.canvas = canvas;
    this.defaultCanvas = {
      width: canvas.width,
      height: canvas.height
    };
    this.renderer = new Renderer(canvas);
    this.onLevelComplete = onLevelComplete;
    this.onFinalRestart = onFinalRestart;
    this.isFinalLevel = isFinalLevel;
    this.levelIndex = 0;
    this.finalWin = false;
    this.hintTimer = 0;
    this.hintAnimation = null;
    this.viewFlippedByJump = false;
    this.viewZoom = 1;
    this.exitAnimation = null;
    this.frameId = null;
    this.hudHintEl = document.getElementById("hud-hint");
    this.screenHintEl = document.getElementById("screen-hint");
    this.player = this.createPlayer({ x: 60, y: 348 });
    this.keys = createInput(
      () => this.player,
      () => this.handleRestartRequest(),
      () => this.handleJump(),
      () => this.handleNextLevelRequest()
    );
  }

  createPlayer(start, size = {}) {
    return {
      x: start.x,
      y: start.y,
      w: size.w || 18,
      h: size.h || 22,
      vx: 0,
      vy: 0,
      facing: 1,
      mountedHorseId: null,
      knockback: null,
      grounded: false,
      trail: []
    };
  }

  loadLevel(level, levelIndex = 0) {
    this.levelTemplate = clone(level);
    this.level = clone(level);
    this.resizeCanvasForLevel(this.level);
    this.levelIndex = levelIndex;
    this.player = this.createPlayer(this.level.playerStart, this.level.playerSize);
    this.keys = this.keys || {};
    this.dead = false;
    this.win = false;
    this.noDeath = Boolean(this.level.noDeath);
    this.finalWin = false;
    this.viewFlippedByJump = false;
    this.viewZoom = 1;
    this.exitAnimation = null;
    this.exitLockFailed = false;
    this.throwWaves = [];
    this.trapCount = 0;
    this.camera = { x: 0 };
    const decisionDoorMode = this.level.exitMode === "firstTouchedFake" ||
      this.level.exitMode === "allButLastTouchedFake" ||
      this.level.exitMode === "firstTouchedTrue" ||
      this.level.exitMode === "fixedTrueDoorDarts" ||
      this.level.exitMode === "randomTrueRespawnFake" ||
      this.level.exitMode === "endlessRespawnFake";
    this.level.exit = decisionDoorMode ? null : this.pickExit(this.level);
    this.decisionDoors = decisionDoorMode
      ? clone(this.level.exitCandidates || []).map(door => ({ triggered: false, hint: "WRONG DOOR", ...door }))
      : [];
    if (this.level.exitMode === "randomTrueRespawnFake" && this.decisionDoors.length > 0) {
      const trueIndex = Math.floor(Math.random() * this.decisionDoors.length);
      this.decisionDoors[trueIndex].true = true;
    }
    this.groundSegs = clone(this.level.grounds || []);
    this.invisibleWalls = clone(this.level.invisibleWalls || []);
    this.spikes = clone(this.level.spikes || []).map(s => ({ active: false, triggered: false, ...s }));
    this.fallingBlocks = clone(this.level.fallingBlocks || []).map(b => ({
      y: b.startY,
      speed: 0,
      falling: false,
      landed: false,
      ...b
    }));
    this.fakePlatforms = clone(this.level.fakePlatforms || []).map(fp => ({ alive: true, flash: 0, ...fp }));
    this.trapFloors = clone(this.level.trapFloors || []).map(floor => ({
      state: "idle",
      frame: 0,
      triggered: false,
      ...floor
    }));
    this.movingPlatforms = clone(this.level.movingPlatforms || []).map(platform => ({
      baseX: platform.x,
      baseY: platform.y,
      state: "idle",
      triggered: false,
      ...platform
    }));
    this.springs = clone(this.level.springs || []);
    this.horses = clone(this.level.horses || []).map(horse => ({
      active: false,
      ridden: false,
      exitSpawned: false,
      ...horse
    }));
    this.ghosts = clone(this.level.ghosts || []).map(ghost => ({
      active: true,
      watched: false,
      ...ghost
    }));
    this.laserGates = clone(this.level.laserGates || []).map(laser => ({
      frame: laser.offset || 0,
      active: false,
      warning: false,
      counted: false,
      ...laser
    }));
    this.windZones = clone(this.level.windZones || []).map(zone => ({
      touched: false,
      ...zone
    }));
    this.blinkPlatforms = clone(this.level.blinkPlatforms || []).map(platform => ({
      frame: platform.offset || 0,
      solid: true,
      ...platform
    }));
    this.mirrorClones = clone(this.level.mirrorClones || []).map(cloneConfig => ({
      active: false,
      history: [],
      x: cloneConfig.x || 0,
      y: cloneConfig.y || 0,
      w: cloneConfig.w || this.player.w,
      h: cloneConfig.h || this.player.h,
      counted: false,
      ...cloneConfig
    }));
    this.riftPairs = clone(this.level.riftPairs || []).map(rift => ({
      cooldown: 0,
      touched: false,
      ...rift
    }));
    this.buttons = clone(this.level.buttons || []).map(button => ({ pressed: false, ...button }));
    this.buttonStates = {};
    this.fakeDoors = [
      ...clone(this.level.fakeDoors || []),
      ...this.getInactiveExitDoors(this.level)
    ].map(fd => ({ triggered: false, ...fd }));
    const crusherConfig = this.level.crusher || {};
    this.crusher = {
      x: -80,
      y: 0,
      w: 50,
      h: this.canvas.height,
      active: false,
      enabled: Boolean(this.level.crusher),
      speed: crusherConfig.speed || 0,
      triggerX: crusherConfig.triggerX ?? Infinity,
      hint: crusherConfig.hint || "",
      color: crusherConfig.color,
      toothColor: crusherConfig.toothColor
    };
    this.dartConfig = {
      w: this.level.dart?.w || 14,
      h: this.level.dart?.h || 8,
      initialSpeed: this.level.dart?.initialSpeed || this.level.dart?.speed || 3.2,
      acceleration: this.level.dart?.acceleration || 0,
      maxSpeed: this.level.dart?.maxSpeed || this.level.dart?.speed || 3.2
    };
    this.darts = [];
    this.squeezeWalls = this.level.squeezeWalls
      ? {
          active: false,
          speed: this.level.squeezeWalls.speed || 1,
          acceleration: this.level.squeezeWalls.acceleration || 0,
          maxSpeed: this.level.squeezeWalls.maxSpeed || this.level.squeezeWalls.speed || 1,
          hint: this.level.squeezeWalls.hint || "",
          left: clone(this.level.squeezeWalls.left),
          right: clone(this.level.squeezeWalls.right)
        }
      : null;
    this.collapseTriggered = false;
    this.clearHint();
    document.getElementById("hud-level").textContent = `LEVEL: ${this.level.label || this.getPhaseLevelLabel(levelIndex)}`;
    document.getElementById("hud-traps").textContent = "TRAPS: 0";
    this.showHint(this.level.startHint || this.level.name || `LEVEL ${levelIndex + 1}`, { animate: true });
  }

  resizeCanvasForLevel(level) {
    const width = level.canvas?.width || this.defaultCanvas.width;
    const height = level.canvas?.height || this.defaultCanvas.height;

    if (this.canvas.width !== width) {
      this.canvas.width = width;
    }
    if (this.canvas.height !== height) {
      this.canvas.height = height;
    }

    this.renderer.resize(width, height);
  }

  getPhaseLevelLabel(levelIndex) {
    return `${Math.floor(levelIndex / 5) + 1}-${(levelIndex % 5) + 1}`;
  }

  getCurrentPhase() {
    const labelPhase = Number(String(this.level.label || "").split("-")[0]);
    if (Number.isFinite(labelPhase) && labelPhase > 0) {
      return labelPhase;
    }
    return Math.floor(this.levelIndex / 5) + 1;
  }

  pickExit(level) {
    if (!level.exitCandidates || level.exitCandidates.length === 0) {
      return clone(level.exit);
    }

    const index = Math.floor(Math.random() * level.exitCandidates.length);
    level.activeExitIndex = index;
    return clone(level.exitCandidates[index]);
  }

  getInactiveExitDoors(level) {
    if (!level.exitCandidates || level.exitCandidates.length <= 1) {
      return [];
    }

    return level.exitCandidates
      .filter((_candidate, index) => index !== level.activeExitIndex)
      .map(candidate => ({ hint: "WRONG EXIT", ...candidate }));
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

  handleRestartRequest() {
    if (this.win && this.finalWin) {
      this.onFinalRestart(this);
    } else if (this.win) {
      this.onLevelComplete(this);
    } else {
      this.loadLevel(this.levelTemplate, this.levelIndex);
    }
  }

  handleNextLevelRequest() {
    if (this.finalWin) {
      this.onFinalRestart(this);
      return;
    }

    this.onLevelComplete(this);
  }

  handleJump() {
    if (this.level.view?.invertOnJump) {
      this.viewFlippedByJump = true;
    }

    if (!this.squeezeWalls || this.squeezeWalls.active) return;

    this.squeezeWalls.active = true;
    this.trapCount++;
    if (this.squeezeWalls.hint) {
      this.showHint(this.squeezeWalls.hint);
    }
  }

  showHint(msg, options = {}) {
    this.hudHintEl.textContent = msg;
    this.hintTimer = 180;
    if (options.animate) {
      this.hudHintEl.classList.add("hud-hint-hidden");
      this.playHintAnimation(msg);
    }
  }

  clearHint() {
    this.hintTimer = 0;
    this.hudHintEl.textContent = "";
    this.hudHintEl.classList.remove("hud-hint-hidden");
    if (this.hintAnimation) {
      this.hintAnimation.cancel();
      this.hintAnimation = null;
    }
    if (this.screenHintEl) {
      this.screenHintEl.textContent = "";
      this.screenHintEl.style.opacity = "0";
    }
  }

  playHintAnimation(msg) {
    if (!this.screenHintEl || !this.screenHintEl.animate) {
      this.hudHintEl.classList.remove("hud-hint-hidden");
      return;
    }

    if (this.hintAnimation) {
      this.hintAnimation.cancel();
    }

    const canvasRect = this.canvas.getBoundingClientRect();
    const hintRect = this.hudHintEl.getBoundingClientRect();
    const startX = canvasRect.left + canvasRect.width / 2;
    const startY = canvasRect.top + canvasRect.height / 2;
    const endX = hintRect.left + hintRect.width / 2;
    const endY = hintRect.top + hintRect.height / 2;

    this.screenHintEl.textContent = msg;
    this.screenHintEl.style.opacity = "1";

    this.hintAnimation = this.screenHintEl.animate(
      [
        {
          left: `${startX}px`,
          top: `${startY}px`,
          opacity: 0,
          transform: "translate(-50%, -50%) scale(1)"
        },
        {
          left: `${startX}px`,
          top: `${startY}px`,
          opacity: 1,
          transform: "translate(-50%, -50%) scale(1)",
          offset: 0.18
        },
        {
          left: `${startX}px`,
          top: `${startY}px`,
          opacity: 1,
          transform: "translate(-50%, -50%) scale(1)",
          offset: 0.72
        },
        {
          left: `${endX}px`,
          top: `${endY}px`,
          opacity: 0.9,
          transform: "translate(-50%, -50%) scale(0.24)"
        }
      ],
      {
        duration: 2100,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)"
      }
    );

    this.hintAnimation.onfinish = () => {
      this.screenHintEl.style.opacity = "0";
      this.hudHintEl.classList.remove("hud-hint-hidden");
      this.hintAnimation = null;
    };
  }

  tickHint() {
    if (this.hintTimer > 0) {
      this.hintTimer--;
      if (this.hintTimer === 0) {
        this.clearHint();
      }
    }
  }

  update() {
    if (this.exitAnimation) {
      this.updateExitAnimation();
      return;
    }

    if (this.dead || this.win) return;

    const leftPressed = this.keys.a || this.keys.ArrowLeft;
    const rightPressed = this.keys.d || this.keys.ArrowRight;
    const gazeLocked = this.keys.s || this.keys.S || this.keys.ArrowDown;
    const phase = this.getCurrentPhase();
    const reverseHorizontal = this.level.controls?.reverseHorizontal ?? phase === 2;
    const moveSpeed = this.player.grounded ? 4.5 : (this.level.controls?.airSpeed || 4.1);

    this.player.gazeLocked = Boolean(gazeLocked);
    if (!this.player.gazeLocked) {
      if (rightPressed) this.player.facing = 1;
      if (leftPressed) this.player.facing = -1;
    }

    if (this.player.knockback?.frames > 0) {
      this.player.vx = this.player.knockback.vx;
      this.player.knockback.vx *= this.player.knockback.damping || 0.9;
      this.player.knockback.frames--;
      if (this.player.knockback.frames <= 0) {
        this.player.knockback = null;
      }
    } else if (this.player.mountedHorseId) this.player.vx = 0;
    else if (rightPressed) this.player.vx = reverseHorizontal ? -moveSpeed : moveSpeed;
    else if (leftPressed) this.player.vx = reverseHorizontal ? moveSpeed : -moveSpeed;
    else this.player.vx = 0;

    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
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
    this.updateThrowWaves();
    this.updateWindZones();
    this.updateGroundCollision();
    this.updateTrapFloors();
    this.updateGroundTouchTraps();
    this.updateBlinkPlatforms();
    this.updateInvisibleWallCollision();
    this.updateSpikes();
    this.updateFallingBlocks();
    this.updateMovingPlatforms();
    this.updateSprings();
    this.updateHorses();
    this.updateButtons();
    this.updateFakePlatforms();
    this.updateFakeDoors();
    this.updateDecisionDoors();
    this.updateDart();
    this.updateGhosts();
    this.updateLaserGates();
    this.updateMirrorClones();
    this.updateRiftPairs();
    this.updateSqueezeWalls();
    this.updateCrusher();

    if (this.viewFlippedByJump && this.player.grounded) {
      this.viewFlippedByJump = false;
    }

    if (this.noDeath && this.dead) this.dead = false;
    if (this.dead) return;

    this.clampPlayerToLevelBounds();
    if (this.player.y > this.canvas.height + 60) {
      if (this.noDeath) {
        this.player.x = this.level.playerStart.x;
        this.player.y = this.level.playerStart.y;
        this.player.vx = 0;
        this.player.vy = 0;
      } else {
        this.dead = true;
      }
    }
    if (this.level.exit && rectOverlap(this.player, this.level.exit)) this.handleExitTouch(this.level.exit);

    if (this.level.camera?.mode === "fixed") {
      this.camera.x = this.level.camera.x || 0;
    } else {
      const targetCam = this.player.x - this.canvas.width * 0.3;
      this.camera.x += (targetCam - this.camera.x) * 0.12;
      this.camera.x = Math.max(0, Math.min(this.camera.x, this.level.worldWidth - this.canvas.width));
    }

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

  updateThrowWaves() {
    this.throwWaves = this.throwWaves
      .map(wave => ({ ...wave, frame: wave.frame + 1 }))
      .filter(wave => wave.frame < wave.duration);
  }

  clampPlayerToLevelBounds() {
    const minX = this.level.bounds?.minX ?? 0;
    const maxX = this.level.bounds?.maxX ?? (
      this.level.camera?.mode === "fixed"
        ? this.canvas.width - this.player.w
        : this.level.worldWidth - this.player.w
    );

    if (this.player.x < minX) {
      this.player.x = minX;
      this.player.vx = 0;
    }
    if (this.player.x > maxX) {
      this.player.x = maxX;
      this.player.vx = 0;
    }
  }

  updateGroundCollision() {
    for (const g of this.groundSegs) {
      this.resolveSolidCollision(g);
    }
  }

  updateInvisibleWallCollision() {
    for (const wall of this.invisibleWalls) {
      this.resolveHorizontalCollision(wall);
    }
  }

  resolveSolidCollision(solid) {
    if (landOn(this.player, solid)) {
      this.player.y = solid.y - this.player.h;
      this.player.vy = 0;
      this.player.grounded = true;
    }
    if (hitCeiling(this.player, solid)) {
      this.player.y = solid.y + solid.h;
      this.player.vy = 0;
    }
    this.resolveHorizontalCollision(solid);
  }

  resolveHorizontalCollision(solid) {
    if (!rectOverlap(this.player, solid)) return;

    const playerCenter = this.player.x + this.player.w / 2;
    const solidCenter = solid.x + solid.w / 2;
    const cameFromLeft = this.player.prevX + this.player.w <= solid.x;
    const cameFromRight = this.player.prevX >= solid.x + solid.w;

    if (cameFromLeft || (!cameFromRight && playerCenter < solidCenter)) {
      this.player.x = solid.x - this.player.w;
    } else {
      this.player.x = solid.x + solid.w;
    }
    this.player.vx = 0;
  }

  updateGroundTouchTraps() {
    for (const ground of this.groundSegs) {
      if (!ground.dartOnTouch || ground.dartTriggered) continue;

      const overlapsX = this.player.x + this.player.w > ground.x && this.player.x < ground.x + ground.w;
      const standingOnTop = overlapsX && Math.abs(this.player.y + this.player.h - ground.y) <= 1;
      if (!standingOnTop && !rectOverlap(this.player, ground)) continue;

      ground.dartTriggered = true;
      this.trapCount++;
      if (ground.exitOnTouch) {
        this.level.exit = clone(ground.exitOnTouch);
      }
      this.spawnHorizontalDart(ground.dartOnTouch);
      if (ground.dartOnTouch.hint) {
        this.showHint(ground.dartOnTouch.hint);
      }
    }
  }

  updateTrapFloors() {
    for (const floor of this.trapFloors) {
      const base = { x: floor.x, y: floor.y, w: floor.w, h: floor.h };
      const playerCenterX = this.player.x + this.player.w / 2;
      const sameX = playerCenterX >= (floor.triggerX ?? floor.x) &&
        playerCenterX <= (floor.triggerEndX ?? floor.x + floor.w);
      const landedOnFloor =
        this.player.prevY + this.player.h <= floor.y &&
        this.player.y + this.player.h >= floor.y &&
        this.player.x + this.player.w > floor.x &&
        this.player.x < floor.x + floor.w &&
        this.player.vy >= 0;
      const shouldTrigger = floor.triggerMode === "land" ? landedOnFloor : sameX;

      if (!floor.triggered && shouldTrigger) {
        floor.triggered = true;
        floor.state = "standing";
        floor.frame = floor.standFrames || 42;
        floor.knocked = false;
        floor.pendingLandingHit = floor.triggerMode === "land";
        this.trapCount++;
        if (floor.hint) {
          this.showHint(floor.hint);
        }
      }

      if (floor.state === "standing") {
        floor.frame--;
        const standHeight = floor.standHeight || 78;
        const direction = floor.knockDirection === "right" ? 1 : -1;
        const upright = {
          x: floor.x,
          y: floor.y - standHeight,
          w: floor.h,
          h: standHeight
        };
        const slapSweep = {
          x: direction > 0 ? floor.x : floor.x - standHeight,
          y: floor.y - standHeight,
          w: floor.w + standHeight,
          h: standHeight + floor.h
        };
        const shouldKnockPlayer =
          floor.pendingLandingHit ||
          rectOverlap(this.player, upright) ||
          rectOverlap(this.player, slapSweep);

        if (!floor.knocked && shouldKnockPlayer) {
          if (floor.resizePlayerOnHit) {
            const previousCenterX = this.player.x + this.player.w / 2;
            const previousBottom = this.player.y + this.player.h;
            this.player.w = Math.max(floor.resizePlayerOnHit.minW || 8, this.player.w - (floor.resizePlayerOnHit.subW || 3));
            this.player.h = Math.min(floor.resizePlayerOnHit.maxH || 42, this.player.h + (floor.resizePlayerOnHit.addH || 5));
            this.player.x = previousCenterX - this.player.w / 2;
            this.player.y = previousBottom - this.player.h;
          }
          this.player.knockback = {
            vx: direction * (floor.pushSpeed || 9),
            frames: floor.knockFrames || 26,
            damping: floor.knockDamping || 0.91
          };
          this.player.vx = this.player.knockback.vx;
          this.player.vy = -(floor.knockVy || 6);
          this.throwWaves.push({
            x: upright.x,
            y: floor.y - standHeight / 2,
            frame: 0,
            duration: floor.waveFrames || 30,
            direction,
            strength: floor.waveStrength || 1
          });
          floor.knocked = true;
          floor.pendingLandingHit = false;
        }

        if (floor.frame <= 0) {
          floor.state = floor.repeat ? "idle" : "normal";
          if (floor.repeat) {
            floor.triggered = false;
            floor.knocked = false;
            floor.pendingLandingHit = false;
          }
        }
      }

      this.resolveSolidCollision(base);
    }
  }


  updateWindZones() {
    for (const zone of this.windZones || []) {
      const margin = zone.margin ?? 10;
      const influence = {
        x: zone.x - margin,
        y: zone.y - margin,
        w: zone.w + margin * 2,
        h: zone.h + margin * 2
      };
      if (!rectOverlap(this.player, influence)) continue;

      const forceX = Number(zone.forceX || 0);
      const forceY = Number(zone.forceY || 0);
      const driftScale = Number(zone.driftScale ?? 2.8);
      const liftScale = Number(zone.liftScale ?? 2.6);

      this.player.x += forceX * driftScale;
      this.player.y += forceY * liftScale;
      this.player.vx += forceX;

      if (forceY < 0) {
        const liftSpeed = Number(zone.liftSpeed ?? -2.8);
        this.player.vy = Math.min(this.player.vy + forceY, liftSpeed);
        this.player.grounded = false;
      } else {
        this.player.vy += forceY;
      }

      if (!zone.touched) {
        zone.touched = true;
        this.trapCount++;
        if (zone.hint) this.showHint(zone.hint);
      }
    }
  }

  updateBlinkPlatforms() {
    for (const platform of this.blinkPlatforms || []) {
      platform.frame++;
      const cycle = platform.cycle || 120;
      const solidFrames = platform.solidFrames || Math.floor(cycle / 2);
      platform.solid = platform.frame % cycle < solidFrames;
      if (platform.solid) {
        this.resolveSolidCollision(platform);
      }
    }
  }

  updateLaserGates() {
    for (const laser of this.laserGates || []) {
      laser.frame++;
      const cycle = laser.cycle || 120;
      const activeFrames = laser.activeFrames || 52;
      const warningFrames = laser.warningFrames || 18;
      const phase = laser.frame % cycle;
      laser.active = phase < activeFrames;
      laser.warning = phase >= cycle - warningFrames;

      if ((laser.active || laser.warning) && !laser.counted) {
        laser.counted = true;
        this.trapCount++;
        if (laser.hint) this.showHint(laser.hint);
      }
      if (phase === activeFrames + 1) {
        laser.counted = false;
      }
      if (laser.active && rectOverlap(this.player, laser)) {
        this.dead = true;
      }
    }
  }

  updateMirrorClones() {
    const playerCenter = {
      x: this.player.x + this.player.w / 2,
      y: this.player.y + this.player.h / 2
    };

    for (const mirror of this.mirrorClones || []) {
      mirror.history.push(playerCenter);
      const delay = mirror.delay || 34;
      if (mirror.history.length > delay + 4) mirror.history.shift();

      if (!mirror.active && this.player.x >= (mirror.triggerX ?? -Infinity)) {
        mirror.active = true;
        if (!mirror.counted) {
          mirror.counted = true;
          this.trapCount++;
          if (mirror.hint) this.showHint(mirror.hint);
        }
      }
      if (!mirror.active) continue;

      const source = mirror.history[0] || playerCenter;
      const mirrorMin = mirror.mirrorMin ?? 0;
      const mirrorMax = mirror.mirrorMax ?? this.level.worldWidth;
      const mirrorTop = mirror.mirrorTop ?? 0;
      const mirrorBottom = mirror.mirrorBottom ?? this.canvas.height;
      const centerX = mirror.mode === "vertical" ? source.x : mirrorMin + mirrorMax - source.x;
      const centerY = mirror.mode === "vertical" ? mirrorTop + mirrorBottom - source.y : source.y;
      mirror.x = centerX - mirror.w / 2;
      mirror.y = (mirror.fixedY ?? (centerY - mirror.h / 2));

      if (rectOverlap(this.player, mirror)) {
        this.dead = true;
      }
    }
  }

  updateRiftPairs() {
    for (const rift of this.riftPairs || []) {
      rift.cooldown = Math.max(0, (rift.cooldown || 0) - 1);
      if (rift.cooldown > 0 || !rift.from || !rift.to || !rectOverlap(this.player, rift.from)) continue;

      this.player.x = rift.to.x;
      this.player.y = rift.to.y;
      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;
      this.player.vx = rift.exitVx ?? this.player.vx;
      this.player.vy = rift.exitVy ?? this.player.vy;
      rift.cooldown = rift.cooldownFrames || 40;
      if (!rift.touched) {
        rift.touched = true;
        this.trapCount++;
        if (rift.hint) this.showHint(rift.hint);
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
      const hitbox = s.direction === "left" || s.direction === "right"
        ? { x: s.x, y: s.y + 4, w: s.w, h: s.h - 8 }
        : { x: s.x + 4, y: s.y, w: s.w - 8, h: s.h };
      if (s.active && rectOverlap(this.player, hitbox)) {
        this.dead = true;
      }
    }
  }

  updateFallingBlocks() {
    for (const b of this.fallingBlocks) {
      if (!b.falling && !b.landed && this.player.x + this.player.w > b.triggerX && this.player.x < b.triggerX + 60) {
        b.falling = true;
        this.trapCount++;
        if (b.hint) {
          this.showHint(b.hint);
        }
      }
      if (b.falling && !b.landed) {
        b.speed += 0.7;
        b.y += b.speed;
        const floorY = b.landY ?? this.level.groundY - b.h;
        if (rectOverlap(this.player, b)) {
          this.dead = true;
          continue;
        }
        if (b.y >= floorY) {
          b.y = floorY;
          b.landed = true;
          b.falling = false;
          if (rectOverlap(this.player, b)) {
            this.dead = true;
            continue;
          }
        }
      }
      if (!b.falling) {
        this.resolveSolidCollision(b);
      }
    }
  }

  updateFakePlatforms() {
    for (const fp of this.fakePlatforms) {
      if (!fp.alive) continue;

      if (
        fp.breakWhenPlayerReachesX != null &&
        this.player.x + this.player.w >= fp.breakWhenPlayerReachesX
      ) {
        this.breakFakePlatform(fp);
        continue;
      }

      if (landOn(this.player, fp)) {
        this.player.y = fp.y - this.player.h;
        this.player.vy = 0;
        this.player.grounded = true;
        fp.flash++;
        if (fp.flash > 6) {
          this.breakFakePlatform(fp);
        }
      }
    }
  }

  breakFakePlatform(fp) {
    if (!fp.alive) return;

    fp.alive = false;
    this.trapCount++;
    if (fp.activateHorseOnBreak) {
      this.activateHorse(fp.activateHorseOnBreak);
    }
    if (fp.hint) {
      this.showHint(fp.hint);
    }
  }

  updateMovingPlatforms() {
    for (const platform of this.movingPlatforms) {
      const triggerX = platform.triggerX ?? platform.x - 70;
      const triggerRange = platform.triggerRange ?? 160;
      const triggerY = platform.triggerY ?? -Infinity;
      const triggerHeight = platform.triggerHeight ?? Infinity;
      const playerCenterY = this.player.y + this.player.h / 2;
      const horizontallyAligned = this.player.x + this.player.w > triggerX && this.player.x < triggerX + triggerRange;
      const sameXAligned = this.player.x + this.player.w > platform.x && this.player.x < platform.x + platform.w;
      const verticallyAligned = playerCenterY >= triggerY && playerCenterY <= triggerY + triggerHeight;
      const shouldTrigger = platform.triggerMode === "sameX"
        ? sameXAligned
        : horizontallyAligned && verticallyAligned;

      if (!platform.triggered && shouldTrigger) {
        platform.triggered = true;
        platform.state = "away";
        this.trapCount++;
        if (platform.hint) {
          this.showHint(platform.hint);
        }
      }

      const previousX = platform.x;
      const targetX = platform.state === "away" ? platform.awayX : platform.baseX;
      const speed = platform.state === "away"
        ? (platform.awaySpeed || 7)
        : (platform.returnSpeed || 0.8);
      const delta = targetX - platform.x;

      if (Math.abs(delta) <= speed) {
        platform.x = targetX;
        if (platform.state === "away") {
          platform.state = "return";
        }
      } else {
        platform.x += Math.sign(delta) * speed;
      }

      const dx = platform.x - previousX;
      const wasOnPlatform =
        this.player.prevY + this.player.h <= platform.y &&
        this.player.y + this.player.h >= platform.y &&
        this.player.x + this.player.w > Math.min(previousX, platform.x) &&
        this.player.x < Math.max(previousX, platform.x) + platform.w &&
        this.player.vy >= 0;

      this.resolveSolidCollision(platform);
      if (wasOnPlatform && this.player.grounded) {
        this.player.x += dx;
      }
    }
  }

  updateSprings() {
    for (const spring of this.springs) {
      spring.activeFrames = Math.max(0, (spring.activeFrames || 0) - 1);

      if (spring.orientation === "ceiling") {
        const overlapX = this.player.x + this.player.w > spring.x && this.player.x < spring.x + spring.w;
        const hitFromBelow =
          overlapX &&
          this.player.vy < 0 &&
          this.player.y <= spring.y + spring.h &&
          this.player.prevY >= spring.y + spring.h - 2;

        if (!hitFromBelow) continue;

        this.player.y = spring.y + spring.h;
        this.player.vy = spring.bounceDown || 7;
        spring.activeFrames = 12;
        if (!spring.triggered) {
          spring.triggered = true;
          this.trapCount++;
          this.applySpringEffects(spring);
        }
        if (spring.hint) {
          this.showHint(spring.hint);
        }
        continue;
      }

      if (
        rectOverlap(this.player, spring) &&
        this.player.vy >= 0 &&
        this.player.prevY + this.player.h <= spring.y + spring.h
      ) {
        this.player.y = spring.y - this.player.h;
        this.player.vy = -(spring.bounce || 20);
        this.player.grounded = false;
        spring.activeFrames = 12;
        this.trapCount++;
        this.applySpringEffects(spring);
        if (spring.hint) {
          this.showHint(spring.hint);
        }
      }
    }
  }

  applySpringEffects(spring) {
    if (spring.activateHorse) {
      this.activateHorse(spring.activateHorse);
    }
  }

  activateHorse(id) {
    const horse = this.horses.find(candidate => candidate.id === id);
    if (!horse || horse.active) return;

    horse.active = true;
    horse.x = horse.startX ?? horse.x;
    horse.y = horse.startY ?? horse.y;
    horse.ridden = false;
    horse.exitSpawned = false;
    if (horse.hint) {
      this.showHint(horse.hint);
    }
  }

  updateHorses() {
    for (const horse of this.horses) {
      if (!horse.active) continue;

      if (horse.ceilingClimbing) {
        const previousY = horse.y;
        const targetY = horse.ceilingSpikeY ?? 60;
        const climbSpeed = horse.ceilingClimbSpeed || 4.2;
        horse.y = Math.max(targetY, horse.y - climbSpeed);
        const dy = horse.y - previousY;

        if (horse.ceilingPassenger) {
          this.player.mountedHorseId = horse.id;
          this.player.x = horse.x + horse.w / 2 - this.player.w / 2;
          this.player.y = horse.y - this.player.h;
          this.player.vx = 0;
          this.player.vy = 0;
          this.player.grounded = true;
        }

        if (!horse.ceilingPassenger && Math.abs(dy) > 0 && rectOverlap(this.player, horse)) {
          this.player.y += dy;
        }

        if (horse.y <= targetY) {
          horse.ceilingClimbing = false;
          horse.emoji = horse.successEmoji || ":)";
          if (horse.ceilingPassenger) {
            this.player.mountedHorseId = null;
            this.player.y = targetY + (horse.ceilingSpikeH || 16) - 2;
            this.dead = true;
          }
        }
        continue;
      }

      const previousX = horse.x;
      horse.x += horse.speed || 3;
      if (horse.maxX != null && horse.x > horse.maxX) {
        horse.x = horse.maxX;
      }

      const dx = horse.x - previousX;
      const wasOnHorse =
        this.player.prevY + this.player.h <= horse.y &&
        this.player.y + this.player.h >= horse.y &&
        this.player.x + this.player.w > Math.min(previousX, horse.x) &&
        this.player.x < Math.max(previousX, horse.x) + horse.w &&
        this.player.vy >= 0;

      this.resolveSolidCollision(horse);

      const standingOnHorse =
        this.player.grounded &&
        this.player.x + this.player.w > horse.x &&
        this.player.x < horse.x + horse.w &&
        Math.abs(this.player.y + this.player.h - horse.y) <= 1;

      if (wasOnHorse || standingOnHorse) {
        this.player.x += dx;
        this.player.vx = 0;
        horse.ridden = true;
        if (horse.lockPlayerMovement) {
          this.player.mountedHorseId = horse.id;
          this.player.y = horse.y - this.player.h;
          this.player.grounded = true;
        }
      } else if (this.player.mountedHorseId === horse.id) {
        this.player.mountedHorseId = null;
      }

      if (
        horse.ceilingSlamAtX != null &&
        !horse.ceilingSlammed &&
        horse.x >= horse.ceilingSlamAtX
      ) {
        horse.ceilingSlammed = true;
        horse.x = horse.ceilingSlamAtX;
        const playerIsOnHorse = this.player.mountedHorseId === horse.id || standingOnHorse;
        if (this.player.mountedHorseId === horse.id) {
          this.player.mountedHorseId = null;
        }

        horse.ceilingClimbing = true;
        horse.ceilingPassenger = playerIsOnHorse;
        if (playerIsOnHorse) {
          this.player.vx = 0;
          this.player.vy = 0;
          horse.emoji = horse.successEmoji || ":)";
        } else if (horse.fallbackPlatform) {
          this.spawnMovingPlatform(horse.fallbackPlatform);
          if (horse.fallbackHint) {
            this.showHint(horse.fallbackHint);
          }
        }
        horse.emoji = "";
        continue;
      }

      if (
        horse.ridden &&
        horse.spawnExit &&
        !horse.exitSpawned &&
        horse.x >= (horse.spawnExit.triggerX ?? horse.x)
      ) {
        horse.exitSpawned = true;
        if (horse.spawnExit.clearFakeExit) {
          this.level.fakeExit = null;
        }
        this.level.exit = clone(horse.spawnExit.door);
        if (horse.spawnExit.hint) {
          this.showHint(horse.spawnExit.hint);
        }
      }
    }
  }

  updateButtons() {
    for (const button of this.buttons) {
      if (button.pressed || !rectOverlap(this.player, button)) continue;

      button.pressed = true;
      this.buttonStates[button.id] = true;
      this.trapCount++;
      if (button.hint) {
        this.showHint(button.hint);
      }
      this.applyButtonEffects(button);
    }
  }

  applyButtonEffects(button) {
    if (button.ceilingSpikes) {
      this.spawnCeilingSpikes(button.ceilingSpikes);
    }
  }

  spawnCeilingSpikes(config) {
    if (config.spawned) return;
    config.spawned = true;

    const spikeWidth = config.spikeWidth || 24;
    const count = Math.ceil(config.w / spikeWidth);
    const spikes = Array.from({ length: count }, (_value, index) => {
      const x = config.x + index * spikeWidth;
      return {
        x,
        y: config.y,
        w: Math.min(spikeWidth, config.x + config.w - x),
        h: config.h || 16,
        active: true,
        triggered: true,
        direction: "down"
      };
    });

    this.spikes.push(...spikes);
  }

  updateFakeDoors() {
    for (const fd of this.fakeDoors) {
      if (!fd.triggered && rectOverlap(this.player, fd)) {
        fd.triggered = true;
        this.trapCount++;
        this.showHint(fd.hint);
      }
    }
  }

  updateDecisionDoors() {
    if (
      this.level.exitMode !== "firstTouchedFake" &&
      this.level.exitMode !== "allButLastTouchedFake" &&
      this.level.exitMode !== "firstTouchedTrue" &&
      this.level.exitMode !== "fixedTrueDoorDarts" &&
      this.level.exitMode !== "randomTrueRespawnFake" &&
      this.level.exitMode !== "endlessRespawnFake"
    ) return;

    for (const door of this.decisionDoors) {
      if (door.triggered || !rectOverlap(this.player, door)) continue;

      if (this.level.exitMode === "firstTouchedTrue" && !this.level.exit) {
        door.resolvedAsExit = true;
        this.level.exit = clone(door);
        this.startExitAnimation(this.level.exit);
      } else if (this.level.exitMode === "fixedTrueDoorDarts") {
        if (door.true) {
          door.resolvedAsExit = true;
          this.level.exit = clone(door);
          this.startExitAnimation(this.level.exit);
        } else {
          door.triggered = true;
          this.trapCount++;
          this.showHint(door.hint);
          this.spawnDart(door);
        }
      } else if (this.level.exitMode === "randomTrueRespawnFake") {
        if (door.true) {
          door.resolvedAsExit = true;
          this.level.exit = clone(door);
          this.startExitAnimation(this.level.exit);
        } else {
          door.triggered = true;
          this.trapCount++;
          this.showHint(door.hint || "WRONG DOOR");
          this.applyFakeDoorZoom();
          this.spawnReplacementDoor(door);
        }
      } else if (this.level.exitMode === "endlessRespawnFake") {
        door.triggered = true;
        this.trapCount++;
        this.showHint(door.hint || "WRONG DOOR");
        this.applyFakeDoorZoom();
        this.startFakeDoorKickAnimation(door);
      } else if (this.level.exitMode === "firstTouchedFake" && !this.level.exit) {
        door.triggered = true;
        this.trapCount++;
        this.showHint(door.hint);
        this.spawnDart(door);

        const remainingDoors = this.decisionDoors.filter(candidate => candidate !== door);
        this.level.exit = clone(remainingDoors[0]);
        remainingDoors[0].resolvedAsExit = true;
      } else if (this.level.exitMode === "allButLastTouchedFake") {
        const untouchedDoors = this.decisionDoors.filter(candidate => !candidate.triggered);

        if (untouchedDoors.length > 1) {
          door.triggered = true;
          this.trapCount++;
          this.showHint(door.hint);
          this.spawnDart(door);

          const remainingDoors = this.decisionDoors.filter(candidate => !candidate.triggered);
          if (remainingDoors.length === 1) {
            this.level.exit = clone(remainingDoors[0]);
            remainingDoors[0].resolvedAsExit = true;
            this.showHint("LAST DOOR");
          }
        }
      }
    }
  }

  spawnDart(sourceDoor) {
    this.darts.push({
      active: true,
      x: sourceDoor.x + sourceDoor.w / 2 - this.dartConfig.w / 2,
      y: sourceDoor.y + sourceDoor.h / 2 - this.dartConfig.h / 2,
      w: this.dartConfig.w,
      h: this.dartConfig.h,
      speed: this.dartConfig.initialSpeed,
      acceleration: this.dartConfig.acceleration,
      maxSpeed: this.dartConfig.maxSpeed
    });
  }

  spawnHorizontalDart(config) {
    const direction = config.direction === "left" ? -1 : 1;
    this.darts.push({
      active: true,
      mode: "horizontal",
      x: config.x ?? (direction > 0 ? -24 : this.level.worldWidth + 24),
      y: config.y,
      w: config.w || this.dartConfig.w,
      h: config.h || this.dartConfig.h,
      vx: direction * (config.speed || 5),
      afterDisappear: clone(config.afterDisappear || null)
    });
  }

  spawnMovingPlatform(config) {
    if (!config) return;

    const state = config.state || (config.triggered ? "away" : "idle");
    this.movingPlatforms.push({
      baseX: config.baseX ?? config.x,
      baseY: config.baseY ?? config.y,
      state,
      triggered: Boolean(config.triggered),
      ...clone(config)
    });
  }

  applyDartAfterDisappear(dart) {
    if (!dart.afterDisappear || dart.afterDisappear.applied) return;

    dart.afterDisappear.applied = true;
    if (dart.afterDisappear.movingPlatform) {
      this.spawnMovingPlatform(dart.afterDisappear.movingPlatform);
    }
    if (dart.afterDisappear.hint) {
      this.showHint(dart.afterDisappear.hint);
    }
  }

  spawnReplacementDoor(sourceDoor) {
    const pool = this.level.respawnDoorCandidates || this.level.exitCandidates || [];
    if (pool.length === 0) return;

    const visibleDoors = this.decisionDoors.filter(door => !door.triggered);
    const available = pool.filter(candidate => {
      return !visibleDoors.some(door =>
        rectOverlap(candidate, door)
      );
    });
    const candidates = available.length > 0 ? available : pool;
    const next = clone(candidates[Math.floor(Math.random() * candidates.length)]);

    this.decisionDoors.push({
      triggered: false,
      hint: sourceDoor.hint || "WRONG DOOR",
      ...next
    });
  }

  applyFakeDoorZoom() {
    const config = this.level.fakeDoorZoom;
    if (!config) return;

    const visibleScaleFactor = config.visibleScaleFactor || 0.1;
    const maxZoom = config.maxZoom || 18;
    this.viewZoom = Math.min(maxZoom, this.viewZoom / visibleScaleFactor);
  }

  updateDart() {
    for (const dart of this.darts) {
      if (!dart.active) continue;

      if (dart.mode === "horizontal") {
        dart.x += dart.vx;
        if (dart.x > this.level.worldWidth + 80 || dart.x + dart.w < -80) {
          dart.active = false;
          this.applyDartAfterDisappear(dart);
          continue;
        }
        if (rectOverlap(this.player, dart)) {
          this.dead = true;
        }
        continue;
      }

      const dartCenterX = dart.x + dart.w / 2;
      const dartCenterY = dart.y + dart.h / 2;
      const playerCenterX = this.player.x + this.player.w / 2;
      const playerCenterY = this.player.y + this.player.h / 2;
      const dx = playerCenterX - dartCenterX;
      const dy = playerCenterY - dartCenterY;
      const distance = Math.hypot(dx, dy) || 1;

      dart.x += (dx / distance) * dart.speed;
      dart.y += (dy / distance) * dart.speed;
      dart.speed = Math.min(dart.maxSpeed, dart.speed + dart.acceleration);

      if (rectOverlap(this.player, dart)) {
        this.dead = true;
      }
    }
  }

  updateGhosts() {
    for (const ghost of this.ghosts) {
      if (!ghost.active) continue;

      const playerCenterX = this.player.x + this.player.w / 2;
      const playerCenterY = this.player.y + this.player.h / 2;
      const ghostCenterX = ghost.x + ghost.w / 2;
      const ghostCenterY = ghost.y + ghost.h / 2;
      const ghostIsRight = ghostCenterX >= playerCenterX;
      const playerFacesGhost = this.player.facing > 0 ? ghostIsRight : !ghostIsRight;
      const verticalRange = ghost.watchHeight ?? 170;
      const watched = this.player.gazeLocked &&
        playerFacesGhost &&
        Math.abs(ghostCenterY - playerCenterY) <= verticalRange;

      ghost.watched = watched;
      if (watched) continue;

      const dx = playerCenterX - ghostCenterX;
      const dy = playerCenterY - ghostCenterY;
      const distance = Math.hypot(dx, dy) || 1;
      const speed = ghost.speed || 5.8;
      ghost.x += (dx / distance) * speed;
      ghost.y += (dy / distance) * speed * (ghost.floatYFactor ?? 0.55);

      const scytheRange = ghost.scytheRange || 34;
      const attackBox = {
        x: ghost.x - scytheRange,
        y: ghost.y - 8,
        w: ghost.w + scytheRange * 2,
        h: ghost.h + 16
      };
      if (rectOverlap(this.player, attackBox)) {
        this.dead = true;
      }
    }
  }

  updateSqueezeWalls() {
    if (!this.squeezeWalls?.active) return;

    this.squeezeWalls.left.x += this.squeezeWalls.speed;
    this.squeezeWalls.right.x -= this.squeezeWalls.speed;
    this.squeezeWalls.speed = Math.min(
      this.squeezeWalls.maxSpeed,
      this.squeezeWalls.speed + this.squeezeWalls.acceleration
    );

    const leftEdge = this.squeezeWalls.left.x + this.squeezeWalls.left.w;
    const rightEdge = this.squeezeWalls.right.x;
    const wallVerticalOverlap =
      this.player.y + this.player.h > this.squeezeWalls.left.y &&
      this.player.y < this.squeezeWalls.left.y + this.squeezeWalls.left.h;

    if (wallVerticalOverlap && rightEdge - leftEdge <= this.player.w) {
      this.dead = true;
      return;
    }

    if (rectOverlap(this.player, this.squeezeWalls.left)) {
      this.player.x = this.squeezeWalls.left.x + this.squeezeWalls.left.w;
      this.player.vx = Math.max(0, this.player.vx);
    }

    if (rectOverlap(this.player, this.squeezeWalls.right)) {
      this.player.x = this.squeezeWalls.right.x - this.player.w;
      this.player.vx = Math.min(0, this.player.vx);
    }
  }

  updateCrusher() {
    if (!this.crusher.enabled) return;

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
    if (this.isFinalLevel()) {
      this.finalWin = true;
    }
  }

  handleExitTouch(door) {
    if (this.level.fakeExit) {
      const fakeExit = this.level.fakeExit;
      this.level.exit = null;
      this.level.fakeExit = null;
      if (fakeExit.spikeGroundOnTouch) {
        this.activateGroundSpikes(fakeExit.groundSpikes);
      }
      if (fakeExit.addGroundsOnTouch?.length) {
        this.groundSegs.push(...clone(fakeExit.addGroundsOnTouch));
      }
      if (fakeExit.spawnSpikesOnTouch?.length) {
        this.spawnSpikes(fakeExit.spawnSpikesOnTouch);
      }
      if (!fakeExit.instant) {
        this.startFakeDoorKickAnimation(door, {
          respawn: false
        });
      }
      if (fakeExit.hint) {
        this.showHint(fakeExit.hint);
      }
      return;
    }

    const requiredButton = this.level.exitLock?.requiresButton;
    if (requiredButton && !this.buttonStates[requiredButton]) {
      this.activateExitLockFailure();
      this.startFakeDoorKickAnimation(door, { respawn: false });
      if (this.level.exitLock.hint) {
        this.showHint(this.level.exitLock.hint);
      }
      return;
    }

    this.startExitAnimation(door);
  }

  activateExitLockFailure() {
    if (!this.level.exitLock?.spikeGroundOnFail || this.exitLockFailed) return;

    this.exitLockFailed = true;
    this.activateGroundSpikes(this.level.exitLock);
  }

  activateGroundSpikes(config = {}) {
    const spikeWidth = config.spikeWidth || 24;
    const groundSpikes = this.groundSegs.flatMap(ground => {
      const count = Math.ceil(ground.w / spikeWidth);
      return Array.from({ length: count }, (_value, index) => {
        const w = Math.min(spikeWidth, ground.x + ground.w - (ground.x + index * spikeWidth));
        return {
          x: ground.x + index * spikeWidth,
          y: ground.y - 16,
          w,
          h: 16,
          active: true,
          triggered: true
        };
      });
    });

    this.spikes.push(...groundSpikes);
  }

  spawnSpikes(spikeConfigs) {
    this.spikes.push(...clone(spikeConfigs).map(spike => ({
      active: true,
      triggered: true,
      ...spike
    })));
  }

  startExitAnimation(door) {
    if (this.exitAnimation) return;

    this.player.vx = 0;
    this.player.vy = 0;
    this.player.trail = [];

    this.exitAnimation = {
      mode: "win",
      door: clone(door),
      frame: 0,
      duration: 58,
      startX: this.player.x,
      startY: this.player.y,
      targetX: door.x + door.w / 2 - this.player.w / 2,
      targetY: door.y + door.h - this.player.h - 4,
      progress: 0
    };
  }

  startFakeDoorKickAnimation(door, options = {}) {
    if (this.exitAnimation) return;

    this.player.vx = 0;
    this.player.vy = 0;
    this.player.trail = [];

    const doorCenter = door.x + door.w / 2;
    const playerCenter = this.player.x + this.player.w / 2;
    const kickDirection = playerCenter < doorCenter ? -1 : 1;
    const kickX = Math.max(
      this.level.bounds?.minX ?? 0,
      Math.min(this.level.bounds?.maxX ?? this.level.worldWidth - this.player.w, door.x + kickDirection * 34)
    );

    this.exitAnimation = {
      mode: "fakeKick",
      respawn: options.respawn ?? true,
      door: clone(door),
      sourceDoor: clone(door),
      addGrounds: clone(options.addGrounds || []),
      frame: 0,
      duration: 64,
      startX: this.player.x,
      startY: this.player.y,
      targetX: door.x + door.w / 2 - this.player.w / 2,
      targetY: door.y + door.h - this.player.h - 4,
      kickX,
      kickY: Math.max(0, door.y + door.h - this.player.h - 4),
      progress: 0
    };
  }

  updateExitAnimation() {
    const animation = this.exitAnimation;
    animation.frame++;
    animation.progress = Math.min(1, animation.frame / animation.duration);

    if (animation.mode === "fakeKick") {
      const enterProgress = smoothStep(Math.min(1, animation.progress / 0.52));
      const kickProgress = smoothStep(Math.max(0, (animation.progress - 0.52) / 0.48));
      const insideX = animation.startX + (animation.targetX - animation.startX) * enterProgress;
      const insideY = animation.startY + (animation.targetY - animation.startY) * enterProgress;
      this.player.x = insideX + (animation.kickX - insideX) * kickProgress;
      this.player.y = insideY + (animation.kickY - insideY) * kickProgress;
    } else {
      const moveProgress = smoothStep(Math.min(1, animation.progress / 0.78));
      this.player.x = animation.startX + (animation.targetX - animation.startX) * moveProgress;
      this.player.y = animation.startY + (animation.targetY - animation.startY) * moveProgress;
    }

    this.player.vx = 0;
    this.player.vy = 0;

    if (animation.progress >= 1) {
      this.exitAnimation = null;
      if (animation.mode === "fakeKick") {
        if (animation.addGrounds?.length) {
          this.groundSegs.push(...clone(animation.addGrounds));
        }
        if (animation.respawn) {
          this.spawnReplacementDoor(animation.sourceDoor);
        }
      } else {
        this.completeLevel();
      }
    }
  }

  markFinalWin() {
    this.finalWin = true;
  }

  draw() {
    this.renderer.draw({
      player: this.player,
      background: this.level.background,
      camera: this.camera,
      throwWaves: this.throwWaves,
      groundSegs: this.groundSegs,
      spikes: this.spikes,
      fallingBlocks: this.fallingBlocks,
      fakePlatforms: this.fakePlatforms,
      trapFloors: this.trapFloors,
      blinkPlatforms: this.blinkPlatforms,
      movingPlatforms: this.movingPlatforms,
      springs: this.springs,
      horses: this.horses,
      ghosts: this.ghosts,
      laserGates: this.laserGates,
      windZones: this.windZones,
      mirrorClones: this.mirrorClones,
      riftPairs: this.riftPairs,
      buttons: this.buttons,
      fakeDoors: this.fakeDoors,
      decisionDoors: this.decisionDoors,
      darts: this.darts,
      squeezeWalls: this.squeezeWalls,
      crusher: this.crusher,
      exit: this.level.exit,
      exitAnimation: this.exitAnimation,
      dead: this.dead,
      win: this.win,
      finalWin: this.finalWin,
      trapCount: this.trapCount,
      view: {
        inverted: this.viewFlippedByJump,
        zoom: this.viewZoom,
        focusX: this.player.x + this.player.w / 2,
        focusY: this.player.y + this.player.h / 2
      }
    });
  }
}
