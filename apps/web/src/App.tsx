import { useEffect, useState } from "react";
import { loadDataInBackground, pickPuzzle, type GameData } from "./data";
import { Play } from "./Play";

export function App({ admin = false }: { admin?: boolean }) {
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    loadDataInBackground().then(setData, (e: Error) => setError(e.message));
  }, []);
  if (error)
    return (
      <div className="app">
        <p className="intro" role="alert">
          Couldn&apos;t load today&apos;s puzzle. Check your connection and refresh.
        </p>
      </div>
    );
  if (!data)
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
      store={localStorage}
      shareUrl={location.origin + location.pathname}
      admin={admin}
      dataVersion={data.version}
      dates={data.puzzles.map((p) => p.date)}
    />
  );
}
