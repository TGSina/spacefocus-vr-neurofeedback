"""Unified HTTP + WebSocket bridge for EMOTIV Insight -> Space Focus.

Serves the exact same /api/eeg/info and /api/local-eeg/* HTTP contract on
127.0.0.1:8001 as eeg/live_game.py (Muse 2) so ONE Tailscale Funnel or
Cloudflare Tunnel URL works for EITHER headset with automatic browser detection.

Also keeps SpaceFocusWSBridge running on ws://127.0.0.1:8765 by default for
desktop/local WebSocket clients, and supports --demo for hardware-free testing.
"""

from __future__ import annotations

import argparse
import datetime
import json
import math
import queue
import sys
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Dict, Optional
from urllib.parse import parse_qs, urlsplit

THIS_DIR = Path(__file__).resolve().parent
ROOT = THIS_DIR.parents[0]
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from spacefocus_ws_bridge import SpaceFocusWSBridge  # noqa: E402

DEFAULT_QUEST_HOSTS = (".trycloudflare.com", ".ts.net")
DEFAULT_QUEST_ORIGINS = ("https://tgsina.github.io",)
CHANNELS = ("AF3", "T7", "Pz", "T8", "AF4")
BANDS = ("theta", "alpha", "betaL", "betaH", "gamma")
CALIBRATION_DURATION_SEC = 20.0


def host_matches(host_header: Optional[str], port: int, allowed_hosts: tuple[str, ...]) -> bool:
    if not host_header:
        return False
    if host_header in (f"127.0.0.1:{port}", f"localhost:{port}"):
        return True
    hostname = host_header.split(":", 1)[0].strip().lower()
    for pattern in allowed_hosts:
        rule = pattern.strip().lower()
        if not rule:
            continue
        if rule.startswith(".") and hostname.endswith(rule) and len(hostname) > len(rule):
            return True
        if hostname == rule:
            return True
    return False


def local_iso_ms() -> str:
    now = datetime.datetime.now()
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}"


class EmotivStateStore:
    """Thread-safe snapshot store shared by the Cortex/demo worker and HTTP API."""

    def __init__(self, demo_mode: bool = False) -> None:
        self.lock = threading.Lock()
        self.demo_mode = demo_mode
        self.latest_sample: Optional[Dict[str, Any]] = None
        self.packet_seq = 0
        self.rate_window_start = time.monotonic()
        self.rate_window_count = 0
        self.packet_rate_hz = 0.0
        self.status_message = "Demo Emotiv stream ready." if demo_mode else "Waiting for Emotiv Insight headset."
        self.error_message: Optional[str] = None
        self.session_id: Optional[str] = None

    def set_status(self, message: str, is_error: bool = False) -> None:
        with self.lock:
            self.status_message = message
            self.error_message = message if is_error else None

    def start_session(self) -> str:
        with self.lock:
            self.session_id = uuid.uuid4().hex
            return self.session_id

    def stop_session(self, session_id: Optional[str]) -> None:
        with self.lock:
            if session_id and self.session_id == session_id:
                self.session_id = None

    def record_sample(self, sample: Dict[str, Any]) -> None:
        now = time.monotonic()
        with self.lock:
            self.latest_sample = sample
            self.packet_seq += 1
            self.rate_window_count += 1
            elapsed = now - self.rate_window_start
            if elapsed >= 2.0:
                self.packet_rate_hz = self.rate_window_count / elapsed
                self.rate_window_start = now
                self.rate_window_count = 0
            self.error_message = None

    def snapshot(self) -> Dict[str, Any]:
        with self.lock:
            sample = self.latest_sample
            if self.error_message:
                status = "error"
            elif sample is None:
                status = "waiting"
            elif sample.get("is_calibrating"):
                status = "calibrating"
            else:
                status = "ready"
            return {
                "device": "emotiv",
                "status": status,
                "connected": sample is not None,
                "sample": sample,
                "packetSeq": self.packet_seq,
                "packetRateHz": round(self.packet_rate_hz, 2),
                "message": self.error_message or self.status_message,
                "source": "demo" if self.demo_mode else "emotiv",
            }


