export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = canvas.width;
    this.h = canvas.height;
    this.frame = 0;
  }

  resize(width, height) {
    this.w = width;
    this.h = height;
  }

  wx(worldX, camera) {
    return worldX - camera.x;
  }

  draw(state) {
    this.ctx.save();
    if (state.view?.inverted) {
      this.ctx.translate(this.w, this.h);
      this.ctx.rotate(Math.PI);
    }
    if (state.view?.zoom && state.view.zoom !== 1) {
      const focusX = this.wx(state.view.focusX, state.camera);
      const focusY = state.view.focusY;
      this.ctx.translate(focusX, focusY);
      this.ctx.scale(state.view.zoom, state.view.zoom);
      this.ctx.translate(-focusX, -focusY);
    }

    this.frame++;
    this.drawBackground(state.background, state.camera);
    this.drawWindZones(state.windZones, state.camera);
    this.drawCrusher(state.crusher, state.camera);
    this.drawGround(state.groundSegs, state.camera);
    this.drawTrapFloors(state.trapFloors, state.camera);
    this.drawBlinkPlatforms(state.blinkPlatforms, state.camera);
    this.drawMovingPlatforms(state.movingPlatforms, state.camera);
    this.drawSprings(state.springs, state.camera);
    this.drawHorses(state.horses, state.camera);
    this.drawGhosts(state.ghosts, state.camera);
    this.drawButtons(state.buttons, state.camera);
    this.drawFakePlatforms(state.fakePlatforms, state.camera);
    this.drawFakeDoors(state.fakeDoors, state.camera);
    this.drawDecisionDoors(state.decisionDoors, state.camera);
    this.drawSpikes(state.spikes, state.camera);
    this.drawFallingBlocks(state.fallingBlocks, state.camera);
    this.drawDarts(state.darts, state.camera);
    this.drawLaserGates(state.laserGates, state.camera);
    this.drawMirrorClones(state.mirrorClones, state.camera);
    this.drawRiftPairs(state.riftPairs, state.camera);
    this.drawSqueezeWalls(state.squeezeWalls, state.camera);
    this.drawDoor(state.exit || state.exitAnimation?.door, state.camera, state.exitAnimation);
    this.drawThrowWaves(state.throwWaves, state.camera);
    this.drawPlayer(state.player, state.camera, state.exitAnimation);
    this.ctx.restore();

    if (state.dead) this.drawDeathScreen();
    if (state.win) this.drawWinScreen(state.trapCount, state.finalWin);
  }

  drawBackground(background, camera) {
    if (background?.type === "lastWhisper") {
      this.drawLastWhisperBackground(background);
      return;
    }

    const { ctx, w, h } = this;
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.025)";
    ctx.lineWidth = 0.5;
    const spacing = 60;
    for (let x = ((-camera.x) % spacing + spacing) % spacing; x < w; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  drawLastWhisperBackground(background) {
    const { ctx, w, h } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#89c9ff");
    sky.addColorStop(0.58, "#d8efff");
    sky.addColorStop(1, "#f6fbff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunSpeed = background.sunSpeed || 0.22;
    const sunX = w + 90 - ((this.frame * sunSpeed + 120) % (w + 220));
    const sunY = 76;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 72);
    sunGlow.addColorStop(0, "rgba(255, 232, 126, 0.92)");
    sunGlow.addColorStop(1, "rgba(255, 232, 126, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe06f";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 31, 0, Math.PI * 2);
    ctx.fill();

    const clouds = background.clouds || [
      { y: 76, scale: 1.05, speed: 0.44, offset: 0 },
      { y: 128, scale: 0.76, speed: 0.62, offset: 260 },
      { y: 54, scale: 0.58, speed: 0.78, offset: 520 },
      { y: 166, scale: 0.92, speed: 0.38, offset: 680 }
    ];
    for (const cloud of clouds) {
      const speed = cloud.speed || background.cloudSpeed || 0.5;
      const x = w + 150 - ((this.frame * speed + (cloud.offset || 0)) % (w + 320));
      this.drawCloud(x, cloud.y, cloud.scale || 1);
    }

    ctx.fillStyle = "rgba(62, 116, 92, 0.12)";
    ctx.fillRect(0, h - 64, w, 64);
  }

  drawCloud(x, y, scale) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    ctx.beginPath();
    ctx.ellipse(-42, 14, 34, 19, 0, 0, Math.PI * 2);
    ctx.ellipse(-12, 2, 33, 27, 0, 0, Math.PI * 2);
    ctx.ellipse(23, 8, 38, 24, 0, 0, Math.PI * 2);
    ctx.ellipse(52, 16, 30, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(-58, 14, 125, 18);
    ctx.restore();
  }


  drawWindZones(windZones, camera) {
    const { ctx, w } = this;
    for (const zone of windZones || []) {
      const sx = this.wx(zone.x, camera);
      if (sx > w || sx + zone.w < 0) continue;
      ctx.fillStyle = "rgba(72, 194, 255, 0.11)";
      ctx.fillRect(sx, zone.y, zone.w, zone.h);
      ctx.strokeStyle = "rgba(72, 194, 255, 0.42)";
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, zone.y, zone.w, zone.h);
      ctx.fillStyle = "rgba(72, 194, 255, 0.7)";
      const step = 32;
      for (let x = sx + 12; x < sx + zone.w - 8; x += step) {
        const y = zone.y + zone.h / 2;
        ctx.beginPath();
        if ((zone.forceX || 0) >= 0) {
          ctx.moveTo(x, y);
          ctx.lineTo(x + 12, y - 6);
          ctx.lineTo(x + 12, y + 6);
        } else {
          ctx.moveTo(x + 12, y);
          ctx.lineTo(x, y - 6);
          ctx.lineTo(x, y + 6);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawBlinkPlatforms(blinkPlatforms, camera) {
    const { ctx, w } = this;
    for (const platform of blinkPlatforms || []) {
      const sx = this.wx(platform.x, camera);
      if (sx > w || sx + platform.w < 0) continue;
      ctx.fillStyle = platform.solid ? "#ffffff" : "rgba(255,255,255,0.18)";
      ctx.fillRect(sx, platform.y, platform.w, platform.h);
      ctx.fillStyle = platform.solid ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.28)";
      for (let x = 0; x < platform.w; x += 12) {
        ctx.fillRect(sx + x, platform.y + 3, 6, Math.max(2, platform.h - 6));
      }
    }
  }

  drawLaserGates(laserGates, camera) {
    const { ctx, w } = this;
    for (const laser of laserGates || []) {
      const sx = this.wx(laser.x, camera);
      if (sx > w || sx + laser.w < 0) continue;
      if (!laser.active && !laser.warning) {
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(sx, laser.y, laser.w, laser.h);
        continue;
      }
      ctx.fillStyle = laser.active ? "rgba(255, 46, 82, 0.82)" : "rgba(255, 218, 80, 0.5)";
      ctx.fillRect(sx, laser.y, laser.w, laser.h);
      ctx.fillStyle = laser.active ? "rgba(255, 46, 82, 0.18)" : "rgba(255, 218, 80, 0.14)";
      ctx.fillRect(sx - 8, laser.y - 8, laser.w + 16, laser.h + 16);
    }
  }

  drawMirrorClones(mirrorClones, camera) {
    const { ctx, w } = this;
    for (const clone of mirrorClones || []) {
      if (!clone.active) continue;
      const sx = this.wx(clone.x, camera);
      if (sx > w || sx + clone.w < 0) continue;
      ctx.fillStyle = "rgba(180, 110, 255, 0.24)";
      ctx.fillRect(sx - 4, clone.y - 4, clone.w + 8, clone.h + 8);
      ctx.fillStyle = "#b46eff";
      ctx.fillRect(sx, clone.y, clone.w, clone.h);
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(sx + 4, clone.y + 5, 3, 3);
      ctx.fillRect(sx + clone.w - 7, clone.y + 5, 3, 3);
    }
  }

  drawRiftPairs(riftPairs, camera) {
    const { ctx, w } = this;
    for (const rift of riftPairs || []) {
      for (const portal of [rift.from, rift.toPortal || { x: rift.to?.x, y: rift.to?.y, w: 28, h: 42 }]) {
        if (!portal) continue;
        const sx = this.wx(portal.x, camera);
        if (sx > w || sx + portal.w < 0) continue;
        ctx.strokeStyle = "#72ffb6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx + portal.w / 2, portal.y + portal.h / 2, portal.w / 2, portal.h / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(114,255,182,0.3)";
        ctx.beginPath();
        ctx.ellipse(sx + portal.w / 2, portal.y + portal.h / 2, portal.w / 2 + 6, portal.h / 2 + 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawGround(groundSegs, camera) {
    const { ctx, w } = this;
    ctx.fillStyle = "#fff";
    for (const g of groundSegs) {
      const sx = this.wx(g.x, camera);
      if (sx > w || sx + g.w < 0) continue;
      ctx.fillRect(sx, g.y, g.w, g.h);
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillRect(sx, g.y, g.w, 1);
      ctx.fillStyle = "#fff";
    }
  }

  drawTrapFloors(trapFloors, camera) {
    const { ctx, w } = this;
    for (const floor of trapFloors || []) {
      const sx = this.wx(floor.x, camera);
      if (sx > w || sx + floor.w < 0) continue;

      ctx.fillStyle = "#fff";
      if (floor.state === "standing") {
        const standHeight = floor.standHeight || 78;
        const totalFrames = floor.standFrames || 42;
        const progress = Math.min(1, Math.max(0, (totalFrames - floor.frame) / Math.max(1, totalFrames * 0.55)));
        const angle = -Math.PI / 2 * progress;
        ctx.save();
        ctx.translate(sx, floor.y + floor.h);
        ctx.rotate(angle);
        ctx.fillRect(0, -floor.h, standHeight, floor.h);
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fillRect(0, -floor.h, standHeight, 1);
        ctx.restore();
      } else {
        ctx.fillRect(sx, floor.y, floor.w, floor.h);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.fillRect(sx, floor.y, floor.w, 1);
      }
    }
  }

  drawThrowWaves(throwWaves, camera) {
    const { ctx } = this;
    for (const wave of throwWaves || []) {
      const t = wave.frame / Math.max(1, wave.duration);
      const alpha = 1 - t;
      const sx = this.wx(wave.x, camera);
      const reach = 22 + t * 120 * (wave.strength || 1);

      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * alpha})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const offset = i * 16 + t * 18;
        ctx.beginPath();
        ctx.moveTo(sx, wave.y - 24 + i * 18);
        ctx.quadraticCurveTo(
          sx + wave.direction * (reach * 0.45 + offset),
          wave.y - 36 + i * 18,
          sx + wave.direction * (reach + offset),
          wave.y - 18 + i * 18
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawSpikes(spikes, camera) {
    const { ctx, w } = this;
    for (const s of spikes) {
      if (!s.active) continue;
      const sx = this.wx(s.x, camera);
      if (sx > w || sx + s.w < 0) continue;
      ctx.fillStyle = "#ff3333";
      const count = 4;
      const tw = s.w / count;
      for (let i = 0; i < count; i++) {
        ctx.beginPath();
        if (s.direction === "down") {
          ctx.moveTo(sx + i * tw, s.y);
          ctx.lineTo(sx + i * tw + tw / 2, s.y + s.h);
          ctx.lineTo(sx + (i + 1) * tw, s.y);
        } else if (s.direction === "right") {
          const th = s.h / count;
          ctx.moveTo(sx, s.y + i * th);
          ctx.lineTo(sx + s.w, s.y + i * th + th / 2);
          ctx.lineTo(sx, s.y + (i + 1) * th);
        } else if (s.direction === "left") {
          const th = s.h / count;
          ctx.moveTo(sx + s.w, s.y + i * th);
          ctx.lineTo(sx, s.y + i * th + th / 2);
          ctx.lineTo(sx + s.w, s.y + (i + 1) * th);
        } else {
          ctx.moveTo(sx + i * tw, s.y + s.h);
          ctx.lineTo(sx + i * tw + tw / 2, s.y);
          ctx.lineTo(sx + (i + 1) * tw, s.y + s.h);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawFallingBlocks(fallingBlocks, camera) {
    const { ctx, w } = this;
    for (const b of fallingBlocks) {
      const sx = this.wx(b.x, camera);
      if (sx > w || sx + b.w < 0) continue;
      if (b.hiddenAsCeiling && !b.falling && !b.landed) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(sx, b.y, b.w, b.h);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.fillRect(sx, b.y, b.w, 1);
        continue;
      }
      const alpha = b.landed ? 0.5 : 1;
      ctx.fillStyle = `rgba(255, 80, 0, ${alpha})`;
      ctx.fillRect(sx, b.y, b.w, b.h);
      if (b.landed) {
        ctx.strokeStyle = "#0d0d0d";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + b.w / 2, b.y);
        ctx.lineTo(sx + 4, b.y + b.h);
        ctx.moveTo(sx + b.w * 0.7, b.y);
        ctx.lineTo(sx + b.w - 4, b.y + b.h);
        ctx.stroke();
      }
    }
  }

  drawFakePlatforms(fakePlatforms, camera) {
    const { ctx, w } = this;
    for (const fp of fakePlatforms) {
      if (!fp.alive) continue;
      const sx = this.wx(fp.x, camera);
      if (sx > w || sx + fp.w < 0) continue;
      if (fp.looksNormal) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(sx, fp.y, fp.w, fp.h);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.fillRect(sx, fp.y, fp.w, 1);
        continue;
      }
      const flicker = fp.flash > 2 ? Math.random() > 0.4 : true;
      if (!flicker) continue;
      ctx.fillStyle = fp.flash > 2 ? "#888" : "#fff";
      ctx.fillRect(sx, fp.y, fp.w, fp.h);
      ctx.fillStyle = "#0d0d0d";
      for (let i = 0; i < fp.w; i += 12) {
        ctx.fillRect(sx + i, fp.y + 4, 6, 6);
      }
    }
  }

  drawMovingPlatforms(movingPlatforms, camera) {
    const { ctx, w } = this;
    ctx.fillStyle = "#fff";
    for (const platform of movingPlatforms || []) {
      const sx = this.wx(platform.x, camera);
      if (sx > w || sx + platform.w < 0) continue;
      ctx.fillRect(sx, platform.y, platform.w, platform.h);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(sx, platform.y, platform.w, 1);
      ctx.fillStyle = "#fff";
    }
  }

  drawSprings(springs, camera) {
    const { ctx, w } = this;
    for (const spring of springs || []) {
      const sx = this.wx(spring.x, camera);
      if (sx > w || sx + spring.w < 0) continue;
      const compressed = spring.activeFrames > 0;
      ctx.fillStyle = "#66ddff";
      if (spring.fillToY && spring.fillToY > spring.y + spring.h) {
        ctx.fillRect(sx, spring.y + spring.h, spring.w, spring.fillToY - spring.y - spring.h);
      }
      if (spring.orientation === "ceiling") {
        ctx.fillRect(sx, spring.y, spring.w, spring.h - (compressed ? 5 : 0));
      } else {
        ctx.fillRect(sx, spring.y + (compressed ? 5 : 0), spring.w, spring.h - (compressed ? 5 : 0));
      }
      ctx.strokeStyle = "#0d0d0d";
      ctx.lineWidth = 2;
      for (let x = sx + 4; x < sx + spring.w - 4; x += 8) {
        ctx.beginPath();
        if (spring.orientation === "ceiling") {
          ctx.moveTo(x, spring.y);
          ctx.lineTo(x + 5, spring.y + spring.h - (compressed ? 6 : 1));
        } else {
          ctx.moveTo(x, spring.y + spring.h);
          ctx.lineTo(x + 5, spring.y + (compressed ? 6 : 1));
        }
        ctx.stroke();
      }
    }
  }

  drawHorses(horses, camera) {
    const { ctx, w } = this;
    for (const horse of horses || []) {
      if (!horse.active) continue;
      const sx = this.wx(horse.x, camera);
      if (sx > w || sx + horse.w < 0) continue;

      const bodyY = horse.y + 10;
      const bodyH = Math.max(14, horse.h - 18);
      ctx.fillStyle = "#d7b06a";
      ctx.beginPath();
      ctx.ellipse(sx + horse.w * 0.45, bodyY + bodyH / 2, horse.w * 0.34, bodyH / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(sx + horse.w - 28, horse.y + 9, 15, 17);
      ctx.fillRect(sx + horse.w - 18, horse.y + 5, 15, 13);
      ctx.beginPath();
      ctx.moveTo(sx + horse.w - 18, horse.y + 5);
      ctx.lineTo(sx + horse.w - 14, horse.y);
      ctx.lineTo(sx + horse.w - 10, horse.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#6b3f1f";
      ctx.fillRect(sx + 16, horse.y + 6, 26, 6);
      ctx.beginPath();
      ctx.moveTo(sx + 8, horse.y + 15);
      ctx.lineTo(sx - 8, horse.y + 8);
      ctx.lineTo(sx + 7, horse.y + 25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(sx + horse.w - 7, horse.y + 7, 3, 3);
      ctx.fillStyle = "#d7b06a";
      ctx.fillRect(sx + 18, horse.y + horse.h - 13, 5, 13);
      ctx.fillRect(sx + 35, horse.y + horse.h - 13, 5, 13);
      ctx.fillRect(sx + horse.w - 31, horse.y + horse.h - 13, 5, 13);
      ctx.fillRect(sx + horse.w - 17, horse.y + horse.h - 13, 5, 13);
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(sx + 17, horse.y + horse.h - 2, 8, 2);
      ctx.fillRect(sx + horse.w - 32, horse.y + horse.h - 2, 8, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx + horse.w * 0.32, horse.y + 9, horse.w * 0.22, 5);
      if (horse.emoji) {
        ctx.font = "20px 'Share Tech Mono'";
        ctx.fillStyle = "#fff";
        ctx.fillText(horse.emoji, sx + horse.w / 2 - 10, horse.y - 8);
      }
    }
  }

  drawGhosts(ghosts, camera) {
    const { ctx, w } = this;
    for (const ghost of ghosts || []) {
      if (!ghost.active) continue;
      const sx = this.wx(ghost.x, camera);
      if (sx > w || sx + ghost.w < 0) continue;

      const color = ghost.watched ? "#35ff76" : "#ff3048";
      const glowColor = ghost.watched ? "rgba(53,255,118,0.18)" : "rgba(255,48,72,0.22)";
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.ellipse(sx + ghost.w / 2, ghost.y + ghost.h / 2, ghost.w * 0.78, ghost.h * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(sx + ghost.w / 2, ghost.y + ghost.h * 0.34, ghost.w * 0.46, ghost.h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + ghost.w * 0.15, ghost.y + ghost.h * 0.36);
      ctx.lineTo(sx + ghost.w * 0.85, ghost.y + ghost.h * 0.36);
      ctx.lineTo(sx + ghost.w * 0.78, ghost.y + ghost.h * 0.82);
      ctx.quadraticCurveTo(sx + ghost.w * 0.65, ghost.y + ghost.h * 0.95, sx + ghost.w * 0.52, ghost.y + ghost.h * 0.82);
      ctx.quadraticCurveTo(sx + ghost.w * 0.38, ghost.y + ghost.h, sx + ghost.w * 0.25, ghost.y + ghost.h * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(sx + ghost.w * 0.3, ghost.y + ghost.h * 0.25, 3, 4);
      ctx.fillRect(sx + ghost.w * 0.6, ghost.y + ghost.h * 0.25, 3, 4);
      ctx.fillRect(sx + ghost.w * 0.42, ghost.y + ghost.h * 0.45, ghost.w * 0.16, 2);
      ctx.strokeStyle = ghost.watched ? "rgba(255,255,255,0.55)" : "#f0f0f0";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx + ghost.w * 0.76, ghost.y + ghost.h * 0.48);
      ctx.lineTo(sx + ghost.w + 22, ghost.y + ghost.h * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + ghost.w + 22, ghost.y + ghost.h * 0.18, 12, -Math.PI * 0.12, Math.PI * 0.82);
      ctx.stroke();
      ctx.fillStyle = ghost.watched ? "rgba(255,255,255,0.8)" : "#fff";
      ctx.fillRect(sx + ghost.w + 12, ghost.y + ghost.h * 0.12, 17, 2);
    }
  }

  drawButtons(buttons, camera) {
    const { ctx, w } = this;
    for (const button of buttons || []) {
      const sx = this.wx(button.x, camera);
      if (sx > w || sx + button.w < 0) continue;
      ctx.fillStyle = button.pressed ? "#44ff88" : "#ffcc33";
      ctx.fillRect(sx, button.y + (button.pressed ? 5 : 0), button.w, button.h - (button.pressed ? 5 : 0));
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(sx, button.y + button.h - 2, button.w, 2);
    }
  }

  drawCrusher(crusher, camera) {
    if (!crusher.active) return;
    const { ctx, h } = this;
    const sx = this.wx(crusher.x, camera);
    ctx.fillStyle = crusher.color || "#ff0055";
    ctx.fillRect(sx, 0, crusher.w, h);
    ctx.fillStyle = crusher.toothColor || "#cc0044";
    const th = 20;
    for (let y = 0; y < h; y += th * 2) {
      ctx.beginPath();
      ctx.moveTo(sx + crusher.w, y);
      ctx.lineTo(sx + crusher.w + 10, y + th / 2);
      ctx.lineTo(sx + crusher.w, y + th);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawDoor(door, camera, exitAnimation = null) {
    if (!door) return;
    this.drawDoorShape(door, camera, "#fff", "EXIT", exitAnimation?.progress || 0);
  }

  drawFakeDoors(fakeDoors, camera) {
    for (const door of fakeDoors) {
      if (door.triggered) continue;
      this.drawDoorShape(door, camera, "#fff", "EXIT");
    }
  }

  drawDecisionDoors(decisionDoors, camera) {
    for (const door of decisionDoors) {
      if (door.triggered || door.resolvedAsExit) continue;
      this.drawDoorShape(door, camera, "#fff", "EXIT");
    }
  }

  drawDarts(darts, camera) {
    for (const dart of darts || []) {
      this.drawDart(dart, camera);
    }
  }

  drawDart(dart, camera) {
    if (!dart?.active) return;

    const { ctx, w } = this;
    const sx = this.wx(dart.x, camera);
    if (sx > w || sx + dart.w < 0) return;

    ctx.fillStyle = "#ffcc33";
    ctx.fillRect(sx, dart.y, dart.w, dart.h);
    ctx.fillStyle = "#ff3333";
    ctx.beginPath();
    if (dart.vx < 0) {
      ctx.moveTo(sx, dart.y + dart.h / 2);
      ctx.lineTo(sx - 8, dart.y);
      ctx.lineTo(sx - 8, dart.y + dart.h);
    } else {
      ctx.moveTo(sx + dart.w, dart.y + dart.h / 2);
      ctx.lineTo(sx + dart.w + 8, dart.y);
      ctx.lineTo(sx + dart.w + 8, dart.y + dart.h);
    }
    ctx.closePath();
    ctx.fill();
  }

  drawSqueezeWalls(squeezeWalls, camera) {
    if (!squeezeWalls) return;

    const { ctx } = this;
    ctx.fillStyle = squeezeWalls.active ? "#fff" : "rgba(255,255,255,0.18)";

    const leftX = this.wx(squeezeWalls.left.x, camera);
    const rightX = this.wx(squeezeWalls.right.x, camera);

    if (squeezeWalls.active) {
      ctx.fillRect(0, squeezeWalls.left.y, leftX + squeezeWalls.left.w, squeezeWalls.left.h);
      ctx.fillRect(rightX, squeezeWalls.right.y, this.w - rightX, squeezeWalls.right.h);
      return;
    }

    ctx.fillRect(leftX, squeezeWalls.left.y, squeezeWalls.left.w, squeezeWalls.left.h);
    ctx.fillRect(rightX, squeezeWalls.right.y, squeezeWalls.right.w, squeezeWalls.right.h);
  }

  drawDoorShape(door, camera, color, label, openProgress = 0) {
    const { ctx, w } = this;
    const sx = this.wx(door.x, camera);
    if (sx > w || sx + door.w < 0) return;

    const open = Math.min(1, Math.max(0, openProgress));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx, door.y, door.w, door.h);

    if (open > 0) {
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(sx + 3, door.y + 3, door.w - 6, door.h - 6);
      ctx.fillStyle = color;
      const panelW = Math.max(0, (door.w / 2 - 3) * (1 - open));
      ctx.fillRect(sx + 3, door.y + 3, panelW, door.h - 6);
      ctx.fillRect(sx + door.w - 3 - panelW, door.y + 3, panelW, door.h - 6);
    }

    if (open < 0.55) {
      ctx.beginPath();
      ctx.arc(sx + door.w - 9, door.y + door.h / 2, 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    ctx.font = "9px 'Share Tech Mono'";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText(label, sx + 4, door.y - 5);
  }

  drawPlayer(player, camera, exitAnimation = null) {
    const { ctx } = this;
    if (!exitAnimation) {
      for (let i = 0; i < player.trail.length; i++) {
        const t = player.trail[i];
        const a = (i / player.trail.length) * 0.18;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        const r = 4 * (i / player.trail.length);
        ctx.fillRect(this.wx(t.x, camera) - r / 2, t.y - r / 2, r, r);
      }
    }

    const progress = exitAnimation?.progress || 0;
    const fakeKickPhase = exitAnimation?.mode === "fakeKick"
      ? (progress < 0.52 ? progress / 0.52 : (1 - progress) / 0.48)
      : progress;
    const turnProgress = Math.min(1, Math.max(0, (fakeKickPhase - 0.18) / 0.42));
    const enterProgress = Math.min(1, Math.max(0, (fakeKickPhase - 0.52) / 0.48));
    const drawW = Math.max(2, player.w * (1 - turnProgress * 0.48) * (1 - enterProgress * 0.62));
    const drawH = Math.max(3, player.h * (1 - enterProgress * 0.45));
    const drawX = this.wx(player.x + player.w / 2 - drawW / 2, camera);
    const drawY = player.y + player.h - drawH;
    const alpha = 1 - enterProgress * 0.65;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#fff";
    ctx.fillRect(drawX, drawY, drawW, drawH);
    ctx.fillStyle = "#0d0d0d";
    if (turnProgress < 0.45) {
      const facingRight = player.facing !== -1;
      const frontEyeX = facingRight ? Math.max(7, drawW - 7) : 4;
      const backEyeX = facingRight ? 4 : Math.max(7, drawW - 7);
      ctx.fillRect(drawX + frontEyeX, drawY + 5, 3, 3);
      ctx.fillRect(drawX + backEyeX, drawY + 7, 2, 2);
    } else {
      ctx.fillRect(drawX + Math.max(3, drawW - 5), drawY + 5, 2, 3);
    }
    ctx.restore();
  }

  drawDeathScreen() {
    const { ctx, w, h } = this;
    ctx.fillStyle = "rgba(255, 0, 50, 0.08)";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "bold 36px 'Share Tech Mono'";
    ctx.fillStyle = "#ff1144";
    ctx.textAlign = "center";
    ctx.fillText("YOU DIED", w / 2, h / 2 - 12);
    ctx.font = "13px 'Share Tech Mono'";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText("press R to retry", w / 2, h / 2 + 20);
    ctx.textAlign = "left";
  }

  drawWinScreen(trapCount, finalWin) {
    const { ctx, w, h } = this;
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "bold 36px 'Share Tech Mono'";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText("Escaped Bro.", w / 2, h / 2 - 20);
    ctx.font = "14px 'Share Tech Mono'";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText("Luck Man !", w / 2, h / 2 + 16);
    ctx.fillText(finalWin ? "press R to play again" : "press R for next level", w / 2, h / 2 + 44);
    ctx.textAlign = "left";
  }
}
