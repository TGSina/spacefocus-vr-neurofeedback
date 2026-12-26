<div dir="rtl" style="text-align: right;">

# راهنمای جامع تغییرات داخل بازی برای اتصال به Emotiv Insight (مخصوص پیاده‌سازی و ایجنت AI)

این سند دقیقاً مشخص می‌کند که چه تغییراتی **در خود بازی** ایجاد شده (تغییرات اضافه شده در نسخه Stage 3+ بین `2026-12-20` تا `2026-12-22` نسبت به نسخه پایه `2026-11-22`) و چه تغییراتی باید روی **نسخه AR / ویرایش‌شده بازی** پیاده‌سازی شود تا اتصال زنده به هدست **EMOTIV Insight**، ضبط تله‌متری، تست بنچمارک بار شناختی و سازگاری با AR به‌درستی کار کنند.

> **یادداشت مهم برای ایجنت AI مقصد:** این سند بر اساس کدهای واقعی و نهایی موجود در این پروژه نوشته شده است. فایل‌های قدیمی‌تر (`README.md`، `CHANGELOG_NEUROFEEDBACK.md`، `project_documentation_game_design.md`، `Monitor/eeg_metrics_preprocessing_guide.md`، `Monitor/emotiv_insight_monitor_overview.md`) **به‌روز نیستند** و تغییرات اتصال زنده به هدست را پوشش نمی‌دهند. مرجع قطعی، همین دو فایل (`GAME_INTEGRATION_CHANGES.md` و `EMOTIV_FORMULAS_AND_MAPPING.md`) و سورس‌کدهای `js/` و `Monitor/` هستند.

---

## ۱. خلاصه تغییرات انجام‌شده نسبت به نسخه پایه بازی (`2026-11-22`)

در چت‌های قبلی (`2026-12-20` تا `2026-12-22`) فایل‌های زیر در پروژه ایجاد یا ویرایش شده‌اند:

| فایل | وضعیت | خلاصه تغییرات |
|---|---|---|
| `Monitor/spacefocus_ws_bridge.py` | جدید (`12/20`) | سرور WebSocket محلی استاندارد RFC-6455 (بدون نیاز به پکیج خارجی) روی `ws://127.0.0.1:8765` برای پخش زنده پکت‌های EEG و دریافت دستورات سبک از بازی |
| `Monitor/run_eeg_bridge.py` | جدید (`12/20`) | اجرای Headless (بدون GUI Tkinter) پل Cortex ← WebSocket با پشتیبانی از `--host`، `--port` و `--record-csv` |
| `Monitor/emotiv_insight_attention_cognitive_load_monitor.py` | ویرایش (`12/21`) | افزودن پردازش `Pz`-محور برای بازی، گیت مستقل آرتیفکت `Pz`، گیت EMG گیجگاهی غیرفریزکننده، تولید `game_params`، ادغام `SpaceFocusWSBridge` و پروتکل `Record Space Focus` |
| `js/eeg_bridge.js` | جدید (`12/20`) | کلاینت مرورگر (`EmotivBridgeClient`) برای اتصال به WebSocket، پایش تازگی پکت (`stale > 2s`)، نرخ پکت (Hz) و ارسال دستورات `start_calibration` و `game_event` |
| `js/telemetry.js` | جدید (`12/21`) | ضبط‌کننده CSV خودکفا (`GameTelemetryRecorder`) با نرخ `~8 Hz` (`0.125s`) + رویدادهای لحظه‌ای و **۸۰ ستون** (گیم‌پلی + متادیتای لینک EEG + ویژگی‌های پردازش‌شده + ۲۵ باند خام `pow` + ۲ ستون گیت مستقل `Pz`) |
| `js/neurofeedback.js` | ویرایش (`12/22`) | افزودن حالت دوگانه `mode: 'sim' | 'eeg'`، متد `applyEegSample`، ادغام خستگی EEG با خطاهای برخورد (`hitFatigueOffset` و افت تدریجی `decayPerSec = 0.008`)، موج حواس‌پرتی تولیدشده توسط بازی (`updateGameDistraction`) و بازگشت خودکار به `sim` در تغییر دستی/پریست |
| `js/game.js` | ویرایش (`12/21`) | سیم‌کشی کامل `EmotivBridgeClient`، `GameTelemetryRecorder`، تاگل‌های `EMOTIV LIVE`، دکمه‌های `CONNECT` / `CAL 20s`، بج شناور `EEG:`، ارسال `game_event` در رویدادهای کلیدی و پیاده‌سازی کامل **Cognitive Load Benchmark (2.5 دقیقه)** |
| `index.html` | ویرایش (`12/21`) | افزودن اسکریپت‌های `js/eeg_bridge.js` و `js/telemetry.js`، بج شناور `#eeg-floating-badge`، دکمه `#csv-rec-toggle`، بخش `5. EMOTIV INSIGHT LIVE EEG BRIDGE` در منوی پیش از پرواز، باکس کنترل EEG درون `#neuro-panel`، برچسب‌های منبع سیگنال (`.src-tag`) و رابط بنچمارک بار شناختی |
| `style.css` | ویرایش (`12/21`) | استایل‌های بج شناور EEG، دکمه ضبط CSV با انیمیشن پالس، کنترل‌های WebSocket، برچسب‌های `.src-tag` و بنر/کراس‌هیر/شبکه امتیازدهی `1–9` تست بار شناختی |

