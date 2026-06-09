export function rectOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

export function landOn(p, g) {
  return p.x + p.w > g.x &&
         p.x < g.x + g.w &&
         p.y + p.h >= g.y &&
         p.y + p.h <= g.y + 22 &&
         p.vy >= 0;
}

export function hitCeiling(p, g) {
  return p.x + p.w > g.x &&
         p.x < g.x + g.w &&
         p.y <= g.y + g.h &&
         p.y >= g.y &&
         p.vy < 0;
}
