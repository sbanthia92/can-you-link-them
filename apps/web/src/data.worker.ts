/**
 * Loads and builds the game data off the main thread, so the page stays
 * responsive while the teammate graph (about 500,000 links) is built.
 */
import { loadData } from "./data";

self.onmessage = async (e: MessageEvent<string>) => {
  try {
    const data = await loadData(e.data);
    self.postMessage({ data });
  } catch (err) {
    self.postMessage({ error: (err as Error).message });
  }
};
