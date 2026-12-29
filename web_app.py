#!/usr/bin/env python3
"""
Web-based Zee5 Downloader (Flask backend + HTML/CSS/JS UI)
Wraps zee5_downloader.py directly to preserve all features:
  - OTP Login & Token management
  - Stream fetching & MPD quality/audio/sub parsing
  - Widevine L3 CDM key extraction (pywidevine + UDP DNS bypass)
  - Parallel downloads via N_m3u8DL-RE / yt-dlp / ffmpeg
  - DRM decryption & mkvmerge fast remuxing
  - Live progress, speed, phase, and log streaming (SSE)

pip install flask flask-cors requests pywidevine
python web_app.py
"""

import os
import re
import time
import json
import queue
import threading
import subprocess
from flask import Flask, request, jsonify, Response, render_template_string

# Import all core logic from your existing zee5_downloader.py
import zee5_downloader as z5

app = Flask(__name__)

# Global application state
STATE = {
    "cfg": z5.load_cfg(),
    "platform_token": "",
    "token": None,
    "mobile": "",
    "mpd_url": None,
    "m3u8_url": None,
    "lic_url": None,
    "nl_token": "",
    "api_title": "",
    "qualities": [],
    "audio_tracks": [],
    "sub_tracks": [],
    "dur": None,
    "pssh": None,
    "url": "",
    "downloading": False,
    "cancel_flag": threading.Event(),
    "phase": "Idle",
    "progress": 0.0,
    "speed": "",
    "elapsed": 0,
}

log_queue = queue.Queue()


def push_log(msg: str):
    if not msg:
        return
    log_queue.put(msg)


def init_startup():
    pt = z5.get_platform_token()
    STATE["platform_token"] = pt
    if pt:
        push_log("[✓] Platform token obtained\n")
    else:
        push_log("[!] Could not get platform token\n")

    tok, path = z5.load_token(STATE["cfg"])
    if tok:
        STATE["token"] = tok
        push_log(f"[✓] Loaded saved token from {path}\n")
    else:
        push_log("[!] No saved token - please log in\n")


threading.Thread(target=init_startup, daemon=True).start()


#  API ROUTES

@app.route("/")
def index():
    return render_template_string(HTML_TEMPLATE)


@app.route("/api/status")
def api_status():
    return jsonify({
        "logged_in": bool(STATE["token"]),
        "mobile": STATE["mobile"],
        "has_platform_token": bool(STATE["platform_token"]),
        "downloading": STATE["downloading"],
        "phase": STATE["phase"],
        "progress": round(STATE["progress"], 1),
        "speed": STATE["speed"],
        "elapsed": STATE["elapsed"],
        "cfg": STATE["cfg"],
    })


@app.route("/api/logs")
def api_logs():
    """Server-Sent Events (SSE) stream for live logs & progress."""
    def event_stream():
        while True:
            try:
                msg = log_queue.get(timeout=0.5)
                yield f"data: {json.dumps({'log': msg})}\n\n"
            except queue.Empty:
                # Send lightweight heartbeat with current progress
                payload = {
                    "downloading": STATE["downloading"],
                    "phase": STATE["phase"],
                    "progress": round(STATE["progress"], 1),
                    "speed": STATE["speed"],
                    "elapsed": STATE["elapsed"],
                }
                yield f"data: {json.dumps(payload)}\n\n"
    return Response(event_stream(), mimetype="text/event-stream")


@app.route("/api/auth/send_otp", methods=["POST"])
def api_send_otp():
    data = request.get_json() or {}
    mobile = re.sub(r'^(\+91|91|0)', '', (data.get("mobile") or "").strip()).strip()
    if not mobile:
        return jsonify({"ok": False, "error": "Enter your mobile number first"}), 400
    push_log(f"[LOGIN] Sending OTP to {mobile}...\n")
    ok, method = z5.zee5_send_otp(mobile, STATE["platform_token"])
    if ok:
        push_log(f"[✓] OTP sent via {method}\n")
        return jsonify({"ok": True, "method": method})
    push_log(f"[✗] OTP send failed: {method}\n")
    return jsonify({"ok": False, "error": str(method)}), 400