> **فایل‌های دست‌نخورده از نسخه پایه (`11/21–11/22`):** `js/audio.js`، `js/ship.js`، `js/asteroids.js`، `js/distractors.js`، `js/environment.js` (منطق داخلی‌شان تغییر نکرده؛ فقط نحوه فراخوانی‌شان از `js/game.js` در حالت `eeg` و `loadBench` کنترل می‌شود).

---

## ۲. معماری ارتباطی بازی با Emotiv Insight

</div>

```text
[EMOTIV Insight Headset]
        │  Bluetooth / Dongle
        ▼
[EMOTIV Launcher / Cortex API]   (wss://localhost:6868)
        │  JSON-RPC: pow (~8 Hz) + fac
        ▼
[Python Monitor / Headless Bridge]
  • Monitor/emotiv_insight_attention_cognitive_load_monitor.py  (با GUI)
  • OR Monitor/run_eeg_bridge.py                                (بدون GUI)
        │  SpaceFocusWSBridge (RFC-6455, default ws://127.0.0.1:8765)
        ▼
[Game Client — Browser / WebXR / AR]
  • js/eeg_bridge.js      (EmotivBridgeClient)
  • js/neurofeedback.js   (NeurofeedbackSimulator: 'sim' | 'eeg')
  • js/telemetry.js       (GameTelemetryRecorder — 80-col CSV)
  • js/game.js            (state machine, HUD, events, Load Benchmark)
```

<div dir="rtl" style="text-align: right;">

---

## ۳. قرارداد پروتکل WebSocket (دقیقاً مطابق کد)

### ۳.۱. پیام‌های سرور (Python) به بازی

1. **پیام خوش‌آمدگویی بلافاصله پس از اتصال:**
</div>

```json
{
  "type": "hello",
  "server": "spacefocus_eeg_bridge",
  "url": "ws://127.0.0.1:8765"
}
```

<div dir="rtl" style="text-align: right;">

2. **پاسخ به `ping`:** `{"type": "pong"}`
3. **پکت داده زنده EEG (روی هر پکت `pow` دریافتی از Cortex، حدود `8 Hz` و فقط وقتی حداقل ۱ کلاینت متصل است):**
</div>

