export async function loadSettings() {
  const response = await fetch("./levels/settings.json");
  if (!response.ok) {
    throw new Error(`Could not load settings.json: ${response.status}`);
  }
  return response.json();
}

export async function loadLevel(levelId) {
  const response = await fetch(`./levels/${levelId}.json`);
  if (!response.ok) {
    throw new Error(`Could not load ${levelId}.json: ${response.status}`);
  }
  return response.json();
}