@app.route("/api/auth/verify_otp", methods=["POST"])
def api_verify_otp():
    data = request.get_json() or {}
    mobile = re.sub(r'^(\+91|91|0)', '', (data.get("mobile") or "").strip()).strip()
    otp = (data.get("otp") or "").strip()
    if not mobile or not otp:
        return jsonify({"ok": False, "error": "Enter mobile + OTP"}), 400

    push_log("[LOGIN] Verifying OTP...\n")
    token_data = z5.zee5_verify_otp(mobile, otp, STATE["platform_token"])
    if token_data and token_data.get("access_token"):
        STATE["token"] = token_data["access_token"]
        STATE["mobile"] = mobile
        path = z5.save_token(token_data, STATE["cfg"])
        sub = token_data.get("subscription_status", "")
        tok_len = len(STATE["token"])
        tok_src = "RS256-JWT" if tok_len > 500 else "session-token"
        push_log(f"[✓] Logged in! Sub: {sub} | Token: {tok_src} (len={tok_len}) | Saved → {path}\n")
        return jsonify({"ok": True, "mobile": mobile, "sub": sub, "token_type": tok_src})

    err = (token_data or {}).get("_error", "unknown error")
    push_log(f"[✗] OTP verification failed: {err}\n")
    return jsonify({"ok": False, "error": err}), 400


@app.route("/api/auth/clear", methods=["POST"])
def api_clear_token():
    STATE["token"] = None
    STATE["mobile"] = ""
    push_log("[LOGIN] Token cleared from memory\n")
    return jsonify({"ok": True})


@app.route("/api/fetch", methods=["POST"])
def api_fetch():
    data = request.get_json() or {}
    url = (data.get("url") or "").strip()
    if not url:
        return jsonify({"ok": False, "error": "Enter a Zee5 URL or Content ID"}), 400

    cid = z5.extract_content_id(url)
    if not cid:
        return jsonify({"ok": False, "error": "Could not extract content ID from URL"}), 400

    push_log(f"\n[FETCH] Content ID: {cid}\n")
    tok = STATE["token"] or ""
    if not tok:
        push_log("[!] Not logged in - trying with guest token\n")
        tok = z5.zee5_guest_token(STATE["platform_token"])

    # Fetch real title
    api_title = ""
    try:
        meta = z5.fetch_content_details(cid, tok, STATE["platform_token"])
        raw_title = (
            meta.get("title") or meta.get("name") or
            meta.get("asset_title") or meta.get("show_title") or
            meta.get("content_title") or meta.get("program_title") or ""
        )
        if raw_title:
            api_title = re.sub(r'[<>:"/\\|?*]', '', raw_title).strip()
            push_log(f"[✓] Title: {api_title}\n")
    except Exception:
        pass

    push_log("[...] Fetching playback URL...\n")
    mpd, m3u8, lic, nl_tok, status = z5.fetch_stream(
        cid, tok, STATE["platform_token"], _log_fn=push_log
    )
    if not (mpd or m3u8):
        push_log(f"[✗] No stream URL (HTTP {status}) - try logging in\n")
        return jsonify({"ok": False, "error": f"No stream URL (HTTP {status})"}), 400

    STATE.update({
        "url": url,
        "api_title": api_title,
        "mpd_url": mpd,
        "m3u8_url": m3u8,
        "lic_url": lic,
        "nl_token": nl_tok,
    })

    stream = mpd or m3u8
    push_log(f"[✓] Stream: {stream[:80]}...\n")
    push_log(f"[✓] License: {lic[:60] if lic else 'none'}\n")

    if mpd:
        push_log("[...] Parsing MPD qualities...\n")
        quals, dur, atracks, stracks, pssh = z5.parse_qualities(mpd)
        STATE["qualities"] = quals
        STATE["audio_tracks"] = atracks
        STATE["sub_tracks"] = stracks
        STATE["dur"] = dur
        STATE["pssh"] = pssh
        STATE["cfg"]["_duration"] = dur
        drm_status = "Widevine DRM detected ✓" if pssh else "No DRM"
        push_log(f"[✓] {len(quals)} quality | {len(atracks)} audio | {len(stracks)} subs\n")

        # Default filename preview
        fname = ""
        if quals:
            a_codes = [a["code"] for a in atracks]
            a_kbps = max((a["max_kbps"] for a in atracks), default=0)
            fname = z5.make_filename(
                url, quals[0]["height"],
                audio_codes=a_codes, audio_kbps=a_kbps,
                est_size_str=quals[0].get("est_size"),
                api_title=api_title or None
            )

        return jsonify({
            "ok": True,
            "is_mpd": True,
            "title": api_title,
            "qualities": quals,
            "audio_tracks": atracks,
            "sub_tracks": stracks,
            "duration": dur,
            "drm_status": drm_status,
            "has_pssh": bool(pssh),
            "default_filename": fname,
        })
    else:
        fname = z5.make_filename(url, 0, api_title=api_title or None)
        return jsonify({
            "ok": True,
            "is_mpd": False,
            "title": api_title,
            "qualities": [{"label": "Best", "height": 0, "width": 0, "mbps": 0, "est_size": "?"}],
            "audio_tracks": [],
            "sub_tracks": [],
            "duration": None,
            "drm_status": "DRM: unknown (HLS only)",
            "has_pssh": False,
            "default_filename": fname,
        })


