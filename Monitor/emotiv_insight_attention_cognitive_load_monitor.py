"""
EMOTIV Insight EEG Monitor — Attention, Cognitive Load, Diagnostics & Benchmark
------------------------------------------------------------------------------
Includes:
- Cortex API connection with debit, getLicenseInfo, error diagnostics (-32000, -32019, etc.)
- Persistent debug log (emotiv_debug.log) + Live GUI Debug Console
- Experimental Attention & Cognitive Load indicators (pow + fac, EMA, baseline, blink/EMG gating)
- Built-in Attention & Cognitive Load Benchmark Protocol (REST -> SART -> REST -> SERIAL_7)
- Automatic labeled CSV recording of all 25 raw band-power features + behavioral SART metrics

Disclaimer: Attention and Cognitive Load values are experimental band-power
indicators, NOT validated clinical measurements.
"""

from __future__ import annotations

import csv
import datetime
import json
import logging
import math
import os
import platform
import queue
import random
import re
import ssl
import subprocess
import sys
import threading
import time
import tkinter as tk
from dataclasses import dataclass
from pathlib import Path
from tkinter import messagebox, scrolledtext, ttk
from typing import Any, Dict, List, Optional, TextIO, Tuple

import websocket

try:
    from spacefocus_ws_bridge import SpaceFocusWSBridge
except ImportError:
    _THIS_DIR = str(Path(__file__).resolve().parent)
    if _THIS_DIR not in sys.path:
        sys.path.insert(0, _THIS_DIR)
    from spacefocus_ws_bridge import SpaceFocusWSBridge

# ==============================================================================
# Configuration & Safe .env Loading
# ==============================================================================

APP_DIR = Path(__file__).resolve().parent
LOG_FILE_PATH = APP_DIR / "emotiv_debug.log"
ENV_FILE_PATH = APP_DIR / ".env"

INSIGHT_CHANNELS = ["AF3", "T7", "Pz", "T8", "AF4"]
BANDS = ["theta", "alpha", "betaL", "betaH", "gamma"]
POW_FEATURE_COLS = [f"{ch}/{b}" for ch in INSIGHT_CHANNELS for b in BANDS]
DEFAULT_CORTEX_URL = "wss://localhost:6868"


def load_local_env(env_path: Path) -> None:
    """Load key=value pairs from .env (handles Windows UTF-8 BOM and inline comments)."""
    if not env_path.is_file():
        return
    try:
        with env_path.open("r", encoding="utf-8-sig") as fh:
            for raw_line in fh:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip()
                if value and value[0] not in ('"', "'") and " #" in value:
                    value = value.split(" #", 1)[0].strip()
                value = value.strip('"').strip("'")
                if key and value and key not in os.environ:
                    os.environ[key] = value
    except OSError:
        pass


load_local_env(ENV_FILE_PATH)

CLIENT_ID: str = (os.getenv("EMOTIV_CLIENT_ID") or "").strip()
CLIENT_SECRET: str = (os.getenv("EMOTIV_CLIENT_SECRET") or "").strip()
LICENSE_ID: Optional[str] = (os.getenv("EMOTIV_LICENSE_ID") or "").strip() or None

_raw_url = (os.getenv("EMOTIV_CORTEX_URL") or DEFAULT_CORTEX_URL).strip()
CORTEX_URL: str = _raw_url if _raw_url.startswith(("ws://", "wss://")) else DEFAULT_CORTEX_URL

try:
    SESSION_DEBIT: int = max(0, int((os.getenv("EMOTIV_SESSION_DEBIT") or "1").strip()))
except ValueError:
    SESSION_DEBIT = 1

_raw_status = (os.getenv("EMOTIV_SESSION_STATUS") or "open").strip().lower()
SESSION_STATUS: str = _raw_status if _raw_status in ("open", "active") else "open"

# Signal processing & network parameters
CALIBRATION_DURATION_SEC: float = 20.0
EMA_ALPHA: float = 0.25
BLINK_FREEZE_SEC: float = 1.5
EMG_FREEZE_SEC: float = 0.5
FAC_EMG_POWER_THRESH: float = 0.70
FAC_FROWN_WARN_THRESH: float = 0.75
THETA_BLINK_MULTIPLIER: float = 3.0
EMG_SPIKE_MULTIPLIER: float = 3.5
TEMPORAL_EMG_ABS_FLOOR: float = 20.0
TEMPORAL_EMG_RATIO_THRESH: float = 4.0
PZ_THETA_SPIKE_FLOOR: float = 35.0
PZ_THETA_SPIKE_MULTIPLIER: float = 3.5
REST1_MAX_EMG_PCT: float = 30.0
REST1_MIN_CLEAN_SAMPLES: int = 15
PACKET_SUMMARY_INTERVAL_SEC: float = 30.0
RPC_TIMEOUT_SEC: float = 60.0
STREAM_STALL_TIMEOUT_SEC: float = 15.0

# Default Benchmark Protocol Durations (seconds)
DEFAULT_REST_SEC: int = 30
DEFAULT_SART_SEC: int = 90
DEFAULT_SERIAL7_SEC: int = 60
DEFAULT_GAMEPLAY_SEC: int = 90
GAMEPLAY_PREP_SEC: int = 8
MIN_LOG_STD: float = 0.05
MIN_REL_THETA_STD: float = 0.03
SLOW_FATIGUE_EMA_ALPHA: float = 0.015

# Local WebSocket bridge for real-time Space Focus browser integration
WS_BRIDGE_HOST: str = (os.getenv("SPACEFOCUS_WS_HOST") or "127.0.0.1").strip() or "127.0.0.1"
try:
    WS_BRIDGE_PORT: int = int((os.getenv("SPACEFOCUS_WS_PORT") or "8765").strip())
except ValueError:
    WS_BRIDGE_PORT = 8765

# SART timing (standard sustained attention Go/No-Go paradigm)
SART_DIGIT_MS: int = 300
SART_MASK_MS: int = 850
SART_NOGO_DIGIT: int = 3


# ==============================================================================
# Security: Credential Redaction & Logging Setup
# ==============================================================================

class CredentialRedactionFilter(logging.Filter):
    """Prevents secrets and Cortex tokens from ever being written to logs or GUI."""

    _SENSITIVE_PATTERNS = [
        re.compile(r'("clientSecret"\s*:\s*")([^"]+)(")', re.IGNORECASE),
        re.compile(r'("cortexToken"\s*:\s*")([^"]+)(")', re.IGNORECASE),
        re.compile(r'("accessToken"\s*:\s*")([^"]+)(")', re.IGNORECASE),
        re.compile(r"(client_secret\s*=\s*)(\S+)", re.IGNORECASE),
        re.compile(r"(cortex_token\s*=\s*)(\S+)", re.IGNORECASE),
    ]

    def __init__(self) -> None:
        super().__init__()
        self._dynamic_secrets: List[str] = []
        self._lock = threading.Lock()
        if CLIENT_SECRET:
            self.register_secret(CLIENT_SECRET)

    def register_secret(self, secret: str) -> None:
        if secret and len(secret) >= 6:
            with self._lock:
                if secret not in self._dynamic_secrets:
                    self._dynamic_secrets.append(secret)

    def _redact_text(self, text: str) -> str:
        redacted = text
        with self._lock:
            secrets = list(self._dynamic_secrets)
        for secret in secrets:
            if secret in redacted:
                redacted = redacted.replace(secret, "[REDACTED]")
        for pattern in self._SENSITIVE_PATTERNS:
            if pattern.groups == 3:
                redacted = pattern.sub(r"\1[REDACTED]\3", redacted)
            else:
                redacted = pattern.sub(r"\1[REDACTED]", redacted)
        return redacted

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            clean_msg = self._redact_text(record.getMessage())
            record.msg = clean_msg
            record.args = ()
            if record.exc_text:
                record.exc_text = self._redact_text(record.exc_text)
        except Exception:
            pass
        return True


class QueueLogHandler(logging.Handler):
    def __init__(self, log_queue: "queue.Queue[Tuple[str, str]]") -> None:
        super().__init__()
        self.log_queue = log_queue

    def emit(self, record: logging.LogRecord) -> None:
        try:
            self.log_queue.put_nowait((record.levelname, self.format(record)))
        except queue.Full:
            pass
        except Exception:
            self.handleError(record)


def setup_logging(
    log_queue: "queue.Queue[Tuple[str, str]]",
) -> Tuple[logging.Logger, CredentialRedactionFilter]:
    logger = logging.getLogger("emotiv_insight_monitor")
    logger.setLevel(logging.DEBUG)
    logger.handlers.clear()
    logger.propagate = False

    redaction_filter = CredentialRedactionFilter()

    file_formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(threadName)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    gui_formatter = logging.Formatter(
        fmt="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%H:%M:%S",
    )

    file_handler = logging.FileHandler(LOG_FILE_PATH, mode="a", encoding="utf-8")
    file_handler.setLevel(logging.DEBUG)
    file_handler.setFormatter(file_formatter)
    file_handler.addFilter(redaction_filter)
    logger.addHandler(file_handler)

    gui_handler = QueueLogHandler(log_queue)
    gui_handler.setLevel(logging.INFO)
    gui_handler.setFormatter(gui_formatter)
    gui_handler.addFilter(redaction_filter)
    logger.addHandler(gui_handler)

    return logger, redaction_filter


# ==============================================================================
# Cortex API Error Diagnostics
# ==============================================================================

class CortexAPIError(Exception):
    def __init__(self, stage: str, code: Optional[int], api_message: str) -> None:
        self.stage = stage
        self.code = code
        self.api_message = api_message
        super().__init__(f"[{stage}] Cortex error {code}: {api_message}")


CORTEX_ERROR_DIAGNOSTICS: Dict[int, Tuple[str, str]] = {
    -32000: (
        "Communication or internal error between local Cortex and EMOTIV Cloud.",
        "Ensure system-wide VPN/internet access for EMOTIV Launcher, sign out & restart "
        "EMOTIV Launcher (Quit from system tray), or retry in a few moments.",
    ),
    -32001: (
        "Application access has not been granted in EMOTIV Launcher.",
        "Open EMOTIV Launcher, click 'Approve' for this app, then click Connect again.",
    ),
    -32002: (
        "Invalid License ID.",
        "Leave EMOTIV_LICENSE_ID blank so Cortex selects your account's default license.",
    ),
    -32003: (
        "Internet connection error while Cortex contacted EMOTIV Cloud.",
        "Check internet connectivity and firewall/proxy settings.",
    ),
    -32004: (
        "Headset not found or disconnected.",
        "Power on EMOTIV Insight and verify it shows 'Connected' in EMOTIV Launcher.",
    ),
    -32005: (
        "A session already exists for this headset under this application.",
        "Disconnect cleanly or restart EMOTIV Launcher to clear stale sessions.",
    ),
    -32006: (
        "No valid paid license available to activate a session.",
        "Use EMOTIV_SESSION_STATUS=open for basic pow/fac streams, or verify your paid license.",
    ),
    -32014: (
        "Invalid Cortex token.",
        "Click Connect again to re-authorize.",
    ),
    -32015: (
        "Cortex token expired.",
        "Click Connect again to obtain a fresh token.",
    ),
    -32016: (
        "Invalid or unsupported data stream requested.",
        "Verify stream names ('pow', 'fac') and check license scopes in getLicenseInfo.",
    ),
    -32019: (
        "Session limit reached (localQuota=0 or insufficient license quota).",
        "Check localQuota in getLicenseInfo above. Ensure your license allows debiting or use "
        "EMOTIV_SESSION_STATUS=open for pow/fac streaming.",
    ),
    -32021: (
        "Invalid Client ID or Client Secret.",
        "Verify EMOTIV_CLIENT_ID and EMOTIV_CLIENT_SECRET in your .env file.",
    ),
    -32024: (
        "EMOTIV license has expired.",
        "Renew your license in your EMOTIV account.",
    ),
}


def format_diagnostic_report(
    stage: str,
    error_code: Optional[int],
    original_message: str,
    explanation: str,
    action: str,
) -> str:
    code_str = str(error_code) if error_code is not None else "N/A"
    return (
        f"Stage Failed: {stage}\n"
        f"Error Code: {code_str}\n"
        f"Original Message: {original_message}\n"
        f"Possible Explanation: {explanation}\n"
        f"Suggested Action: {action}"
    )


def diagnose_cortex_error(err: CortexAPIError) -> Tuple[str, str]:
    if err.code in CORTEX_ERROR_DIAGNOSTICS:
        return CORTEX_ERROR_DIAGNOSTICS[err.code]
    return (
        "Cortex API rejected the request.",
        "Inspect the full error code and message in emotiv_debug.log.",
    )


# ==============================================================================
# EEG Signal Processor
# ==============================================================================

@dataclass
class MetricState:
    raw_attention: float = 0.0
    raw_cog_load: float = 0.0
    attention_pct: float = 50.0
    cog_load_pct: float = 50.0
    attention_level: str = "MEDIUM"
    cog_load_level: str = "MEDIUM"
    artifact_status: str = "CLEAN"
    is_frozen: bool = False
    pz_artifact_status: str = "CLEAN"
    pz_is_frozen: bool = False
    is_calibrating: bool = False
    calibration_progress: float = 0.0
    calibrated: bool = False
    # Validated cross-session additions (REST_1 log1p Z-score & frontal gamma stillness)
    raw_log_gamma: float = 0.0
    stillness_z: float = 0.0
    stillness_pct: float = 50.0
    stillness_level: str = "MEDIUM"
    att_log_z: float = 0.0
    att_log_pct: float = 50.0
    load_log_z: float = 0.0
    load_log_pct: float = 50.0
    betaH_gamma_af34: float = 0.0
    baseline_source: str = "NONE"
    # Two-subject Space Focus validated Pz metrics & mapped 0..1 game parameters
    pz_alpha: float = 0.0
    pz_theta: float = 0.0
    pz_rel_theta: float = 0.0
    pz_load_ta: float = 0.0
    pz_alpha_log_z: float = 0.0
    pz_rel_theta_z: float = 0.0
    pz_focus_combo_z: float = 0.0
    pz_load_log_z: float = 0.0
    t7_att_betaH: float = 0.0
    t7_att_betaH_log_z: float = 0.0
    t7_is_frozen: bool = False
    load_v2_source: str = "uncalibrated"
    game_attention: float = 0.55
    game_relaxation: float = 0.65
    game_cognitive_load: float = 0.40
    game_fatigue_eeg: float = 0.10


