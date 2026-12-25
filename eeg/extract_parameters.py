"""Replay a raw Muse 2 CSV and export quality-gated game inputs as JSON Lines."""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.signal import welch

if __package__:
    from .preprocessing_v3 import AdaptiveProcessor, CHANNELS
else:
    from preprocessing_v3 import AdaptiveProcessor, CHANNELS


FS = 256
HOP = FS // 2
BASELINE_WINDOWS = 60
FRONTAL = tuple(CHANNELS.index(channel) for channel in ('AF7', 'AF8'))
GAME_INPUTS = ('attention', 'relaxation', 'cognitiveLoad', 'fatigue', 'distractionLevel')


def read_recording(path):
    with path.open(newline='', encoding='utf-8-sig') as file:
        reader = csv.DictReader(file)
        columns = ('timestamp_lsl', *CHANNELS)
        if not set(columns).issubset(reader.fieldnames or ()):
            raise ValueError(f'Expected CSV columns: {", ".join(columns)}')
        rows = []
        for row in reader:
            try:
                stamp = float(row['timestamp_lsl'])
                if not np.isfinite(stamp):
                    raise ValueError('timestamp must be finite')
                rows.append([stamp, *(float(row[channel]) for channel in CHANNELS)])
            except (TypeError, ValueError) as exc:
                raise ValueError(f'{path.name}, line {reader.line_num}: {exc}') from exc
    if not rows:
        raise ValueError('Recording has no samples')
    samples = np.asarray(rows, dtype=float)
    if len(samples) >= HOP:
        intervals = np.diff(samples[:, 0])
        forward = intervals[intervals > 0]
        if not len(forward) or not np.isclose(np.median(forward), 1 / FS, rtol=0.05, atol=0):
            raise ValueError(f'Timestamps are inconsistent with a nominal {FS} Hz recording')
    return samples


def frontal_powers(filtered):
    """Pool per-channel PSDs so phase differences cannot cancel EEG power."""
    freqs, psd = welch(filtered[:, FRONTAL], fs=FS, nperseg=FS, axis=0)
    pooled = psd.mean(axis=1)
    df = freqs[1] - freqs[0]
    return np.array([
        pooled[(freqs >= low) & (freqs < high)].sum() * df
        for low, high in ((4, 8), (8, 13), (13, 30))
    ])


class ParameterExtractor:
    """Score one fixed-size sample batch at a time for live and offline use."""

    def __init__(self):
        self.processor = AdaptiveProcessor(FS)
        self.calibration = []
        self.center = self.scale = None

    def add_window(self, eeg, stamps):
        processor = self.processor
        processor.process(eeg, stamps)
        flags = processor.quality()
        frame = {
            'windowEndLsl': float(stamps[-1]),
            'status': 'signal_rejected',
            'quality': dict(zip(CHANNELS, flags)),
            'baselineWindows': len(self.calibration),
            'features': None,
            'parameters': dict.fromkeys(GAME_INPUTS),
        }

        frontal_flags = [flags[index] for index in FRONTAL]
        if frontal_flags == ['WARMUP', 'WARMUP']:
            frame['status'] = 'warmup'
        elif all(flag in ('PASS', 'CALIBRATING') for flag in frontal_flags):
            frame['status'] = 'artifact_calibration'

        if frontal_flags == ['PASS', 'PASS']:
            theta, alpha, beta = frontal_powers(np.asarray(processor.filtered_history))
            if np.isfinite([theta, alpha, beta]).all() and min(theta, alpha, beta) > 0:
                theta_beta = theta / beta
                theta_alpha = theta / alpha
                log_features = np.log([theta_beta, theta, theta_alpha])
                frame['status'] = 'baseline_calibration'
                frame['features'] = {
                    'frontalThetaUv2': float(theta),
                    'frontalAlphaUv2': float(alpha),
                    'frontalBetaUv2': float(beta),
                    'thetaBetaRatio': float(theta_beta),
                    'thetaAlphaRatio': float(theta_alpha),
                    'thetaAlphaBaselineFold': None,
                }
                if self.center is None:
                    self.calibration.append(log_features)
                    frame['baselineWindows'] = len(self.calibration)
                    if len(self.calibration) == BASELINE_WINDOWS:
                        self.center = np.median(self.calibration, axis=0)
                        mad = np.median(np.abs(self.calibration - self.center), axis=0)
                        self.scale = np.maximum(1.4826 * mad, 0.1)
                else:
                    relative = log_features - self.center
                    scores = np.clip(0.5 + relative / (6 * self.scale), 0.0, 1.0)
                    frame['status'] = 'ready'
                    frame['parameters']['attention'] = float(1 - scores[0])
                    frame['parameters']['cognitiveLoad'] = float(scores[1])
                    frame['features']['thetaAlphaBaselineFold'] = float(np.exp(relative[2]))
            else:
                frame['status'] = 'invalid_spectrum'

        return frame


def extract_frames(samples):
    extractor = ParameterExtractor()
    for stop in range(HOP, len(samples) + 1, HOP):
        batch = samples[stop - HOP:stop]
        yield extractor.add_window(batch[:, 1:], batch[:, 0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('recording', type=Path, help='raw Muse 2 CSV at 256 Hz')
    parser.add_argument('--output', type=Path, help='new JSONL file (default: data/features/<recording>_features.jsonl)')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = args.output or root / 'data' / 'features' / f'{args.recording.stem}_features.jsonl'

    try:
        samples = read_recording(args.recording)
        if len(samples) < HOP:
            raise ValueError(f'Need at least {HOP} samples to report a window')
        output.parent.mkdir(parents=True, exist_ok=True)
        counts = Counter()
        with output.open('x', encoding='utf-8', newline='\n') as file:
            for frame in extract_frames(samples):
                counts[frame['status']] += 1
                file.write(json.dumps(frame, allow_nan=False) + '\n')
    except (OSError, ValueError) as exc:
        parser.exit(1, f'{exc}\n')

    print(f'Wrote {sum(counts.values())} frames to {output}')
    print(', '.join(f'{status}={count}' for status, count in sorted(counts.items())))
    if not counts['ready']:
        print('No gameplay scores produced. Check the per-channel flags and baseline progress.')


if __name__ == '__main__':
    main()
