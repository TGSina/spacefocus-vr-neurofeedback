"""Minimal pure-stdlib RFC-6455 WebSocket broadcast server for Space Focus.

Streams live EMOTIV Insight EEG packets from Python to the local Space Focus
browser game over ws://127.0.0.1:8765 with zero third-party dependencies.
Also receives lightweight JSON commands (e.g., start_calibration, game_event).
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import socket
import struct
import threading
from typing import Any, Callable, Dict, List, Optional

WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def encode_ws_text(text: str) -> bytes:
    """Encode a UTF-8 string into an unmasked RFC-6455 server text frame."""
    payload = text.encode("utf-8")
    n = len(payload)
    if n < 126:
        header = struct.pack("!BB", 0x81, n)
    elif n < 65536:
        header = struct.pack("!BBH", 0x81, 126, n)
    else:
        header = struct.pack("!BBQ", 0x81, 127, n)
    return header + payload


def encode_ws_control(opcode: int, payload: bytes = b"") -> bytes:
    """Encode a small unmasked control frame (pong=0xA, close=0x8)."""
    payload = payload[:125]
    return struct.pack("!BB", 0x80 | (opcode & 0x0F), len(payload)) + payload


def _recv_exact(conn: socket.socket, count: int) -> Optional[bytes]:
    chunks: List[bytes] = []
    got = 0
    while got < count:
        try:
            data = conn.recv(count - got)
        except socket.timeout:
            continue
        except OSError:
            return None
        if not data:
            return None
        chunks.append(data)
        got += len(data)
    return b"".join(chunks)


def _read_ws_frame(conn: socket.socket) -> Optional[tuple[int, bytes]]:
    head = _recv_exact(conn, 2)
    if head is None:
        return None
    b0, b1 = head[0], head[1]
    opcode = b0 & 0x0F
    masked = bool(b1 & 0x80)
    length = b1 & 0x7F
    if length == 126:
        ext = _recv_exact(conn, 2)
        if ext is None:
            return None
        (length,) = struct.unpack("!H", ext)
    elif length == 127:
        ext = _recv_exact(conn, 8)
        if ext is None:
            return None
        (length,) = struct.unpack("!Q", ext)

    if length > 2 * 1024 * 1024:
        return None

    mask_key = _recv_exact(conn, 4) if masked else b""
    if masked and mask_key is None:
        return None

    payload = _recv_exact(conn, length) if length > 0 else b""
    if payload is None:
        return None
    if masked and mask_key:
        payload = bytes(payload[i] ^ mask_key[i & 3] for i in range(len(payload)))
    return opcode, payload


def _parse_http_headers(raw_header: bytes) -> Dict[str, str]:
    headers: Dict[str, str] = {}
    lines = raw_header.decode("iso-8859-1", errors="replace").split("\r\n")
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()
    return headers


class _ClientConn:
    def __init__(self, sock: socket.socket) -> None:
        self.sock = sock
        self.send_lock = threading.Lock()
        self.alive = True

    def send_frame(self, frame: bytes) -> bool:
        if not self.alive:
            return False
        try:
            with self.send_lock:
                self.sock.sendall(frame)
            return True
        except OSError:
            self.alive = False
            return False

    def close(self) -> None:
        self.alive = False
        try:
            self.sock.close()
        except OSError:
            pass


class SpaceFocusWSBridge:
    """Thread-safe local WebSocket broadcast server for Space Focus EEG integration."""

    def __init__(
        self,
        host: str = "127.0.0.1",
        port: int = 8765,
        logger: Optional[logging.Logger] = None,
        on_command: Optional[Callable[[Dict[str, Any]], None]] = None,
    ) -> None:
        self.host = host
        self.port = port
        self.logger = logger or logging.getLogger("spacefocus_ws_bridge")
        self.on_command = on_command

        self._server_sock: Optional[socket.socket] = None
        self._accept_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._clients_lock = threading.Lock()
        self._clients: List[_ClientConn] = []
        self._running = False
        self.last_error: str = ""

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def url(self) -> str:
        return f"ws://{self.host}:{self.port}"

    @property
    def client_count(self) -> int:
        with self._clients_lock:
            return sum(1 for c in self._clients if c.alive)

    def start(self) -> bool:
        if self._running:
            return True
        self._stop_event.clear()
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((self.host, self.port))
            self.port = sock.getsockname()[1]
            sock.listen(8)
            sock.settimeout(0.5)
        except OSError as exc:
            self.last_error = str(exc)
            self.logger.warning("Space Focus WS bridge failed to bind %s:%d: %s", self.host, self.port, exc)
            try:
                sock.close()
            except OSError:
                pass
            return False

        self._server_sock = sock
        self._running = True
        self.last_error = ""
        self._accept_thread = threading.Thread(target=self._accept_loop, name="SpaceFocusWS-Accept", daemon=True)
        self._accept_thread.start()
        self.logger.info("Space Focus WS bridge listening on %s", self.url)
        return True

    def stop(self) -> None:
        self._stop_event.set()
        self._running = False
        if self._server_sock is not None:
            try:
                self._server_sock.close()
            except OSError:
                pass
            self._server_sock = None
        with self._clients_lock:
            clients = list(self._clients)
            self._clients.clear()
        for client in clients:
            client.send_frame(encode_ws_control(0x8))
            client.close()
        if self._accept_thread is not None and self._accept_thread.is_alive():
            self._accept_thread.join(timeout=1.5)

    def broadcast_json(self, message: Dict[str, Any]) -> int:
        if not self._running:
            return 0
        with self._clients_lock:
            if not self._clients:
                return 0
            clients = list(self._clients)

        frame = encode_ws_text(json.dumps(message, separators=(",", ":")))
        sent = 0
        dead: List[_ClientConn] = []
        for client in clients:
            if client.send_frame(frame):
                sent += 1
            else:
                dead.append(client)

        if dead:
            with self._clients_lock:
                self._clients = [c for c in self._clients if c not in dead]
            for c in dead:
                c.close()
        return sent

    def _accept_loop(self) -> None:
        assert self._server_sock is not None
        while not self._stop_event.is_set():
            try:
                conn, addr = self._server_sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            t = threading.Thread(
                target=self._handle_client,
                args=(conn, addr),
                name=f"SpaceFocusWS-{addr[1]}",
                daemon=True,
            )
            t.start()

    def _handle_client(self, conn: socket.socket, addr: Any) -> None:
        conn.settimeout(2.0)
        client: Optional[_ClientConn] = None
        try:
            raw = b""
            while b"\r\n\r\n" not in raw and len(raw) < 16384:
                chunk = conn.recv(4096)
                if not chunk:
                    return
                raw += chunk
            if b"\r\n\r\n" not in raw:
                return
            header_part = raw.split(b"\r\n\r\n", 1)[0]
            headers = _parse_http_headers(header_part)
            ws_key = headers.get("sec-websocket-key")
            if headers.get("upgrade", "").lower() != "websocket" or not ws_key:
                conn.sendall(
                    b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n"
                    b"Space Focus EEG WebSocket Bridge running.\n"
                )
                return

            accept_val = base64.b64encode(
                hashlib.sha1((ws_key + WS_MAGIC_GUID).encode("ascii")).digest()
            ).decode("ascii")
            handshake = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept_val}\r\n\r\n"
            )
            conn.sendall(handshake.encode("ascii"))

            client = _ClientConn(conn)
            with self._clients_lock:
                self._clients.append(client)
            self.logger.info("Space Focus browser connected from %s (clients=%d)", addr, self.client_count)
            client.send_frame(
                encode_ws_text(json.dumps({"type": "hello", "server": "spacefocus_eeg_bridge", "url": self.url}))
            )

            while not self._stop_event.is_set() and client.alive:
                frame = _read_ws_frame(conn)
                if frame is None:
                    break
                opcode, payload = frame
                if opcode == 0x8:  # Close
                    client.send_frame(encode_ws_control(0x8))
                    break
                if opcode == 0x9:  # Ping
                    client.send_frame(encode_ws_control(0xA, payload))
                    continue
                if opcode == 0x1:  # Text
                    try:
                        cmd = json.loads(payload.decode("utf-8"))
                    except (UnicodeDecodeError, json.JSONDecodeError):
                        continue
                    if isinstance(cmd, dict):
                        if cmd.get("type") == "ping":
                            client.send_frame(encode_ws_text(json.dumps({"type": "pong"})))
                        elif self.on_command is not None:
                            try:
                                self.on_command(cmd)
                            except Exception as exc:
                                self.logger.warning("Bridge command handler error: %s", exc)
        except OSError:
            pass
        finally:
            if client is not None:
                with self._clients_lock:
                    self._clients = [c for c in self._clients if c is not client]
                client.close()
                self.logger.info("Space Focus browser disconnected from %s (clients=%d)", addr, self.client_count)
            else:
                try:
                    conn.close()
                except OSError:
                    pass