class EEGSignalProcessor:
    """Computes experimental Attention, Cognitive Load, and Calm Focus/Stillness from `pow` data."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.att_channels: List[str] = ["AF3", "AF4", "Pz"]
        self.load_channels: List[str] = ["AF3", "AF4", "Pz"]

        self.ema_att: Optional[float] = None
        self.ema_load: Optional[float] = None
        self.ema_log_g_af3: Optional[float] = None
        self.ema_log_g_af4: Optional[float] = None
        self.ema_bH_g_af34: Optional[float] = None
        self.ema_log_pz_alpha: Optional[float] = None
        self.ema_pz_rel_theta: Optional[float] = None
        self.ema_log_pz_load: Optional[float] = None
        self.ema_log_t7_att_betaH: Optional[float] = None
        self.ema_pz_load_slow: Optional[float] = None
        self.ema_pz_focus_slow: Optional[float] = None
        self._last_game_relaxation: float = 0.65

        self.calibrated: bool = False
        self.baseline_source: str = "NONE"
        self.is_calibrating: bool = False
        self.cal_start_time: float = 0.0
        self._cal_att_samples: List[float] = []
        self._cal_load_samples: List[float] = []
        self._cal_lg_af3_samples: List[float] = []
        self._cal_lg_af4_samples: List[float] = []
        self._cal_theta_samples: List[float] = []
        self._cal_emg_samples: List[float] = []
        self._cal_temporal_emg_samples: List[float] = []
        self._cal_log_pz_alpha_samples: List[float] = []
        self._cal_pz_rel_theta_samples: List[float] = []
        self._cal_log_pz_load_samples: List[float] = []
        self._cal_log_t7_att_betaH_samples: List[float] = []
        self._cal_pz_theta_samples: List[float] = []

        # Automatic REST_1 baseline capture buffers (clean + all fallback for frontal gamma)
        self._rest1_active: bool = False
        self._r1_att_samples: List[float] = []
        self._r1_load_samples: List[float] = []
        self._r1_lg_af3_clean: List[float] = []
        self._r1_lg_af4_clean: List[float] = []
        self._r1_lg_af3_all: List[float] = []
        self._r1_lg_af4_all: List[float] = []
        self._r1_theta_samples: List[float] = []
        self._r1_emg_samples: List[float] = []
        self._r1_temporal_emg_vals: List[float] = []
        self._r1_log_pz_alpha_samples: List[float] = []
        self._r1_pz_rel_theta_samples: List[float] = []
        self._r1_log_pz_load_samples: List[float] = []
        self._r1_log_t7_att_betaH_samples: List[float] = []
        self._r1_pz_theta_vals: List[float] = []
        self._r1_total_samples: int = 0
        self._r1_emg_face_samples: int = 0
        self._r1_temporal_emg_samples: int = 0
        self._r1_blink_samples: int = 0
        self.last_rest1_quality: Dict[str, Any] = {}

        self.att_mean: float = 0.25
        self.att_std: float = 0.12
        self.load_mean: float = 1.20
        self.load_std: float = 0.50
        self.att_log_mean: float = 0.22
        self.att_log_std: float = 0.10
        self.load_log_mean: float = 0.78
        self.load_log_std: float = 0.25
        self.lg_af3_mean: float = 0.60
        self.lg_af3_std: float = 0.15
        self.lg_af4_mean: float = 0.60
        self.lg_af4_std: float = 0.15
        self.pz_log_alpha_mean: float = 1.05
        self.pz_log_alpha_std: float = 0.30
        self.pz_rel_theta_mean: float = 0.25
        self.pz_rel_theta_std: float = 0.08
        self.pz_log_load_mean: float = 0.65
        self.pz_log_load_std: float = 0.28
        self.t7_baseline_ready: bool = False
        self.t7_log_att_betaH_mean: float = 0.45
        self.t7_log_att_betaH_std: float = 0.25
        self.base_frontal_theta: float = 20.0
        self.base_pz_theta: float = 4.0
        self.base_emg_power: float = 10.0
        self.base_temporal_emg: float = 10.0

        self._freeze_until: float = 0.0
        self._freeze_reason: str = "CLEAN"
        self._pz_freeze_until: float = 0.0
        self._pz_freeze_reason: str = "CLEAN"
        self._t7_freeze_until: float = 0.0
        self._t7_freeze_reason: str = "CLEAN"
        self._soft_until: float = 0.0
        self._soft_reason: str = "CLEAN"
        self.last_state = MetricState()

    def set_channels(self, att_channels: List[str], load_channels: List[str]) -> None:
        with self._lock:
            self.att_channels = att_channels if att_channels else ["Pz"]
            self.load_channels = load_channels if load_channels else ["AF3", "AF4"]

    def start_calibration(self) -> None:
        with self._lock:
            self.is_calibrating = True
            self.calibrated = False
            self.baseline_source = "NONE"
            self.cal_start_time = time.monotonic()
            self._cal_att_samples.clear()
            self._cal_load_samples.clear()
            self._cal_lg_af3_samples.clear()
            self._cal_lg_af4_samples.clear()
            self._cal_theta_samples.clear()
            self._cal_emg_samples.clear()
            self._cal_temporal_emg_samples.clear()
            self._cal_log_pz_alpha_samples.clear()
            self._cal_pz_rel_theta_samples.clear()
            self._cal_log_pz_load_samples.clear()
            self._cal_log_t7_att_betaH_samples.clear()
            self._cal_pz_theta_samples.clear()
            self.t7_baseline_ready = False
            self.last_rest1_quality = {}
            self.ema_att = None
            self.ema_load = None
            self.ema_log_g_af3 = None
            self.ema_log_g_af4 = None
            self.ema_bH_g_af34 = None
            self.ema_log_pz_alpha = None
            self.ema_pz_rel_theta = None
            self.ema_log_pz_load = None
            self.ema_log_t7_att_betaH = None
            self.ema_pz_load_slow = None
            self.ema_pz_focus_slow = None
            self._last_game_relaxation = 0.65
            self._freeze_until = 0.0
            self._freeze_reason = "CLEAN"
            self._pz_freeze_until = 0.0
            self._pz_freeze_reason = "CLEAN"
            self._t7_freeze_until = 0.0
            self._t7_freeze_reason = "CLEAN"
            self._soft_until = 0.0
            self._soft_reason = "CLEAN"

    def begin_rest1_baseline(self) -> None:
        """Start collecting samples during a protocol REST_1 block for auto baseline normalization."""
        with self._lock:
            self._rest1_active = True
            self._r1_att_samples.clear()
            self._r1_load_samples.clear()
            self._r1_lg_af3_clean.clear()
            self._r1_lg_af4_clean.clear()
            self._r1_lg_af3_all.clear()
            self._r1_lg_af4_all.clear()
            self._r1_theta_samples.clear()
            self._r1_emg_samples.clear()
            self._r1_temporal_emg_vals.clear()
            self._r1_log_pz_alpha_samples.clear()
            self._r1_pz_rel_theta_samples.clear()
            self._r1_log_pz_load_samples.clear()
            self._r1_log_t7_att_betaH_samples.clear()
            self._r1_pz_theta_vals.clear()
            self._r1_total_samples = 0
            self._r1_emg_face_samples = 0
            self._r1_temporal_emg_samples = 0
            self._r1_blink_samples = 0
            self.last_rest1_quality = {}

    def cancel_rest1_baseline(self) -> None:
        with self._lock:
            self._rest1_active = False

    def finalize_rest1_baseline(self) -> Tuple[bool, int, int]:
        """Finalize REST_1 baseline and record quality audit. Returns (applied, clean_count, gamma_count)."""
        with self._lock:
            self._rest1_active = False
            total_n = self._r1_total_samples
            clean_n = len(self._r1_att_samples)
            emg_pct = (100.0 * self._r1_emg_face_samples / total_n) if total_n > 0 else 0.0
            temporal_emg_pct = (100.0 * self._r1_temporal_emg_samples / total_n) if total_n > 0 else 0.0
            blink_pct = (100.0 * self._r1_blink_samples / total_n) if total_n > 0 else 0.0

            warnings_list: List[str] = []
            if emg_pct > REST1_MAX_EMG_PCT:
                warnings_list.append(f"EMG(face/muscle)={emg_pct:.0f}%")
            if temporal_emg_pct > REST1_MAX_EMG_PCT:
                warnings_list.append(f"T7/T8-EMG={temporal_emg_pct:.0f}%")
            if clean_n < REST1_MIN_CLEAN_SAMPLES:
                warnings_list.append(f"clean={clean_n}")

            self.last_rest1_quality = {
                "total_n": total_n,
                "clean_n": clean_n,
                "emg_pct": emg_pct,
                "temporal_emg_pct": temporal_emg_pct,
                "blink_pct": blink_pct,
                "is_noisy": bool(warnings_list),
                "summary": ", ".join(warnings_list) if warnings_list else "OK",
            }

            lg_af3 = self._r1_lg_af3_clean if len(self._r1_lg_af3_clean) >= 5 else self._r1_lg_af3_all
            lg_af4 = self._r1_lg_af4_clean if len(self._r1_lg_af4_clean) >= 5 else self._r1_lg_af4_all
            gamma_n = min(len(lg_af3), len(lg_af4))
            if clean_n >= 5:
                self._apply_baseline_stats(
                    att_samples=self._r1_att_samples,
                    load_samples=self._r1_load_samples,
                    lg_af3_samples=lg_af3,
                    lg_af4_samples=lg_af4,
                    theta_samples=self._r1_theta_samples,
                    emg_samples=self._r1_emg_samples,
                    temporal_emg_samples=self._r1_temporal_emg_vals,
                    pz_log_alpha_samples=self._r1_log_pz_alpha_samples,
                    pz_rel_theta_samples=self._r1_pz_rel_theta_samples,
                    pz_log_load_samples=self._r1_log_pz_load_samples,
                    t7_log_att_betaH_samples=self._r1_log_t7_att_betaH_samples,
                    pz_theta_samples=self._r1_pz_theta_vals,
                    source="REST_1_AUTO",
                )
                return True, clean_n, gamma_n
            if len(self._r1_log_pz_alpha_samples) >= 5:
                # Even if AF3/AF4 had heavy blink/drift, healthy Pz samples can still anchor live Space Focus.
                self.pz_log_alpha_mean, self.pz_log_alpha_std = self._mean_std(self._r1_log_pz_alpha_samples, MIN_LOG_STD)
                self.pz_rel_theta_mean, self.pz_rel_theta_std = self._mean_std(self._r1_pz_rel_theta_samples, MIN_REL_THETA_STD)
                self.pz_log_load_mean, self.pz_log_load_std = self._mean_std(self._r1_log_pz_load_samples, MIN_LOG_STD)
                if len(self._r1_log_t7_att_betaH_samples) >= 5:
                    self.t7_log_att_betaH_mean, self.t7_log_att_betaH_std = self._mean_std(self._r1_log_t7_att_betaH_samples, MIN_LOG_STD)
                    self.t7_baseline_ready = True
                else:
                    self.t7_baseline_ready = False
                if self._r1_pz_theta_vals:
                    self.base_pz_theta = sum(self._r1_pz_theta_vals) / len(self._r1_pz_theta_vals)
                if gamma_n >= 5:
                    self.lg_af3_mean, self.lg_af3_std = self._mean_std(lg_af3, MIN_LOG_STD)
                    self.lg_af4_mean, self.lg_af4_std = self._mean_std(lg_af4, MIN_LOG_STD)
                self.calibrated = True
                self.baseline_source = "REST_1_AUTO"
                return True, len(self._r1_log_pz_alpha_samples), gamma_n
            if gamma_n >= 5:
                # Even if blinks/EMG prevented clean att/load calibration, frontal gamma can still anchor stillness.
                self.lg_af3_mean, self.lg_af3_std = self._mean_std(lg_af3, MIN_LOG_STD)
                self.lg_af4_mean, self.lg_af4_std = self._mean_std(lg_af4, MIN_LOG_STD)
                self.calibrated = True
                self.baseline_source = "REST_1_GAMMA_ONLY"
                return True, clean_n, gamma_n
            return False, clean_n, gamma_n

    @staticmethod
    def _mean_std(samples: List[float], min_std: float) -> Tuple[float, float]:
        mean = sum(samples) / len(samples)
        var = sum((x - mean) ** 2 for x in samples) / len(samples)
        return mean, max(math.sqrt(var), min_std)

    def _apply_baseline_stats(
        self,
        att_samples: List[float],
        load_samples: List[float],
        lg_af3_samples: List[float],
        lg_af4_samples: List[float],
        theta_samples: List[float],
        emg_samples: List[float],
        temporal_emg_samples: List[float],
        pz_log_alpha_samples: Optional[List[float]] = None,
        pz_rel_theta_samples: Optional[List[float]] = None,
        pz_log_load_samples: Optional[List[float]] = None,
        t7_log_att_betaH_samples: Optional[List[float]] = None,
        pz_theta_samples: Optional[List[float]] = None,
        source: str = "CALIBRATED_20S",
    ) -> None:
        if len(att_samples) >= 5:
            self.att_mean, self.att_std = self._mean_std(att_samples, 0.05)
            self.load_mean, self.load_std = self._mean_std(load_samples, 0.15)
            self.att_log_mean, self.att_log_std = self._mean_std([math.log1p(max(0.0, x)) for x in att_samples], MIN_LOG_STD)
            self.load_log_mean, self.load_log_std = self._mean_std([math.log1p(max(0.0, x)) for x in load_samples], MIN_LOG_STD)
        if len(lg_af3_samples) >= 5 and len(lg_af4_samples) >= 5:
            self.lg_af3_mean, self.lg_af3_std = self._mean_std(lg_af3_samples, MIN_LOG_STD)
            self.lg_af4_mean, self.lg_af4_std = self._mean_std(lg_af4_samples, MIN_LOG_STD)
        if pz_log_alpha_samples and len(pz_log_alpha_samples) >= 5:
            self.pz_log_alpha_mean, self.pz_log_alpha_std = self._mean_std(pz_log_alpha_samples, MIN_LOG_STD)
        if pz_rel_theta_samples and len(pz_rel_theta_samples) >= 5:
            self.pz_rel_theta_mean, self.pz_rel_theta_std = self._mean_std(pz_rel_theta_samples, MIN_REL_THETA_STD)
        if pz_log_load_samples and len(pz_log_load_samples) >= 5:
            self.pz_log_load_mean, self.pz_log_load_std = self._mean_std(pz_log_load_samples, MIN_LOG_STD)
        if t7_log_att_betaH_samples and len(t7_log_att_betaH_samples) >= 5:
            self.t7_log_att_betaH_mean, self.t7_log_att_betaH_std = self._mean_std(t7_log_att_betaH_samples, MIN_LOG_STD)
            self.t7_baseline_ready = True
        else:
            self.t7_baseline_ready = False
        if pz_theta_samples:
            self.base_pz_theta = sum(pz_theta_samples) / len(pz_theta_samples)
        if theta_samples:
            self.base_frontal_theta = sum(theta_samples) / len(theta_samples)
        if emg_samples:
            self.base_emg_power = sum(emg_samples) / len(emg_samples)
        if temporal_emg_samples:
            self.base_temporal_emg = sum(temporal_emg_samples) / len(temporal_emg_samples)
        self.calibrated = True
        self.baseline_source = source

    def trigger_facial_artifact(self, reason: str, duration_sec: float) -> None:
        now = time.monotonic()
        with self._lock:
            if now + duration_sec > self._freeze_until:
                self._freeze_until = now + duration_sec
                self._freeze_reason = reason
            # Only acute EMG (smile/laugh/clench) freezes Pz and T7; eye blinks do not contaminate Pz/T7.
            if reason.startswith(("EMG (", "EMG /")):
                if now + duration_sec > self._pz_freeze_until:
                    self._pz_freeze_until = now + duration_sec
                    self._pz_freeze_reason = reason
                if now + duration_sec > self._t7_freeze_until:
                    self._t7_freeze_until = now + duration_sec
                    self._t7_freeze_reason = reason

    def note_soft_artifact(self, reason: str, duration_sec: float) -> None:
        """Record a non-freezing facial warning (does not block EMA or calibration)."""
        now = time.monotonic()
        with self._lock:
            if now + duration_sec > self._soft_until:
                self._soft_until = now + duration_sec
                self._soft_reason = reason

    @staticmethod
    def _classify_level(pct: float) -> str:
        if pct < 35.0:
            return "LOW"
        if pct < 68.0:
            return "MEDIUM"
        return "HIGH"

    @staticmethod
    def _zscore_to_pct(value: float, mean: float, std: float) -> float:
        safe_std = max(std, 1e-4)
        z = (value - mean) / safe_std
        pct = 100.0 / (1.0 + math.exp(-0.95 * z))
        return max(0.0, min(100.0, pct))

    def process_pow(self, band_map: Dict[str, float]) -> MetricState:
        now = time.monotonic()
        with self._lock:
            frontal_theta = 0.5 * (
                band_map.get("AF3/theta", 0.0) + band_map.get("AF4/theta", 0.0)
            )
            emg_proxy = sum(
                band_map.get(f"{ch}/betaH", 0.0) + band_map.get(f"{ch}/gamma", 0.0)
                for ch in ("AF3", "AF4", "T7", "T8")
            ) / 4.0
            t7_hg = band_map.get("T7/betaH", 0.0) + band_map.get("T7/gamma", 0.0)
            t8_hg = band_map.get("T8/betaH", 0.0) + band_map.get("T8/gamma", 0.0)
            temporal_emg_max = max(t7_hg, t8_hg)
            temporal_emg_ch = "T8" if t8_hg >= t7_hg else "T7"

            pz_g_safe = max(band_map.get("Pz/gamma", 0.0), 0.15)
            t7_g_ratio = max(0.0, band_map.get("T7/gamma", 0.0)) / pz_g_safe
            t8_g_ratio = max(0.0, band_map.get("T8/gamma", 0.0)) / pz_g_safe
            if t8_g_ratio >= t7_g_ratio:
                temporal_emg_ratio = t8_g_ratio
                temporal_ratio_ch = "T8"
            else:
                temporal_emg_ratio = t7_g_ratio
                temporal_ratio_ch = "T7"
            has_t7_emg_warn = t7_g_ratio > TEMPORAL_EMG_RATIO_THRESH
            has_temporal_emg_warn = temporal_emg_ratio > TEMPORAL_EMG_RATIO_THRESH

            att_vals: List[float] = []
            for ch in self.att_channels:
                th = band_map.get(f"{ch}/theta", 0.0)
                al = band_map.get(f"{ch}/alpha", 0.0)
                bl = band_map.get(f"{ch}/betaL", 0.0)
                att_vals.append(bl / (th + al + 1e-6))
            raw_att = sum(att_vals) / max(1, len(att_vals))

            load_vals: List[float] = []
            for ch in self.load_channels:
                th = band_map.get(f"{ch}/theta", 0.0)
                al = band_map.get(f"{ch}/alpha", 0.0)
                load_vals.append(th / (al + 1e-6))
            raw_load = sum(load_vals) / max(1, len(load_vals))

            # Cross-session validated frontal gamma (log1p) & scale-invariant betaH/gamma ratio
            af3_g = max(0.0, band_map.get("AF3/gamma", 0.0))
            af4_g = max(0.0, band_map.get("AF4/gamma", 0.0))
            af3_bH = max(0.0, band_map.get("AF3/betaH", 0.0))
            af4_bH = max(0.0, band_map.get("AF4/betaH", 0.0))
            raw_lg_af3 = math.log1p(af3_g)
            raw_lg_af4 = math.log1p(af4_g)
            raw_bH_g_af34 = 0.5 * ((af3_bH / (af3_g + 1e-6)) + (af4_bH / (af4_g + 1e-6)))

            # Cross-subject Space Focus validated Pz metrics (User S1 + Amirali S2)
            pz_theta = max(0.0, band_map.get("Pz/theta", 0.0))
            pz_alpha = max(0.0, band_map.get("Pz/alpha", 0.0))
            pz_total = sum(max(0.0, band_map.get(f"Pz/{b}", 0.0)) for b in BANDS)
            pz_rel_theta = pz_theta / (pz_total + 1e-6)
            pz_load_ta = pz_theta / (pz_alpha + 1e-6)
            raw_log_pz_alpha = math.log1p(pz_alpha)
            raw_log_pz_load = math.log1p(pz_load_ta)

            # v2 Cognitive Load T7 feature: high-beta relative to theta+alpha with T7 contact/EMG safety
            t7_theta = max(0.0, band_map.get("T7/theta", 0.0))
            t7_alpha = max(0.0, band_map.get("T7/alpha", 0.0))
            t7_betaH = max(0.0, band_map.get("T7/betaH", 0.0))
            t7_total = sum(max(0.0, band_map.get(f"T7/{b}", 0.0)) for b in BANDS)
            t7_att_betaH = t7_betaH / (t7_theta + t7_alpha + 1e-6)
            raw_log_t7_att_betaH = math.log1p(t7_att_betaH)

            theta_thresh = max(45.0, self.base_frontal_theta * THETA_BLINK_MULTIPLIER)
            pz_theta_thresh = max(PZ_THETA_SPIKE_FLOOR, self.base_pz_theta * PZ_THETA_SPIKE_MULTIPLIER)
            emg_thresh = max(25.0, self.base_emg_power * EMG_SPIKE_MULTIPLIER)
            temporal_emg_thresh = max(TEMPORAL_EMG_ABS_FLOOR, self.base_temporal_emg * EMG_SPIKE_MULTIPLIER)

            if frontal_theta > theta_thresh:
                if now + BLINK_FREEZE_SEC > self._freeze_until:
                    self._freeze_until = now + BLINK_FREEZE_SEC
                    self._freeze_reason = "BLINK / EOG (Frozen)"
            elif emg_proxy > emg_thresh:
                if now + EMG_FREEZE_SEC > self._freeze_until:
                    self._freeze_until = now + EMG_FREEZE_SEC
                    self._freeze_reason = "EMG / Muscle (Frozen)"
                if now + EMG_FREEZE_SEC > self._pz_freeze_until:
                    self._pz_freeze_until = now + EMG_FREEZE_SEC
                    self._pz_freeze_reason = "EMG / Muscle (Frozen)"
                if now + EMG_FREEZE_SEC > self._t7_freeze_until:
                    self._t7_freeze_until = now + EMG_FREEZE_SEC
                    self._t7_freeze_reason = "EMG / Muscle (Frozen)"
            elif temporal_emg_max > temporal_emg_thresh:
                if now + EMG_FREEZE_SEC > self._freeze_until:
                    self._freeze_until = now + EMG_FREEZE_SEC
                    self._freeze_reason = f"EMG ({temporal_emg_ch} spike)"
                if now + EMG_FREEZE_SEC > self._pz_freeze_until:
                    self._pz_freeze_until = now + EMG_FREEZE_SEC
                    self._pz_freeze_reason = f"EMG ({temporal_emg_ch} spike)"
                if t7_hg > temporal_emg_thresh and now + EMG_FREEZE_SEC > self._t7_freeze_until:
                    self._t7_freeze_until = now + EMG_FREEZE_SEC
                    self._t7_freeze_reason = "EMG (T7 spike)"

            # Local Pz artifact gate: independent of AF3/AF4 blink/sweat/drift!
            if pz_theta > pz_theta_thresh:
                if now + EMG_FREEZE_SEC > self._pz_freeze_until:
                    self._pz_freeze_until = now + EMG_FREEZE_SEC
                    self._pz_freeze_reason = "Pz SPIKE (Frozen)"

            is_frozen = now < self._freeze_until
            pz_is_frozen = now < self._pz_freeze_until
            t7_is_frozen = now < self._t7_freeze_until
            t7_usable = (not t7_is_frozen) and (not has_t7_emg_warn) and (t7_total > 1e-4) and math.isfinite(raw_log_t7_att_betaH)
            if is_frozen:
                artifact_status = self._freeze_reason
            elif has_temporal_emg_warn:
                # Non-freezing spatial warning: prevents chronic 95% freeze on poor T8/T7 contact while flagging EMG.
                artifact_status = f"EMG-{temporal_ratio_ch} ({temporal_emg_ratio:.1f}x)"
            elif now < self._soft_until:
                artifact_status = self._soft_reason
            else:
                artifact_status = "CLEAN"

            if pz_is_frozen:
                pz_artifact_status = self._pz_freeze_reason
            elif has_temporal_emg_warn:
                pz_artifact_status = f"EMG-{temporal_ratio_ch} ({temporal_emg_ratio:.1f}x)"
            else:
                pz_artifact_status = "CLEAN"

            if self._rest1_active:
                self._r1_total_samples += 1
                self._r1_lg_af3_all.append(raw_lg_af3)
                self._r1_lg_af4_all.append(raw_lg_af4)
                if artifact_status.startswith(("EMG (", "EMG /")):
                    self._r1_emg_face_samples += 1
                if has_temporal_emg_warn:
                    self._r1_temporal_emg_samples += 1
                if "BLINK" in artifact_status:
                    self._r1_blink_samples += 1
                if not is_frozen and not has_temporal_emg_warn:
                    self._r1_att_samples.append(raw_att)
                    self._r1_load_samples.append(raw_load)
                    self._r1_lg_af3_clean.append(raw_lg_af3)
                    self._r1_lg_af4_clean.append(raw_lg_af4)
                    self._r1_theta_samples.append(frontal_theta)
                    self._r1_emg_samples.append(emg_proxy)
                    self._r1_temporal_emg_vals.append(temporal_emg_max)
                if not pz_is_frozen and not has_temporal_emg_warn:
                    self._r1_log_pz_alpha_samples.append(raw_log_pz_alpha)
                    self._r1_pz_rel_theta_samples.append(pz_rel_theta)
                    self._r1_log_pz_load_samples.append(raw_log_pz_load)
                    self._r1_pz_theta_vals.append(pz_theta)
                if t7_usable:
                    self._r1_log_t7_att_betaH_samples.append(raw_log_t7_att_betaH)

            cal_progress = 0.0
            if self.is_calibrating:
                elapsed = now - self.cal_start_time
                cal_progress = min(100.0, (elapsed / CALIBRATION_DURATION_SEC) * 100.0)
                if not is_frozen:
                    self._cal_att_samples.append(raw_att)
                    self._cal_load_samples.append(raw_load)
                    self._cal_lg_af3_samples.append(raw_lg_af3)
                    self._cal_lg_af4_samples.append(raw_lg_af4)
                    self._cal_theta_samples.append(frontal_theta)
                    self._cal_emg_samples.append(emg_proxy)
                    self._cal_temporal_emg_samples.append(temporal_emg_max)
                if not pz_is_frozen and not has_temporal_emg_warn:
                    self._cal_log_pz_alpha_samples.append(raw_log_pz_alpha)
                    self._cal_pz_rel_theta_samples.append(pz_rel_theta)
                    self._cal_log_pz_load_samples.append(raw_log_pz_load)
                    self._cal_pz_theta_samples.append(pz_theta)
                if t7_usable:
                    self._cal_log_t7_att_betaH_samples.append(raw_log_t7_att_betaH)
                if elapsed >= CALIBRATION_DURATION_SEC:
                    self._finalize_calibration()
                    cal_progress = 100.0

            if not is_frozen:
                if self.ema_att is None:
                    self.ema_att = raw_att
                    self.ema_load = raw_load
                    self.ema_log_g_af3 = raw_lg_af3
                    self.ema_log_g_af4 = raw_lg_af4
                    self.ema_bH_g_af34 = raw_bH_g_af34
                else:
                    self.ema_att = EMA_ALPHA * raw_att + (1.0 - EMA_ALPHA) * self.ema_att
                    self.ema_load = EMA_ALPHA * raw_load + (1.0 - EMA_ALPHA) * self.ema_load
                    self.ema_log_g_af3 = EMA_ALPHA * raw_lg_af3 + (1.0 - EMA_ALPHA) * self.ema_log_g_af3
                    self.ema_log_g_af4 = EMA_ALPHA * raw_lg_af4 + (1.0 - EMA_ALPHA) * self.ema_log_g_af4
                    self.ema_bH_g_af34 = EMA_ALPHA * raw_bH_g_af34 + (1.0 - EMA_ALPHA) * self.ema_bH_g_af34

            if not pz_is_frozen:
                if self.ema_log_pz_alpha is None:
                    self.ema_log_pz_alpha = raw_log_pz_alpha
                    self.ema_pz_rel_theta = pz_rel_theta
                    self.ema_log_pz_load = raw_log_pz_load
                else:
                    self.ema_log_pz_alpha = EMA_ALPHA * raw_log_pz_alpha + (1.0 - EMA_ALPHA) * self.ema_log_pz_alpha
                    self.ema_pz_rel_theta = EMA_ALPHA * pz_rel_theta + (1.0 - EMA_ALPHA) * self.ema_pz_rel_theta
                    self.ema_log_pz_load = EMA_ALPHA * raw_log_pz_load + (1.0 - EMA_ALPHA) * self.ema_log_pz_load

            if t7_usable:
                if self.ema_log_t7_att_betaH is None:
                    self.ema_log_t7_att_betaH = raw_log_t7_att_betaH
                else:
                    self.ema_log_t7_att_betaH = EMA_ALPHA * raw_log_t7_att_betaH + (1.0 - EMA_ALPHA) * self.ema_log_t7_att_betaH

            smoothed_att = self.ema_att if self.ema_att is not None else raw_att
            smoothed_load = self.ema_load if self.ema_load is not None else raw_load
            sm_lg_af3 = self.ema_log_g_af3 if self.ema_log_g_af3 is not None else raw_lg_af3
            sm_lg_af4 = self.ema_log_g_af4 if self.ema_log_g_af4 is not None else raw_lg_af4
            sm_bH_g = self.ema_bH_g_af34 if self.ema_bH_g_af34 is not None else raw_bH_g_af34
            sm_log_pz_alpha = self.ema_log_pz_alpha if self.ema_log_pz_alpha is not None else raw_log_pz_alpha
            sm_pz_rel_theta = self.ema_pz_rel_theta if self.ema_pz_rel_theta is not None else pz_rel_theta
            sm_log_pz_load = self.ema_log_pz_load if self.ema_log_pz_load is not None else raw_log_pz_load
            sm_log_t7_att_betaH = self.ema_log_t7_att_betaH if self.ema_log_t7_att_betaH is not None else raw_log_t7_att_betaH

            att_pct = self._zscore_to_pct(smoothed_att, self.att_mean, self.att_std)
            load_pct = self._zscore_to_pct(smoothed_load, self.load_mean, self.load_std)

            if self.baseline_source in ("CALIBRATED_20S", "REST_1_AUTO", "REST_1_GAMMA_ONLY"):
                z_af3 = (sm_lg_af3 - self.lg_af3_mean) / max(self.lg_af3_std, MIN_LOG_STD)
                z_af4 = (sm_lg_af4 - self.lg_af4_mean) / max(self.lg_af4_std, MIN_LOG_STD)
                stillness_z = max(-4.0, min(4.0, -0.5 * (z_af3 + z_af4)))
                stillness_pct = self._zscore_to_pct(stillness_z, 0.0, 1.0)
            else:
                stillness_z = 0.0
                stillness_pct = 50.0

            if self.baseline_source in ("CALIBRATED_20S", "REST_1_AUTO"):
                att_log_z = max(-4.0, min(4.0, (math.log1p(max(0.0, smoothed_att)) - self.att_log_mean) / max(self.att_log_std, MIN_LOG_STD)))
                load_log_z = max(-4.0, min(4.0, (math.log1p(max(0.0, smoothed_load)) - self.load_log_mean) / max(self.load_log_std, MIN_LOG_STD)))
                att_log_pct = self._zscore_to_pct(att_log_z, 0.0, 1.0)
                load_log_pct = self._zscore_to_pct(load_log_z, 0.0, 1.0)
            else:
                att_log_z = 0.0
                load_log_z = 0.0
                att_log_pct = 50.0
                load_log_pct = 50.0

            def _clamp01(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
                return max(lo, min(hi, v))

            if self.baseline_source in ("CALIBRATED_20S", "REST_1_AUTO"):
                pz_alpha_log_z = max(-4.0, min(4.0, (sm_log_pz_alpha - self.pz_log_alpha_mean) / max(self.pz_log_alpha_std, MIN_LOG_STD)))
                pz_rel_theta_z = max(-4.0, min(4.0, (sm_pz_rel_theta - self.pz_rel_theta_mean) / max(self.pz_rel_theta_std, MIN_REL_THETA_STD)))
                # Legacy v1 combo retained in telemetry for cross-version comparison
                pz_focus_combo_z = max(-4.0, min(4.0, 0.5 * (-pz_alpha_log_z) + 0.5 * pz_rel_theta_z))
                # v2 Attention: pure -z(log1p(Pz/alpha)) — cleaner lapse detection & decoupled from load
                att_v2_z = max(-4.0, min(4.0, -pz_alpha_log_z))
                # v2 Cognitive Load: 0.5*(-z(log1p(T7/att_betaH))) + 0.5*z(Pz/rel_theta),
                # auto-falling back to z(Pz/rel_theta) when T7 lacks baseline or fails EMG/contact gate
                if self.t7_baseline_ready and t7_usable:
                    t7_att_betaH_log_z = max(-4.0, min(4.0, (sm_log_t7_att_betaH - self.t7_log_att_betaH_mean) / max(self.t7_log_att_betaH_std, MIN_LOG_STD)))
                    pz_load_log_z = max(-4.0, min(4.0, 0.5 * (-t7_att_betaH_log_z) + 0.5 * pz_rel_theta_z))
                    load_v2_source = "T7+Pz"
                else:
                    t7_att_betaH_log_z = 0.0
                    pz_load_log_z = pz_rel_theta_z
                    load_v2_source = "Pz_fallback"
                # Calibrated mappings: rest ~0.52 att / ~0.38 load; active play ~0.74-0.85 att / ~0.52-0.64 load
                game_attention = _clamp01(0.52 + 0.22 * att_v2_z, 0.05, 0.98)
                game_cognitive_load = _clamp01(0.38 + 0.20 * pz_load_log_z, 0.05, 0.95)
            else:
                pz_alpha_log_z = 0.0
                pz_rel_theta_z = 0.0
                pz_focus_combo_z = 0.0
                t7_att_betaH_log_z = 0.0
                pz_load_log_z = 0.0
                att_v2_z = 0.0
                load_v2_source = "uncalibrated"
                game_attention = _clamp01(0.82 - 0.20 * sm_log_pz_alpha, 0.20, 0.88)
                game_cognitive_load = _clamp01(0.20 + 0.80 * sm_pz_rel_theta, 0.15, 0.85)

            if not pz_is_frozen:
                if self.ema_pz_load_slow is None:
                    self.ema_pz_load_slow = pz_load_log_z
                    self.ema_pz_focus_slow = att_v2_z
                else:
                    self.ema_pz_load_slow = SLOW_FATIGUE_EMA_ALPHA * pz_load_log_z + (1.0 - SLOW_FATIGUE_EMA_ALPHA) * self.ema_pz_load_slow
                    self.ema_pz_focus_slow = SLOW_FATIGUE_EMA_ALPHA * att_v2_z + (1.0 - SLOW_FATIGUE_EMA_ALPHA) * self.ema_pz_focus_slow

            slow_load_z = self.ema_pz_load_slow if self.ema_pz_load_slow is not None else 0.0
            slow_focus_z = self.ema_pz_focus_slow if self.ema_pz_focus_slow is not None else 0.0
            # Cap EEG fatigue contribution at 0.55 so only sustained drift + real HIT errors reach Safe Dock (>=0.80)
            game_fatigue_eeg = _clamp01(0.10 + 0.15 * max(0.0, slow_load_z) + 0.12 * max(0.0, -slow_focus_z), 0.0, 0.55)

            # Relaxation: AF3/AF4 stillness when clean; penalize acute facial/jaw EMG; hold during normal blinks
            is_hard_emg = artifact_status.startswith(("EMG /", "EMG ("))
            is_blink = "BLINK" in artifact_status
            if is_blink and not is_hard_emg:
                game_relaxation = self._last_game_relaxation
            else:
                base_relax = _clamp01(0.68 + 0.12 * stillness_z, 0.20, 0.95) if self.baseline_source != "NONE" else 0.65
                if is_hard_emg:
                    base_relax = max(0.10, base_relax - 0.35)
                elif has_temporal_emg_warn:
                    base_relax = min(0.55, max(0.15, base_relax - 0.20))
                game_relaxation = base_relax
                self._last_game_relaxation = game_relaxation

            self.last_state = MetricState(
                raw_attention=smoothed_att,
                raw_cog_load=smoothed_load,
                attention_pct=att_pct,
                cog_load_pct=load_pct,
                attention_level=self._classify_level(att_pct),
                cog_load_level=self._classify_level(load_pct),
                artifact_status=artifact_status,
                is_frozen=is_frozen,
                pz_artifact_status=pz_artifact_status,
                pz_is_frozen=pz_is_frozen,
                is_calibrating=self.is_calibrating,
                calibration_progress=cal_progress,
                calibrated=self.calibrated,
                raw_log_gamma=0.5 * (sm_lg_af3 + sm_lg_af4),
                stillness_z=stillness_z,
                stillness_pct=stillness_pct,
                stillness_level=self._classify_level(stillness_pct),
                att_log_z=att_log_z,
                att_log_pct=att_log_pct,
                load_log_z=load_log_z,
                load_log_pct=load_log_pct,
                betaH_gamma_af34=sm_bH_g,
                baseline_source=self.baseline_source,
                pz_alpha=pz_alpha,
                pz_theta=pz_theta,
                pz_rel_theta=pz_rel_theta,
                pz_load_ta=pz_load_ta,
                pz_alpha_log_z=pz_alpha_log_z,
                pz_rel_theta_z=pz_rel_theta_z,
                pz_focus_combo_z=pz_focus_combo_z,
                pz_load_log_z=pz_load_log_z,
                t7_att_betaH=t7_att_betaH,
                t7_att_betaH_log_z=t7_att_betaH_log_z,
                t7_is_frozen=t7_is_frozen,
                load_v2_source=load_v2_source,
                game_attention=game_attention,
                game_relaxation=game_relaxation,
                game_cognitive_load=game_cognitive_load,
                game_fatigue_eeg=game_fatigue_eeg,
            )
            return self.last_state

    def _finalize_calibration(self) -> None:
        self.is_calibrating = False
        if len(self._cal_att_samples) >= 5 or len(self._cal_log_pz_alpha_samples) >= 5:
            self._apply_baseline_stats(
                att_samples=self._cal_att_samples,
                load_samples=self._cal_load_samples,
                lg_af3_samples=self._cal_lg_af3_samples,
                lg_af4_samples=self._cal_lg_af4_samples,
                theta_samples=self._cal_theta_samples,
                emg_samples=self._cal_emg_samples,
                temporal_emg_samples=self._cal_temporal_emg_samples,
                pz_log_alpha_samples=self._cal_log_pz_alpha_samples,
                pz_rel_theta_samples=self._cal_pz_rel_theta_samples,
                pz_log_load_samples=self._cal_log_pz_load_samples,
                t7_log_att_betaH_samples=self._cal_log_t7_att_betaH_samples,
                pz_theta_samples=self._cal_pz_theta_samples,
                source="CALIBRATED_20S",
            )


def apply_fac_gating(
    processor: EEGSignalProcessor,
    fac_vals: List[Any],
    fac_index_map: Dict[str, int],
) -> None:
    """Apply blink and high-intensity facial EMG gating from a Cortex `fac` packet."""
    if not fac_index_map or not isinstance(fac_vals, list):
        return

    def _fac_str(key: str) -> str:
        idx = fac_index_map.get(key)
        if idx is not None and idx < len(fac_vals):
            return str(fac_vals[idx]).strip().lower()
        return ""

    def _fac_float(key: str) -> float:
        idx = fac_index_map.get(key)
        if idx is not None and idx < len(fac_vals):
            try:
                val = float(fac_vals[idx])
                return val if math.isfinite(val) else 0.0
            except (TypeError, ValueError):
                return 0.0
        return 0.0

    eye_act = _fac_str("eyeAct")
    u_act = _fac_str("uAct")
    l_act = _fac_str("lAct")
    u_pow = _fac_float("uPow")
    l_pow = _fac_float("lPow")

    # Hard-freeze only on blinks/winks or strong high-intensity facial EMG;
    # Cortex continuously emits low-power 'frown' during neutral screen gaze,
    # so treat high-power 'frown' as a non-freezing warning and rely on
    # pow-based EMG proxy spikes for true frontal/temporal muscle artifacts.
    if "blink" in eye_act or "wink" in eye_act:
        processor.trigger_facial_artifact("BLINK (fac)", BLINK_FREEZE_SEC)
    elif l_act in ("clench", "laugh", "smirk", "smile") and l_pow >= FAC_EMG_POWER_THRESH:
        processor.trigger_facial_artifact(f"EMG ({l_act})", EMG_FREEZE_SEC)
    elif u_act == "surprise" and u_pow >= FAC_EMG_POWER_THRESH:
        processor.trigger_facial_artifact(f"EMG ({u_act})", EMG_FREEZE_SEC)
    elif u_act == "frown" and u_pow >= FAC_FROWN_WARN_THRESH:
        processor.note_soft_artifact("FAC (frown)", EMG_FREEZE_SEC)


# ==============================================================================
# Thread-Safe Labeled CSV Recorder
# ==============================================================================

class ExperimentRecorder:
    """
    Records every incoming `pow` packet with all 25 band-power features,
    current experiment phase label, artifact state, and SART behavioral events.
    """

    CSV_HEADER = [
        "timestamp_iso",
        "elapsed_sec",
        "phase_label",
        "phase_elapsed_sec",
        "is_task_active",
        "sart_digit",
        "sart_event",
        "sart_rt_ms",
        "artifact_status",
        "is_frozen",
        "att_raw",
        "att_pct",
        "load_raw",
        "load_pct",
    ] + POW_FEATURE_COLS + [
        "stillness_z",
        "stillness_pct",
        "att_log_z",
        "load_log_z",
        "betaH_gamma_af34",
    ]

    def __init__(self, logger: logging.Logger) -> None:
        self._lock = threading.Lock()
        self.logger = logger
        self._file: Optional[TextIO] = None
        self._writer: Optional[Any] = None
        self.is_recording: bool = False
        self.file_path: Optional[Path] = None
        self.record_start_time: float = 0.0
        self.row_count: int = 0

        # Current task / phase labeling state
        self.phase_label: str = "IDLE"
        self.is_task_active: int = 0
        self.phase_start_time: float = time.monotonic()

        # Pending SART behavioral marker (attached to the next incoming pow row)
        self._sart_digit: str = ""
        self._pending_sart_event: str = ""
        self._pending_sart_rt_ms: str = ""

    def start_recording(self, prefix: str = "eeg_benchmark") -> Path:
        with self._lock:
            if self.is_recording and self.file_path is not None:
                return self.file_path

            ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
            path = APP_DIR / f"{prefix}_{ts}.csv"
            self._file = path.open("w", newline="", encoding="utf-8")
            self._writer = csv.writer(self._file)
            self._writer.writerow(self.CSV_HEADER)
            self._file.flush()

            self.file_path = path
            self.is_recording = True
            self.record_start_time = time.monotonic()
            self.row_count = 0
            self.logger.info("CSV recording started -> %s", path.name)
            return path

    def stop_recording(self) -> Tuple[Optional[Path], int]:
        with self._lock:
            if not self.is_recording:
                return None, 0
            path = self.file_path
            count = self.row_count
            try:
                if self._file is not None:
                    self._file.flush()
                    self._file.close()
            except OSError as exc:
                self.logger.warning("Error closing CSV file: %s", exc)
            finally:
                self._file = None
                self._writer = None
                self.is_recording = False
            self.logger.info("CSV recording stopped -> %s (%d rows saved)", path.name if path else "N/A", count)
            return path, count

    def set_phase(self, label: str, is_task_active: bool) -> None:
        with self._lock:
            self.phase_label = label
            self.is_task_active = 1 if is_task_active else 0
            self.phase_start_time = time.monotonic()
            if label != "SART":
                self._sart_digit = ""
            self.logger.info("Experiment phase -> %s (is_task_active=%d)", label, self.is_task_active)

    def set_sart_digit(self, digit: Optional[int]) -> None:
        with self._lock:
            self._sart_digit = str(digit) if digit is not None else ""

    def record_sart_event(self, event_name: str, rt_ms: Optional[float] = None) -> None:
        with self._lock:
            self._pending_sart_event = event_name
            self._pending_sart_rt_ms = f"{rt_ms:.1f}" if rt_ms is not None else ""

    def log_pow_sample(self, band_map: Dict[str, float], state: MetricState) -> None:
        with self._lock:
            if not self.is_recording or self._writer is None or self._file is None:
                return
            now = time.monotonic()
            row = [
                datetime.datetime.now().isoformat(timespec="milliseconds"),
                f"{now - self.record_start_time:.3f}",
                self.phase_label,
                f"{now - self.phase_start_time:.3f}",
                self.is_task_active,
                self._sart_digit,
                self._pending_sart_event,
                self._pending_sart_rt_ms,
                state.artifact_status,
                1 if state.is_frozen else 0,
                f"{state.raw_attention:.6f}",
                f"{state.attention_pct:.2f}",
                f"{state.raw_cog_load:.6f}",
                f"{state.cog_load_pct:.2f}",
            ] + [f"{band_map.get(col, 0.0):.6f}" for col in POW_FEATURE_COLS] + [
                f"{state.stillness_z:.4f}",
                f"{state.stillness_pct:.2f}",
                f"{state.att_log_z:.4f}",
                f"{state.load_log_z:.4f}",
                f"{state.betaH_gamma_af34:.4f}",
            ]

            self._writer.writerow(row)
            self.row_count += 1

            # Clear one-shot behavioral event after logging
            self._pending_sart_event = ""
            self._pending_sart_rt_ms = ""

            if self.row_count % 8 == 0:
                self._file.flush()


# ==============================================================================
# Cortex API Background Worker
# ==============================================================================

def build_game_bridge_payload(band_map: Dict[str, float], state: MetricState, phase_label: str = "LIVE") -> Dict[str, Any]:
    """Serialize one EMOTIV Insight sample for the Space Focus browser WebSocket client."""
    return {
        "type": "eeg_sample",
        "timestamp_iso": datetime.datetime.now().isoformat(timespec="milliseconds"),
        "phase_label": phase_label,
        "artifact_status": state.artifact_status,
        "is_frozen": bool(state.is_frozen),
        "pz_artifact_status": state.pz_artifact_status,
        "pz_is_frozen": bool(state.pz_is_frozen),
        "calibrated": bool(state.calibrated),
        "is_calibrating": bool(state.is_calibrating),
        "cal_progress": round(state.calibration_progress, 1),
        "baseline_source": state.baseline_source,
        "game_params": {
            "attention": round(state.game_attention, 4),
            "relaxation": round(state.game_relaxation, 4),
            "cognitiveLoad": round(state.game_cognitive_load, 4),
            "fatigue_eeg": round(state.game_fatigue_eeg, 4),
            "distraction_source": "GAME",
        },
        "metrics": {
            "pz_alpha": round(state.pz_alpha, 4),
            "pz_theta": round(state.pz_theta, 4),
            "pz_rel_theta": round(state.pz_rel_theta, 4),
            "pz_load_ta": round(state.pz_load_ta, 4),
            "pz_alpha_log_z": round(state.pz_alpha_log_z, 4),
            "pz_rel_theta_z": round(state.pz_rel_theta_z, 4),
            "pz_focus_combo_z": round(state.pz_focus_combo_z, 4),
            "pz_load_log_z": round(state.pz_load_log_z, 4),
            "t7_att_betaH": round(state.t7_att_betaH, 4),
            "t7_att_betaH_log_z": round(state.t7_att_betaH_log_z, 4),
            "t7_is_frozen": bool(state.t7_is_frozen),
            "load_v2_source": state.load_v2_source,
            "formula_version": "v2",
            "stillness_z": round(state.stillness_z, 4),
            "betaH_gamma_af34": round(state.betaH_gamma_af34, 4),
            "att_log_z": round(state.att_log_z, 4),
            "load_log_z": round(state.load_log_z, 4),
        },
        "bands": {col: round(float(band_map.get(col, 0.0)), 4) for col in POW_FEATURE_COLS},
    }


class CortexWorker(threading.Thread):
    def __init__(
        self,
        processor: EEGSignalProcessor,
        recorder: ExperimentRecorder,
        ui_queue: "queue.Queue[Tuple[str, Any]]",
        logger: logging.Logger,
        redaction_filter: CredentialRedactionFilter,
        ws_bridge: Optional[SpaceFocusWSBridge] = None,
    ) -> None:
        super().__init__(name="CortexWorker", daemon=True)
        self.processor = processor
        self.recorder = recorder
        self.ui_queue = ui_queue
        self.logger = logger
        self.redaction_filter = redaction_filter
        self.ws_bridge = ws_bridge

        self.stop_event = threading.Event()
        self.ws: Optional[websocket.WebSocket] = None
        self.cortex_token: Optional[str] = None
        self.session_id: Optional[str] = None
        self.subscribed_streams: List[str] = []
        self._req_id: int = 0

    def request_stop(self) -> None:
        self.stop_event.set()

    def _emit_ui(self, event_type: str, payload: Any) -> None:
        try:
            self.ui_queue.put_nowait((event_type, payload))
        except queue.Full:
            pass

    def _set_stage(self, status_text: str, state_color: str = "#1f6aa5") -> None:
        self.logger.info(status_text)
        self._emit_ui("status", (status_text, state_color))

    def _report_failure(
        self,
        stage: str,
        error_code: Optional[int],
        original_message: str,
        explanation: str,
        action: str,
    ) -> None:
        report = format_diagnostic_report(
            stage=stage,
            error_code=error_code,
            original_message=original_message,
            explanation=explanation,
            action=action,
        )
        self.logger.error("Connection workflow failed:\n%s", report)
        code_tag = f" (Error {error_code})" if error_code is not None else ""
        self._emit_ui("error", (f"Failed at {stage}{code_tag}: {explanation}", report))

    def _send_rpc(self, stage: str, method: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        if self.ws is None:
            raise RuntimeError(f"WebSocket is not open during {stage}.")

        self._req_id += 1
        req_id = self._req_id
        payload = {
            "id": req_id,
            "jsonrpc": "2.0",
            "method": method,
            "params": params or {},
        }
        self.ws.send(json.dumps(payload))

        deadline = time.monotonic() + RPC_TIMEOUT_SEC
        while not self.stop_event.is_set():
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise websocket.WebSocketTimeoutException(
                    f"Timed out waiting for '{method}' response after {RPC_TIMEOUT_SEC:.0f}s."
                )
            self.ws.settimeout(min(remaining, 1.0))
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                continue

            if not raw:
                raise websocket.WebSocketConnectionClosedException(
                    f"WebSocket closed while waiting for '{method}' response."
                )

            try:
                response = json.loads(raw)
            except json.JSONDecodeError as exc:
                self.logger.warning("Malformed JSON received during %s: %s", stage, exc)
                continue

            if response.get("id") == req_id:
                if "error" in response:
                    err = response["error"]
                    raise CortexAPIError(
                        stage=stage,
                        code=err.get("code"),
                        api_message=str(err.get("message", "Unknown Cortex error")),
                    )
                return response.get("result", {})

            if "warning" in response:
                self.logger.warning("Cortex async warning: %s", response["warning"])

        raise InterruptedError("Operation cancelled by user disconnect.")

    def run(self) -> None:
        self._emit_ui("connecting", True)
        current_stage = "Configuration Check"

        try:
            if not CLIENT_ID or not CLIENT_SECRET:
                self._report_failure(
                    stage=current_stage,
                    error_code=None,
                    original_message="EMOTIV_CLIENT_ID or EMOTIV_CLIENT_SECRET is empty.",
                    explanation="Cortex API credentials are missing or .env was not loaded.",
                    action=f"Check {ENV_FILE_PATH} and ensure EMOTIV_CLIENT_ID and EMOTIV_CLIENT_SECRET are set.",
                )
                return

            self.redaction_filter.register_secret(CLIENT_SECRET)

            current_stage = "WebSocket Connection"
            self._set_stage(f"Connecting to Cortex API ({CORTEX_URL})...")
            self.ws = websocket.create_connection(
                CORTEX_URL,
                sslopt={"cert_reqs": ssl.CERT_NONE},
            )
            self._set_stage("WebSocket connected.")

            if self.stop_event.is_set():
                return

            current_stage = "requestAccess"
            self._set_stage("Requesting application access...")
            access_res = self._send_rpc(
                stage=current_stage,
                method="requestAccess",
                params={"clientId": CLIENT_ID, "clientSecret": CLIENT_SECRET},
            )
            if not access_res.get("accessGranted", False):
                self._report_failure(
                    stage=current_stage,
                    error_code=-32001,
                    original_message=str(access_res.get("message", "Access not granted.")),
                    explanation="Application is waiting for approval in EMOTIV Launcher.",
                    action="Open EMOTIV Launcher, click 'Approve', then click Connect again.",
                )
                return
            self._set_stage("Application access granted.")

            if self.stop_event.is_set():
                return

            current_stage = "authorize"
            self._set_stage(f"Authorizing (debit={SESSION_DEBIT})...")
            auth_params: Dict[str, Any] = {
                "clientId": CLIENT_ID,
                "clientSecret": CLIENT_SECRET,
                "debit": SESSION_DEBIT,
            }
            if LICENSE_ID:
                auth_params["license"] = LICENSE_ID

            auth_res = self._send_rpc(stage=current_stage, method="authorize", params=auth_params)
            self.cortex_token = auth_res.get("cortexToken")
            if not self.cortex_token:
                self._report_failure(
                    stage=current_stage,
                    error_code=None,
                    original_message="authorize response missing 'cortexToken'.",
                    explanation="Unexpected authorization response from Cortex.",
                    action="Restart EMOTIV Launcher and verify your credentials.",
                )
                return

            self.redaction_filter.register_secret(self.cortex_token)
            self._set_stage("Authorization successful.")

            if self.stop_event.is_set():
                return

            current_stage = "getLicenseInfo"
            self._set_stage("Checking license...")
            try:
                lic_res = self._send_rpc(
                    stage=current_stage,
                    method="getLicenseInfo",
                    params={"cortexToken": self.cortex_token},
                )
                lic_data = lic_res.get("license") or {}
                local_quota = lic_data.get("localQuota", "unknown")
                lic_name = lic_data.get("licenseName", "unknown")
                scopes = lic_data.get("scopes", [])
                is_online = lic_res.get("isOnline", "unknown")

                self.logger.info(
                    "License info -> name=%s | localQuota=%s | scopes=%s | isOnline=%s",
                    lic_name,
                    local_quota,
                    scopes,
                    is_online,
                )
                self._set_stage(f"Local quota: {local_quota} | License: {lic_name}")
            except CortexAPIError as lic_err:
                self.logger.warning(
                    "getLicenseInfo warning (code %s): %s", lic_err.code, lic_err.api_message
                )

            if self.stop_event.is_set():
                return

            current_stage = "queryHeadsets"
            self._set_stage("Searching for connected headsets...")
            headsets = self._send_rpc(stage=current_stage, method="queryHeadsets")
            if not isinstance(headsets, list):
                headsets = []

            connected = [h for h in headsets if h.get("status") == "connected"]
            if not connected:
                self._report_failure(
                    stage="Headset Selection",
                    error_code=-32004,
                    original_message="No connected headset found.",
                    explanation="Headset is off or not connected inside EMOTIV Launcher.",
                    action="Verify Bluetooth/dongle connection in EMOTIV Launcher and retry.",
                )
                return

            insight_list = [h for h in connected if "INSIGHT" in str(h.get("id", "")).upper()]
            headset_id = str((insight_list[0] if insight_list else connected[0])["id"])
            self._set_stage(f"Headset found: {headset_id}")

            if self.stop_event.is_set():
                return

            current_stage = "createSession"
            self._set_stage(f"Creating session (status='{SESSION_STATUS}')...")
            session_res = self._send_rpc(
                stage=current_stage,
                method="createSession",
                params={
                    "cortexToken": self.cortex_token,
                    "headset": headset_id,
                    "status": SESSION_STATUS,
                },
            )
            self.session_id = session_res.get("id")
            if not self.session_id:
                self._report_failure(
                    stage=current_stage,
                    error_code=None,
                    original_message="createSession response missing 'id'.",
                    explanation="Cortex did not return a session ID.",
                    action="Restart EMOTIV Launcher and retry.",
                )
                return
            self._set_stage(f"Session created: {self.session_id}")

            if self.stop_event.is_set():
                return

            current_stage = "subscribe"
            requested_streams = ["pow", "fac"]
            self._set_stage(f"Subscribing to streams: {requested_streams}...")
            sub_res = self._send_rpc(
                stage=current_stage,
                method="subscribe",
                params={
                    "cortexToken": self.cortex_token,
                    "session": self.session_id,
                    "streams": requested_streams,
                },
            )

            success_list = sub_res.get("success", [])
            failure_list = sub_res.get("failure", [])

            for fail in failure_list:
                self.logger.warning(
                    "Stream failed -> stream=%s code=%s message=%s",
                    fail.get("streamName"),
                    fail.get("code"),
                    fail.get("message"),
                )

            pow_cols: Optional[List[str]] = None
            fac_cols: Optional[List[str]] = None
            self.subscribed_streams = []

            for item in success_list:
                s_name = item.get("streamName")
                if s_name:
                    self.subscribed_streams.append(s_name)
                if s_name == "pow":
                    pow_cols = item.get("cols", [])
                elif s_name == "fac":
                    fac_cols = item.get("cols", [])

            if not pow_cols:
                self._report_failure(
                    stage=current_stage,
                    error_code=-32016,
                    original_message=f"Required 'pow' stream failed: {failure_list}",
                    explanation="Band-power ('pow') stream could not be subscribed.",
                    action="Check headset connection and license scopes in emotiv_debug.log.",
                )
                return

            self.logger.info("Subscribed streams: %s", self.subscribed_streams)
            self._set_stage("Subscription successful.")
            self._set_stage("Receiving EEG data.", state_color="#1e8449")
            self._emit_ui("connected", True)

            current_stage = "Data Streaming"
            self._stream_loop(pow_cols, fac_cols)

        except InterruptedError:
            self.logger.info("Connection stopped by user.")
            self._emit_ui("status", ("Disconnected by user.", "#555555"))

        except CortexAPIError as err:
            explanation, action = diagnose_cortex_error(err)
            self._report_failure(
                stage=err.stage,
                error_code=err.code,
                original_message=err.api_message,
                explanation=explanation,
                action=action,
            )

        except websocket.WebSocketTimeoutException as exc:
            self.logger.exception("WebSocket timeout at stage '%s'.", current_stage)
            self._report_failure(
                stage=current_stage,
                error_code=None,
                original_message=str(exc),
                explanation="Cortex did not respond within the timeout window.",
                action="Check that EMOTIV Launcher is responsive and internet/VPN is working.",
            )

        except websocket.WebSocketConnectionClosedException as exc:
            if not self.stop_event.is_set():
                self.logger.exception("Unexpected WebSocket disconnect at '%s'.", current_stage)
                self._report_failure(
                    stage=current_stage,
                    error_code=None,
                    original_message=str(exc),
                    explanation="WebSocket connection to Cortex closed unexpectedly.",
                    action="Check EMOTIV Launcher and headset battery/connection.",
                )

        except (ConnectionRefusedError, OSError, websocket.WebSocketException, ValueError) as exc:
            self.logger.exception("WebSocket connection error at '%s' (URL=%r).", current_stage, CORTEX_URL)
            self._report_failure(
                stage=current_stage,
                error_code=None,
                original_message=f"{type(exc).__name__}: {exc}",
                explanation=f"Could not connect to Cortex WebSocket at {CORTEX_URL!r}.",
                action="Ensure EMOTIV Launcher is running, verify EMOTIV_CORTEX_URL=wss://localhost:6868, and check proxy/VPN settings.",
            )

        except Exception as exc:
            self.logger.exception("Unhandled exception at stage '%s'.", current_stage)
            self._report_failure(
                stage=current_stage,
                error_code=None,
                original_message=f"{type(exc).__name__}: {exc}",
                explanation="Unexpected application error.",
                action="Inspect full traceback in emotiv_debug.log.",
            )

        finally:
            self._cleanup()
            self._emit_ui("connected", False)
            self._emit_ui("connecting", False)

    def _stream_loop(self, pow_cols: List[str], fac_cols: Optional[List[str]]) -> None:
        assert self.ws is not None
        pow_index_map = {col: idx for idx, col in enumerate(pow_cols)}
        fac_index_map = {col: idx for idx, col in enumerate(fac_cols)} if fac_cols else {}

        expected_pow_len = len(pow_cols)
        last_packet_time = time.monotonic()
        last_summary_time = time.monotonic()
        pow_count = 0
        fac_count = 0
        invalid_count = 0

        while not self.stop_event.is_set():
            self.ws.settimeout(1.0)
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                if time.monotonic() - last_packet_time > STREAM_STALL_TIMEOUT_SEC:
                    raise websocket.WebSocketTimeoutException(
                        f"No EEG data packets received for {STREAM_STALL_TIMEOUT_SEC:.0f}s."
                    )
                continue

            if not raw:
                raise websocket.WebSocketConnectionClosedException("Cortex closed the stream.")

            try:
                msg = json.loads(raw)
            except json.JSONDecodeError as exc:
                invalid_count += 1
                self.logger.warning("Invalid JSON packet: %s", exc)
                continue

            if "warning" in msg:
                self.logger.warning("Cortex stream warning: %s", msg["warning"])
                continue

            if "fac" in msg and fac_index_map:
                fac_vals = msg["fac"]
                if isinstance(fac_vals, list):
                    fac_count += 1
                    last_packet_time = time.monotonic()
                    apply_fac_gating(self.processor, fac_vals, fac_index_map)

            if "pow" in msg:
                pow_vals = msg["pow"]
                if not isinstance(pow_vals, list) or len(pow_vals) < expected_pow_len:
                    invalid_count += 1
                    continue

                band_map: Dict[str, float] = {}
                packet_valid = True
                for col, idx in pow_index_map.items():
                    val = pow_vals[idx]
                    if not isinstance(val, (int, float)) or math.isnan(val) or math.isinf(val):
                        packet_valid = False
                        break
                    band_map[col] = float(val)

                if not packet_valid:
                    invalid_count += 1
                    continue

                pow_count += 1
                last_packet_time = time.monotonic()
                state = self.processor.process_pow(band_map)
                self.recorder.log_pow_sample(band_map, state)
                if self.ws_bridge is not None and (
                    getattr(self.ws_bridge, "always_broadcast", False)
                    or getattr(self.ws_bridge, "client_count", 0) > 0
                ):
                    payload = build_game_bridge_payload(band_map, state, self.recorder.phase_label)
                    self.ws_bridge.broadcast_json(payload)
                self._emit_ui("metrics", state)

                self.logger.debug(
                    "pow #%d | Att=%.1f%% | Load=%.1f%% | Phase=%s | Artifact=%s",
                    pow_count,
                    state.attention_pct,
                    state.cog_load_pct,
                    self.recorder.phase_label,
                    state.artifact_status,
                )

            now = time.monotonic()
            if now - last_summary_time >= PACKET_SUMMARY_INTERVAL_SEC:
                elapsed = now - last_summary_time
                self.logger.info(
                    "Stream summary (%.0fs): pow=%d (%.1f Hz) | fac=%d | invalid=%d | csv_rows=%d",
                    elapsed,
                    pow_count,
                    pow_count / max(elapsed, 1e-3),
                    fac_count,
                    invalid_count,
                    self.recorder.row_count,
                )
                pow_count = 0
                fac_count = 0
                invalid_count = 0
                last_summary_time = now

    def _cleanup(self) -> None:
        self.logger.info("Connection termination initiated. Running session/socket cleanup...")

        if self.ws is not None and self.cortex_token and self.session_id:
            if self.subscribed_streams:
                try:
                    self._req_id += 1
                    self.ws.settimeout(2.0)
                    self.ws.send(json.dumps({
                        "id": self._req_id,
                        "jsonrpc": "2.0",
                        "method": "unsubscribe",
                        "params": {
                            "cortexToken": self.cortex_token,
                            "session": self.session_id,
                            "streams": self.subscribed_streams,
                        },
                    }))
                    self.logger.info("Unsubscribed streams: %s", self.subscribed_streams)
                except Exception as exc:
                    self.logger.debug("Unsubscribe skipped: %s", exc)
                finally:
                    self.subscribed_streams = []

            try:
                self._req_id += 1
                self.ws.settimeout(2.0)
                self.ws.send(json.dumps({
                    "id": self._req_id,
                    "jsonrpc": "2.0",
                    "method": "updateSession",
                    "params": {
                        "cortexToken": self.cortex_token,
                        "session": self.session_id,
                        "status": "close",
                    },
                }))
                self.logger.info("Closed Cortex session (id=%s).", self.session_id)
            except Exception as exc:
                self.logger.debug("updateSession(close) skipped: %s", exc)
            finally:
                self.session_id = None

        if self.ws is not None:
            try:
                self.ws.close()
                self.logger.info("WebSocket closed cleanly.")
            except Exception as exc:
                self.logger.debug("WebSocket close error: %s", exc)
            finally:
                self.ws = None

        self.logger.info("Disconnection and cleanup completed.")


# ==============================================================================
# Tkinter GUI Application (Monitor + Diagnostics + Benchmark Task Runner)
# ==============================================================================

class EmotivMonitorApp:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title("EMOTIV Insight Monitor — Attention, Cognitive Load & Benchmark")
        self.root.geometry("940x840")
        self.root.minsize(820, 720)

        self.log_queue: "queue.Queue[Tuple[str, str]]" = queue.Queue(maxsize=2000)
        self.ui_queue: "queue.Queue[Tuple[str, Any]]" = queue.Queue(maxsize=500)

        self.logger, self.redaction_filter = setup_logging(self.log_queue)
        self.processor = EEGSignalProcessor()
        self.recorder = ExperimentRecorder(self.logger)
        self.worker: Optional[CortexWorker] = None
        self.is_connected: bool = False
        self.is_connecting: bool = False
        self.ws_bridge = SpaceFocusWSBridge(
            host=WS_BRIDGE_HOST,
            port=WS_BRIDGE_PORT,
            logger=self.logger,
            on_command=self._handle_bridge_command,
        )

        self.att_channel_vars: Dict[str, tk.BooleanVar] = {}
        self.load_channel_vars: Dict[str, tk.BooleanVar] = {}

        # Benchmark Task / SART state
        self._protocol_queue: List[Tuple[str, str, int]] = []  # (label, task_type, duration_sec)
        self._active_task_type: Optional[str] = None
        self._current_phase_label: str = "IDLE"
        self._phase_end_time: float = 0.0
        self._task_timer_id: Optional[str] = None
        self._sart_after_id: Optional[str] = None
        self._auto_stop_csv_on_protocol_end: bool = False
        self._show_hud_badge: bool = False
        self._hud_badge: Optional[tk.Toplevel] = None
        self._hud_badge_lbl: Optional[tk.Label] = None
        self._last_stillness_z: float = 0.0
        self._last_baseline_source: str = "NONE"

        self._sart_current_digit: Optional[int] = None
        self._sart_trial_onset: float = 0.0
        self._sart_responded: bool = False
        self._sart_hits: int = 0
        self._sart_comm_errors: int = 0  # Pressed Space on 3
        self._sart_omiss_errors: int = 0  # Missed Space on non-3
        self._sart_rts: List[float] = []

        self._build_ui()
        self.root.bind("<KeyPress-space>", self._on_space_pressed)
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

        self.logger.info("=" * 60)
        self.logger.info("Application startup (Python %s, OS: %s)", platform.python_version(), platform.platform())
        self.logger.info(
            "Config -> CORTEX_URL=%s | SESSION_DEBIT=%d | SESSION_STATUS=%s | CLIENT_ID=%s",
            CORTEX_URL,
            SESSION_DEBIT,
            SESSION_STATUS,
            "configured" if CLIENT_ID else "MISSING",
        )
        self.ws_bridge.start()
        self._poll_queues()

    def _build_ui(self) -> None:
        main_frame = ttk.Frame(self.root, padding=10)
        main_frame.pack(fill=tk.BOTH, expand=True)

        # --- Persistent Top Bar: Connection, Calibration, CSV Status ---
        ctrl_frame = ttk.LabelFrame(main_frame, text="Connection, Calibration & Recording", padding=8)
        ctrl_frame.pack(fill=tk.X, pady=(0, 8))

        btn_row = ttk.Frame(ctrl_frame)
        btn_row.pack(fill=tk.X)

        self.connect_btn = ttk.Button(btn_row, text="Connect", command=self.connect)
        self.connect_btn.pack(side=tk.LEFT, padx=(0, 6))

        self.disconnect_btn = ttk.Button(btn_row, text="Disconnect", command=self.disconnect, state=tk.DISABLED)
        self.disconnect_btn.pack(side=tk.LEFT, padx=(0, 10))

        self.calibrate_btn = ttk.Button(
            btn_row,
            text=f"Calibrate ({int(CALIBRATION_DURATION_SEC)}s)",
            command=self.start_calibration,
            state=tk.DISABLED,
        )
        self.calibrate_btn.pack(side=tk.LEFT, padx=(0, 10))

        self.rec_btn = ttk.Button(btn_row, text="Start CSV Recording", command=self.toggle_csv_recording)
        self.rec_btn.pack(side=tk.LEFT, padx=(0, 10))

        self.rec_status_lbl = ttk.Label(btn_row, text="CSV: OFF", font=("Segoe UI", 9, "bold"), foreground="#666666")
        self.rec_status_lbl.pack(side=tk.LEFT, padx=(0, 10))

        self.bridge_lbl = ttk.Label(
            btn_row,
            text=f"Game WS: :{WS_BRIDGE_PORT} (0)",
            font=("Segoe UI", 8, "bold"),
            foreground="#1f6aa5",
        )
        self.bridge_lbl.pack(side=tk.LEFT, padx=(0, 8))

        self.artifact_lbl = ttk.Label(btn_row, text="Signal: IDLE", font=("Segoe UI", 9, "bold"), foreground="#555555")
        self.artifact_lbl.pack(side=tk.RIGHT)

        self.status_lbl = ttk.Label(
            ctrl_frame,
            text="Status: Idle — Click Connect to start.",
            font=("Segoe UI", 9),
            foreground="#333333",
            wraplength=880,
            justify=tk.LEFT,
        )
        self.status_lbl.pack(fill=tk.X, pady=(6, 0))

        self.cal_bar = ttk.Progressbar(ctrl_frame, mode="determinate", maximum=100)
        self.cal_bar.pack(fill=tk.X, pady=(4, 0))

        # --- Notebook Tabs ---
        self.notebook = ttk.Notebook(main_frame)
        self.notebook.pack(fill=tk.BOTH, expand=True)

        self.tab_monitor = ttk.Frame(self.notebook, padding=8)
        self.tab_benchmark = ttk.Frame(self.notebook, padding=8)
        self.notebook.add(self.tab_monitor, text="  Live Monitor & Diagnostics  ")
        self.notebook.add(self.tab_benchmark, text="  Attention Benchmark (SART / Serial-7)  ")

        self._build_monitor_tab()
        self._build_benchmark_tab()

    def _build_monitor_tab(self) -> None:
        # Metrics
        metrics_frame = ttk.LabelFrame(
            self.tab_monitor,
            text="Experimental Indicators (Non-Clinical Band-Power Ratios)",
            padding=10,
        )
        metrics_frame.pack(fill=tk.X, pady=(0, 8))

        att_hdr = ttk.Frame(metrics_frame)
        att_hdr.pack(fill=tk.X)
        ttk.Label(att_hdr, text="Attention  [BetaL / (Theta + Alpha)]", font=("Segoe UI", 10, "bold")).pack(side=tk.LEFT)
        self.att_val_lbl = ttk.Label(att_hdr, text="MEDIUM (50.0%)", font=("Segoe UI", 10, "bold"), foreground="#1f6aa5")
        self.att_val_lbl.pack(side=tk.RIGHT)

        self.att_bar = ttk.Progressbar(metrics_frame, mode="determinate", maximum=100)
        self.att_bar.pack(fill=tk.X, pady=(3, 10))

        load_hdr = ttk.Frame(metrics_frame)
        load_hdr.pack(fill=tk.X)
        ttk.Label(load_hdr, text="Cognitive Load  [Theta / Alpha]", font=("Segoe UI", 10, "bold")).pack(side=tk.LEFT)
        self.load_val_lbl = ttk.Label(load_hdr, text="MEDIUM (50.0%)", font=("Segoe UI", 10, "bold"), foreground="#8e44ad")
        self.load_val_lbl.pack(side=tk.RIGHT)

        self.load_bar = ttk.Progressbar(metrics_frame, mode="determinate", maximum=100)
        self.load_bar.pack(fill=tk.X, pady=(3, 10))

        still_hdr = ttk.Frame(metrics_frame)
        still_hdr.pack(fill=tk.X)
        ttk.Label(
            still_hdr,
            text="Calm Focus / Stillness  [-z(log Gamma), AF3+AF4 vs REST_1]",
            font=("Segoe UI", 10, "bold"),
        ).pack(side=tk.LEFT)
        self.stillness_val_lbl = ttk.Label(
            still_hdr,
            text="WAIT BASELINE (50.0%)",
            font=("Segoe UI", 10, "bold"),
            foreground="#16a085",
        )
        self.stillness_val_lbl.pack(side=tk.RIGHT)

        self.stillness_bar = ttk.Progressbar(metrics_frame, mode="determinate", maximum=100)
        self.stillness_bar.pack(fill=tk.X, pady=(3, 6))

        self.baseline_lbl = ttk.Label(
            metrics_frame,
            text="Baseline (log1p Z-score): NONE — Click 'Calibrate (20s)' or run a protocol with REST_1.",
            font=("Segoe UI", 8),
            foreground="#555555",
        )
        self.baseline_lbl.pack(anchor=tk.W)

        # Electrodes
        elec_frame = ttk.LabelFrame(self.tab_monitor, text="Electrode Selection (EMOTIV Insight 5-Channel)", padding=8)
        elec_frame.pack(fill=tk.X, pady=(0, 8))

        att_ch_row = ttk.Frame(elec_frame)
        att_ch_row.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(att_ch_row, text="Attention Electrodes:", width=22).pack(side=tk.LEFT)
        for ch in INSIGHT_CHANNELS:
            var = tk.BooleanVar(value=(ch in ("AF3", "AF4", "Pz")))
            self.att_channel_vars[ch] = var
            ttk.Checkbutton(att_ch_row, text=ch, variable=var, command=self._update_channels).pack(side=tk.LEFT, padx=6)

        load_ch_row = ttk.Frame(elec_frame)
        load_ch_row.pack(fill=tk.X)
        ttk.Label(load_ch_row, text="Cognitive Load Electrodes:", width=22).pack(side=tk.LEFT)
        for ch in INSIGHT_CHANNELS:
            var = tk.BooleanVar(value=(ch in ("AF3", "AF4", "Pz")))
            self.load_channel_vars[ch] = var
            ttk.Checkbutton(load_ch_row, text=ch, variable=var, command=self._update_channels).pack(side=tk.LEFT, padx=6)

        # Live Debug Console
        debug_frame = ttk.LabelFrame(self.tab_monitor, text="Debug / Connection Diagnostics Console", padding=8)
        debug_frame.pack(fill=tk.BOTH, expand=True)

        debug_toolbar = ttk.Frame(debug_frame)
        debug_toolbar.pack(fill=tk.X, pady=(0, 6))

        ttk.Button(debug_toolbar, text="Clear Logs", command=self.clear_logs).pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(debug_toolbar, text="Copy Selected", command=self.copy_selected_logs).pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(debug_toolbar, text="Open Log/CSV Folder", command=self.open_log_folder).pack(side=tk.LEFT)

        ttk.Label(debug_toolbar, text=f"Log: {LOG_FILE_PATH.name}", foreground="#666666", font=("Segoe UI", 8)).pack(side=tk.RIGHT)

        self.log_text = scrolledtext.ScrolledText(
            debug_frame,
            height=12,
            wrap=tk.WORD,
            font=("Consolas", 9),
            bg="#1e1e1e",
            fg="#dcdcdc",
            insertbackground="#ffffff",
            state=tk.DISABLED,
        )
        self.log_text.pack(fill=tk.BOTH, expand=True)

        self.log_text.tag_configure("DEBUG", foreground="#9e9e9e")
        self.log_text.tag_configure("INFO", foreground="#d4d4d4")
        self.log_text.tag_configure("WARNING", foreground="#f1c40f")
        self.log_text.tag_configure("ERROR", foreground="#ff6b6b", font=("Consolas", 9, "bold"))
        self.log_text.tag_configure("CRITICAL", foreground="#ff4d4d", font=("Consolas", 9, "bold"))

    def _build_benchmark_tab(self) -> None:
        # Protocol controls
        proto_frame = ttk.LabelFrame(
            self.tab_benchmark,
            text="Labeled Benchmark Protocol (Auto-Records All 25 Band-Power Features to CSV)",
            padding=8,
        )
        proto_frame.pack(fill=tk.X, pady=(0, 8))

        row1 = ttk.Frame(proto_frame)
        row1.pack(fill=tk.X, pady=(0, 6))

        self.start_proto_btn = ttk.Button(
            row1,
            text="Run Full Protocol (REST -> SART -> REST -> SERIAL-7)",
            command=self.start_full_protocol,
        )
        self.start_proto_btn.pack(side=tk.LEFT, padx=(0, 6))

        self.start_game_btn = ttk.Button(
            row1,
            text=f"Record Space Focus (REST_1 -> GAMEPLAY {DEFAULT_GAMEPLAY_SEC}s -> REST_2)",
            command=self.start_spacefocus_protocol,
        )
        self.start_game_btn.pack(side=tk.LEFT, padx=(0, 6))

        self.stop_task_btn = ttk.Button(row1, text="Stop Task", command=self.stop_benchmark_task, state=tk.DISABLED)
        self.stop_task_btn.pack(side=tk.LEFT, padx=(0, 10))

        self.auto_csv_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(row1, text="Auto-record CSV", variable=self.auto_csv_var).pack(side=tk.LEFT)

        row2 = ttk.Frame(proto_frame)
        row2.pack(fill=tk.X)
        ttk.Label(row2, text="Single Block:").pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(row2, text=f"REST ({DEFAULT_REST_SEC}s)", command=lambda: self.start_single_block("REST_1", "REST", DEFAULT_REST_SEC)).pack(side=tk.LEFT, padx=3)
        ttk.Button(row2, text=f"SART ({DEFAULT_SART_SEC}s)", command=lambda: self.start_single_block("SART", "SART", DEFAULT_SART_SEC)).pack(side=tk.LEFT, padx=3)
        ttk.Button(row2, text=f"SERIAL-7 ({DEFAULT_SERIAL7_SEC}s)", command=lambda: self.start_single_block("SERIAL_7", "SERIAL_7", DEFAULT_SERIAL7_SEC)).pack(side=tk.LEFT, padx=3)
        ttk.Button(row2, text=f"GAMEPLAY ({DEFAULT_GAMEPLAY_SEC}s)", command=lambda: self.start_single_block("GAMEPLAY", "GAMEPLAY", DEFAULT_GAMEPLAY_SEC)).pack(side=tk.LEFT, padx=3)

        # Phase header & countdown
        info_row = ttk.Frame(self.tab_benchmark)
        info_row.pack(fill=tk.X, pady=(4, 6))

        self.phase_lbl = ttk.Label(info_row, text="Current Phase: IDLE", font=("Segoe UI", 12, "bold"), foreground="#1f6aa5")
        self.phase_lbl.pack(side=tk.LEFT)

        self.timer_lbl = ttk.Label(info_row, text="Remaining: 00s", font=("Segoe UI", 12, "bold"), foreground="#333333")
        self.timer_lbl.pack(side=tk.RIGHT)

        self.task_instr_lbl = ttk.Label(
            self.tab_benchmark,
            text=(
                "Instructions: Connect the headset first, then run Full Protocol or Record Space Focus. "
                "REST_1 automatically builds the session log1p Z-score baseline (-z(log Gamma) & logZ ratios). "
                "During SART, press SPACE for every digit EXCEPT '3'. During SERIAL-7, silently subtract 7. "
                "During Space Focus mode, a beep cues switching to the browser game (WASD / Arrows) and returning for REST_2."
            ),
            font=("Segoe UI", 9),
            foreground="#444444",
            wraplength=860,
            justify=tk.LEFT,
        )
        self.task_instr_lbl.pack(fill=tk.X, pady=(0, 8))

        # Big Stimulus Display Canvas
        self.task_canvas = tk.Canvas(
            self.tab_benchmark,
            bg="#121212",
            highlightthickness=2,
            highlightbackground="#333333",
        )
        self.task_canvas.pack(fill=tk.BOTH, expand=True, pady=(0, 8))
        self.canvas_text_id = self.task_canvas.create_text(
            440,
            170,
            text="READY",
            fill="#888888",
            font=("Segoe UI", 48, "bold"),
            justify=tk.CENTER,
        )
        self.canvas_subtext_id = self.task_canvas.create_text(
            440,
            255,
            text="Click 'Run Full Protocol' above to begin",
            fill="#aaaaaa",
            font=("Segoe UI", 13),
            justify=tk.CENTER,
        )
        self.task_canvas.bind("<Configure>", self._recenter_canvas)

        # SART live behavioral metrics footer
        self.sart_stats_lbl = ttk.Label(
            self.tab_benchmark,
            text="SART Stats -> Hits: 0 | Commission Errors (pressed on 3): 0 | Omission Errors: 0 | Avg RT: -- ms",
            font=("Consolas", 9, "bold"),
            foreground="#333333",
        )
        self.sart_stats_lbl.pack(fill=tk.X)

    def _recenter_canvas(self, event: Any) -> None:
        cx = event.width / 2
        cy = event.height / 2
        self.task_canvas.coords(self.canvas_text_id, cx, cy - 25)
        self.task_canvas.coords(self.canvas_subtext_id, cx, cy + 70)

    # --- Benchmark Task & SART Engine ---

    def _reset_sart_stats(self) -> None:
        self._sart_hits = 0
        self._sart_comm_errors = 0
        self._sart_omiss_errors = 0
        self._sart_rts.clear()
        self._update_sart_stats_label()

    def _update_sart_stats_label(self) -> None:
        avg_rt = f"{sum(self._sart_rts) / len(self._sart_rts):.0f}" if self._sart_rts else "--"
        self.sart_stats_lbl.config(
            text=(
                f"SART Stats -> Hits: {self._sart_hits} | "
                f"Commission Errors (pressed on 3): {self._sart_comm_errors} | "
                f"Omission Errors: {self._sart_omiss_errors} | Avg RT: {avg_rt} ms"
            )
        )

    def _beep(self, double: bool = False) -> None:
        try:
            self.root.bell()
            if double:
                self.root.after(220, lambda: self.root.bell())
        except tk.TclError:
            pass

    def _show_floating_badge(self) -> None:
        if self._hud_badge is not None:
            return
        try:
            badge = tk.Toplevel(self.root)
            badge.overrideredirect(True)
            badge.attributes("-topmost", True)
            try:
                badge.attributes("-alpha", 0.90)
            except tk.TclError:
                pass
            badge.configure(bg="#181818", highlightbackground="#16a085", highlightthickness=1)
            sw = badge.winfo_screenwidth()
            badge.geometry(f"+{max(0, sw - 330)}+18")
            lbl = tk.Label(
                badge,
                text="SPACE FOCUS REC",
                font=("Consolas", 10, "bold"),
                bg="#181818",
                fg="#ecf0f1",
                padx=12,
                pady=6,
            )
            lbl.pack()
            self._hud_badge = badge
            self._hud_badge_lbl = lbl
        except tk.TclError:
            self._hud_badge = None
            self._hud_badge_lbl = None

    def _update_floating_badge(self, remaining_sec: int) -> None:
        if self._hud_badge_lbl is None:
            return
        z_str = f"z={self._last_stillness_z:+.2f}" if self._last_baseline_source != "NONE" else "z=--"
        fg = "#2ecc71" if self._active_task_type == "REST" else ("#f1c40f" if self._active_task_type == "PREP_SWITCH" else "#ff7675")
        try:
            self._hud_badge_lbl.config(
                text=f"{self._current_phase_label} | {remaining_sec:02d}s | {z_str}",
                fg=fg,
            )
        except tk.TclError:
            pass

    def _destroy_floating_badge(self) -> None:
        if self._hud_badge is not None:
            try:
                self._hud_badge.destroy()
            except tk.TclError:
                pass
            self._hud_badge = None
            self._hud_badge_lbl = None

    def start_full_protocol(self) -> None:
        if not self.is_connected:
            if not messagebox.askyesno(
                "Headset Not Connected",
                "The headset is not connected yet. Run the task in preview mode without EEG data?",
            ):
                return

        self._protocol_queue = [
            ("REST_1", "REST", DEFAULT_REST_SEC),
            ("SART", "SART", DEFAULT_SART_SEC),
            ("REST_2", "REST", DEFAULT_REST_SEC),
            ("SERIAL_7", "SERIAL_7", DEFAULT_SERIAL7_SEC),
        ]
        self._show_hud_badge = False
        self._auto_stop_csv_on_protocol_end = False
        if self.auto_csv_var.get() and not self.recorder.is_recording:
            self.recorder.start_recording(prefix="eeg_benchmark")
            self._auto_stop_csv_on_protocol_end = True
            self._update_csv_ui()

        self._reset_sart_stats()
        self.start_proto_btn.config(state=tk.DISABLED)
        self.start_game_btn.config(state=tk.DISABLED)
        self.stop_task_btn.config(state=tk.NORMAL)
        self.task_canvas.focus_set()
        self._advance_protocol()

    def start_spacefocus_protocol(self) -> None:
        """Record REST_1 (30s) -> PREP_SWITCH (8s) -> GAMEPLAY (90s) -> REST_2 (30s) for Space Focus."""
        if not self.is_connected:
            if not messagebox.askyesno(
                "Headset Not Connected",
                "The headset is not connected yet. Run Space Focus recording in preview mode without EEG data?",
            ):
                return

        self._protocol_queue = [
            ("REST_1", "REST", DEFAULT_REST_SEC),
            ("PREP_SWITCH", "PREP_SWITCH", GAMEPLAY_PREP_SEC),
            ("GAMEPLAY", "GAMEPLAY", DEFAULT_GAMEPLAY_SEC),
            ("REST_2", "REST", DEFAULT_REST_SEC),
        ]
        self._show_hud_badge = True
        self._auto_stop_csv_on_protocol_end = False
        if self.auto_csv_var.get() and not self.recorder.is_recording:
            self.recorder.start_recording(prefix="eeg_spacefocus")
            self._auto_stop_csv_on_protocol_end = True
            self._update_csv_ui()

        self._show_floating_badge()
        self.start_proto_btn.config(state=tk.DISABLED)
        self.start_game_btn.config(state=tk.DISABLED)
        self.stop_task_btn.config(state=tk.NORMAL)
        self.task_canvas.focus_set()
        self._advance_protocol()

    def start_single_block(self, label: str, task_type: str, duration_sec: int) -> None:
        if not self.is_connected:
            if not messagebox.askyesno(
                "Headset Not Connected",
                "The headset is not connected yet. Run this block in preview mode without EEG data?",
            ):
                return

        self._protocol_queue = [(label, task_type, duration_sec)]
        self._show_hud_badge = (task_type == "GAMEPLAY")
        self._auto_stop_csv_on_protocol_end = False
        if self.auto_csv_var.get() and not self.recorder.is_recording:
            self.recorder.start_recording(prefix=f"eeg_{label.lower()}")
            self._auto_stop_csv_on_protocol_end = True
            self._update_csv_ui()

        if task_type == "SART":
            self._reset_sart_stats()
        if self._show_hud_badge:
            self._show_floating_badge()
        self.start_proto_btn.config(state=tk.DISABLED)
        self.start_game_btn.config(state=tk.DISABLED)
        self.stop_task_btn.config(state=tk.NORMAL)
        self.task_canvas.focus_set()
        self._advance_protocol()

    def _finalize_rest1_if_needed(self) -> None:
        if self._current_phase_label == "REST_1":
            applied, clean_n, gamma_n = self.processor.finalize_rest1_baseline()
            q = self.processor.last_rest1_quality
            if applied:
                if q.get("is_noisy"):
                    msg = (
                        f"REST_1 QUALITY WARNING ({q.get('summary')}) — "
                        "Baseline may be contaminated by smiling/jaw/T8 EMG; re-record REST_1 calmly!"
                    )
                    self.logger.warning(msg)
                    self.status_lbl.config(text=f"Status: {msg}", foreground="#c0392b")
                else:
                    self.logger.info(
                        "REST_1 auto-baseline applied (%s): clean=%d, gamma=%d, emg=%.1f%%, t_emg=%.1f%%",
                        self.processor.baseline_source,
                        clean_n,
                        gamma_n,
                        q.get("emg_pct", 0.0),
                        q.get("temporal_emg_pct", 0.0),
                    )
            else:
                self.logger.warning(
                    "REST_1 auto-baseline skipped (insufficient samples: clean=%d, gamma=%d, %s)",
                    clean_n,
                    gamma_n,
                    q.get("summary", "N/A"),
                )

    def _advance_protocol(self) -> None:
        self._cancel_task_timers()
        prev_label = self._current_phase_label
        prev_type = self._active_task_type
        self._finalize_rest1_if_needed()

        if not self._protocol_queue:
            self._active_task_type = None
            self._current_phase_label = "IDLE"
            self._destroy_floating_badge()
            self.recorder.set_phase("IDLE", is_task_active=False)
            self.phase_lbl.config(text="Current Phase: COMPLETED", foreground="#1e8449")
            self.timer_lbl.config(text="Remaining: 00s")
            self.task_canvas.itemconfig(self.canvas_text_id, text="DONE", fill="#2ecc71", font=("Segoe UI", 56, "bold"))
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="Protocol finished! CSV file saved in the application folder.",
                fill="#dddddd",
            )
            self.start_proto_btn.config(state=tk.NORMAL)
            self.start_game_btn.config(state=tk.NORMAL)
            self.stop_task_btn.config(state=tk.DISABLED)
            if self._show_hud_badge or prev_type == "GAMEPLAY":
                self._beep(double=True)

            if self._auto_stop_csv_on_protocol_end and self.recorder.is_recording:
                path, rows = self.recorder.stop_recording()
                self._update_csv_ui()
                if path:
                    self.task_canvas.itemconfig(
                        self.canvas_subtext_id,
                        text=f"Saved {rows} EEG rows to {path.name}",
                    )
            return

        label, task_type, duration_sec = self._protocol_queue.pop(0)
        self._active_task_type = task_type
        self._current_phase_label = label
        self._phase_end_time = time.monotonic() + duration_sec
        is_active = task_type not in ("REST", "PREP_SWITCH")
        self.recorder.set_phase(label, is_task_active=is_active)

        if label == "REST_1":
            self.processor.begin_rest1_baseline()
        elif prev_label == "REST_1" and task_type == "PREP_SWITCH":
            self._beep()
        elif task_type == "GAMEPLAY":
            self._beep()
        elif prev_type == "GAMEPLAY" and task_type == "REST":
            self._beep()

        self.phase_lbl.config(
            text=f"Current Phase: {label}",
            foreground="#1e8449" if task_type == "REST" else ("#b7950b" if task_type == "PREP_SWITCH" else "#d35400"),
        )

        if task_type == "REST":
            self.task_canvas.itemconfig(self.canvas_text_id, text="+", fill="#ffffff", font=("Segoe UI", 80, "bold"))
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="REST (Eyes Open) — Keep your gaze relaxed on '+' and minimize blinking.",
                fill="#bbbbbb",
            )
        elif task_type == "PREP_SWITCH":
            self.task_canvas.itemconfig(self.canvas_text_id, text="SWITCH TO GAME", fill="#f1c40f", font=("Segoe UI", 42, "bold"))
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="Open Space Focus (http://localhost:8000) & click BEGIN FLIGHT. Recording continues in background.",
                fill="#dddddd",
            )
        elif task_type == "GAMEPLAY":
            self.task_canvas.itemconfig(self.canvas_text_id, text="GAMEPLAY", fill="#ff7675", font=("Segoe UI", 52, "bold"))
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="Play Space Focus normally (WASD / Arrows). Listen for the beep to return for REST_2.",
                fill="#dddddd",
            )
        elif task_type == "SART":
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="SART: Press SPACE for every digit EXCEPT '3'",
                fill="#f1c40f",
            )
            self._sart_next_trial()
        elif task_type == "SERIAL_7":
            start_num = random.choice([300, 347, 412, 503, 621, 715])
            self.task_canvas.itemconfig(
                self.canvas_text_id,
                text=f"{start_num} - 7 - 7 ...",
                fill="#bb86fc",
                font=("Segoe UI", 48, "bold"),
            )
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="MENTAL MATH: Silently subtract 7 repeatedly in your head (do not move jaw).",
                fill="#dddddd",
            )

        self._tick_phase_timer()

    def _tick_phase_timer(self) -> None:
        if self._active_task_type is None:
            return
        remaining = max(0.0, self._phase_end_time - time.monotonic())
        rem_int = int(math.ceil(remaining))
        self.timer_lbl.config(text=f"Remaining: {rem_int:02d}s")
        self._update_floating_badge(rem_int)
        if remaining <= 0.0:
            self._advance_protocol()
            return
        self._task_timer_id = self.root.after(200, self._tick_phase_timer)

    def _sart_next_trial(self) -> None:
        if self._active_task_type != "SART":
            return

        # Evaluate omission on previous Go trial
        if self._sart_current_digit is not None and not self._sart_responded:
            if self._sart_current_digit != SART_NOGO_DIGIT:
                self._sart_omiss_errors += 1
                self.recorder.record_sart_event("OMISSION_ERROR")
                self._update_sart_stats_label()

        # Pick next digit (1..9, ~16% chance of No-Go '3')
        if random.random() < 0.16:
            digit = SART_NOGO_DIGIT
        else:
            digit = random.choice([d for d in range(1, 10) if d != SART_NOGO_DIGIT])

        self._sart_current_digit = digit
        self._sart_trial_onset = time.monotonic()
        self._sart_responded = False
        self.recorder.set_sart_digit(digit)

        self.task_canvas.itemconfig(
            self.canvas_text_id,
            text=str(digit),
            fill="#ffffff",
            font=("Segoe UI", 96, "bold"),
        )
        self._sart_after_id = self.root.after(SART_DIGIT_MS, self._sart_show_mask)

    def _sart_show_mask(self) -> None:
        if self._active_task_type != "SART":
            return
        self.task_canvas.itemconfig(
            self.canvas_text_id,
            text="X",
            fill="#444444",
            font=("Segoe UI", 64, "bold"),
        )
        self._sart_after_id = self.root.after(SART_MASK_MS, self._sart_next_trial)

    def _on_space_pressed(self, _event: Any) -> Optional[str]:
        if self._active_task_type != "SART":
            return None
        if self._sart_current_digit is None or self._sart_responded:
            return "break"

        self._sart_responded = True
        rt_ms = (time.monotonic() - self._sart_trial_onset) * 1000.0

        if self._sart_current_digit == SART_NOGO_DIGIT:
            self._sart_comm_errors += 1
            self.recorder.record_sart_event("COMMISSION_ERROR", rt_ms)
            self.task_canvas.itemconfig(self.canvas_subtext_id, text="Oops! Do NOT press on '3'", fill="#ff6b6b")
        else:
            self._sart_hits += 1
            self._sart_rts.append(rt_ms)
            self.recorder.record_sart_event("HIT", rt_ms)
            self.task_canvas.itemconfig(
                self.canvas_subtext_id,
                text="SART: Press SPACE for every digit EXCEPT '3'",
                fill="#f1c40f",
            )

        self._update_sart_stats_label()
        return "break"

    def _cancel_task_timers(self) -> None:
        if self._task_timer_id is not None:
            self.root.after_cancel(self._task_timer_id)
            self._task_timer_id = None
        if self._sart_after_id is not None:
            self.root.after_cancel(self._sart_after_id)
            self._sart_after_id = None
        self._sart_current_digit = None

    def stop_benchmark_task(self) -> None:
        self._cancel_task_timers()
        self._protocol_queue.clear()
        self._active_task_type = None
        self._current_phase_label = "IDLE"
        self.processor.cancel_rest1_baseline()
        self._destroy_floating_badge()
        self.recorder.set_phase("IDLE", is_task_active=False)
        self.phase_lbl.config(text="Current Phase: STOPPED", foreground="#555555")
        self.timer_lbl.config(text="Remaining: 00s")
        self.task_canvas.itemconfig(self.canvas_text_id, text="STOPPED", fill="#888888", font=("Segoe UI", 48, "bold"))
        self.task_canvas.itemconfig(self.canvas_subtext_id, text="Task stopped by user.", fill="#aaaaaa")
        self.start_proto_btn.config(state=tk.NORMAL)
        self.start_game_btn.config(state=tk.NORMAL)
        self.stop_task_btn.config(state=tk.DISABLED)

        if self._auto_stop_csv_on_protocol_end and self.recorder.is_recording:
            self.recorder.stop_recording()
            self._update_csv_ui()

    # --- CSV Manual Recording Toggle ---

    def toggle_csv_recording(self) -> None:
        if self.recorder.is_recording:
            self.recorder.stop_recording()
        else:
            self.recorder.start_recording(prefix="eeg_manual")
        self._update_csv_ui()

    def _update_csv_ui(self) -> None:
        if self.recorder.is_recording:
            self.rec_btn.config(text="Stop CSV Recording")
            self.rec_status_lbl.config(
                text=f"CSV: REC ({self.recorder.row_count} rows)",
                foreground="#c0392b",
            )
        else:
            self.rec_btn.config(text="Start CSV Recording")
            self.rec_status_lbl.config(text="CSV: OFF", foreground="#666666")

    # --- Connection, Calibration & Logs ---

    def _update_channels(self) -> None:
        att_chs = [ch for ch, var in self.att_channel_vars.items() if var.get()]
        load_chs = [ch for ch, var in self.load_channel_vars.items() if var.get()]
        self.processor.set_channels(att_chs, load_chs)
        self.logger.info("Updated electrodes -> Attention: %s | Cognitive Load: %s", att_chs, load_chs)

    def connect(self) -> None:
        if self.is_connecting or self.is_connected:
            return
        if self.worker is not None and self.worker.is_alive():
            self.logger.warning("Previous worker is still shutting down; please wait.")
            return

        self.is_connecting = True
        self.connect_btn.config(state=tk.DISABLED)
        self.disconnect_btn.config(state=tk.NORMAL)
        self._update_channels()

        self.worker = CortexWorker(
            processor=self.processor,
            recorder=self.recorder,
            ui_queue=self.ui_queue,
            logger=self.logger,
            redaction_filter=self.redaction_filter,
            ws_bridge=self.ws_bridge,
        )
        self.worker.start()

    def _handle_bridge_command(self, cmd: Dict[str, Any]) -> None:
        cmd_type = str(cmd.get("type", "")).strip()
        if cmd_type == "start_calibration":
            self.logger.info("Space Focus game requested %.0fs baseline calibration.", CALIBRATION_DURATION_SEC)
            self.processor.start_calibration()
        elif cmd_type == "game_event":
            ev = str(cmd.get("event_type", "")).strip()
            detail = str(cmd.get("detail", "")).strip()
            self.logger.info("GameEvent -> %s %s", ev, detail)

    def disconnect(self) -> None:
        if self.worker is not None and self.worker.is_alive():
            self.logger.info("User clicked Disconnect.")
            self.status_lbl.config(text="Status: Disconnecting and cleaning up session...", foreground="#b7950b")
            self.disconnect_btn.config(state=tk.DISABLED)
            self.calibrate_btn.config(state=tk.DISABLED)
            self.worker.request_stop()

    def start_calibration(self) -> None:
        if not self.is_connected:
            return
        self.logger.info("Starting %.0fs baseline calibration...", CALIBRATION_DURATION_SEC)
        self.processor.start_calibration()

    def clear_logs(self) -> None:
        self.log_text.config(state=tk.NORMAL)
        self.log_text.delete("1.0", tk.END)
        self.log_text.config(state=tk.DISABLED)

    def copy_selected_logs(self) -> None:
        try:
            selected = self.log_text.get(tk.SEL_FIRST, tk.SEL_LAST)
        except tk.TclError:
            messagebox.showinfo("Copy Logs", "Highlight one or more lines in the Debug Console first.")
            return
        self.root.clipboard_clear()
        self.root.clipboard_append(selected)
        self.root.update_idletasks()

    def open_log_folder(self) -> None:
        folder = str(LOG_FILE_PATH.parent)
        try:
            system = platform.system()
            if system == "Windows":
                os.startfile(folder)  # type: ignore[attr-defined]
            elif system == "Darwin":
                subprocess.Popen(["open", folder])
            else:
                subprocess.Popen(["xdg-open", folder])
        except Exception as exc:
            self.logger.error("Failed to open log folder '%s': %s", folder, exc)

    def _poll_queues(self) -> None:
        log_batch: List[Tuple[str, str]] = []
        for _ in range(100):
            try:
                log_batch.append(self.log_queue.get_nowait())
            except queue.Empty:
                break

        if log_batch:
            at_bottom = self.log_text.yview()[1] >= 0.98
            self.log_text.config(state=tk.NORMAL)
            for level, msg in log_batch:
                tag = level if level in ("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL") else "INFO"
                self.log_text.insert(tk.END, msg + "\n", tag)
            if at_bottom:
                self.log_text.see(tk.END)
            self.log_text.config(state=tk.DISABLED)

        for _ in range(50):
            try:
                event_type, payload = self.ui_queue.get_nowait()
            except queue.Empty:
                break

            if event_type == "status":
                text, color = payload
                self.status_lbl.config(text=f"Status: {text}", foreground=color)
            elif event_type == "error":
                short_banner, _ = payload
                self.status_lbl.config(text=f"Error: {short_banner}", foreground="#c0392b")
            elif event_type == "connecting":
                self.is_connecting = bool(payload)
                if not self.is_connecting and not self.is_connected:
                    self.connect_btn.config(state=tk.NORMAL)
                    self.disconnect_btn.config(state=tk.DISABLED)
                    self.calibrate_btn.config(state=tk.DISABLED)
            elif event_type == "connected":
                self.is_connected = bool(payload)
                if self.is_connected:
                    self.connect_btn.config(state=tk.DISABLED)
                    self.disconnect_btn.config(state=tk.NORMAL)
                    self.calibrate_btn.config(state=tk.NORMAL)
                else:
                    self.connect_btn.config(state=tk.NORMAL)
                    self.disconnect_btn.config(state=tk.DISABLED)
                    self.calibrate_btn.config(state=tk.DISABLED)
                    self.artifact_lbl.config(text="Signal: IDLE", foreground="#555555")
            elif event_type == "metrics":
                self._render_metrics(payload)

        if self.recorder.is_recording:
            self.rec_status_lbl.config(text=f"CSV: REC ({self.recorder.row_count} rows)", foreground="#c0392b")

        if self.ws_bridge.is_running:
            nc = self.ws_bridge.client_count
            self.bridge_lbl.config(
                text=f"Game WS: :{self.ws_bridge.port} ({nc})",
                foreground="#1e8449" if nc > 0 else "#1f6aa5",
            )
        else:
            self.bridge_lbl.config(text="Game WS: OFF", foreground="#c0392b")

        self.root.after(100, self._poll_queues)

    def _render_metrics(self, state: MetricState) -> None:
        self.att_bar["value"] = state.attention_pct
        self.load_bar["value"] = state.cog_load_pct
        self.stillness_bar["value"] = state.stillness_pct
        self.cal_bar["value"] = state.calibration_progress if state.is_calibrating else (100.0 if state.calibrated else 0.0)

        self._last_stillness_z = state.stillness_z
        self._last_baseline_source = state.baseline_source

        self.att_val_lbl.config(
            text=f"{state.attention_level} ({state.attention_pct:.1f}% | raw {state.raw_attention:.2f} | logZ {state.att_log_z:+.2f})"
        )
        self.load_val_lbl.config(
            text=f"{state.cog_load_level} ({state.cog_load_pct:.1f}% | raw {state.raw_cog_load:.2f} | logZ {state.load_log_z:+.2f})"
        )
        if state.baseline_source != "NONE":
            self.stillness_val_lbl.config(
                text=f"{state.stillness_level} ({state.stillness_pct:.1f}% | z {state.stillness_z:+.2f} | bH/g {state.betaH_gamma_af34:.2f})"
            )
            q = self.processor.last_rest1_quality
            if state.baseline_source.startswith("REST_1") and q.get("is_noisy"):
                self.baseline_lbl.config(
                    text=f"Baseline: {state.baseline_source} [NOISY: {q.get('summary')}] — Re-record REST_1 calmly!",
                    foreground="#c0392b",
                )
            else:
                self.baseline_lbl.config(
                    text=f"Baseline (log1p Z-score): {state.baseline_source}",
                    foreground="#1e8449",
                )
        else:
            self.stillness_val_lbl.config(
                text=f"WAIT BASELINE (50.0% | bH/g {state.betaH_gamma_af34:.2f})"
            )
            self.baseline_lbl.config(
                text="Baseline (log1p Z-score): NONE — Click 'Calibrate (20s)' or run a protocol with REST_1.",
                foreground="#555555",
            )

        if state.is_calibrating:
            self.artifact_lbl.config(text=f"Calibrating Baseline: {state.calibration_progress:.0f}%", foreground="#1f6aa5")
        elif state.artifact_status != "CLEAN":
            self.artifact_lbl.config(text=f"Artifact: {state.artifact_status}", foreground="#d35400")
        else:
            cal_tag = state.baseline_source if state.calibrated else "Uncalibrated"
            self.artifact_lbl.config(text=f"Signal: CLEAN ({cal_tag})", foreground="#1e8449")

    def on_close(self) -> None:
        self.logger.info("GUI close requested by user.")
        self._cancel_task_timers()
        self.processor.cancel_rest1_baseline()
        self._destroy_floating_badge()
        if self.recorder.is_recording:
            self.recorder.stop_recording()
        if self.worker is not None and self.worker.is_alive():
            self.worker.request_stop()
            self.worker.join(timeout=3.0)
        self.ws_bridge.stop()
        self.root.destroy()


def main() -> None:
    root = tk.Tk()
    app = EmotivMonitorApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()