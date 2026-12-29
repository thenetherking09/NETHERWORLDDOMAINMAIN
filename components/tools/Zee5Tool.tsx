"use client";

import { useEffect, useMemo, useState } from "react";

type ContentKind = "Movie" | "TV show / series" | "Episode" | "ZEE5 page";
type RecentLink = { url: string; title: string; kind: ContentKind };

type ParsedLink = {
  url: string;
  host: string;
  contentPath: string;
  title: string;
  kind: ContentKind;
};

const HISTORY_KEY = "netherworld.zee5.recent.v1";
const MAX_HISTORY = 6;

function titleFromSlug(slug: string): string {
  const cleaned = slug
    .replace(/-\d+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b(zee5|watch|online)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? cleaned.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "ZEE5 content";
}

function parseZee5Link(value: string): ParsedLink | null {
  try {
    const candidate = new URL(value.trim());
    if (
      candidate.protocol !== "https:" ||
      !/(^|\.)zee5\.com$/i.test(candidate.hostname) ||
      candidate.username ||
      candidate.password
    ) return null;

    const parts = candidate.pathname.split("/").filter(Boolean);
    const section = (parts[0] ?? "").toLowerCase();
    const kind: ContentKind =
      section === "movies" ? "Movie" :
      section === "tv-shows" || section === "web-series" ? "TV show / series" :
      section === "episodes" ? "Episode" : "ZEE5 page";
    const contentPath = parts.join("/");
    const title = titleFromSlug(parts.at(-1) ?? "ZEE5 content");
    candidate.hash = "";

    return {
      url: candidate.toString(),
      host: candidate.hostname,
      contentPath: contentPath || "Home",
      title,
      kind,
    };
  } catch {
    return null;
  }
}

function readHistory(): RecentLink[] {
  try {
    const value = window.localStorage.getItem(HISTORY_KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is RecentLink =>
      !!item &&
      typeof item === "object" &&
      "url" in item && typeof item.url === "string" &&
      "title" in item && typeof item.title === "string" &&
      "kind" in item && typeof item.kind === "string"
    ).slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function Zee5Tool() {
  const [input, setInput] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [history, setHistory] = useState<RecentLink[]>([]);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const parsed = useMemo(() => parseZee5Link(submitted), [submitted]);

  useEffect(() => {
    // Defer browser-only storage hydration until after the initial render.
    const timer = window.setTimeout(() => setHistory(readHistory()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function inspect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCopyState("idle");
    const value = input.trim();
    setSubmitted(value);
    const inspected = parseZee5Link(value);
    if (inspected) rememberLink(inspected);
  }

  function rememberLink(item: Pick<ParsedLink, "url" | "title" | "kind">) {
    setHistory((current) => {
      const next = [
        { url: item.url, title: item.title, kind: item.kind },
        ...current.filter((entry) => entry.url !== item.url),
      ].slice(0, MAX_HISTORY);
      try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
  }

  async function copyLink() {
    if (!parsed) return;
    try {
      await navigator.clipboard.writeText(parsed.url);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  function openRecent(item: RecentLink) {
    setInput(item.url);
    setSubmitted(item.url);
    setCopyState("idle");
  }

  function clearHistory() {
    setHistory([]);
    try { window.localStorage.removeItem(HISTORY_KEY); } catch { /* Storage may be unavailable. */ }
  }

  return (
    <section className="zee5-tool" aria-label="ZEE5 link utility">
      <div className="zee5-tool-heading">
        <span className="zee5-mark" aria-hidden="true">Z</span>
        <div>
          <p className="eyebrow">MEDIA UTILITIES / ZEE5</p>
          <h2>Video link workspace</h2>
          <p className="zee5-subtitle">Inspect a movie, series or episode link and keep your recent links together.</p>
        </div>
      </div>

      <form className="zee5-form" onSubmit={inspect}>
        <label htmlFor="zee5-url">PASTE A ZEE5 LINK</label>
        <div className="zee5-input-row">
          <input
            id="zee5-url"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://www.zee5.com/movies/..."
            value={input}
            onChange={(event) => { setInput(event.target.value); setSubmitted(""); setCopyState("idle"); }}
            required
          />
          <button type="submit">Inspect link</button>
        </div>
        <p className="zee5-hint">Use the full HTTPS address copied from zee5.com.</p>
      </form>

      {submitted && !parsed ? (
        <p className="zee5-error" role="alert">That link could not be recognized. Check that it is an HTTPS address on zee5.com.</p>
      ) : null}

      {parsed ? (
        <div className="zee5-result" aria-live="polite">
          <div className="zee5-result-top">
            <span className="zee5-result-label">LINK RECOGNIZED</span>
            <span className="zee5-kind">{parsed.kind}</span>
          </div>
          <h3>{parsed.title}</h3>
          <dl>
            <div><dt>Website</dt><dd>{parsed.host}</dd></div>
            <div><dt>Content path</dt><dd>{parsed.contentPath}</dd></div>
            <div><dt>Address</dt><dd>{parsed.url}</dd></div>
          </dl>
          <div className="zee5-actions">
            <a className="zee5-open" href={parsed.url} target="_blank" rel="noopener noreferrer">Open on ZEE5 <span aria-hidden="true">↗</span></a>
            <button className="zee5-secondary" type="button" onClick={copyLink}>Copy link</button>
            <button className="zee5-secondary" type="button" onClick={() => { setInput(""); setSubmitted(""); setCopyState("idle"); }}>Clear</button>
          </div>
          {copyState === "copied" ? <p className="zee5-feedback" role="status">Link copied.</p> : null}
          {copyState === "failed" ? <p className="zee5-error" role="status">Clipboard access was unavailable. You can copy the address from the details above.</p> : null}
          <p className="zee5-note">Offline viewing and any available download options are provided through ZEE5 for supported titles and accounts.</p>
        </div>
      ) : (
        <div className="zee5-empty"><span aria-hidden="true">↗</span><p>Your recognized title, content type and link details will appear here.</p></div>
      )}

      <section className="zee5-history" aria-label="Recent ZEE5 links">
        <div className="zee5-history-heading">
          <div><p className="eyebrow">YOUR BROWSER</p><h3>Recent links</h3></div>
          {history.length ? <button className="zee5-clear-history" type="button" onClick={clearHistory}>Clear history</button> : null}
        </div>
        {history.length ? (
          <ul>
            {history.map((item) => (
              <li key={item.url}>
                <button type="button" className="zee5-history-item" onClick={() => openRecent(item)}>
                  <span><strong>{item.title}</strong><small>{item.kind}</small></span>
                  <span className="zee5-history-arrow" aria-hidden="true">↗</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="zee5-history-empty">Links you inspect will appear here on this browser.</p>}
      </section>

      <style jsx>{`
        .zee5-tool{width:min(100% - 36px,920px);margin:24px auto 80px;padding:clamp(22px,4vw,42px);border:1px solid rgba(190,160,120,.25);background:linear-gradient(145deg,rgba(35,22,24,.88),rgba(10,10,12,.96));box-shadow:0 24px 70px rgba(0,0,0,.24)}
        .zee5-tool-heading{display:flex;align-items:center;gap:16px;margin-bottom:30px}
        .zee5-mark{flex:none;display:grid;place-items:center;width:56px;height:56px;border:1px solid rgba(212,175,55,.55);background:linear-gradient(145deg,#6f1235,#351022);color:#f4dfc3;font:600 29px Georgia,serif}
        .zee5-tool-heading .eyebrow,.zee5-history-heading .eyebrow{margin:0 0 7px;color:#c9a66e;font:10px Arial,sans-serif;letter-spacing:.2em}
        h2{margin:0;color:#eee4d5;font:500 clamp(23px,3vw,32px) Georgia,serif}
        .zee5-subtitle{margin:8px 0 0;color:#a99b8b;font:13px/1.6 Arial,sans-serif}
        .zee5-form{display:grid;gap:10px}
        .zee5-form label{color:#c8bba9;font:10px Arial,sans-serif;letter-spacing:.14em}
        .zee5-input-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px}
        input{min-width:0;min-height:52px;padding:12px 14px;border:1px solid rgba(190,160,120,.3);border-radius:0;background:#09090b;color:#eee5d8;font:13px Arial,sans-serif}
        input:focus{outline:2px solid rgba(212,175,55,.55);outline-offset:2px}
        button,.zee5-open{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 18px;border:1px solid rgba(212,175,55,.68);border-radius:0;background:linear-gradient(135deg,#75132c,#3b0c1c);color:#fff0dc;font:600 10px Arial,sans-serif;letter-spacing:.12em;text-decoration:none;text-transform:uppercase;cursor:pointer}
        button:hover,.zee5-open:hover{filter:brightness(1.2)}
        .zee5-hint{margin:0;color:#857a6e;font:11px/1.5 Arial,sans-serif}
        .zee5-error{margin:14px 0 0;color:#efaaaa;font:13px/1.5 Arial,sans-serif}
        .zee5-empty{display:flex;align-items:center;gap:13px;margin-top:28px;padding:20px;border:1px dashed rgba(190,160,120,.2);color:#a79b8d}
        .zee5-empty span{color:#c6a879;font-size:23px}.zee5-empty p{margin:0;font:13px/1.6 Georgia,serif}
        .zee5-result{margin-top:28px;padding:22px;border:1px solid rgba(190,160,120,.2);background:rgba(0,0,0,.22)}
        .zee5-result-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .zee5-result-label{margin:0;color:#c9a66e;font:10px Arial,sans-serif;letter-spacing:.16em}
        .zee5-kind{padding:6px 9px;border:1px solid rgba(190,160,120,.25);color:#cbb99f;font:10px Arial,sans-serif}
        .zee5-result h3{margin:12px 0 18px;color:#eee4d5;font:500 25px Georgia,serif}
        dl{display:grid;gap:12px;margin:0 0 20px}dl div{display:grid;grid-template-columns:100px minmax(0,1fr);gap:12px}
        dt{color:#948879;font:11px Arial,sans-serif}dd{margin:0;color:#d7cbbb;font:12px/1.5 Arial,sans-serif;overflow-wrap:anywhere}
        .zee5-actions{display:flex;flex-wrap:wrap;gap:9px}.zee5-open{min-height:42px}.zee5-secondary{min-height:42px;background:transparent;border-color:rgba(190,160,120,.3);color:#d7cbbb}
        .zee5-feedback{margin:12px 0 0;color:#b9d6ad;font:12px Arial,sans-serif}
        .zee5-note{margin:18px 0 0;padding-top:14px;border-top:1px solid rgba(190,160,120,.15);color:#988b7d;font:11px/1.6 Arial,sans-serif}
        .zee5-history{margin-top:36px;padding-top:25px;border-top:1px solid rgba(190,160,120,.17)}
        .zee5-history-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .zee5-history-heading h3{margin:0;color:#eee4d5;font:500 22px Georgia,serif}
        .zee5-clear-history{min-height:34px;padding:7px 10px;background:transparent;border-color:rgba(190,160,120,.22);color:#a99b8b;font-size:9px}
        .zee5-history ul{display:grid;gap:7px;margin:16px 0 0;padding:0;list-style:none}
        .zee5-history-item{display:flex;width:100%;align-items:center;justify-content:space-between;gap:14px;padding:13px 14px;border:1px solid rgba(190,160,120,.15);background:rgba(255,255,255,.025);text-align:left;text-transform:none;letter-spacing:0}
        .zee5-history-item span:first-child{display:grid;gap:5px;min-width:0}.zee5-history-item strong{overflow:hidden;color:#ddd0bd;font:13px Arial,sans-serif;text-overflow:ellipsis;white-space:nowrap}.zee5-history-item small{color:#938677;font:10px Arial,sans-serif}.zee5-history-arrow{color:#c9a66e}
        .zee5-history-empty{margin:14px 0 0;color:#857a6e;font:12px Arial,sans-serif}
        @media(max-width:600px){.zee5-tool{width:calc(100% - 24px)}.zee5-input-row{grid-template-columns:1fr}.zee5-input-row button{width:100%}dl div{grid-template-columns:1fr;gap:4px}.zee5-tool-heading{align-items:flex-start}}
      `}</style>
    </section>
  );
}