```json
{
  "type": "eeg_sample",
  "timestamp_iso": "2026-12-22T16:48:01.123",
  "phase_label": "LIVE",
  "artifact_status": "CLEAN",
  "is_frozen": false,
  "pz_artifact_status": "CLEAN",
  "pz_is_frozen": false,
  "calibrated": true,
  "is_calibrating": false,
  "cal_progress": 100.0,
  "baseline_source": "CALIBRATED_20S",
  "game_params": {
    "attention": 0.7421,
    "relaxation": 0.6812,
    "cognitiveLoad": 0.5104,
    "fatigue_eeg": 0.1450,
    "distraction_source": "GAME"
  },
  "metrics": {
    "pz_alpha": 3.1240,
    "pz_theta": 4.2100,
    "pz_rel_theta": 0.2810,
    "pz_load_ta": 1.3476,
    "pz_alpha_log_z": -0.8200,
    "pz_rel_theta_z": 0.9400,
    "pz_focus_combo_z": 0.8800,
    "pz_load_log_z": 0.6520,
    "stillness_z": 0.0100,
    "betaH_gamma_af34": 1.1200,
    "att_log_z": 0.3400,
    "load_log_z": 0.4200
  },
  "bands": {
    "AF3/theta": 0.0, "AF3/alpha": 0.0, "AF3/betaL": 0.0, "AF3/betaH": 0.0, "AF3/gamma": 0.0,
    "T7/theta": 0.0,  "T7/alpha": 0.0,  "T7/betaL": 0.0,  "T7/betaH": 0.0,  "T7/gamma": 0.0,
    "Pz/theta": 0.0,  "Pz/alpha": 0.0,  "Pz/betaL": 0.0,  "Pz/betaH": 0.0,  "Pz/gamma": 0.0,
    "T8/theta": 0.0,  "T8/alpha": 0.0,  "T8/betaL": 0.0,  "T8/betaH": 0.0,  "T8/gamma": 0.0,
    "AF4/theta": 0.0, "AF4/alpha": 0.0, "AF4/betaL": 0.0, "AF4/betaH": 0.0, "AF4/gamma": 0.0
  }
}
```

<div dir="rtl" style="text-align: right;">

### ۳.۲. پیام‌های بازی به سرور (Python)

1. **شروع کالیبراسیون ۲۰ ثانیه‌ای Baseline:**
</div>

```json
{ "type": "start_calibration" }
```

<div dir="rtl" style="text-align: right;">

2. **ثبت رویداد گیم‌پلی در لاگ پایتون:**
</div>

```json
{
  "type": "game_event",
  "event_type": "HIT",
  "detail": "hits=1|consec=1|mode=EEG_LIVE|art=CLEAN|att=0.74|rel=0.68|load=0.51|fat=0.45"
}
```

<div dir="rtl" style="text-align: right;">

رویدادهایی که `js/game.js` به سرور می‌فرستد:
`EEG_CAL_START`، `START`، `PAUSE`، `SAFE_DOCK_START`، `HIT`، `GAME_OVER`، `LOAD_BENCH_START`، `LOAD_PHASE`، `LOAD_RATING`، `LOAD_BENCH_END`.

3. **Keep-alive اختیاری:** `{"type": "ping"}` ← پاسخ `{"type": "pong"}`.

---

## ۴. تغییرات دقیق مورد نیاز در خود بازی (چک‌لیست پیاده‌سازی)

### تغییر ۱: افزودن ماژول کلاینت WebSocket (`js/eeg_bridge.js`)
- کلاس `EmotivBridgeClient` را پیش از `js/game.js` لود کنید.
- آدرس پیش‌فرض: `ws://127.0.0.1:8765` (قابل ویرایش در UI).
- وضعیت‌های اتصال: `disconnected | connecting | connected | stale | error`.
- پایش تازگی پکت: اگر بیش از `2000ms` پکت `eeg_sample` نرسید (`setInterval` هر `500ms`)، وضعیت را `stale` کند.
- محاسبه نرخ پکت (`packetRateHz`) در پنجره‌های ۲ ثانیه‌ای و سن آخرین پکت (`getAgeMs()`).
- `autoReconnect` به‌صورت پیش‌فرض `false` است (فقط با تغییر تنظیمات فعال می‌شود) و `disconnect()` باید تایمرها را پاک کند.
- فقط پیام‌های با `msg.type === 'eeg_sample'` را به `onSample(msg)` بفرستد.
- متدهای `requestCalibration()` و `sendGameEvent(eventType, detail)` را پیاده کنید.