class DualBridge(SpaceFocusWSBridge):
    """Mirrors every WS eeg_sample into EmotivStateStore for HTTP polling."""

    always_broadcast = True

    def __init__(self, store: EmotivStateStore, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.store = store

    def broadcast_json(self, message: Dict[str, Any]) -> int:
        if isinstance(message, dict) and message.get("type") == "eeg_sample":
            self.store.record_sample(message)
        return super().broadcast_json(message)


class StoreOnlyBridge:
    """Minimal sink so CortexWorker feeds HTTP polling even with --no-ws."""

    always_broadcast = True
    client_count = 0

    def __init__(self, store: EmotivStateStore) -> None:
        self.store = store

    def broadcast_json(self, message: Dict[str, Any]) -> int:
        if isinstance(message, dict) and message.get("type") == "eeg_sample":
            self.store.record_sample(message)
        return 0


class DemoEmotivWorker:
    """Hardware-free ~8 Hz Emotiv Insight sample generator for end-to-end tests."""

    def __init__(
        self,
        store: EmotivStateStore,
        bridge: Optional[SpaceFocusWSBridge],
        cal_seconds: float = CALIBRATION_DURATION_SEC,
    ) -> None:
        self.store = store
        self.bridge = bridge
        self.cal_seconds = cal_seconds
        self.stop_event = threading.Event()
        self.lock = threading.Lock()
        self.cal_start: Optional[float] = None
        self.calibrated = False
        self.baseline_source = "NONE"
        self.thread = threading.Thread(target=self._run, name="EmotivDemo", daemon=True)

    def start(self) -> None:
        self.thread.start()

    def request_calibration(self) -> None:
        with self.lock:
            self.cal_start = time.monotonic()
            self.calibrated = False
            self.baseline_source = "NONE"
        self.store.set_status(f"Demo {int(self.cal_seconds)}s resting calibration in progress.")

    def stop(self) -> None:
        self.stop_event.set()
        self.thread.join(timeout=2.0)

    def _run(self) -> None:
        t0 = time.monotonic()
        while not self.stop_event.is_set():
            now = time.monotonic()
            t = now - t0
            with self.lock:
                cal_start = self.cal_start
                is_calibrating = False
                cal_progress = 100.0 if self.calibrated else 0.0
                if cal_start is not None:
                    elapsed_cal = now - cal_start
                    if elapsed_cal < self.cal_seconds:
                        is_calibrating = True
                        cal_progress = min(99.0, (elapsed_cal / self.cal_seconds) * 100.0)
                    else:
                        self.cal_start = None
                        self.calibrated = True
                        self.baseline_source = "CALIBRATED_20S"
                        cal_progress = 100.0
                        self.store.set_status("Demo calibration complete. Live Emotiv stream active.")
                calibrated = self.calibrated
                baseline_source = self.baseline_source

            att = max(0.20, min(0.95, 0.72 + 0.16 * math.sin(t * 0.28)))
            rel = max(0.25, min(0.92, 0.68 + 0.12 * math.cos(t * 0.19)))
            load = max(0.15, min(0.88, 0.45 + 0.20 * math.sin(t * 0.22 + 0.8)))
            fat = max(0.08, min(0.45, 0.14 + 0.06 * (0.5 + 0.5 * math.sin(t * 0.09))))

            bands: Dict[str, float] = {}
            for i, ch in enumerate(CHANNELS):
                for j, b in enumerate(BANDS):
                    bands[f"{ch}/{b}"] = round(max(0.2, 2.0 + 0.8 * math.sin(t * 0.7 + i + j * 0.6)), 4)

            sample: Dict[str, Any] = {
                "type": "eeg_sample",
                "timestamp_iso": local_iso_ms(),
                "phase_label": "CAL" if is_calibrating else "LIVE",
                "artifact_status": "CLEAN",
                "is_frozen": False,
                "pz_artifact_status": "CLEAN",
                "pz_is_frozen": False,
                "calibrated": calibrated,
                "is_calibrating": is_calibrating,
                "cal_progress": round(cal_progress, 1),
                "baseline_source": baseline_source,
                "game_params": {
                    "attention": round(att, 4),
                    "relaxation": round(rel, 4),
                    "cognitiveLoad": round(load, 4),
                    "fatigue_eeg": round(fat, 4),
                    "distraction_source": "GAME",
                },
                "metrics": {
                    "pz_alpha": round(bands["Pz/alpha"], 4),
                    "pz_theta": round(bands["Pz/theta"], 4),
                    "pz_rel_theta": 0.28,
                    "pz_load_ta": round(bands["Pz/theta"] / max(bands["Pz/alpha"], 0.1), 4),
                    "pz_alpha_log_z": round((0.52 - att) * 2.0, 4),
                    "pz_rel_theta_z": round((att - 0.52) * 1.5, 4),
                    "pz_focus_combo_z": round((att - 0.52) * 3.0, 4),
                    "pz_load_log_z": round((load - 0.38) * 3.0, 4),
                    "t7_att_betaH": round(bands["T7/betaH"] / max(bands["T7/theta"] + bands["T7/alpha"], 0.1), 4),
                    "t7_att_betaH_log_z": round((0.38 - load) * 2.5, 4),
                    "t7_is_frozen": False,
                    "load_v2_source": "T7+Pz",
                    "formula_version": "v2",
                    "stillness_z": round((rel - 0.68) * 4.0, 4),
                    "betaH_gamma_af34": 1.0,
                    "att_log_z": 0.0,
                    "load_log_z": 0.0,
                },
                "bands": bands,
            }
            self.store.record_sample(sample)
            if self.bridge is not None and self.bridge.is_running:
                self.bridge.broadcast_json(sample)
            self.stop_event.wait(0.125)


class EmotivHttpServer(ThreadingHTTPServer):
    def __init__(
        self,
        port: int,
        store: EmotivStateStore,
        on_calibrate: Callable[[], None],
        on_event: Callable[[str, str], None],
        allowed_hosts: tuple[str, ...] = (),
        allowed_origins: tuple[str, ...] = (),
        ws_url: Optional[str] = None,
        cal_seconds: float = CALIBRATION_DURATION_SEC,
    ) -> None:
        super().__init__(("127.0.0.1", port), EmotivHttpHandler)
        self.store = store
        self.on_calibrate = on_calibrate
        self.on_event = on_event
        self.allowed_hosts = allowed_hosts
        self.allowed_origins = frozenset(o.rstrip("/") for o in allowed_origins if o.strip())
        self.ws_url = ws_url
        self.cal_seconds = cal_seconds


class EmotivHttpHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def cors_origin(self) -> Optional[str]:
        origin = (self.headers.get("Origin") or "").rstrip("/")
        if origin and origin in self.server.allowed_origins:
            return origin
        return None

    def add_cors_headers(self) -> None:
        origin = self.cors_origin()
        if not origin:
            return
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "X-EEG-Local, Content-Type")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def send_json(self, status: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.add_cors_headers()
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local_request(self) -> bool:
        return host_matches(
            self.headers.get("Host"),
            self.server.server_port,
            self.server.allowed_hosts,
        )

    def do_OPTIONS(self) -> None:
        request = urlsplit(self.path)
        if not (request.path.startswith("/api/local-eeg") or request.path == "/api/eeg/info"):
            self.send_response(404)
            self.end_headers()
            return
        if not self.local_request() or not self.cors_origin():
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        self.add_cors_headers()
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self) -> None:
        request = urlsplit(self.path)
        if request.path == "/api/eeg/info":
            if not self.local_request():
                return self.send_json(403, {"error": "Open the game on the local EEG server or allowed tunnel."})
            info: Dict[str, Any] = {
                "device": "emotiv",
                "name": "Emotiv Insight",
                "transport": "http-poll",
                "calibration": f"{int(self.server.cal_seconds)}s",
                "calibrationSeconds": self.server.cal_seconds,
                "drivenParams": ["attention", "relaxation", "cognitiveLoad", "fatigue"],
                "mode": "demo" if self.server.store.demo_mode else "live",
            }
            if self.server.ws_url:
                info["wsUrl"] = self.server.ws_url
            return self.send_json(200, info)

        if request.path != "/api/local-eeg":
            return super().do_GET()

        if not self.local_request():
            return self.send_json(403, {"error": "Open the game on the local EEG server or allowed tunnel."})
        query = parse_qs(request.query)
        with self.server.store.lock:
            active_session = self.server.store.session_id
        if active_session is None or query.get("session") != [active_session]:
            return self.send_json(404, {"error": "This EEG session has ended. Connect again."})
        self.send_json(200, self.server.store.snapshot())

    def do_POST(self) -> None:
        if not self.local_request() or self.headers.get("X-EEG-Local") != "1":
            return self.send_json(403, {"error": "Open the game on the local EEG server or allowed tunnel."})
        request = urlsplit(self.path)
        query = parse_qs(request.query)
        if request.path == "/api/local-eeg/start":
            session_id = self.server.store.start_session()
            return self.send_json(200, {"session": session_id, "device": "emotiv"})

        if request.path == "/api/local-eeg/stop":
            self.server.store.stop_session((query.get("session") or [None])[0])
            return self.send_json(200, {})

        with self.server.store.lock:
            active_session = self.server.store.session_id
        if active_session is None or query.get("session") != [active_session]:
            return self.send_json(404, {"error": "This EEG session has ended. Connect again."})

        if request.path == "/api/local-eeg/calibrate":
            self.server.on_calibrate()
            return self.send_json(200, {"ok": True, "calibrationSeconds": self.server.cal_seconds})

        if request.path == "/api/local-eeg/event":
            try:
                length = int(self.headers.get("Content-Length") or "0")
                raw = self.rfile.read(min(max(length, 0), 8192))
                payload = json.loads(raw.decode("utf-8")) if raw else {}
                ev_type = str(payload.get("event_type", "")).strip()
                detail = str(payload.get("detail", "")).strip()
                if ev_type:
                    self.server.on_event(ev_type, detail)
            except Exception:
                pass
            return self.send_json(200, {"ok": True})

        return self.send_json(404, {"error": "Unknown EEG endpoint."})

    def log_request(self, code: Any = "-", size: Any = "-") -> None:
        if not (code == 200 and self.path.startswith("/api/local-eeg?")):
            super().log_request(code, size)


