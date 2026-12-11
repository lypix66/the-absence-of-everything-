// Minimal DOM stand-in so the game's DOM-coupled systems (GazeSystem, BlinkSystem,
// DialogueSystem) can be exercised headless. Elements accept the calls those systems make.
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, textContent: '' });
if (!globalThis.document) globalThis.document = { getElementById: () => el(), createElement: () => el() };