### تغییر ۲: ارتقای موتور نوروفیدبک (`js/neurofeedback.js`)
1. **حالت دوگانه (`this.mode = 'sim' | 'eeg'`):**
   - افزودن `setMode(mode)`، `getMode()`، `getLatestEeg()` و کال‌بک `onModeChanged(mode)`.
   - در حالت `sim`: اسلایدرها و کلیدهای میانبر داوری مثل قبل کار می‌کنند.
   - اگر کاربر در حالت `eeg` یکی از متدهای `adjustParameter`، `applyPreset` یا `resetValues` را بزند، سیستم به‌صورت خودکار به `mode = 'sim'` برگردد تا داده زنده روی مقدار دستی داور بازنویسی نشود.
2. **اعمال پکت زنده (`applyEegSample(sample)`):**
   - همیشه `this.latestEeg = sample` را ذخیره کنید (حتی در حالت `sim` تا در UI/CSV دیده شود).
   - فقط وقتی `this.mode === 'eeg'` است، این ۴ پارامتر را با `clamp01` روی `this.values` بنویسید و UI اسلایدرها را همگام کنید:
     - `values.attention = clamp01(p.attention)`
     - `values.relaxation = clamp01(p.relaxation)`
     - `values.cognitiveLoad = clamp01(p.cognitiveLoad)`
     - `values.fatigue = clamp01(p.fatigue_eeg + this.hitFatigueOffset)`
   - **نکته کلیدی:** `distractionLevel` از EEG خوانده نمی‌شود (`distraction_source: "GAME"`).
3. **ادغام خستگی EEG و برخوردها (`hitFatigueOffset`):**
   - فیلد `this.hitFatigueOffset = 0.0`.
   - در `registerCollision(elapsed)`:
     - اگر `mode === 'eeg'`: `hitFatigueOffset = min(0.85, hitFatigueOffset + 0.30)` و `fatigue = clamp01(eegFat + hitFatigueOffset)`.
     - اگر `mode === 'sim'`: `fatigue = min(1.0, fatigue + 0.25)`.
   - در `update(dt)`:
     - اگر `mode === 'eeg' && !safeDockActive && hitFatigueOffset > 0`: کاهش پیوسته با نرخ `0.008 / s` (تقریباً `37.5s` برای پاک شدن اثر یک برخورد `+0.30`).
   - در `recoverFromSafeDock()` و `resetTracking()`: صفر کردن `hitFatigueOffset = 0.0`.
   - آستانه فعال‌سازی Safe Dock:
     - در `registerCollision`: اگر `consecutiveHits >= 2 || values.fatigue >= 0.80` (و در `game.js` اگر `hits < 3`).
     - در `update(dt)`: اگر `values.fatigue >= 0.85 && !safeDockActive`.
4. **زمان‌بندی حواس‌پرتی سمت بازی در حالت `eeg` (`updateGameDistraction`):**
   - اگر `isSafeDock || isFamiliar`: مقدار `distractionLevel = 0.0`.
   - در غیر این صورت موج آرام سینوسی ۲۶ ثانیه‌ای همراه با رشد ملایم با `level` (جزئیات کامل در فایل فرمول‌ها).
   - بازگرداندن `enteredBurst = true` در لحظه عبور از آستانه `>= 0.55` جهت ثبت رویداد `DISTRACTOR_BURST`.

