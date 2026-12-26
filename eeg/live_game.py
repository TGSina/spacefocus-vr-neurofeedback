"""Serve Space Focus and stream Muse EEG to the desktop browser over loopback."""

import argparse
import csv
import json
import threading
import time
import uuid
from collections import deque
from contextlib import ExitStack
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import numpy as np

from extract_parameters import BASELINE_WINDOWS, FS, HOP, ParameterExtractor, read_recording
from preprocessing_v3 import CHANNELS


ROOT = Path(__file__).resolve().parents[1]
SILENCE_SECONDS = 3
BROWSER_TIMEOUT = 30
PLOT_STRIDE = 4
PLOT_SECONDS = 5


class LiveSession:
    def __init__(self, recording, speed, output_dir):
        self.id = uuid.uuid4().hex
        self.recording = recording
        self.speed = speed
        self.output_dir = output_dir
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.last_poll = time.monotonic()
        self.plot = deque(maxlen=PLOT_SECONDS * FS // PLOT_STRIDE)
        self.sequence = 0
        self.state = {'status': 'waiting', 'baselineWindows': 0}
        self.extractor = ParameterExtractor()
        self.pending = []
        self.worker = threading.Thread(target=self.run, name='Muse EEG', daemon=True)
        self.worker.start()

    def snapshot(self, include_plot):
        with self.lock:
            self.last_poll = time.monotonic()
            return {
                **self.state,
                'source': 'recording' if self.recording is not None else 'muse',
                'baselineTarget': BASELINE_WINDOWS,
                'channels': CHANNELS,
                'waveform': list(self.plot) if include_plot else None,
            }

    def active(self):
        return not self.stop.is_set() and time.monotonic() - self.last_poll < BROWSER_TIMEOUT

    def set_state(self, status, message=None):
        with self.lock:
            self.state = {
                'status': status, 'message': message,
                'baselineWindows': len(self.extractor.calibration),
            }
            self.plot.clear()

    def feed(self, rows):
        self.pending.extend(rows)
        while len(self.pending) >= HOP and self.active():
            batch = np.asarray(self.pending[:HOP], dtype=float)
            del self.pending[:HOP]
            frame = self.extractor.add_window(batch[:, 1:], batch[:, 0])
            self.sequence += 1
            plot_rows = [
                [float(stamp), *(float(v) if np.isfinite(v) else None for v in values)]
                for stamp, *values in batch[::PLOT_STRIDE]
            ]
            with self.lock:
                self.plot.extend(plot_rows)
                self.state = {**frame, 'sequence': self.sequence}

    def run_recording(self):
        started = time.monotonic()
        origin = self.recording[0, 0]
        for stop in range(HOP, len(self.recording) + 1, HOP):
            elapsed = (self.recording[stop - 1, 0] - origin) / self.speed
            if self.stop.wait(max(0, started + elapsed - time.monotonic())) or not self.active():
                return
            self.feed(self.recording[stop - HOP:stop])
        self.stop.wait(0.5)
        if self.active():
            self.set_state('ended')

    def run_muse(self, stack):
        from pylsl import StreamInlet, resolve_streams
        from pylsl.util import LostError, TimeoutError as LslTimeout

        writer = raw_file = None
        while self.active():
            streams = [s for s in resolve_streams(wait_time=1)
                       if s.type().upper() == 'EEG' and 'muse' in (s.name() + ' ' + s.source_id()).lower()]
            if len(streams) != 1:
                if len(streams) > 1:
                    self.set_state('waiting', 'More than one Muse stream found. Leave one running.')
                else:
                    self.set_state('waiting')
                continue

            inlet = StreamInlet(streams[0], max_buflen=3, recover=False)
            try:
                inlet.open_stream(timeout=2)
                info = inlet.info(timeout=2)
                channel = info.desc().child('channels').child('channel')
                labels = []
                for _ in range(info.channel_count()):
                    labels.append(channel.child_value('label').strip().upper())
                    channel = channel.next_sibling('channel')
                if any(labels.count(c) != 1 for c in CHANNELS) or abs(info.nominal_srate() - FS) > 1:
                    self.set_state('error', 'Expected one Muse stream with TP9, AF7, AF8, TP10 at 256 Hz.')
                    return
                indices = [labels.index(c) for c in CHANNELS]
                last_received = time.monotonic()
                while self.active():
                    samples, stamps = inlet.pull_chunk(timeout=0.25, max_samples=HOP)
                    if not len(stamps):
                        if time.monotonic() - last_received >= SILENCE_SECONDS:
                            break
                        continue
                    last_received = time.monotonic()
                    if writer is None:
                        self.output_dir.mkdir(parents=True, exist_ok=True)
                        name = datetime.now(timezone.utc).strftime('eeg_%Y%m%d_%H%M%S_%fZ.csv')
                        path = self.output_dir / name
                        raw_file = stack.enter_context(path.open('x', newline='', encoding='utf-8'))
                        writer = csv.writer(raw_file)
                        writer.writerow(['timestamp_lsl', *CHANNELS])
                        print(f'Recording Muse EEG to {path}', flush=True)
                    rows = [(stamp, *(sample[index] for index in indices))
                            for stamp, sample in zip(stamps, samples) if np.isfinite(stamp)]
                    writer.writerows(rows)
                    raw_file.flush()
                    self.feed(rows)
            except (LostError, LslTimeout):
                pass
            finally:
                inlet.close_stream()
            # A reconnected stream needs a fresh baseline.
            self.extractor = ParameterExtractor()
            self.pending.clear()
            self.set_state('waiting', 'Muse signal lost. Waiting to reconnect and recalibrate.')

    def run(self):
        try:
            with ExitStack() as stack:
                if self.recording is None:
                    self.run_muse(stack)
                else:
                    self.run_recording()
            if not self.active():
                self.set_state('ended')
        except Exception as exc:
            print(f'Live EEG error: {exc}', flush=True)
            self.set_state('error', str(exc))

    def close(self):
        self.stop.set()
        self.worker.join(timeout=5)


DEFAULT_QUEST_HOSTS = ('.trycloudflare.com', '.ts.net')
DEFAULT_QUEST_ORIGINS = ('https://tgsina.github.io',)


def host_matches(host_header, port, allowed_hosts):
    if not host_header:
        return False
    if host_header in (f'127.0.0.1:{port}', f'localhost:{port}'):
        return True
    hostname = host_header.split(':', 1)[0].strip().lower()
    for pattern in allowed_hosts:
        rule = pattern.strip().lower()
        if not rule:
            continue
        if rule.startswith('.') and hostname.endswith(rule) and len(hostname) > len(rule):
            return True
        if hostname == rule:
            return True
    return False


class GameServer(ThreadingHTTPServer):
    def __init__(self, port, recording, speed, output_dir, allowed_hosts=(), allowed_origins=()):
        super().__init__(('127.0.0.1', port), GameHandler)
        self.session = None
        self.session_lock = threading.Lock()
        self.capture_args = recording, speed, output_dir
        self.allowed_hosts = tuple(allowed_hosts)
        self.allowed_origins = frozenset(o.rstrip('/') for o in allowed_origins if o.strip())


class GameHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def cors_origin(self):
        origin = (self.headers.get('Origin') or '').rstrip('/')
        if origin and origin in self.server.allowed_origins:
            return origin
        return None

    def add_cors_headers(self):
        origin = self.cors_origin()
        if not origin:
            return
        self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Vary', 'Origin')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'X-EEG-Local, Content-Type')
        if self.headers.get('Access-Control-Request-Private-Network') == 'true':
            self.send_header('Access-Control-Allow-Private-Network', 'true')

    def send_json(self, status, payload):
        body = json.dumps(payload, allow_nan=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.add_cors_headers()
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local_request(self):
        return host_matches(
            self.headers.get('Host'),
            self.server.server_port,
            self.server.allowed_hosts,
        )

    def do_OPTIONS(self):
        request = urlsplit(self.path)
        if not (request.path.startswith('/api/local-eeg') or request.path == '/api/eeg/info'):
            self.send_response(404)
            self.end_headers()
            return
        if not self.local_request() or not self.cors_origin():
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        self.add_cors_headers()
        self.send_header('Access-Control-Max-Age', '600')
        self.end_headers()

    def do_GET(self):
        request = urlsplit(self.path)
        if request.path == '/api/eeg/info':
            if not self.local_request():
                return self.send_json(403, {'error': 'Open the game on the local EEG server or allowed tunnel.'})
            recording = self.server.capture_args[0] is not None
            return self.send_json(200, {
                'device': 'muse2',
                'name': 'Muse 2',
                'transport': 'http-poll',
                'calibration': '60-windows',
                'baselineTarget': BASELINE_WINDOWS,
                'drivenParams': ['attention', 'cognitiveLoad'],
                'mode': 'recording' if recording else 'live',
            })
        if request.path != '/api/local-eeg':
            return super().do_GET()
        if not self.local_request():
            return self.send_json(403, {'error': 'Open the game on the local EEG server or allowed tunnel.'})
        query = parse_qs(request.query)
        with self.server.session_lock:
            session = self.server.session
        if session is None or query.get('session') != [session.id]:
            return self.send_json(404, {'error': 'This EEG session has ended. Connect again.'})
        self.send_json(200, session.snapshot(query.get('waveform') == ['1']))

    def do_POST(self):
        if not self.local_request() or self.headers.get('X-EEG-Local') != '1':
            return self.send_json(403, {'error': 'Open the game on the local EEG server or allowed tunnel.'})
        request = urlsplit(self.path)
        with self.server.session_lock:
            current = self.server.session
            if request.path == '/api/local-eeg/start':
                if current is not None:
                    current.close()
                self.server.session = LiveSession(*self.server.capture_args)
                payload = {'session': self.server.session.id}
            elif request.path == '/api/local-eeg/stop':
                if current is not None and parse_qs(request.query).get('session') == [current.id]:
                    current.close()
                    self.server.session = None
                payload = {}
            else:
                return self.send_json(404, {'error': 'Unknown EEG endpoint.'})
        self.send_json(200, payload)

    def log_request(self, code='-', size='-'):
        if not (code == 200 and self.path.startswith('/api/local-eeg?')):
            super().log_request(code, size)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8001)
    parser.add_argument('--replay-raw', type=Path, help='test the live interface using a raw CSV')
    parser.add_argument('--replay-speed', type=float, default=1.0, help='test playback rate (default: 1)')
    parser.add_argument('--output', type=Path, default=ROOT / 'data' / 'raw_eeg')
    parser.add_argument('--allow-host', action='append', default=[], help='extra allowed Host header (e.g. .trycloudflare.com)')
    parser.add_argument('--allow-origin', action='append', default=[], help='extra allowed CORS Origin (e.g. https://tgsina.github.io)')
    parser.add_argument('--quest-tunnel', action='store_true', help='allow *.trycloudflare.com and *.ts.net hosts plus https://tgsina.github.io CORS origin')
    args = parser.parse_args()
    if not np.isfinite(args.replay_speed) or args.replay_speed <= 0:
        parser.error('--replay-speed must be positive')
    allowed_hosts = list(args.allow_host) + (list(DEFAULT_QUEST_HOSTS) if args.quest_tunnel else [])
    allowed_origins = list(args.allow_origin) + (list(DEFAULT_QUEST_ORIGINS) if args.quest_tunnel else [])
    try:
        recording = read_recording(args.replay_raw) if args.replay_raw else None
        if recording is not None and len(recording) < HOP:
            parser.error(f'The test recording needs at least {HOP} samples.')
        if recording is None:
            import pylsl  # noqa: F401
        server = GameServer(
            args.port, recording, args.replay_speed, args.output,
            allowed_hosts=allowed_hosts, allowed_origins=allowed_origins,
        )
    except (ImportError, OSError, RuntimeError, ValueError) as exc:
        parser.exit(1, f'{exc}\n')

    with server:
        print(f'Open http://127.0.0.1:{server.server_port}/ for local EEG', flush=True)
        if allowed_hosts or allowed_origins:
            print(f'Allowed hosts={allowed_hosts} | CORS origins={allowed_origins}', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if server.session is not None:
                server.session.close()


if __name__ == '__main__':
    main()