@app.route("/api/download", methods=["POST"])
def api_download():
    if STATE["downloading"]:
        return jsonify({"ok": False, "error": "A download is already running"}), 400

    data = request.get_json() or {}
    stream_url = STATE["mpd_url"] or STATE["m3u8_url"]
    if not stream_url:
        return jsonify({"ok": False, "error": "Fetch content first"}), 400

    q_indices = data.get("quality_indices", [0])
    checked_audio = data.get("audio_codes", [])
    checked_subs = data.get("sub_codes", [])
    out_dir = (data.get("output_dir") or STATE["cfg"].get("output_dir", "")).strip()
    url = STATE["url"]

    all_qs = STATE["qualities"] if STATE["qualities"] else [{"height": 0, "label": "Best", "mpd_video_idx": None}]
    selected_qs = [(i, all_qs[i]) for i in q_indices if 0 <= i < len(all_qs)]
    if not selected_qs:
        return jsonify({"ok": False, "error": "Select at least one quality"}), 400

    cfg = dict(STATE["cfg"])
    if checked_audio and len(checked_audio) < len(STATE["audio_tracks"]):
        cfg["audio_lang"] = ",".join(checked_audio)
    else:
        cfg["audio_lang"] = "all"

    if not checked_subs:
        cfg["sub_lang"] = "NONE"
    elif STATE["sub_tracks"] and len(checked_subs) == len(STATE["sub_tracks"]):
        cfg["sub_lang"] = "ALL"
    else:
        cfg["sub_lang"] = ",".join(checked_subs)

    STATE["cancel_flag"].clear()
    STATE["downloading"] = True
    STATE["progress"] = 0.0
    STATE["speed"] = ""
    STATE["phase"] = "Starting..."
    STATE["elapsed"] = 0

    tok = STATE["token"] or ""
    qlabels = ", ".join(q.get("label", "?") for _, q in selected_qs)
    push_log(f"\n[DL] {len(selected_qs)} quality/qualities selected: {qlabels} | audio={cfg['audio_lang']} | subs={cfg['sub_lang']}\n")

    def _bg():
        t_start = time.time()
        drm_keys = []
        lic_url_final = STATE["lic_url"]

        if STATE["mpd_url"]:
            STATE["phase"] = "Decrypting"
            push_log("[DRM] Checking stream for DRM...\n")
            _, pssh, lic_from_mpd = z5.extract_pssh_from_mpd_url(
                STATE["mpd_url"], log_cb=push_log
            )
            if lic_from_mpd and not lic_url_final:
                lic_url_final = lic_from_mpd
            if pssh:
                push_log("[DRM] Fetching Widevine keys...\n")
                drm_keys = z5.get_widevine_keys(
                    pssh, tok, STATE["platform_token"], STATE["mpd_url"],
                    cdm_path=cfg.get("cdm_path", ""),
                    log_cb=push_log,
                    license_url=lic_url_final,
                    nl_token=STATE["nl_token"]
                )
                if not drm_keys:
                    push_log("[!] DRM key fetch failed\n")

        _pct = {}
        _speed = {}
        results = {}

        audio_codes = checked_audio or [a["code"] for a in STATE["audio_tracks"]]
        audio_kbps = max(
            (a["max_kbps"] for a in STATE["audio_tracks"] if a["code"] in audio_codes),
            default=max((a["max_kbps"] for a in STATE["audio_tracks"]), default=0)
        )

        def _worker(q_idx, quality):
            qlabel = quality.get("label", "?")
            h = quality.get("height", 0)
            q_fname = z5.make_filename(
                url, h,
                audio_codes=audio_codes, audio_kbps=audio_kbps,
                est_size_str=quality.get("est_size"),
                api_title=STATE["api_title"] or None
            )
            q_out_name = re.sub(r'\.mkv$', '', q_fname, flags=re.IGNORECASE)
            prefix = f"[{qlabel}] "
            _pct[q_idx] = 0.0

            def progress_cb(pct, spd):
                _pct[q_idx] = pct
                if spd:
                    _speed[q_idx] = spd
                STATE["progress"] = sum(_pct.values()) / max(len(_pct), 1)
                STATE["speed"] = " | ".join(_speed[k] for k in sorted(_speed) if _speed.get(k))
                STATE["elapsed"] = int(time.time() - t_start)

            def log_cb(m):
                lines = m.split("\n")
                tagged = "\n".join((prefix + l if l.strip() else l) for l in lines)
                push_log(tagged)

            def phase_cb(ph):
                STATE["phase"] = {
                    "downloading": "Downloading",
                    "muxing": "Merging",
                    "decrypting": "Decrypting",
                }.get(ph, ph.title())

            log_cb(f"\n[DL] Starting {qlabel} → {q_fname}\n")
            ok, out_path = z5.run_download(
                stream_url=stream_url, out_dir=out_dir, out_name=q_out_name,
                quality=quality, cfg=cfg, progress_cb=progress_cb,
                log_cb=log_cb, cancel_flag=STATE["cancel_flag"],
                drm_keys=drm_keys, phase_cb=phase_cb
            )
            results[q_idx] = (ok, out_path, qlabel)
            _pct[q_idx] = 100.0 if ok else 0.0
            STATE["progress"] = sum(_pct.values()) / max(len(_pct), 1)
            if ok:
                push_log(f"\n[✓] Saved: {out_path}\n")
            else:
                push_log(f"\n[✗] Failed: {qlabel}\n")

        workers = []
        for q_idx, quality in selected_qs:
            t = threading.Thread(target=_worker, args=(q_idx, quality), daemon=True)
            workers.append(t)
            t.start()

        push_log(f"[DL] ⚡ {len(selected_qs)} parallel download(s) started simultaneously\n")
        for t in workers:
            t.join()

        STATE["elapsed"] = int(time.time() - t_start)
        ok_count = sum(1 for r in results.values() if r[0])
        STATE["phase"] = f"Done ({ok_count}/{len(selected_qs)})" if ok_count else "Failed"
        STATE["downloading"] = False

    threading.Thread(target=_bg, daemon=True).start()
    return jsonify({"ok": True})