### تغییر ۳: ضبط‌کننده تله‌متری ۸۰ ستونی (`js/telemetry.js`)
- کلاس `GameTelemetryRecorder` با بازه نمونه‌برداری `0.125s` (`~8 Hz`) و ثبت آنی رویدادهای گسسته (`REC_START`، `REC_STOP`، `START`، `PAUSE`، `RESUME`، `KEY_PRESS`، `HIT`، `AVOIDED`، `LEVEL_UP`، `UPGRADE`، `SHIELD_WAVE`، `SAFE_DOCK_START`، `SAFE_DOCK_END`، `FAMILIAR_START`، `FAMILIAR_END`، `PRESET`، `RESET_SIGNALS`، `DISTRACTOR_BURST`، `EEG_MODE`، `EEG_CONNECTED`، `EEG_DISCONNECTED`، `EEG_STALE`، `EEG_ERROR`، `EEG_CAL_START`، `EEG_CAL_DONE`، `LOAD_BENCH_START`، `LOAD_PHASE`، `LOAD_RATING`، `LOAD_BENCH_END`، `LOAD_BENCH_CANCEL`، `GAME_OVER`).
- **مهم:** فرمت `timestamp_iso` باید **ISO محلی بدون منطقه زمانی (Local Naive ISO با میلی‌ثانیه)** باشد تا دقیقاً با خروجی Python هم‌تراز شود (`YYYY-MM-DDTHH:mm:ss.SSS`).
- ساختار **۸۰ ستون** (`0..79`):
  - `0..32` (۳۳ ستون): گیم‌پلی اصلی (`timestamp_iso` تا `shield_wave_active`)
  - `33..44` (۱۲ ستون): متادیتای لینک EEG و خروجی خام (`input_mode`, `eeg_connected`, `eeg_timestamp_iso`, `eeg_age_ms`, `eeg_artifact_status`, `eeg_is_frozen`, `eeg_baseline_source`, `eeg_cal_progress`, `eeg_attention_raw`, `eeg_relaxation_raw`, `eeg_load_raw`, `eeg_fatigue_raw`)
  - `45..52` (۸ ستون): ویژگی‌های کلیدی و دیباگ (`pz_alpha_log_z`, `pz_rel_theta_z`, `pz_focus_combo_z`, `pz_load_log_z`, `stillness_z`, `betaH_gamma_af34`, `hit_freeze_active`, `consecutive_hits`)
  - `53..77` (۲۵ ستون): توان خام ۵ کانال × ۵ باند (`AF3/theta` ... `AF4/gamma`)
  - `78..79` (۲ ستون): گیت مستقل `Pz` (`pz_is_frozen`, `pz_artifact_status`)
- *(اصلاح کوچک نسبت به کامنت کد فعلی: کامنت خط ۴ فایل `js/telemetry.js` نوشته `78 total` ولی در واقع ۸۰ ستون وجود دارد که پیام خط ۱۰۰۴ فایل `js/game.js` درست گفته `80-col CSV`.)*

### تغییر ۴: هماهنگ‌سازی چرخه اصلی بازی (`js/game.js`)
1. نمونه‌سازی `this.telemetry` و `this.eegBridge` در `init()`.
2. همگام‌سازی دو تاگل `EMOTIV LIVE` (`#preflight-eeg-toggle` در صفحه شروع و `#eeg-live-toggle` در پنل کناری). وقتی روشن می‌شوند:
   - `this.neuro.setMode('eeg')`
   - اگر وصل نیست، خودکار `this.eegBridge.connect(url)` فراخوانی شود.
3. در `handleEegSample(sample)`:
   - فراخوانی `this.neuro.applyEegSample(sample)`.
   - تشخیص اتمام کالیبراسیون (`_wasEegCalibrating && !sample.is_calibrating && sample.calibrated`) و لاگ `EEG_CAL_DONE`.
   - به‌روزرسانی UI (`updateEegUi(sample)`).
   - **مهم:** وقتی `telemetry.isRecording && state !== 'playing'` (مثل حین کالیبراسیون یا توقف)، باز هم تیک `~8 Hz` ثبت شود تا داده‌های Baseline از دست نروند.
