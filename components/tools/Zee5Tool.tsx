"use client";

import { useMemo, useState } from "react";

type ParsedLink = { url: string; host: string; contentPath: string; title: string };

function parseZee5Link(value: string): ParsedLink | null {
  try {
    const candidate = new URL(value.trim());
    if (candidate.protocol !== "https:" || !/(^|\\.)zee5\\.com$/i.test(candidate.hostname)) return null;
    const parts = candidate.pathname.split("/").filter(Boolean);
    const contentPath = parts.join("/");
    const slug = parts.at(-1)?.replace(/-\d+$/, "").replace(/[-_]+/g, " ") ?? "ZEE5 content";
    const title = slug.replace(/\b\w/g, (letter) => letter.toUpperCase());
    return { url: candidate.toString(), host: candidate.hostname, contentPath, title };
  } catch {
    return null;
  }
}

export function Zee5Tool() {
  const [input, setInput] = useState("");
  const [submitted, setSubmitted] = useState("");
  const parsed = useMemo(() => parseZee5Link(submitted), [submitted]);

  function inspect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(input);
  }

  return (
    <section className="zee5-tool" aria-label="ZEE5 link tool">
      <div className="zee5-tool-heading">
        <span className="zee5-mark" aria-hidden="true">Z</span>
        <div><p className="eyebrow">ZEE5 LINK TOOL</p><h2>Enter a video link</h2></div>
      </div>
      <form className="zee5-form" onSubmit={inspect}>
        <label htmlFor="zee5-url">ZEE5 URL</label>
        <div className="zee5-input-row">
          <input id="zee5-url" type="url" inputMode="url" autoComplete="url" placeholder="https://www.zee5.com/movies/..." value={input} onChange={(event) => { setInput(event.target.value); setSubmitted(""); }} required />
          <button type="submit">Inspect link</button>
        </div>
      </form>
      {submitted && !parsed ? <p className="zee5-error" role="alert">Enter a valid HTTPS link from zee5.com.</p> : null}
      {parsed ? (
        <div className="zee5-result" aria-live="polite">
          <p className="zee5-result-label">LINK RECOGNIZED</p>
          <h3>{parsed.title}</h3>
          <dl><div><dt>Website</dt><dd>{parsed.host}</dd></div><div><dt>Content path</dt><dd>{parsed.contentPath || "ZEE5 home"}</dd></div></dl>
          <a className="zee5-open" href={parsed.url} target="_blank" rel="noopener noreferrer">Open on ZEE5 <span aria-hidden="true">↗</span></a>
        </div>
      ) : (
        <div className="zee5-empty"><span aria-hidden="true">↗</span><p>Your recognized title and link details will appear here.</p></div>
      )}
      <style jsx>{`
        .zee5-tool{width:min(100% - 36px,900px);margin:24px auto 80px;padding:clamp(22px,4vw,42px);border:1px solid rgba(190,160,120,.25);background:linear-gradient(145deg,rgba(35,22,24,.88),rgba(10,10,12,.96));box-shadow:0 24px 70px rgba(0,0,0,.24)}
        .zee5-tool-heading{display:flex;align-items:center;gap:16px;margin-bottom:30px}
        .zee5-mark{display:grid;place-items:center;width:52px;height:52px;border:1px solid rgba(212,175,55,.55);background:linear-gradient(145deg,#6f1235,#351022);color:#f4dfc3;font:600 27px Georgia,serif}
        .zee5-tool-heading .eyebrow{margin:0 0 7px;color:#c9a66e;font:10px Arial,sans-serif;letter-spacing:.2em}
        h2{margin:0;color:#eee4d5;font:500 clamp(23px,3vw,32px) Georgia,serif}
        .zee5-form{display:grid;gap:10px}
        .zee5-form label{color:#c8bba9;font:10px Arial,sans-serif;letter-spacing:.14em}
        .zee5-input-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px}
        input{min-width:0;min-height:50px;padding:12px 14px;border:1px solid rgba(190,160,120,.3);border-radius:0;background:#09090b;color:#eee5d8;font:13px Arial,sans-serif}
        input:focus{outline:2px solid rgba(212,175,55,.55);outline-offset:2px}
        button,.zee5-open{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:12px 20px;border:1px solid rgba(212,175,55,.68);background:linear-gradient(135deg,#75132c,#3b0c1c);color:#fff0dc;font:600 10px Arial,sans-serif;letter-spacing:.13em;text-decoration:none;text-transform:uppercase;cursor:pointer}
        button:hover,.zee5-open:hover{filter:brightness(1.2)}
        .zee5-error{margin:14px 0 0;color:#efaaaa;font:13px Arial,sans-serif}
        .zee5-empty{display:flex;align-items:center;gap:13px;margin-top:28px;padding:20px;border:1px dashed rgba(190,160,120,.2);color:#a79b8d}
        .zee5-empty span{color:#c6a879;font-size:23px}.zee5-empty p{margin:0;font:13px/1.6 Georgia,serif}
        .zee5-result{margin-top:28px;padding:22px;border:1px solid rgba(190,160,120,.2);background:rgba(0,0,0,.22)}
        .zee5-result-label{margin:0 0 8px;color:#c9a66e;font:10px Arial,sans-serif;letter-spacing:.16em}
        h3{margin:0 0 18px;color:#eee4d5;font:500 25px Georgia,serif}
        dl{display:grid;gap:10px;margin:0 0 20px}
        dl div{display:grid;grid-template-columns:110px minmax(0,1fr);gap:12px}
        dt{color:#948879;font:11px Arial,sans-serif}dd{margin:0;color:#d7cbbb;font:12px/1.5 Arial,sans-serif;overflow-wrap:anywhere}
        .zee5-open{min-height:42px}
        @media(max-width:600px){.zee5-input-row{grid-template-columns:1fr}.zee5-input-row button{width:100%}dl div{grid-template-columns:1fr;gap:4px}}
      `}</style>
    </section>
  );
}
