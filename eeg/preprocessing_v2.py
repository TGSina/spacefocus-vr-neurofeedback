"""Stage 4.1: causal notch and bandpass filtering with separate raw and processed quality checks."""
import csv
import time
from datetime import datetime, timezone
from pathlib import Path
from collections import deque
import numpy as np
from scipy.signal import butter, sosfilt, sosfilt_zi, welch, iirnotch, tf2sos

CHANNELS = ('TP9', 'AF7', 'AF8', 'TP10')

class EEGProcessor:
    def __init__(self, fs=256):
        self.fs = fs
        b, a = iirnotch(50, 30, fs=fs)
        self.sos = np.vstack((tf2sos(b, a), butter(4, [1, 45], btype='bandpass', fs=fs, output='sos')))
        self.initial_zi = sosfilt_zi(self.sos)
        self.reset()

    def reset(self):
        self.zi = [None]*4
        self.history = deque(maxlen=int(2*self.fs))
        self.filtered_history = deque(maxlen=int(2*self.fs))
        self.last = None

    def process(self, x, t):
        x = np.asarray(x, dtype=float)
        y = np.full_like(x, np.nan)
        for j, (row, stamp) in enumerate(zip(x,t)):
            if self.last is not None and not 0 < stamp-self.last < 1.5/self.fs:
                self.reset()
            self.last = stamp
            self.history.append(row.copy())
            for c, v in enumerate(row):
                if not np.isfinite(v):
                    self.zi[c] = None
                    continue
                if self.zi[c] is None:
                    self.zi[c] = self.initial_zi*v
                out, self.zi[c] = sosfilt(self.sos, [v], zi=self.zi[c])
                y[j,c] = out[0]
            self.filtered_history.append(y[j].copy())
        return y

    def _ratios(self, x):
        f,p = welch(x, fs=self.fs, nperseg=len(x))
        total = p[(f>=1)&(f<=100)].sum()
        if total <= 0: return 0., 0.
        return p[(f>=49)&(f<=51)].sum()/total, p[(f>=45)&(f<=100)].sum()/total

    def assess(self):
        if len(self.history) < self.history.maxlen:
            return [('WARMUP','WARMUP','WARMUP',np.nan,np.nan,np.nan)]*4
        rows=[]
        for x,y in zip(np.asarray(self.history).T,np.asarray(self.filtered_history).T):
            if not np.isfinite(x).all() or not np.isfinite(y).all():
                rows.append(('NONFINITE','NONFINITE','NONFINITE',np.nan,np.nan,np.nan)); continue
            hard=[]; raw=[]; post=[]
            if np.any(np.abs(x)>=990): hard.append('CLIPPING_RISK')
            if np.std(x)<0.5: hard.append('FLATLINE')
            if np.ptp(x)>300: hard.append('AMPLITUDE')
            if np.max(np.abs(np.diff(x)))>100: hard.append('JUMP')
            line,hf=self._ratios(x); line_post,hf_post=self._ratios(y)
            if line>0.20: raw.append('LINE_NOISE')
            if hf>0.35: raw.append('HF_NOISE')
            if np.ptp(y)>300: post.append('AMPLITUDE')
            if np.std(y)<0.5: post.append('FLATLINE')
            if np.max(np.abs(np.diff(y)))>100: post.append('JUMP')
            if hf_post>0.35: post.append('HF_NOISE')
            if line_post>0.10: post.append('LINE_NOISE')
            # Never promote severely contaminated raw EEG to PASS solely by filtering.
            if line>0.50 or hf>0.70: hard.append('RAW_NOISE_SEVERE')
            final=hard+post
            if not final and raw: final=['REVIEW_RAW_NOISE']
            rows.append(('|'.join(hard+raw) or 'PASS','|'.join(post) or 'PASS', '|'.join(final) or 'PASS',line,line_post,hf))
        return rows

    def quality(self):
        return [r[2] for r in self.assess()]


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
    app=pg.mkQApp('Muse 2 - EEG Preprocessing 4.1')
    win=pg.GraphicsLayoutWidget(title='Muse 2 - EEG Preprocessing 4.1')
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
        rw.writerow(['timestamp_lsl',*CHANNELS]); fw.writerow(['timestamp_lsl',*CHANNELS]); qw.writerow(['window_end_lsl',*CHANNELS,*[f'{c}_{k}' for c in CHANNELS for k in ('raw_flag','filtered_flag','line_raw_fraction','line_filtered_fraction','hf_raw_fraction')]])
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
                            qw.writerow(['',*(['NO_DATA']*4),*(['NO_DATA','NO_DATA','','','']*4)]); q.flush()
                            for pair in curves:
                                for curve in pair: curve.setData([],[])
                            for p,c in zip(titles,CHANNELS): p.setTitle(f'{c} - Filtered | NO_DATA')
                    return
                last=now; stale=False
                x=np.asarray(samples)[:,idx]; y=proc.process(x,t)
                rw.writerows((f'{s:.9f}',*v) for s,v in zip(t,x)); fw.writerows((f'{s:.9f}',*v) for s,v in zip(t,y))
                ts.extend(t); raw.extend(x); filt.extend(y); count+=len(t)
                if now-last_q>=.5:
                    assessment=proc.assess(); flags=[v[2] for v in assessment]
                    qw.writerow([f'{t[-1]:.9f}',*flags,*[z for v in assessment for z in (v[0],v[1],v[3],v[4],v[5])]]); last_q=now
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
