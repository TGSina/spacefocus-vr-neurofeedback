"""Stage 4: causal EEG filtering, heuristic quality flags and CSV logging."""
import csv
import time
from datetime import datetime, timezone
from pathlib import Path
from collections import deque
import numpy as np
from scipy.signal import butter, sosfilt, sosfilt_zi, welch

CHANNELS = ('TP9', 'AF7', 'AF8', 'TP10')

class EEGProcessor:
    def __init__(self, fs=256):
        self.fs = fs
        self.sos = butter(4, [1, 45], btype='bandpass', fs=fs, output='sos')
        self.reset()

    def reset(self):
        self.zi = [None]*4
        self.history = deque(maxlen=int(2*self.fs))
        self.last = None

    def process(self, x, t):
        x = np.asarray(x, dtype=float)
        y = np.full_like(x, np.nan)
        for j, (row, stamp) in enumerate(zip(x,t)):
            if self.last is not None and not 0 < stamp-self.last < 0.1:
                self.reset()
            self.last = stamp
            self.history.append(row.copy())
            for c, v in enumerate(row):
                if not np.isfinite(v):
                    self.zi[c] = None
                    continue
                if self.zi[c] is None:
                    self.zi[c] = sosfilt_zi(self.sos)*v
                out, self.zi[c] = sosfilt(self.sos, [v], zi=self.zi[c])
                y[j,c] = out[0]
        return y

    def quality(self):
        if len(self.history) < self.history.maxlen:
            return ['WARMUP']*4
        a = np.asarray(self.history)
        flags = []
        for x in a.T:
            if not np.isfinite(x).all():
                flags.append('NONFINITE'); continue
            issues = []
            if np.ptp(x) > 300: issues.append('AMPLITUDE')
            if np.std(x) < 0.5: issues.append('FLATLINE')
            if np.max(np.abs(np.diff(x))) > 100: issues.append('JUMP')
            f,p = welch(x, fs=self.fs, nperseg=min(256,len(x)))
            total = p[(f>=1)&(f<=100)].sum()
            if total > 0 and p[(f>=45)&(f<=100)].sum()/total > 0.35:
                issues.append('HF_NOISE')
            flags.append('|'.join(issues) or 'PASS')
        return flags


def main():
    from pylsl import StreamInlet, resolve_byprop
    from PyQt6 import QtCore
    import pyqtgraph as pg
    streams = [s for s in resolve_byprop('type','EEG',timeout=10) if 'muse' in (s.name()+' '+s.source_id()).lower()]
    if len(streams)!=1: raise SystemExit('Start exactly one Muse EEG stream first.')
    inlet = StreamInlet(streams[0], max_buflen=30, recover=False)
    inlet.open_stream(timeout=5)
    info = inlet.info(timeout=5)
    labels=[]
    ch=info.desc().child('channels').child('channel')
    for _ in range(info.channel_count()):
        labels.append(ch.child_value('label').strip().upper()); ch=ch.next_sibling('channel')
    if not all(c in labels for c in CHANNELS) or abs(info.nominal_srate()-256)>1:
        inlet.close_stream(); raise SystemExit(f'Unexpected stream: {labels}, {info.nominal_srate()} Hz')
    idx=[labels.index(c) for c in CHANNELS]
    proc=EEGProcessor(info.nominal_srate())
    root=Path(__file__).resolve().parent.parent/'data'
    name=datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S_%fZ')
    paths=[root/d/f'{prefix}_{name}.csv' for d,prefix in [('raw_eeg','eeg'),('processed_eeg','filtered'),('quality','quality')]]
    for p in paths: p.parent.mkdir(parents=True,exist_ok=True)
    app=pg.mkQApp('Muse 2 - EEG Preprocessing')
    win=pg.GraphicsLayoutWidget(title='Muse 2 - EEG Preprocessing')
    win.resize(1300,850)
    status=win.addLabel('Waiting...',row=0,col=0,colspan=2)
    curves=[]; titles=[]
    for i,c in enumerate(CHANNELS):
        pair=[]
        for j,kind in enumerate(['Raw','Filtered']):
            p=win.addPlot(row=i+1,col=j,title=f'{c} - {kind}')
            p.setLabel('left','EEG (uV)'); p.setLabel('bottom','Time (s)')
            p.setXRange(-10,0,padding=0); p.showGrid(x=True,y=True,alpha=.25)
            pair.append(p.plot(pen=pg.mkPen(pg.intColor(i,hues=4),width=1),connect='finite'))
            if j==1: titles.append(p)
        curves.append(pair)
    win.show()
    ts=deque(maxlen=2560); raw=deque(maxlen=2560); filt=deque(maxlen=2560)
    last=time.monotonic(); last_q=0; count=0; stale=False
    flags=['WARMUP']*4
    with paths[0].open('w',newline='') as r, paths[1].open('w',newline='') as f, paths[2].open('w',newline='') as q:
        rw,fw,qw=map(csv.writer,(r,f,q))
        rw.writerow(['timestamp_lsl',*CHANNELS]); fw.writerow(['timestamp_lsl',*CHANNELS]); qw.writerow(['window_end_lsl',*CHANNELS])
        def tick():
            nonlocal last,last_q,count,stale,flags
            now=time.monotonic()
            try:
                samples,t=inlet.pull_chunk(timeout=0,max_samples=1024)
                if not len(t):
                    if now-last>3:
                        status.setText('NO EEG DATA - quality invalid')
                        if not stale:
                            proc.reset(); ts.clear(); raw.clear(); filt.clear(); stale=True
                            qw.writerow(['',*(['NO_DATA']*4)]); q.flush()
                            for pair in curves:
                                for curve in pair: curve.setData([],[])
                            for p,c in zip(titles,CHANNELS): p.setTitle(f'{c} - Filtered | NO_DATA')
                    return
                last=now; stale=False
                x=np.asarray(samples)[:,idx]; y=proc.process(x,t)
                rw.writerows((f'{s:.9f}',*v) for s,v in zip(t,x)); fw.writerows((f'{s:.9f}',*v) for s,v in zip(t,y))
                ts.extend(t); raw.extend(x); filt.extend(y); count+=len(t)
                if now-last_q>=.5:
                    flags=proc.quality(); qw.writerow([f'{t[-1]:.9f}',*flags]); last_q=now
                    for file in (r,f,q): file.flush()
                    for p,c,flag in zip(titles,CHANNELS,flags): p.setTitle(f'{c} - Filtered | {flag}')
                a=np.asarray(ts); b=np.asarray(raw); d=np.asarray(filt)
                for i,pair in enumerate(curves):
                    pair[0].setData(a-a[-1],b[:,i]); pair[1].setData(a-a[-1],d[:,i])
                status.setText(f'RECORDING | Samples: {count} | Quality checks passed: {flags.count("PASS")}/4')
            except Exception as exc:
                timer.stop(); status.setText('STREAM ERROR - restart program'); print(exc,flush=True)
        timer=QtCore.QTimer(); timer.timeout.connect(tick); timer.start(50)
        try: app.exec()
        finally:
            timer.stop(); inlet.close_stream()
    print('Saved:',*[str(p) for p in paths],sep='\n')

if __name__=='__main__': main()