def main() -> None:
    parser = argparse.ArgumentParser(description="Space Focus EMOTIV Insight Unified HTTP + WebSocket Bridge")
    parser.add_argument("--http-port", type=int, default=8001, help="Unified HTTP/auto-detect port (default: 8001)")
    parser.add_argument("--no-http", action="store_true", help="Disable the HTTP server (WebSocket only)")
    parser.add_argument("--host", default="127.0.0.1", help="WebSocket bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="WebSocket bind port (default: 8765)")
    parser.add_argument("--no-ws", action="store_true", help="Disable the legacy WebSocket server")
    parser.add_argument("--record-csv", action="store_true", help="Also record Monitor's 44-col EEG CSV (live mode)")
    parser.add_argument("--demo", action="store_true", help="Emit synthetic Emotiv Insight packets without hardware")
    parser.add_argument("--demo-cal-sec", type=float, default=CALIBRATION_DURATION_SEC, help="Demo calibration duration in seconds (default: 20)")
    parser.add_argument("--allow-host", action="append", default=[], help="Extra allowed Host header (e.g. .ts.net)")
    parser.add_argument("--allow-origin", action="append", default=[], help="Extra allowed CORS Origin (e.g. https://tgsina.github.io)")
    parser.add_argument("--quest-tunnel", action="store_true", help="Allow *.ts.net and *.trycloudflare.com hosts plus https://tgsina.github.io CORS origin")
    args = parser.parse_args()

    allowed_hosts = tuple(args.allow_host) + (DEFAULT_QUEST_HOSTS if args.quest_tunnel else ())
    allowed_origins = tuple(args.allow_origin) + (DEFAULT_QUEST_ORIGINS if args.quest_tunnel else ())

    store = EmotivStateStore(demo_mode=args.demo)
    ws_bridge: Optional[DualBridge] = None
    http_server: Optional[EmotivHttpServer] = None
    http_thread: Optional[threading.Thread] = None

    if args.demo:
        cal_seconds = max(1.0, float(args.demo_cal_sec))
        demo_worker = DemoEmotivWorker(store, None, cal_seconds=cal_seconds)

        def _on_cal() -> None:
            print(f"[Demo Emotiv] Starting {cal_seconds:.0f}s resting calibration.", flush=True)
            demo_worker.request_calibration()

        def _on_event(ev_type: str, detail: str) -> None:
            print(f"[GameEvent] {ev_type} {detail}", flush=True)

        if not args.no_ws:
            def _on_cmd(cmd: dict) -> None:
                ctype = str(cmd.get("type", "")).strip()
                if ctype == "start_calibration":
                    _on_cal()
                elif ctype == "game_event":
                    _on_event(str(cmd.get("event_type", "")), str(cmd.get("detail", "")))

            ws_bridge = DualBridge(store=store, host=args.host, port=args.port, on_command=_on_cmd)
            if not ws_bridge.start():
                print(f"[Warning] WS bridge failed to bind ws://{args.host}:{args.port}: {ws_bridge.last_error}", flush=True)
                ws_bridge = None
            else:
                demo_worker.bridge = ws_bridge

        demo_worker.start()

        if not args.no_http:
            http_server = EmotivHttpServer(
                port=args.http_port,
                store=store,
                on_calibrate=_on_cal,
                on_event=_on_event,
                allowed_hosts=allowed_hosts,
                allowed_origins=allowed_origins,
                ws_url=ws_bridge.url if ws_bridge else None,
                cal_seconds=cal_seconds,
            )
            http_thread = threading.Thread(target=http_server.serve_forever, name="EmotivHTTP", daemon=True)
            http_thread.start()
            print(f"Open http://127.0.0.1:{http_server.server_port}/ for DEMO Emotiv Insight EEG", flush=True)
            if allowed_hosts or allowed_origins:
                print(f"Allowed hosts={list(allowed_hosts)} | CORS origins={list(allowed_origins)}", flush=True)
        if ws_bridge:
            print(f"[Space Focus WS Bridge] Listening on {ws_bridge.url} (DEMO)", flush=True)
        try:
            while True:
                time.sleep(0.5)
        except KeyboardInterrupt:
            print("\n[Emotiv Demo Bridge] Stopping...", flush=True)
        finally:
            demo_worker.stop()
            if http_server:
                http_server.shutdown()
                http_server.server_close()
            if ws_bridge:
                ws_bridge.stop()
        return

    import emotiv_insight_attention_cognitive_load_monitor as mon  # noqa: E402

    log_q: "queue.Queue[tuple[str, str]]" = queue.Queue(maxsize=2000)
    ui_q: "queue.Queue[tuple[str, object]]" = queue.Queue(maxsize=500)
    logger, redaction_filter = mon.setup_logging(log_q)
    processor = mon.EEGSignalProcessor()
    recorder = mon.ExperimentRecorder(logger)

    def _on_cal() -> None:
        logger.info("Game requested %.0fs resting calibration.", mon.CALIBRATION_DURATION_SEC)
        processor.start_calibration()

    def _on_event(ev_type: str, detail: str) -> None:
        logger.info("GameEvent -> %s %s", ev_type, detail)

    if not args.no_ws:
        def _on_cmd(cmd: dict) -> None:
            ctype = str(cmd.get("type", "")).strip()
            if ctype == "start_calibration":
                _on_cal()
            elif ctype == "game_event":
                _on_event(str(cmd.get("event_type", "")), str(cmd.get("detail", "")))

        ws_bridge = DualBridge(store=store, host=args.host, port=args.port, logger=logger, on_command=_on_cmd)
        if not ws_bridge.start():
            raise SystemExit(f"Failed to start WebSocket bridge on ws://{args.host}:{args.port}: {ws_bridge.last_error}")

    if args.record_csv:
        recorder.start_recording(prefix="eeg_spacefocus_bridge")

    worker = mon.CortexWorker(
        processor=processor,
        recorder=recorder,
        ui_queue=ui_q,
        logger=logger,
        redaction_filter=redaction_filter,
        ws_bridge=ws_bridge if ws_bridge is not None else StoreOnlyBridge(store),
    )
    worker.start()

    if not args.no_http:
        http_server = EmotivHttpServer(
            port=args.http_port,
            store=store,
            on_calibrate=_on_cal,
            on_event=_on_event,
            allowed_hosts=allowed_hosts,
            allowed_origins=allowed_origins,
            ws_url=ws_bridge.url if ws_bridge else None,
            cal_seconds=mon.CALIBRATION_DURATION_SEC,
        )
        http_thread = threading.Thread(target=http_server.serve_forever, name="EmotivHTTP", daemon=True)
        http_thread.start()
        print(f"Open http://127.0.0.1:{http_server.server_port}/ for Emotiv Insight EEG", flush=True)
        if allowed_hosts or allowed_origins:
            print(f"Allowed hosts={list(allowed_hosts)} | CORS origins={list(allowed_origins)}", flush=True)
    if ws_bridge:
        print(f"[Space Focus WS Bridge] Listening on {ws_bridge.url} — Press Ctrl+C to stop.", flush=True)

    try:
        while worker.is_alive():
            try:
                ev, payload = ui_q.get(timeout=0.5)
                if ev == "status":
                    msg = str(payload[0])
                    store.set_status(msg, is_error=False)
                    print(f"[Status] {msg}", flush=True)
                elif ev == "error":
                    msg = str(payload[0])
                    store.set_status(msg, is_error=True)
                    print(f"[Error] {msg}", flush=True)
            except queue.Empty:
                pass
            time.sleep(0.05)
    except KeyboardInterrupt:
        print("\n[Space Focus Bridge] Stopping...", flush=True)
    finally:
        if recorder.is_recording:
            recorder.stop_recording()
        worker.request_stop()
        worker.join(timeout=3.0)
        if http_server:
            http_server.shutdown()
            http_server.server_close()
        if ws_bridge:
            ws_bridge.stop()


if __name__ == "__main__":
    main()
