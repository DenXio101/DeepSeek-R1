import { whyLabel, type Suggestion } from "../model/suggest";

interface Props {
  items: Suggestion[];
  loading: boolean;
  onPick: (s: Suggestion) => void;
  /** where it is shown, for test ids */
  where: "grade" | "panel";
}

/** "Up next": one tap loads the song, so nobody has to think of what to sing. */
export default function UpNext({ items, loading, onPick, where }: Props) {
  if (items.length === 0 && !loading) return null;
  return (
    <div className="upnext" data-testid={`upnext-${where}`}>
      <div className="sheet-label">
        Up next{loading && <span className="upnext-loading"> · finding similar songs…</span>}
      </div>
      <ul className="upnext-list">
        {items.map((s, i) => (
          <li key={`${s.title}|${s.artist}`}>
            <button type="button" className="upnext-item" onClick={() => onPick(s)} data-testid={`upnext-${where}-${i}`}>
              <span className="upnext-text">
                <span className="upnext-title">{s.title}</span>
                <span className="upnext-artist">{s.artist}</span>
              </span>
              <span className={`upnext-why upnext-why--${s.why}`}>{whyLabel(s.why)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
