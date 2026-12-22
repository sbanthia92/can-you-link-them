/** Player search, over the whole screen so the matches stay above the keyboard. */
import { search, type Pack } from "@cylt/engine";
import { useMemo, useState } from "react";
import { Icon } from "./icons";
import { detailLine } from "./view";

export function Search(props: {
  pack: Pack;
  slot: number;
  /** The player now in this place, who can be removed. */
  current: string | null;
  onPick: (id: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { pack, slot, current, onPick, onRemove, onClose } = props;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const results = useMemo(() => search(pack, q), [pack, q]);
  const id = `q${slot}`;
  return (
    <div
      className="search-page"
      role="dialog"
      aria-modal="true"
      aria-label={`Choose player ${slot + 1}`}
    >
      <div className="search">
        <div className="search-head">
          <label htmlFor={id}>Player {slot + 1}</label>
          {current && (
            <button className="text-btn" onClick={onRemove}>
              Remove {current}
            </button>
          )}
        </div>
        <div className="search-row">
          <Icon name="search" />
          <input
            id={id}
            autoFocus
            autoComplete="off"
            placeholder="Type a name"
            value={q}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={`${id}-list`}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              const n = Math.max(1, results.length);
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setSel((sel + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
              }
              if (e.key === "Enter" && results[sel]) onPick(results[sel].id);
              if (e.key === "Escape") onClose();
            }}
          />
          <button className="icon-btn" onClick={onClose} aria-label="Close search">
            <Icon name="cross" />
          </button>
        </div>
        <ul className="results" id={`${id}-list`} role="listbox">
          {results.map((p, i) => (
            <li key={p.id} role="none">
              <button
                role="option"
                aria-selected={i === sel}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onPick(p.id)}
              >
                <div className="name">{p.name}</div>
                <div className="small">{detailLine(p)}</div>
              </button>
            </li>
          ))}
        </ul>
        {q.trim().length >= 2 && (
          <div className="small search-foot">
            {results.length ? "Every player is listed, not only correct ones." : "No player found."}
          </div>
        )}
      </div>
    </div>
  );
}