@app.route("/api/cancel", methods=["POST"])
def api_cancel():
    STATE["cancel_flag"].set()
    STATE["phase"] = "Cancelling..."
    push_log("[!] Cancellation requested\n")
    return jsonify({"ok": True})


@app.route("/api/settings", methods=["GET", "POST"])
def api_settings():
    if request.method == "GET":
        return jsonify(STATE["cfg"])
    data = request.get_json() or {}
    for k, v in data.items():
        if k == "threads":
            try:
                STATE["cfg"][k] = int(v)
            except Exception:
                pass
        else:
            STATE["cfg"][k] = str(v).strip()
    z5._sync_constants(STATE["cfg"])
    z5.save_cfg(STATE["cfg"])
    push_log("[✓] Settings saved\n")
    return jsonify({"ok": True, "cfg": STATE["cfg"]})


@app.route("/api/open_folder", methods=["POST"])
def api_open_folder():
    data = request.get_json() or {}
    d = data.get("output_dir") or STATE["cfg"].get("output_dir", "")
    if d and os.path.isdir(d):
        try:
            if os.name == "nt":
                subprocess.Popen(f'explorer "{d}"')
            elif os.name == "posix":
                subprocess.Popen(["xdg-open", d])
        except Exception:
            pass
    return jsonify({"ok": True})