4. در `tick(time, deltaMs)`:
   - اگر `!benchMods && this.neuro.getMode() === 'eeg'`، تابع `updateGameDistraction(...)` را اجرا کنید.
   - نتیجه `this.neuro.update(dt)` را بررسی کنید؛ اگر `'trigger_safe_dock'` برگرداند (و `!benchMods && !safeDockActive`)، `triggerSafeDock(...)` را اجرا کنید.
   - در `remove()` حتماً `this.eegBridge.disconnect()` و `this.stopLoadBenchTimer()` را صدا بزنید.
5. **بج وضعیت شناور EEG (`updateEegUi`):**
   - دقت کنید که به دلیل استقلال گیت `Pz`، نمایش وضعیت بر اساس `pz_is_frozen` اولویت دارد!
     - اگر `is_calibrating`: `EEG: CAL XX%` (زرد)
     - اگر `pz_is_frozen`: `EEG: Pz SPIKE / EMG ...` (زرد)
     - اگر فقط `artifact_status !== 'CLEAN'` (مثلاً پلک روی `AF3/AF4`): `EEG: Pz OK (AF BLINK)` (سبز)
     - اگر کاملاً تمیز: `EEG: CLEAN (CAL)` یا `EEG: CLEAN (UNCAL)` (سبز)
6. **تست متعادل بار شناختی (`Cognitive Load Benchmark` — 2.5 دقیقه):**
   - پروتکل `Open-loop` بدون Game Over و بدون Safe Dock و بدون Shield Wave برای سنجش واقعی ویژگی‌های Cognitive Load:
     - `LOAD_REST_1` (`20s`، کراس‌هیر `+`، درخواست خودکار `requestCalibration()` اگر EEG وصل باشد)
     - بلوک اول (`45s`): `LOAD_EASY` یا `LOAD_HARD` بسته به `order` (`E->H` یا `H->E`)
     - امتیازدهی تلاش ذهنی `1–9` (`LOAD_RATE_EASY` / `LOAD_RATE_HARD`، `10s` یا کلیک/کلید `1–9`)
     - بلوک دوم (`45s`) + امتیازدهی دوم (`10s`)
     - `LOAD_REST_2` (`20s`، کراس‌هیر `+`)
   - در این حالت فرمان‌پذیری (`steering`) روی مقدار ثابت `0.75` قفل می‌شود تا کندی فرمان با سختی مرحله قاطی نشود (`getLoadBenchModifiers()`).
   - شروع و توقف خودکار ضبط CSV با پیشوند `spacefocus_loadbench`.
   - دکمه `CANCEL` و کلید `Escape` برای لغو ایمن.
   - **توصیه:** در نسخه نهایی، `updateHud()` و `onAvoided()` در حالت Load Benchmark اختیاری هستند، اما ثبت `HIT` و `AVOIDED` و `LOAD_RATING` در CSV ضروری است.

### تغییر ۵: المان‌های UI مورد نیاز (`index.html` و `style.css`)
- ترتیب بارگذاری اسکریپت‌ها: `eeg_bridge.js` و `telemetry.js` **قبل از** `game.js`.
- بج شناور `#eeg-floating-badge` و دکمه ضبط `#csv-rec-toggle` با `z-index` بالاتر از overlayها (`z-index: 16`) تا در همه حالت‌ها (حتی قبل از پرواز و حین کالیبراسیون) قابل دسترس باشند.
- بخش `5` در منوی پیش از پرواز (`#preflight-eeg-toggle`, `#preflight-eeg-status`).
- باکس کنترل WebSocket درون `#neuro-panel`: `#eeg-live-toggle`, `#eeg-conn-state`, `#eeg-ws-url`, `#eeg-connect-btn`, `#eeg-cal-btn`, `#eeg-meta-line`.
- برچسب منبع هر پارامتر (`.src-tag`):
  - Attention: `EEG:Pz`
  - Relaxation: `EEG+EMG`
  - Cognitive Workload: `Pz θ/α` *(در نسخه v2 پیشنهادی: `T7+Pz`)*
  - Mental Fatigue: `EEG+HIT`
  - Distraction Level: `GAME`
