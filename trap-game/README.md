# TRAP

This version keeps the original game logic but splits the single HTML file into modules and data files.

## Project Layout

```text
index.html
styles.css
src/
  main.js
  game.js
  renderer.js
  input.js
  collision.js
  levelLoader.js
levels/
  settings.json
  level-01.json
```

## Add A New Level

1. Copy `levels/level-01.json` to `levels/level-02.json`.
2. Edit the map data in `level-02.json`.
3. Add the new id to `levels/settings.json`.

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

Run it through a local web server so `fetch()` can load the JSON files.