#  EMBEDDED HTML / CSS / JS FRONTEND

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Zee5 Downloader • Web DRM</title>
<style>
  :root {
    --bg: #111827; --panel: #1f2937; --panel2: #283040;
    --accent: #6c63ff; --accent2: #5b54e8; --text: #f3f4f6;
    --muted: #9ca3af; --green: #34d399; --red: #f87171;
    --orange: #fbbf24; --cyan: #67e8f9; --border: #374151;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: "Segoe UI", system-ui, sans-serif; }
  body { background: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; }
  header { background: var(--panel); padding: 12px 20px; display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid var(--accent); }
  header h1 { font-size: 18px; display: flex; align-items: center; gap: 10px; }
  header h1 span { color: var(--accent); font-size: 20px; }
  .status-pill { font-size: 13px; font-weight: 500; }
  nav { background: var(--panel); display: flex; border-bottom: 1px solid var(--border); padding: 0 12px; }
  nav button { background: transparent; border: none; color: var(--muted); padding: 12px 20px; font-size: 14px; cursor: pointer; }
  nav button.active { background: var(--accent); color: #fff; font-weight: 600; }
  main { flex: 1; padding: 20px; max-width: 1040px; width: 100%; margin: 0 auto; }
  .tab { display: none; }
  .tab.active { display: block; }
  .card { background: var(--panel); border-radius: 8px; padding: 20px; margin-bottom: 14px; border: 1px solid var(--border); }
  .card h2 { font-size: 15px; color: var(--accent); margin-bottom: 12px; }
  label { font-size: 12px; color: var(--muted); display: block; margin-bottom: 4px; }
  input[type=text], input[type=number] {
    width: 100%; background: var(--panel2); border: 1px solid var(--border);
    color: var(--text); padding: 8px 10px; border-radius: 4px; font-size: 13px;
  }
  input:focus { outline: none; border-color: var(--accent); }
  .row { display: flex; gap: 10px; align-items: center; }
  .row > input { flex: 1; }
  button.btn {
    background: var(--panel2); color: var(--text); border: 1px solid var(--border);
    padding: 8px 14px; border-radius: 4px; cursor: pointer; font-size: 13px; white-space: nowrap;
  }
  button.btn:hover { background: var(--border); }
  button.btn.accent { background: var(--accent); border-color: var(--accent); font-weight: 600; color: #fff; }
  button.btn.accent:hover { background: var(--accent2); }
  button.btn.small { padding: 5px 10px; font-size: 12px; }
  button.btn:disabled { opacity: 0.5; cursor: not-allowed; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-family: Consolas, monospace; font-size: 13px; }
  th { text-align: left; color: var(--muted); font-size: 11px; padding: 6px 8px; border-bottom: 1px solid var(--border); }
  td { padding: 6px 8px; border-bottom: 1px solid rgba(55,65,81,0.4); }
  tr:hover td { background: var(--panel2); }
  .chip-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin: 8px 0; font-size: 13px; }
  .chip-row label { display: flex; align-items: center; gap: 5px; margin: 0; color: var(--text); cursor: pointer; }
  .pbar-wrap { background: var(--panel2); height: 14px; border-radius: 7px; overflow: hidden; flex: 1; }
  .pbar-fill { background: var(--accent); height: 100%; width: 0%; transition: width 0.2s; }
  #log-box {
    background: #0d1117; color: #cdd6f4; font-family: Consolas, monospace; font-size: 12px;
    padding: 12px; border-radius: 6px; height: 220px; overflow-y: auto; white-space: pre-wrap;
    border: 1px solid var(--border);
  }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .radio-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .radio-card {
    background: var(--panel2); border: 1px solid var(--border); border-radius: 6px;
    padding: 10px; cursor: pointer;
  }
  .radio-card.selected { border: 2px solid var(--accent); }
  .radio-card strong { font-size: 13px; display: block; margin-bottom: 2px; }
  .radio-card small { font-size: 11px; color: var(--muted); }
  footer { background: var(--panel); text-align: center; padding: 8px; font-size: 12px; color: var(--muted); border-top: 1px solid var(--border); }
  .ok { color: var(--green); } .err { color: var(--red); } .warn { color: var(--orange); } .info { color: var(--cyan); }
</style>
</head>
<body>

<header>
  <h1><span>▶</span> Zee5 Downloader <small style="color:var(--muted);font-weight:400;font-size:12px;">Web • L3 DRM</small></h1>
  <div id="hdr-status" class="status-pill err">● Not logged in</div>
</header>

<nav>
  <button class="active" onclick="switchTab('login', this)">Login</button>
  <button onclick="switchTab('download', this)">Download</button>
  <button onclick="switchTab('settings', this)">Settings</button>
</nav>

<main>
  <!-- LOGIN TAB -->
  <div id="tab-login" class="tab active">
    <div class="card" style="max-width:460px;margin:20px auto;">
      <h2>Phone Login</h2>
      <label>Phone number (10 digits, no +91)</label>
      <div class="row" style="margin-bottom:14px;">
        <input id="inp-mobile" type="text" placeholder="9876543210">
        <button id="btn-send-otp" class="btn accent" onclick="sendOtp()">Send OTP</button>
      </div>
      <label>OTP</label>
      <div class="row" style="margin-bottom:14px;">
        <input id="inp-otp" type="text" placeholder="Enter OTP">
        <button class="btn" onclick="verifyOtp()">Verify & Login</button>
      </div>
      <div id="login-msg" style="font-size:13px;"></div>
    </div>

    <div class="card" style="max-width:460px;margin:14px auto;">
      <h2>Session</h2>
      <div id="sess-detail" class="err" style="font-size:13px;margin-bottom:10px;">✗ No token - use Login tab</div>
      <button class="btn small" onclick="clearToken()">Clear Token</button>
    </div>
  </div>

  <!-- DOWNLOAD TAB -->
  <div id="tab-download" class="tab">
    <div class="card">
      <label>Zee5 URL or Content ID</label>
      <div class="row">
        <input id="inp-url" type="text" placeholder="https://www.zee5.com/movies/details/.../0-0-XXXXXXXXXX">
        <button class="btn accent" onclick="fetchQualities()">🔍 Fetch Qualities</button>
      </div>
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:6px;">
        <span style="color:var(--muted);font-size:13px;">Select Qualities to Download</span>
        <div>
          <button class="btn small" onclick="toggleAllQ(true)">All</button>
          <button class="btn small" onclick="toggleAllQ(false)">None</button>
        </div>
      </div>
      <div id="tracks-container">
        <div style="color:var(--muted);font-size:13px;padding:8px 0;">← paste a URL and click Fetch Qualities</div>
      </div>
    </div>

    <div class="card">
      <div class="grid-2">
        <div>
          <label>Output Directory</label>
          <input id="inp-outdir" type="text">
        </div>
        <div>
          <label>Filename Preview</label>
          <input id="inp-fname" type="text" readonly>
        </div>
      </div>
      <div id="drm-status" style="font-size:12px;color:var(--muted);margin-top:8px;">DRM: -</div>
    </div>

    <div class="row" style="margin-bottom:10px;">
      <button id="btn-dl" class="btn accent" onclick="startDownload()">⬇ Download</button>
      <button class="btn small" onclick="openFolder()">⏷ Open Folder</button>
      <span id="dl-status" style="font-size:13px;margin-left:8px;"></span>
      <div style="flex:1;"></div>
      <button class="btn small" onclick="cancelDownload()">✕ Cancel</button>
    </div>

    <div class="row" style="margin-bottom:6px;">
      <div class="pbar-wrap"><div id="pbar" class="pbar-fill"></div></div>
      <span id="lbl-pct" style="font-size:12px;font-weight:700;color:var(--accent);width:42px;text-align:right;">0%</span>
      <span id="lbl-speed" style="font-size:12px;color:var(--accent);min-width:90px;text-align:right;"></span>
    </div>

    <div id="log-box"></div>
  </div>

  <!-- SETTINGS TAB -->
  <div id="tab-settings" class="tab">
    <div class="card">
      <h2>Download Engine</h2>
      <div class="radio-grid" id="engine-grid">
        <div class="radio-card" data-val="auto" onclick="setEngine('auto')"><strong>⬡ Auto</strong><small>Best tool automatically</small></div>
        <div class="radio-card" data-val="n_m3u8dl" onclick="setEngine('n_m3u8dl')"><strong>⚡ N_m3u8DL-RE</strong><small>Parallel · DRM keys ✓</small></div>
        <div class="radio-card" data-val="ytdlp" onclick="setEngine('ytdlp')"><strong>⬇ yt-dlp</strong><small>Fallback · no DRM inject</small></div>
        <div class="radio-card" data-val="ffmpeg" onclick="setEngine('ffmpeg')"><strong>✂ ffmpeg</strong><small>Sequential · no DRM inject</small></div>
      </div>
    </div>

    <div class="card">
      <h2>Paths & Tools</h2>
      <div class="grid-2">
        <div><label>Token File</label><input id="cfg-token_file" type="text"></div>
        <div><label>Output Folder</label><input id="cfg-output_dir" type="text"></div>
        <div><label>N_m3u8DL-RE exe</label><input id="cfg-n_m3u8dl_path" type="text"></div>
        <div><label>yt-dlp exe</label><input id="cfg-ytdlp_path" type="text"></div>
        <div><label>ffmpeg exe</label><input id="cfg-ffmpeg_path" type="text"></div>
        <div><label>WVD Device File (.wvd)</label><input id="cfg-cdm_path" type="text"></div>
        <div><label>mp4decrypt exe</label><input id="cfg-mp4decrypt_path" type="text"></div>
        <div><label>mkvmerge exe</label><input id="cfg-mkvmerge_path" type="text"></div>
      </div>
    </div>

    <div class="card">
      <h2>Advanced & App Config</h2>
      <div class="grid-2">
        <div><label>Threads</label><input id="cfg-threads" type="number"></div>
        <div><label>Country (e.g. IN, US, UK)</label><input id="cfg-country" type="text"></div>
        <div><label>App Version</label><input id="cfg-app_version" type="text"></div>
        <div><label>User Agent</label><input id="cfg-user_agent" type="text"></div>
      </div>
      <div style="margin-top:14px;">
        <button class="btn accent" onclick="saveSettings()">💾 Save Settings</button>
      </div>
    </div>
  </div>
</main>

<footer>made by Rvind • Web UI</footer>

<script>
let currentEngine = "n_m3u8dl";
let fetchedData = null;

function switchTab(name, btn) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
  document.getElementById("tab-" + name).classList.add("active");
  btn.classList.add("active");
}

