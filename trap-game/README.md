# TRAP

This project uses Vite for development and produces one portable HTML file for sharing.

## Development Layout

```text
index.html
vite.config.js
package.json
src/
  main.js
  game.js
  renderer.js
  input.js
  collision.js
  levelLoader.js
  styles.css
  levels/
    settings.json
    level-01.json
```

During development, keep editing separate files under `src/` and `src/levels/`.

## Commands

Install once:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Build production output:

```bash
npm run build
```

After building, use this file for easy sharing:

```text
dist/trap-game-standalone.html
```

That standalone HTML includes the bundled JavaScript, CSS, and JSON level data. It can be opened directly without a local server.

## Add A New Level

1. Copy `src/levels/level-01.json` to `src/levels/level-02.json`.
2. Edit the map data in `level-02.json`.
3. Add the new id to `src/levels/settings.json`.

Example:

```json
{
  "startLevel": "level-01",
  "levels": [
    "level-01",
    "level-02"
  ]
}
```
