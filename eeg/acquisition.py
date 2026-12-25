"""Stage 3: raw Muse EEG acquisition, CSV recording and live display."""
import argparse
import csv
from datetime import datetime, timezone
from pathlib import Path
from collections import deque
import time
import numpy as np
from pylsl import StreamInlet, resolve_byprop, local_clock
from PyQt6 import QtCore, QtWidgets
import pyqtgraph as pg

CHANNELS = ('TP9', 'AF7', 'AF8', 'TP10')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parent.parent / 'data' / 'raw_eeg')
    args = parser.parse_args()
    print('Searching for Muse EEG stream...', flush=True)
    streams = resolve_byprop('type', 'EEG', timeout=10)
    candidates = [s for s in streams if 'muse' in (s.name() + ' ' + s.source_id()).lower()]
    if len(candidates) != 1:
        raise SystemExit(f'Expected exactly one Muse EEG stream, found {len(candidates)}. Start muselsl stream first. Detected: {[s.name() for s in streams]}')
    inlet = StreamInlet(candidates[0], max_buflen=30, recover=False)
    inlet.open_stream(timeout=5)
    info = inlet.info(timeout=5)
    labels = []
    ch = info.desc().child('channels').child('channel')
    for _ in range(info.channel_count()):
        labels.append(ch.child_value('label').strip().upper())
        ch = ch.next_sibling('channel')
    if not all(c in labels for c in CHANNELS):
        inlet.close_stream()
        raise SystemExit(f'Expected Muse channel labels, received {labels}. Refusing to guess channel order.')
    indices = [labels.index(c) for c in CHANNELS]
    nominal = info.nominal_srate()
    print(f'Connected: {info.name()} | {nominal:g} Hz | {labels}', flush=True)
    args.output.mkdir(parents=True, exist_ok=True)
    path = args.output / datetime.now(timezone.utc).strftime('eeg_%Y%m%d_%H%M%S_%fZ.csv')
    print(f'Recording: {path}', flush=True)
    app = pg.mkQApp('Muse 2 - Raw EEG')
    win = pg.GraphicsLayoutWidget(title='Muse 2 - Raw EEG')
    win.resize(1100, 750)
    status = win.addLabel('Waiting for samples...', row=0, col=0)
    plots = []
    for i, name in enumerate(CHANNELS):
        plot = win.addPlot(row=i+1, col=0, title=name)
        plot.setLabel('left', 'EEG', units='uV')
        plot.setLabel('bottom', 'Time relative to latest sample', units='s')
        plot.setXRange(-10, 0, padding=0)
        plot.showGrid(x=True, y=True, alpha=0.25)
        plots.append(plot.plot(pen=pg.mkPen(pg.intColor(i, hues=4), width=1)))
    win.show()
    times = deque(maxlen=max(2560, int(nominal*12)))
    values = deque(maxlen=times.maxlen)
    count = 0
    last_received = time.monotonic()
    last_flush = last_received
    disconnected = False
    failed = False
    with path.open('w', newline='', encoding='utf-8') as f:
        writer = csv.writer(f)
        writer.writerow(['timestamp_lsl', *CHANNELS])
        def tick():
            nonlocal count, last_received, last_flush, disconnected, failed
            if failed:
                return
            now = time.monotonic()
            try:
                samples, stamps = inlet.pull_chunk(timeout=0.0, max_samples=1024)
                if stamps:
                    selected = np.asarray(samples)[:, indices]
                    writer.writerows((f'{t:.9f}', *row) for t, row in zip(stamps, selected))
                    times.extend(stamps)
                    values.extend(selected)
                    count += len(stamps)
                    last_received = now
                    if disconnected:
                        print('EEG data resumed.', flush=True)
                        disconnected = False
                    t = np.asarray(times)
                    y = np.asarray(values)
                    mask = t >= t[-1] - 10
                    for i, curve in enumerate(plots):
                        curve.setData(t[mask] - t[-1], y[mask, i])
                    rate = (len(t)-1)/(t[-1]-t[0]) if len(t)>1 and t[-1]>t[0] else 0
                    status.setText(f'RECORDING | Samples: {count} | Timestamp rate: {rate:.1f} Hz | Nominal: {nominal:g} Hz')
                elif now - last_received > 3:
                    status.setText(f'NO EEG DATA | {now-last_received:.1f} s | Samples: {count}')
                    if not disconnected:
                        print('Warning: no EEG data for 3 seconds.', flush=True)
                        disconnected = True
                if now - last_flush >= 1:
                    f.flush()
                    last_flush = now
            except Exception as exc:
                failed = True
                timer.stop()
                f.flush()
                status.setText('STREAM ERROR - close window and restart acquisition')
                print(f'Acquisition stopped: {exc}', flush=True)
        timer = QtCore.QTimer()
        timer.timeout.connect(tick)
        timer.start(50)
        try:
            app.exec()
        finally:
            timer.stop()
            inlet.close_stream()
            f.flush()
    print(f'Saved {count} samples to {path}', flush=True)


if __name__ == '__main__':
    main()
