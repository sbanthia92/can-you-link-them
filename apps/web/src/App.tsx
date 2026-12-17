import { useEffect, useState } from "react";
import { loadGameData, pickPuzzle, type GameData } from "./data";
import { isApp, openStore, SITE, type SyncStore } from "./native";
import { Play } from "./Play";
import { finishWarmup, needsWarmup, WARMUP } from "./warmup";

export function App({ admin = false }: { admin?: boolean }) {
  const [data, setData] = useState<GameData | null>(null);
  const [store, setStore] = useState<SyncStore | null>(null);
  const [error, setError] = useState("");
  const [warmupDone, setWarmupDone] = useState(false);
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
      // A plain screen in the game's colour while it loads, so nothing flashes.
      <div className="app" aria-busy="true">
        <span className="sr-only">Loading</span>
      </div>
    );
  const picked = pickPuzzle(data.puzzles, new Date(), location.search);
  if (!picked)
    return (
      <div className="app">
        <p className="intro">No puzzle today. Check back tomorrow.</p>
      </div>
    );
  const shareUrl = isApp() ? SITE : location.origin + location.pathname;
  if (!warmupDone && needsWarmup(store, picked.puzzle, { admin, preview: picked.preview }))
    return (
      <Play
        key="warmup"
        pack={data.pack}
        puzzle={WARMUP}
        store={store}
        shareUrl={shareUrl}
        app={isApp()}
        dataVersion={data.version}
        warmup={() => {
          finishWarmup(store);
          setWarmupDone(true);
          window.scrollTo?.(0, 0);
        }}
      />
    );
  return (
    <Play
      key="today"
      pack={data.pack}
      puzzle={picked.puzzle}
      preview={picked.preview}
      store={store}
      shareUrl={shareUrl}
      app={isApp()}
      admin={admin}
      dataVersion={data.version}
      dates={data.puzzles.map((p) => p.date)}
    />
  );
}
