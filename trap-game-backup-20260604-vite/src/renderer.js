export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = canvas.width;
    this.h = canvas.height;
  }

  wx(worldX, camera) {
    return worldX - camera.x;
  }

  draw(state) {
    this.drawBackground(state.camera);
    this.drawCrusher(state.crusher, state.camera);
    this.drawGround(state.groundSegs, state.camera);
    this.drawFakePlatforms(state.fakePlatforms, state.camera);
    this.drawSpikes(state.spikes, state.camera);
    this.drawFallingBlocks(state.fallingBlocks, state.camera);
    this.drawDoor(state.exit, state.camera);
    this.drawPlayer(state.player, state.camera);

    if (state.dead) this.drawDeathScreen();
    if (state.win) this.drawWinScreen(state.trapCount, state.finalWin);
  }

  drawBackground(camera) {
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
        ctx.moveTo(sx + i * tw, s.y + s.h);
        ctx.lineTo(sx + i * tw + tw / 2, s.y);
        ctx.lineTo(sx + (i + 1) * tw, s.y + s.h);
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

  drawCrusher(crusher, camera) {
    if (!crusher.active) return;
    const { ctx, h } = this;
    const sx = this.wx(crusher.x, camera);
    ctx.fillStyle = "#ff0055";
    ctx.fillRect(sx, 0, crusher.w, h);
    ctx.fillStyle = "#cc0044";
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

  drawDoor(door, camera) {
    const { ctx, w } = this;
    const sx = this.wx(door.x, camera);
    if (sx > w || sx + door.w < 0) return;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx, door.y, door.w, door.h);
    ctx.beginPath();
    ctx.arc(sx + door.w - 9, door.y + door.h / 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.font = "9px 'Share Tech Mono'";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText("EXIT", sx + 4, door.y - 5);
  }

  drawPlayer(player, camera) {
    const { ctx } = this;
    for (let i = 0; i < player.trail.length; i++) {
      const t = player.trail[i];
      const a = (i / player.trail.length) * 0.18;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      const r = 4 * (i / player.trail.length);
      ctx.fillRect(this.wx(t.x, camera) - r / 2, t.y - r / 2, r, r);
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(this.wx(player.x, camera), player.y, player.w, player.h);
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(this.wx(player.x, camera) + 4, player.y + 5, 3, 3);
    ctx.fillRect(this.wx(player.x, camera) + 11, player.y + 5, 3, 3);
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
    ctx.fillText("press any key to retry", w / 2, h / 2 + 20);
    ctx.textAlign = "left";
  }

  drawWinScreen(trapCount, finalWin) {
    const { ctx, w, h } = this;
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "bold 36px 'Share Tech Mono'";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(finalWin ? "YOU ESCAPED" : "LEVEL CLEAR", w / 2, h / 2 - 20);
    ctx.font = "14px 'Share Tech Mono'";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText("traps survived: " + trapCount, w / 2, h / 2 + 16);
    ctx.fillText(finalWin ? "press any key to play again" : "loading next level", w / 2, h / 2 + 44);
    ctx.textAlign = "left";
  }
}