- رابط بنچمارک بار شناختی (`#load-bench-order`, `#load-bench-start-btn`, `#load-bench-banner`, `#load-bench-crosshair`, `#load-bench-rating` با دکمه‌های `1..9`).

---

## ۵. نکات حیاتی برای نسخه **AR** (بسیار مهم برای دوستتان!)

از آنجا که بازی فرد مقصد به **AR** تغییر کرده، ایجنت AI ایشان حتماً باید این ۴ مورد را رعایت کند:

1. **آدرس WebSocket و شبکه (`localhost` در برابر دستگاه AR):**
   - روی دسکتاپ یکسان، `ws://127.0.0.1:8765` کار می‌کند.
   - اگر بازی AR روی **هدست مستقل (مثل Meta Quest) یا موبایل** اجرا می‌شود، `127.0.0.1` به خودِ هدست/موبایل اشاره می‌کند نه کامپیوتر! راه‌حل‌ها:
     - اجرای پل با `--host 0.0.0.0 --port 8765` و باز کردن پورت `8765` در فایروال و استفاده از `ws://<PC_LAN_IP>:8765`، **یا**
     - در اتصال USB (اندروید/Quest): استفاده از `adb reverse tcp:8765 tcp:8765` و حفظ `ws://127.0.0.1:8765`.
2. **محدودیت Mixed Content (`https://` در برابر `ws://`):**
   - WebXR AR روی موبایل/هدست معمولاً نیازمند `https://` است و مرورگر اتصال `ws://` ناامن به IP دیگر را مسدود می‌کند. راه‌حل‌ها:
     - استفاده از `adb reverse` روی `127.0.0.1` (مرورگر `127.0.0.1` را secure origin می‌داند)، **یا**
     - قرار دادن یک reverse proxy محلی با گواهی TLS (`wss://`).
3. **جلوگیری از حالت تهوع و ابهام دیداری در AR:**
   - افکت `.cockpit-fog` (`backdrop-filter: blur(5px)` تمام‌صفحه) روی پس‌زمینه دوربین/Passthrough در AR می‌تواند باعث **ناراحتی دیداری یا افت حس عمق** شود؛ بهتر است به‌جای blur تمام‌صفحه، از یک **حلقه/حاشیه ویگنت نیمه‌شفاف روی HUD یا کاهش وضوح هولوگرام سفینه/شیشه‌کابین مجازی** استفاده شود.
   - `peripheral-noise-overlay` و دیسترکتورهای سه‌بعدی در AR نباید میدان دید واقعی اطراف کاربر را کاملاً مسدود کنند تا ایمنی فیزیکی حفظ شود.
   - اگر محیط AR روی Unity / Godot / Unreal یا WebXR دیگر است، **نیازی به کپی UI HTML نیست**؛ فقط کافی است همان قرارداد JSON و منطق `applyEegSample` + `hitFatigueOffset` + `updateGameDistraction` + نگاشت‌های فایل `EMOTIV_FORMULAS_AND_MAPPING.md` را پیاده‌سازی کنید.
4. **مختصات فضاپیما و کریدور:**
   - محدوده‌های `X ∈ [-6.5, 6.5]`, `Y ∈ [-3.5, 3.5]` و `PLAYABLE_EXCLUSION_ZONE` (`|X| ≤ 9.5, |Y| ≤ 4.8`) مخصوص صحنه فعلی A-Frame هستند. اگر مقیاس صحنه AR تغییر کرده (مثلاً به متر کوچک‌تر روی میز یا فضای اتاق)، تمام آستانه‌های برخورد، اسپاون و exclusion zone را **نسبی به عرض/ارتفاع کریدور AR** مقیاس‌بندی کنید.

---

