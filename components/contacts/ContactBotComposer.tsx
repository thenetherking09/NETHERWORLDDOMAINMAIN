"use client";

import { useRef, useState, type FormEvent } from "react";

export function ContactBotComposer() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);

  async function deliver(payload: FormData) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/contacts/send-to-owner", { method: "POST", body: payload });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Message could not be delivered.");
      setMessage("");
      setNotice("Message sent to the NetherSpirit bot and forwarded to the owner.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Message could not be delivered.");
    } finally {
      setBusy(false);
    }
  }

  async function sendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = message.trim();
    if (!value || busy) return;
    const data = new FormData();
    data.set("message", value);
    await deliver(data);
  }

  async function toggleRecording() {
    if (busy) return;
    if (recording && recorder.current) {
      recorder.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const active = new MediaRecorder(stream.current, preferred ? { mimeType: preferred } : undefined);
      chunks.current = [];
      active.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      active.onerror = () => {
        setError("Voice recording failed. Please try again.");
        setRecording(false);
        stream.current?.getTracks().forEach((track) => track.stop());
      };
      active.onstop = async () => {
        setRecording(false);
        stream.current?.getTracks().forEach((track) => track.stop());
        stream.current = null;
        const blob = new Blob(chunks.current, { type: active.mimeType || "audio/webm" });
        if (!blob.size) return;
        const extension = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
        const data = new FormData();
        data.set("voice", blob, "contacts-voice." + extension);
        await deliver(data);
      };
      recorder.current = active;
      active.start();
      setRecording(true);
      setError("");
      setNotice("Recording… select Stop recording when you are finished.");
    } catch {
      setError("Microphone access was denied or unavailable.");
    }
  }

  return (
    <section className="contacts-bot-composer" aria-labelledby="contacts-bot-title">
      <div className="contacts-bot-heading">
        <div><p className="eyebrow">DIRECT MESSAGE · NETHERSPIRIT BOT</p><h3 id="contacts-bot-title">Send a message</h3></div>
        <span className="contacts-bot-online">BOT RELAY</span>
      </div>
      <p>Write to the Netherworld Domain owner. Your message or voice recording is delivered privately through the NetherSpirit Telegram bot. No member connection is required.</p>
      <form onSubmit={sendText}>
        <label className="sr-only" htmlFor="contacts-bot-message">Your message</label>
        <textarea id="contacts-bot-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={4} maxLength={4000} placeholder="Write your message here…" required />
        <div className="contacts-bot-controls">
          <button type="button" onClick={toggleRecording} disabled={busy}>{recording ? "Stop recording" : "Record voice"}</button>
          <button type="submit" disabled={busy || !message.trim()}>{busy ? "Sending…" : "Send message ↗"}</button>
        </div>
      </form>
      {notice ? <p className="contacts-bot-notice" role="status">{notice}</p> : null}
      {error ? <p className="contacts-bot-error" role="alert">{error}</p> : null}
    </section>
  );
}