function appendLog(text) {
  const box = document.getElementById("log-box");
  box.textContent += text;
  box.scrollTop = box.scrollHeight;
}

function setLoginUI(ok, mobile) {
  const hdr = document.getElementById("hdr-status");
  const sess = document.getElementById("sess-detail");
  if (ok) {
    hdr.textContent = "● Logged in"; hdr.className = "status-pill ok";
    sess.textContent = "✓ Logged in" + (mobile ? " | " + mobile : ""); sess.className = "ok";
    document.getElementById("btn-send-otp").textContent = "Re-Login";
  } else {
    hdr.textContent = "● Not logged in"; hdr.className = "status-pill err";
    sess.textContent = "✗ No token - use Login tab"; sess.className = "err";
    document.getElementById("btn-send-otp").textContent = "Send OTP";
  }
}

function setEngine(val) {
  currentEngine = val;
  document.querySelectorAll("#engine-grid .radio-card").forEach(c => {
    c.classList.toggle("selected", c.dataset.val === val);
  });
}

async function loadInitialStatus() {
  const r = await fetch("/api/status");
  const d = await r.json();
  setLoginUI(d.logged_in, d.mobile);
  const c = d.cfg || {};
  ["token_file","output_dir","n_m3u8dl_path","ytdlp_path","ffmpeg_path","cdm_path","mp4decrypt_path","mkvmerge_path","threads","country","app_version","user_agent"].forEach(k => {
    const el = document.getElementById("cfg-" + k);
    if (el && c[k] !== undefined) el.value = c[k];
  });
  document.getElementById("inp-outdir").value = c.output_dir || "";
  setEngine(c.engine || "n_m3u8dl");
}

