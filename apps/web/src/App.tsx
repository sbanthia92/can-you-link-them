import { useEffect, useState } from "react";
import { loadGameData, pickPuzzle, type GameData } from "./data";
import { isApp, openStore, SITE, type SyncStore } from "./native";
import { Play } from "./Play";

export function App({ admin = false }: { admin?: boolean }) {
  const [data, setData] = useState<GameData | null>(null);
  const [store, setStore] = useState<SyncStore | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    loadGameData(isApp(), SITE).then(setData, (e: Error) => setError(e.message));
    openStore().then(setStore, () => setStore(localStorage));
  }, []);
  if (error)
    return (
      <div className="app">
        <p className="intro" role="alert">
          Couldn&apos;t load today&apos;s puzzle. Check your connection and refresh.
        </p>
      </div>
    );
  if (!data || !store)
    return (
      <div className="app">
        <p className="intro">Loading…</p>
      </div>
    );
  const picked = pickPuzzle(data.puzzles, new Date(), location.search);
  if (!picked)
    return (
      <div className="app">
        <p className="intro">No puzzle today. Check back tomorrow.</p>
      </div>
    );
  return (
    <Play
      pack={data.pack}
      puzzle={picked.puzzle}
      preview={picked.preview}
      store={store}
      shareUrl={isApp() ? SITE : location.origin + location.pathname}
      app={isApp()}
      admin={admin}
      dataVersion={data.version}
      dates={data.puzzles.map((p) => p.date)}
    />
  );
}