## ۶. اصلاحات / باگ‌های ریز شناخته‌شده در کد فعلی که در نسخه مقصد تمیز کنید

1. **کامنت `js/telemetry.js` خط ۴:** نوشته `78 total` اما هدر واقعی **۸۰ ستون** دارد (۲ ستون `pz_is_frozen` و `pz_artifact_status` در انتها اضافه شده‌اند).
2. **کامنت `js/distractors.js` خط ۱۰:** نوشته محدوده حرکت سفینه `[-8.25, +8.25] & [-3.8, +3.8]` اما در `js/ship.js` خط ۲۰۵–۲۰۶ محدوده واقعی `[-6.5, +6.5]` و `[-3.5, +3.5]` است.
3. **ناهماهنگی جزئی آستانه خستگی:** در `registerCollision()` آستانه Safe Dock برابر `0.80` و در `update(dt)` برابر `0.85` است — اگر می‌خواهید یکدست باشد، آگاهانه یکی را انتخاب کنید یا همین رفتار فعلی (جلوگیری از تریگر لحظه‌ای بدون برخورد در نوسان `0.80–0.84`) را مستند نگه دارید.
4. **فایل تست قدیمی `tools/test_stage3_offline.py`:** انتظار مقادیر قدیمی (`45%`, `130%`, `×1.50`, `impulse-control-value`) را دارد و با نسخه فعلی هم‌خوان نیست؛ از `tools/test_improvements.js` برای بررسی منطق پایه استفاده کنید (با توجه به اینکه باید تست‌های جدید EEG را هم به آن اضافه کنید).
5. **ارتقای پیشنهادی فرمول `Cognitive Load` (از v1 به v2):** در کد فعلی `Monitor/emotiv_insight_attention_cognitive_load_monitor.py`، همچنان از فرمول `v1` (`Pz: theta/alpha`) استفاده می‌شود. بر اساس تحلیل جامع چهارنفره (`2026-12-22`)، فرمول `v2` پیشنهاد شده که جزئیاتش در فایل `EMOTIV_FORMULAS_AND_MAPPING.md` آمده است.
6. **امنیت:** هرگز فایل `Monitor/.env` (شامل `EMOTIV_CLIENT_ID` و `EMOTIV_CLIENT_SECRET`) را با کسی به اشتراک نگذارید؛ فرد مقابل باید کلیدهای خودش را از حساب EMOTIV بسازد و در `Monitor/.env` سیستم خودش قرار دهد.

---

## ۷. نحوه تست و راه‌اندازی سریع

1. نصب پیش‌نیاز پایتون: `pip install websocket-client`
2. ساخت فایل `Monitor/.env` (برای فرد مقصد) با مقادیر:
   - `EMOTIV_CLIENT_ID=...`
   - `EMOTIV_CLIENT_SECRET=...`
   - `EMOTIV_SESSION_STATUS=open` (و در صورت نیاز `EMOTIV_SESSION_DEBIT=1`، `SPACEFOCUS_WS_HOST=127.0.0.1`، `SPACEFOCUS_WS_PORT=8765`)
3. باز کردن **EMOTIV Launcher** و اطمینان از وضعیت `Connected` هدست Insight.
4. اجرای یکی از این دو:
   - با GUI کامل: `python Monitor/emotiv_insight_attention_cognitive_load_monitor.py`
   - بدون GUI (فقط پل): `python Monitor/run_eeg_bridge.py` (برای AR روی شبکه: افزودن `--host 0.0.0.0 --port 8765`، و برای ضبط CSV پایتون: `--record-csv`)
5. اجرای سرور استاتیک بازی: `python -m http.server 8000` و باز کردن `http://localhost:8000`
6. روشن کردن تاگل **Connect Live EMOTIV Insight Headset**، صبر برای `EEG LIVE`، زدن **`CAL 20s`** (نشست آرام، نگاه به نقطه ثابت، فک رها، حداقل پلک) و شروع پرواز.

</div>