function connectLogs() {
  const es = new EventSource("/api/logs");
  es.onmessage = e => {
    const d = JSON.parse(e.data);
    if (d.log) appendLog(d.log);
    if (d.progress !== undefined) {
      document.getElementById("pbar").style.width = d.progress + "%";
      document.getElementById("lbl-pct").textContent = Math.round(d.progress) + "%";
      document.getElementById("lbl-speed").textContent = d.speed || "";
      document.getElementById("btn-dl").disabled = !!d.downloading;
      const mins = Math.floor((d.elapsed || 0) / 60);
      const secs = String((d.elapsed || 0) % 60).padStart(2, "0");
      document.getElementById("dl-status").textContent = d.phase && d.phase !== "Idle" ? `${d.phase} ⏱ ${mins}:${secs}` : "";
    }
  };
}

async function sendOtp() {
  const mobile = document.getElementById("inp-mobile").value.trim();
  const msg = document.getElementById("login-msg");
  msg.className = "warn"; msg.textContent = "Sending OTP...";
  const r = await fetch("/api/auth/send_otp", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({mobile})
  });
  const d = await r.json();
  if (d.ok) { msg.className = "warn"; msg.textContent = "OTP sent - enter it now"; }
  else { msg.className = "err"; msg.textContent = "✗ " + d.error; }
}

async function verifyOtp() {
  const mobile = document.getElementById("inp-mobile").value.trim();
  const otp = document.getElementById("inp-otp").value.trim();
  const msg = document.getElementById("login-msg");
  msg.className = "warn"; msg.textContent = "Verifying...";
  const r = await fetch("/api/auth/verify_otp", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({mobile, otp})
  });
  const d = await r.json();
  if (d.ok) {
    msg.className = "ok"; msg.textContent = "● Logged in (" + d.token_type + ")";
    setLoginUI(true, d.mobile);
  } else {
    msg.className = "err"; msg.textContent = "✗ " + d.error;
  }
}

async function clearToken() {
  await fetch("/api/auth/clear", {method: "POST"});
  setLoginUI(false, "");
  document.getElementById("login-msg").textContent = "";
}

async function fetchQualities() {
  const url = document.getElementById("inp-url").value.trim();
  if (!url) return alert("Enter a Zee5 URL or Content ID");
  document.getElementById("tracks-container").innerHTML = "<div style='color:var(--muted);padding:8px 0;'>Fetching stream info…</div>";
  const r = await fetch("/api/fetch", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({url})
  });
  const d = await r.json();
  if (!d.ok) {
    document.getElementById("tracks-container").innerHTML = `<div class="err">✗ ${d.error}</div>`;
    return;
  }
  fetchedData = d;
  document.getElementById("drm-status").textContent = "DRM: " + d.drm_status;
  document.getElementById("drm-status").className = d.has_pssh ? "ok" : "info";
  document.getElementById("inp-fname").value = d.default_filename || "";

  let html = "";
  if (d.audio_tracks && d.audio_tracks.length) {
    html += `<div class="chip-row"><strong>🔊 Audio:</strong>`;
    d.audio_tracks.forEach(a => {
      html += `<label><input type="checkbox" class="cb-audio" value="${a.code}" checked> ${a.label}</label>`;
    });
    html += `</div>`;
  }
  if (d.sub_tracks && d.sub_tracks.length) {
    html += `<div class="chip-row"><strong>💬 Subs:</strong>`;
    d.sub_tracks.forEach(s => {
      html += `<label><input type="checkbox" class="cb-sub" value="${s.code}"> ${s.label}</label>`;
    });
    html += `</div>`;
  }
  if (d.qualities && d.qualities.length) {
    html += `<table><thead><tr><th></th><th>Quality</th><th>Resolution</th><th>Bitrate</th><th>Est. Size</th></tr></thead><tbody>`;
    d.qualities.forEach((q, i) => {
      html += `<tr>
        <td><input type="checkbox" class="cb-q" value="${i}" ${i===0?"checked":""}></td>
        <td><strong>${q.label}</strong></td>
        <td>${q.width || "?"}×${q.height || "?"}</td>
        <td>${(q.mbps || 0).toFixed(1)} Mbps</td>
        <td>${q.est_size || "?"}</td>
      </tr>`;
    });
    html += `</tbody></table>`;
  }
  document.getElementById("tracks-container").innerHTML = html;
}

function toggleAllQ(state) {
  document.querySelectorAll(".cb-q").forEach(cb => cb.checked = state);
}

async function startDownload() {
  const q_indices = [...document.querySelectorAll(".cb-q:checked")].map(e => parseInt(e.value));
  const audio_codes = [...document.querySelectorAll(".cb-audio:checked")].map(e => e.value);
  const sub_codes = [...document.querySelectorAll(".cb-sub:checked")].map(e => e.value);
  const output_dir = document.getElementById("inp-outdir").value.trim();
  if (!q_indices.length) return alert("Check at least one quality.");

  document.getElementById("btn-dl").disabled = true;
  const r = await fetch("/api/download", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({quality_indices: q_indices, audio_codes, sub_codes, output_dir})
  });
  const d = await r.json();
  if (!d.ok) {
    alert(d.error);
    document.getElementById("btn-dl").disabled = false;
  }
}

async function cancelDownload() {
  await fetch("/api/cancel", {method: "POST"});
}

async function openFolder() {
  await fetch("/api/open_folder", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({output_dir: document.getElementById("inp-outdir").value.trim()})
  });
}

async function saveSettings() {
  const payload = {engine: currentEngine};
  ["token_file","output_dir","n_m3u8dl_path","ytdlp_path","ffmpeg_path","cdm_path","mp4decrypt_path","mkvmerge_path","threads","country","app_version","user_agent"].forEach(k => {
    const el = document.getElementById("cfg-" + k);
    if (el) payload[k] = el.value;
  });
  await fetch("/api/settings", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify(payload)
  });
  document.getElementById("inp-outdir").value = payload.output_dir;
  alert("Settings saved ✓");
}

loadInitialStatus();
connectLogs();
</script>
</body>
</html>
"""


if __name__ == "__main__":
    print("Zee5 Web Downloader running at http://127.0.0.1:5000")
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
