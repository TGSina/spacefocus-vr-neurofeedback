<div dir="rtl" style="text-align: right;">

# مرجع کامل داده‌های Emotiv Insight، فرمول‌های Attention / Cognitive Load / Relaxation / Fatigue و نحوه اعمال در بازی

این سند تمام داده‌هایی را که از هدست **EMOTIV Insight** دریافت می‌شود، تمام مراحل پیش‌پردازش، فیلتر آرتیفکت، کالیبراسیون، **فرمول‌های واقعیِ پیاده‌سازی‌شده در کد**، **رتبه‌بندی علمی و فرمول پیشنهادی v2** (مبتنی بر تحلیل ۴ بازیکن و ۲ تست متعادل بار شناختی در `2026-12-22`) و **نگاشت ریاضی دقیق هر ۵ پارامتر روی گیم‌پلی** را مستند می‌کند.

> **سلب مسئولیت:** تمامی شاخص‌های EEG این پروژه، شاخص‌های تجربی مبتنی بر توان باند فرکانسی (`pow`) هستند و ابزار تشخیص بالینی محسوب نمی‌شوند.

---

## ۱. تمام داده‌هایی که از هدست EMOTIV Insight دریافت می‌کنیم

اتصال از طریق **Cortex API** روی `wss://localhost:6868` با جریان JSON-RPC 2.0 انجام می‌شود:
1. `requestAccess` (`clientId`, `clientSecret`)
2. `authorize` (`clientId`, `clientSecret`, `debit`, اختیاری `license`) → دریافت `cortexToken`
3. `getLicenseInfo` (بررسی `localQuota`, `licenseName`, `scopes`, `isOnline`)
4. `queryHeadsets` (انتخاب اولین هدست `status == "connected"` با اولویت نام شامل `INSIGHT`)
5. `createSession` (`status = EMOTIV_SESSION_STATUS`, پیش‌فرض `open`)
6. `subscribe` روی **دقیقاً ۲ استریم:** `["pow", "fac"]`

*(در نسخه فعلی، استریم‌های `eeg` خام، `mot` حرکت سر، `met` متریک‌های خود ایموتیو، و `eq`/`dev` کیفیت تماس سنسور **ساب‌سکرایب نمی‌شوند**؛ گرچه `eq` یا `dev` می‌توانند در آینده برای نشانگر تماس سنسور اضافه شوند.)*

### ۱.۱. استریم ۱: `pow` (توان طیفی باند فرکانسی — نرخ حدود `8 Hz`، پنجره FFT دو ثانیه‌ای)
۵ کانال هدست Emotiv Insight:
- پیشانی: `AF3`، `AF4`
- گیجگاهی: `T7`، `T8`
- آهیانه‌ای (میانی-پشتی): `Pz`

۵ باند فرکانسی روی هر کانال (در مجموع **۲۵ ویژگی عددی**):
`theta`, `alpha`, `betaL`, `betaH`, `gamma`

کلیدهای استاندارد در پایتون، WebSocket و CSV:
`AF3/theta`, `AF3/alpha`, `AF3/betaL`, `AF3/betaH`, `AF3/gamma`, `T7/...`, `Pz/...`, `T8/...`, `AF4/...`

*(هر پکت `pow` که طولش کمتر از انتظار باشد یا مقدار `NaN`/`Inf` داشته باشد، کنار گذاشته می‌شود.)*

### ۱.۲. استریم ۲: `fac` (رویدادهای چهره / پلک / EMG از خود Cortex)
فیلدهایی که در `apply_fac_gating()` خوانده می‌شوند:
- `eyeAct`: رشته (مثلاً `blink`, `winkL`, `winkR`)
- `uAct`: فعالیت نیمه بالایی صورت (مثلاً `surprise`, `frown`)
- `uPow`: شدت عددی `uAct` (`0..1`)
- `lAct`: فعالیت نیمه پایینی صورت (مثلاً `clench`, `laugh`, `smirk`, `smile`)
- `lPow`: شدت عددی `lAct` (`0..1`)

### ۱.۳. خطاهای مهم Cortex API برای عیب‌یابی سریع
- `-32000`: خطای ارتباط/داخلی Cortex با Emotiv Cloud (VPN/اینترنت/ری‌استارت Launcher)
- `-32001`: عدم تأیید دسترسی برنامه در EMOTIV Launcher (`Approve`)
- `-32004`: هدست خاموش یا قطع است
- `-32005`: سشن قبلی هنوز باز مانده
- `-32006` / `-32019`: مشکل لایسنس یا اتمام `localQuota` (استفاده از `EMOTIV_SESSION_STATUS=open`)
- `-32014` / `-32015`: توکن نامعتبر یا منقضی
- `-32016`: استریم نامعتبر یا خارج از scope لایسنس
- `-32021`: اشتباه بودن `EMOTIV_CLIENT_ID` یا `EMOTIV_CLIENT_SECRET`
- `-32024`: انقضای لایسنس

---

## ۲. پیش‌پردازش، فیلتر آرتیفکت و گیت مستقل `Pz` (مقادیر واقعی کد)

تمام ثابت‌های فعال در `Monitor/emotiv_insight_attention_cognitive_load_monitor.py`:

| ثابت | مقدار واقعی در کد | کاربرد |
|---|---|---|
| `CALIBRATION_DURATION_SEC` | `20.0 s` | مدت کالیبراسیون دستی Baseline |
| `EMA_ALPHA` | `0.25` | ضریب هموارسازی نمایی (EMA) اصلی روی پکت‌های `~8 Hz` |
| `SLOW_FATIGUE_EMA_ALPHA` | `0.015` | ضریب EMA کند برای خستگی EEG |
| `BLINK_FREEZE_SEC` | `1.5 s` | مدت فریز کانال‌های پیشانی هنگام پلک (`AF3/AF4`) |
| `EMG_FREEZE_SEC` | `0.5 s` | مدت فریز هنگام جهش EMG / عضلانی / `Pz spike` |
| `FAC_EMG_POWER_THRESH` | `0.70` | حداقل قدرت `lPow`/`uPow` برای فریز EMG از `fac` |
| `FAC_FROWN_WARN_THRESH` | `0.75` | آستانه هشدار نرم (بدون فریز!) برای `frown` |
| `THETA_BLINK_MULTIPLIER` | `3.0` | ضریب آستانه جهش تتای پیشانی برای پلک |
| `EMG_SPIKE_MULTIPLIER` | `3.5` | ضریب آستانه جهش EMG (کلی و گیجگاهی) |
| `TEMPORAL_EMG_ABS_FLOOR` | `20.0` | کف مطلق آستانه EMG گیجگاهی (`T7`/`T8`) |
| `TEMPORAL_EMG_RATIO_THRESH` | `4.0` | آستانه نسبت `T7/gamma` یا `T8/gamma` به `Pz/gamma` برای هشدار غیرفریزکننده |
| `PZ_THETA_SPIKE_FLOOR` | `35.0` | کف مطلق جهش `Pz/theta` |
| `PZ_THETA_SPIKE_MULTIPLIER` | `3.5` | ضریب جهش `Pz/theta` نسبت به Baseline |
| `MIN_LOG_STD` | `0.05` | کف انحراف معیار برای Z-score لگاریتمی (`log1p`) |
| `MIN_REL_THETA_STD` | `0.03` | کف انحراف معیار برای Z-score `Pz/rel_theta` |
| `REST1_MAX_EMG_PCT` | `30.0 %` | هشدار کیفیت `REST_1` اگر درصد EMG از این بیشتر شود |
| `REST1_MIN_CLEAN_SAMPLES` | `15` | حداقل نمونه تمیز برای گزارش `OK` در `REST_1` |

*(نکته مهم: راهنمای قدیمی `Monitor/eeg_metrics_preprocessing_guide.md` مقادیر منسوخ مثل `EMA_ALPHA = 0.2` و `EMG_SPIKE_MULTIPLIER = 3.0` را نوشته است. جدول بالا دقیقاً از سورس‌کد واقعی استخراج شده است.)*

### ۲.۱. محاسبات کمکی آرتیفکت در هر پکت `pow`

$$
\text{frontal\_theta} = \frac{\text{AF3/theta} + \text{AF4/theta}}{2}
$$

$$
\text{emg\_proxy} = \frac{1}{4}\sum_{ch \in \{\text{AF3}, \text{AF4}, \text{T7}, \text{T8}\}} \left(ch/\text{betaH} + ch/\text{gamma}\right)
$$

$$
\text{temporal\_emg\_max} = \max(\text{T7/betaH} + \text{T7/gamma},\ \text{T8/betaH} + \text{T8/gamma})
$$

$$
\text{temporal\_emg\_ratio} = \frac{\max(\text{T7/gamma},\ \text{T8/gamma})}{\max(\text{Pz/gamma},\ 0.15)}
$$

آستانه‌های پویا (تلفیق کف مطلق و Baseline فرد):
- `theta_thresh = max(45.0, base_frontal_theta * 3.0)`
- `pz_theta_thresh = max(35.0, base_pz_theta * 3.5)`
- `emg_thresh = max(25.0, base_emg_power * 3.5)`
- `temporal_emg_thresh = max(20.0, base_temporal_emg * 3.5)`

### ۲.۲. دو گیت آرتیفکت مستقل (Global/Frontal در برابر Local `Pz`)
چون **پلک زدن** عمدتاً `AF3/AF4` را خراب می‌کند اما `Pz` را آلوده نمی‌کند، دو گیت مستقل پیاده‌سازی شده است:

1. **گیت سراسری/پیشانی (`is_frozen`):**
   - فریز `1.5s` در: `fac` با `blink` یا `wink`، یا `frontal_theta > theta_thresh` (`BLINK / EOG (Frozen)`).
   - فریز `0.5s` در: `fac` با `lAct ∈ {clench, laugh, smirk, smile}` و `lPow >= 0.70`؛ یا `uAct == surprise` و `uPow >= 0.70`؛ یا `emg_proxy > emg_thresh`؛ یا `temporal_emg_max > temporal_emg_thresh`.
   - هشدار نرم بدون فریز: `uAct == frown` و `uPow >= 0.75` (`FAC (frown)`).
   - هشدار نسبت گیجگاهی بدون فریز: `temporal_emg_ratio > 4.0` (`EMG-T7/T8 (X.Xx)`) — از فریز مزمن ۹۵٪ در تماس ضعیف `T7/T8` جلوگیری می‌کند، ولی نمونه را از کالیبراسیون حذف می‌کند و `game_relaxation` را محدود می‌کند.
2. **گیت مستقل `Pz` (`pz_is_frozen`):**
   - **در پلک معمولی فریز نمی‌شود!** (فقط `is_frozen` فریز می‌شود.)
   - فقط در EMG حاد (`reason.startswith(("EMG (", "EMG /"))`)، یا `emg_proxy > emg_thresh`، یا `temporal_emg_max > temporal_emg_thresh`، یا `Pz/theta > pz_theta_thresh` (`Pz SPIKE (Frozen)`) به‌مدت `0.5s` فریز می‌شود.

### ۲.۳. کالیبراسیون Baseline و حالت‌های Fallback
دو روش ایجاد Baseline:
- **کالیبراسیون دستی ۲۰ ثانیه‌ای (`CALIBRATED_20S`):** با دکمه `CAL 20s` (یا پیام `start_calibration` از بازی). وقتی `len(_cal_att_samples) >= 5` یا `len(_cal_log_pz_alpha_samples) >= 5` باشد اعمال می‌شود.
- **کالیبراسیون خودکار در فاز `REST_1` پروتکل‌ها (`REST_1_AUTO` / `REST_1_GAMMA_ONLY`):**
  1. اگر `clean_n >= 5`: کل آمارها (`att`, `load`, `log_att`, `log_load`, `lg_af3`, `lg_af4`, `pz_*`, `base_*`) به‌روزرسانی می‌شوند (`REST_1_AUTO`).
  2. اگر `clean_n < 5` اما نمونه سالم `Pz` حداقل `5` تا باشد: فقط پارامترهای `Pz` (و در صورت امکان گامای پیشانی) آپدیت می‌شوند (`REST_1_AUTO`).
  3. اگر فقط گامای پیشانی حداقل `5` نمونه داشته باشد (اول نمونه‌های تمیز و در صورت کمتر بودن از `5`، همه نمونه‌های `REST_1`): فقط `lg_af3`/`lg_af4` آپدیت می‌شوند (`REST_1_GAMMA_ONLY`).

**مقادیر پیش‌فرض قبل از کالیبراسیون (`baseline_source == "NONE"`):**
`att: μ=0.25, σ=0.12` | `load: μ=1.20, σ=0.50` | `att_log: μ=0.22, σ=0.10` | `load_log: μ=0.78, σ=0.25` | `lg_af3/lg_af4: μ=0.60, σ=0.15` | `pz_log_alpha: μ=1.05, σ=0.30` | `pz_rel_theta: μ=0.25, σ=0.08` | `pz_log_load: μ=0.65, σ=0.28` | `base_frontal_theta=20.0`, `base_pz_theta=4.0`, `base_emg_power=10.0`, `base_temporal_emg=10.0`.

### ۲.۴. هموارسازی EMA
وقتی گیت مربوطه فریز نباشد:
$$
\text{EMA}_t = \alpha \cdot x_t + (1 - \alpha)\cdot \text{EMA}_{t-1}
$$
- برای ویژگی‌های لحظه‌ای: $\alpha = 0.25$
- برای خستگی کند `Pz`: $\alpha_{\text{slow}} = 0.015$
- هنگام فریز، مقدار قبلی EMA بدون تغییر نگه داشته می‌شود.

---

## ۳. فرمول‌های فعلی پیاده‌سازی‌شده در کد

> **تفکیک بسیار مهم:** در فایل `emotiv_insight_attention_cognitive_load_monitor.py` **دو دسته فرمول** وجود دارد:
> 1. **فرمول‌های `game_params`** که از طریق WebSocket به بازی ارسال می‌شوند و **واقعاً بازی را کنترل می‌کنند**.
> 2. **فرمول‌های نمایشگر Tkinter (`Monitor UI` / CSV مقایسه)** که روی بازی اعمال نمی‌شوند.

### ۳.۱. فرمول‌های اصلی که **واقعاً بازی را هدایت می‌کنند** (`game_params`)

#### الف) ویژگی‌های پایه `Pz` و `AF3/AF4`
$$
\text{Pz\_total} = \sum_{b \in \{\text{theta},\,\alpha,\,\text{betaL},\,\text{betaH},\,\gamma\}} \text{Pz}/b
$$
$$
\text{Pz\_rel\_theta} = \frac{\text{Pz/theta}}{\text{Pz\_total} + 10^{-6}}, \qquad
\text{Pz\_load\_ta} = \frac{\text{Pz/theta}}{\text{Pz/alpha} + 10^{-6}}
$$
$$
\text{raw\_log\_pz\_alpha} = \ln(1 + \max(0, \text{Pz/alpha})), \qquad
\text{raw\_log\_pz\_load} = \ln(1 + \max(0, \text{Pz\_load\_ta}))
$$
$$
\text{raw\_lg\_af3} = \ln(1 + \max(0, \text{AF3/gamma})), \qquad
\text{raw\_lg\_af4} = \ln(1 + \max(0, \text{AF4/gamma}))
$$

تمام این‌ها با `EMA_ALPHA = 0.25` (وقتی گیت مربوطه فریز نباشد) هموار می‌شوند و با نام `sm_*` استفاده می‌گردند. سپس Z-scoreها محاسبه و در بازه `[-4, +4]` محدود (clamp) می‌شوند:

$$
z_{\alpha} = \text{clip}\!\left(\frac{\text{sm\_log\_pz\_alpha} - \mu_{\text{pz\_log\_alpha}}}{\max(\sigma_{\text{pz\_log\_alpha}},\, 0.05)},\ -4,\ 4\right)
$$
$$
z_{\text{rel}\theta} = \text{clip}\!\left(\frac{\text{sm\_pz\_rel\_theta} - \mu_{\text{pz\_rel\_theta}}}{\max(\sigma_{\text{pz\_rel\_theta}},\, 0.03)},\ -4,\ 4\right)
$$
$$
z_{\text{focus\_combo}} = \text{clip}\!\left(0.5(-z_{\alpha}) + 0.5\,z_{\text{rel}\theta},\ -4,\ 4\right)
$$
$$
z_{\text{load}} = \text{clip}\!\left(\frac{\text{sm\_log\_pz\_load} - \mu_{\text{pz\_log\_load}}}{\max(\sigma_{\text{pz\_log\_load}},\, 0.05)},\ -4,\ 4\right)
$$
$$
\text{stillness\_z} = \text{clip}\!\left(-0.5\left(\frac{\text{sm\_lg\_af3} - \mu_{\text{af3}}}{\max(\sigma_{\text{af3}}, 0.05)} + \frac{\text{sm\_lg\_af4} - \mu_{\text{af4}}}{\max(\sigma_{\text{af4}}, 0.05)}\right),\ -4,\ 4\right)
$$

*(نکته: `stillness_z` برای هر سه `baseline_source` یعنی `CALIBRATED_20S`، `REST_1_AUTO` و `REST_1_GAMMA_ONLY` فعال است؛ اما `z_alpha`, `z_rel_theta`, `z_load` فقط در `CALIBRATED_20S` و `REST_1_AUTO` محاسبه می‌شوند و در غیر این صورت `0.0` هستند.)*

#### ب) ۱. `game_attention` (توجه — دامنه `0..1`)
- **حالت کالیبره‌شده (`CALIBRATED_20S` یا `REST_1_AUTO`):**
  $$\text{game\_attention} = \text{clip}\!\left(0.52 + 0.22 \cdot z_{\text{focus\_combo}},\ 0.05,\ 0.98\right)$$
  *(در استراحت حدود `0.52`، در بازی فعال حدود `0.74–0.85`.)*
- **حالت بدون کالیبراسیون (`NONE` یا `REST_1_GAMMA_ONLY`):**
  $$\text{game\_attention} = \text{clip}\!\left(0.82 - 0.20 \cdot \text{sm\_log\_pz\_alpha},\ 0.20,\ 0.88\right)$$

#### پ) ۲. `game_cognitive_load` (بار شناختی — نسخه `v1` فعلی در کد، دامنه `0..1`)
- **حالت کالیبره‌شده (`CALIBRATED_20S` یا `REST_1_AUTO`):**
  $$\text{game\_cognitive\_load} = \text{clip}\!\left(0.38 + 0.20 \cdot z_{\text{load}},\ 0.05,\ 0.95\right)$$
  *(در استراحت حدود `0.38`، در بازی فعال حدود `0.52–0.64`.)*
- **حالت بدون کالیبراسیون:**
  $$\text{game\_cognitive\_load} = \text{clip}\!\left(0.25 + 0.18 \cdot \text{sm\_log\_pz\_load},\ 0.15,\ 0.85\right)$$

#### ت) ۳. `game_relaxation` (آرامش عضلانی / عدم تنش — دامنه `0..1`)
- اگر `is_blink && !is_hard_emg`: مقدار قبلی حفظ می‌شود (`_last_game_relaxation`، پیش‌فرض `0.65`).
- در غیر این صورت:
  $$\text{base\_relax} = \begin{cases} \text{clip}(0.68 + 0.12 \cdot \text{stillness\_z},\ 0.20,\ 0.95) & \text{baseline\_source} \neq \text{"NONE"} \\ 0.65 & \text{baseline\_source} = \text{"NONE"} \end{cases}$$
- سپس جریمه EMG:
  - اگر EMG سخت (`EMG / ...` یا `EMG (...)`): `game_relaxation = max(0.10, base_relax - 0.35)`
  - اگر فقط هشدار EMG گیجگاهی (`temporal_emg_ratio > 4.0`): `game_relaxation = min(0.55, max(0.15, base_relax - 0.20))`
  - در غیر این صورت: `game_relaxation = base_relax`

#### ث) ۴. `game_fatigue_eeg` + تلفیق با خطای برخورد (خستگی ذهنی — دامنه `0..1`)
دو EMA کند (با $\alpha_{\text{slow}} = 0.015$، فقط وقتی `!pz_is_frozen`):
- `ema_pz_load_slow` روی `z_load`
- `ema_pz_focus_slow` روی `z_focus_combo`

سپس بخش EEG (در سقف **`0.55`** محدود می‌شود تا فقط با خطاهای واقعی به Safe Dock برسد!):
$$\text{fatigue\_eeg} = \text{clip}\!\left(0.10 + 0.15 \cdot \max(0,\, \text{slow\_load\_z}) + 0.12 \cdot \max(0,\, -\text{slow\_focus\_z}),\ 0.0,\ 0.55\right)$$

و در سمت بازی (`js/neurofeedback.js`):
$$\text{fatigue} = \text{clip}(\text{fatigue\_eeg} + \text{hitFatigueOffset},\ 0.0,\ 1.0)$$
- هر برخورد (`HIT`) در حالت `EEG_LIVE`: `hitFatigueOffset = min(0.85, hitFatigueOffset + 0.30)`.
- بازیابی تدریجی در بازی تمیز (وقتی `!safeDockActive`): `hitFatigueOffset = max(0.0, hitFatigueOffset - 0.008 * dt)` (~`37.5s` برای پاک‌شدن یک برخورد).
- پس از پایان Safe Dock: `hitFatigueOffset = 0.0`، `consecutiveHits = 0` و `fatigue = max(0.10, fatigue - 0.50)`.

#### ج) ۵. `distractionLevel` (سطح حواس‌پرتی — تولیدشده توسط بازی، نه هدست!)
در `game_params` مقدار `distraction_source: "GAME"` است. در حالت `EEG_LIVE` توسط `updateGameDistraction(elapsed, level, isSafeDock, isFamiliar)` تولید می‌شود:
- اگر `isSafeDock || isFamiliar`: برابر `0.00`.
- در غیر این صورت موج دوره‌ای ۲۶ ثانیه‌ای:
  $$\text{wave} = 0.5 - 0.5\cos\!\left(\frac{2\pi \cdot \text{elapsed}}{26.0}\right)$$
  $$\text{levelBoost} = \min\!\left(0.22,\ \max(0,\ (\text{level} - 1)\cdot 0.025)\right)$$
  $$\text{distractionLevel} = \text{round}_2\!\left(\text{clip}(0.18 + \text{levelBoost} + 0.52 \cdot \text{wave},\ 0,\ 1)\right)$$
- در عبور رو به بالای `0.55`، رویداد `DISTRACTOR_BURST` ثبت می‌شود.

---

### ۳.۲. فرمول‌های Legacy / نمایشگر Tkinter (فقط برای نمایش GUI مانیتور و مقایسه آفلاین، **متصل به بازی نیستند**)

این فرمول‌ها روی کانال‌های انتخابی کاربر (پیش‌فرض `["AF3", "AF4", "Pz"]`) محاسبه و در نوارهای مانیتور و CSV ۴۴ ستونی ذخیره می‌شوند:

- `raw_attention = mean_ch( betaL / (theta + alpha + 1e-6) )`
- `raw_cog_load = mean_ch( theta / (alpha + 1e-6) )`
- `betaH_gamma_af34 = 0.5 * ( AF3/betaH / (AF3/gamma + 1e-6) + AF4/betaH / (AF4/gamma + 1e-6) )`
- `att_log_z = clip((log1p(smoothed_att) - att_log_mean) / max(att_log_std, 0.05), -4, 4)`
- `load_log_z = clip((log1p(smoothed_load) - load_log_mean) / max(load_log_std, 0.05), -4, 4)`
- تبدیل Z-score به درصد (تابع سیگموئید):
  $$\text{pct}(z) = \text{clip}\!\left(\frac{100}{1 + e^{-0.95\,z}},\ 0,\ 100\right)$$
- دسته‌بندی سطح در Tkinter UI: `pct < 35.0 → LOW`، `35.0 <= pct < 68.0 → MEDIUM`، `pct >= 68.0 → HIGH`.

---

## ۴. یافته‌های علمی جدید (`2026-12-22`) و فرمول پیشنهادی `v2`

بر اساس نوت‌بوک مرجع `Monitor/eeg_master_comprehensive_analysis.ipynb` روی **۱۱ فایل معتبر، ۴ بازیکن مستقل (`S1..S4`)، ۲۰ برخورد واقعی (`HIT`) و ۲ تست متعادل بار شناختی (`E→H` حسین و `H→E` کاربر)**:

### ۴.۱. رتبه‌بندی فرمول‌های **توجه (`Attention`)**

| رتبه | فرمول | `U: SF` | `A2: SF` | `U: LB` | `H: SART` | آزمون افت توجه قبل از برخورد (`n=20 HIT`) | وضعیت |
|---|---|---|---|---|---|---|---|
| **۱ (پیشنهاد اصلی)** | `-z(log1p(Pz/alpha))` | `0.716` | `0.849` | `0.743` | `0.737` | `14/20` جهت مورد انتظار (`Wilcoxon p = 0.0169`)، بدون آلودگی حرکتی (`r = -0.04..+0.13`) | قوی‌ترین و مستقل‌ترین از بار شناختی |
| **۲ (کد فعلی بازی)** | `0.5(-z(log1p(Pz/alpha))) + 0.5(z(Pz/rel_theta))` | `0.759` | `0.774` | `0.735` | `0.630` | `13/20` (`Wilcoxon p = 0.0362`) | بسیار نزدیک، اما با `Pz/rel_theta` هم‌پوشانی دارد |
| ۳ | `-z(Pz/rel_alpha)` | `0.609` | `0.819` | `0.627` | `0.571` | `12/20` (`p = 0.2305`) | ضعیف‌تر در `HIT` |
| رد شده | `Pz: betaL/(theta+alpha)` | `0.304` | `0.788` | `0.431` | `0.644` | `11/20` (`p = 0.5459`) | جهت بین‌فردی برعکس می‌شود |
| فقط برای Relaxation | `-z(log1p(AF3+AF4 gamma))` | `0.883` | `0.487` | `0.716` | `0.477` | `11/20` (`p = 0.2611`) | فردمحور و حساس به EMG فک/پیشانی |

*(در تمام ۲۰ برخورد، میانه خام `Pz/alpha` از `1.635` در بازی عادی به `1.851` در بازه ۲ ثانیه قبل از برخورد افزایش یافت.)*

### ۴.۲. رتبه‌بندی فرمول‌های **بار شناختی (`Cognitive Load`)** روی ۲ تست متعادل `EASY vs HARD`

تعریف ویژگی کلیدی جدید از نوت‌بوک:
$$\text{T7/att\_betaH} = \frac{\text{T7/betaH}}{\text{T7/theta} + \text{T7/alpha} + 10^{-9}}, \qquad
\text{T7/rel\_betaH} = \frac{\text{T7/betaH}}{\sum_b \text{T7}/b + 10^{-9}}$$

| رتبه | فرمول | `User (H→E)` | `Hossein (E→H)` | `Pooled AUC` | `p_pool` | هم‌بستگی با `Attention` | وضعیت |
|---|---|---|---|---|---|---|---|
| **۱ (پیشنهاد v2)** | `0.5(-z(log1p(T7/att_betaH))) + 0.5(z(Pz/rel_theta))` | `0.647` | `0.712` | **`0.671`** | **`0.0043`** | **`+0.16`** | بهترین ترکیب متعادل و تقریباً مستقل از توجه |
| ۲ | `-z(log1p(T7/att_betaH))` | `0.645` | `0.703` | `0.654` | `0.0100` | `-0.14` | نیاز به گیت EMG گیجگاهی |
| ۳ | `z(Pz/rel_theta)` | `0.578` | `0.694` | `0.633` | `0.0264` | `+0.46` | امن‌ترین گزینه تک‌کانال (فقط `Pz`، صفر ریسک تماس `T7`) |
| ۴ | `-z(log1p(T7/gamma))` | `0.640` | `0.676` | `0.612` | `0.0628` | `+0.16` | حساس‌تر به حرکت (`r = -0.34..+0.30`) |
| **۵ (نسخه قدیمی v1 — جایگزین‌شده)** | `z(log1p(Pz: theta/alpha))` | `0.571` | `0.451` | **`0.510`** | `0.8708` | **`+0.70`** | در `EASY vs HARD` شکست خورد و هم‌پوشانی شدید با توجه دارد |

> **وضعیت پیاده‌سازی در کد (`Monitor/`):** فرمول‌های **`v2`** هم‌اکنون در `Monitor/emotiv_insight_attention_cognitive_load_monitor.py` فعال هستند:
> - **Attention `v2`:** `-z(log1p(Pz/alpha))`
> - **Cognitive Load `v2`:** `0.5 × (-z(log1p(T7/att_betaH))) + 0.5 × z(Pz/rel_theta)` با گیت مستقل EMG/تماس `T7` و **بازگشت خودکار به `z(Pz/rel_theta)` (`Pz_fallback`)** در صورت تماس ضعیف یا نویز `T7`.
> - **محدودیت علمی:** نتیجه `Attention` (`Pz/alpha`) روی ۴ نفر و ۲۰ برخورد مستحکم است؛ نتیجه `Cognitive Load` (`v2`) فعلاً روی ۲ تست متعادل `LOAD_BENCHMARK` به دست آمده و بهتر است روی ۱–۲ آزمودنی دیگر نیز تایید شود.

---

## ۵. نحوه اعمال دقیق هر ۵ پارامتر روی گیم‌پلی

### ۵.۱. مقادیر پیش‌فرض در حالت شبیه‌ساز (`SIM`)
`attention = 0.70`, `relaxation = 0.60`, `cognitiveLoad = 0.40`, `fatigue = 0.15`, `distractionLevel = 0.30`.

### ۵.۲. ۱. توجه (`attention ∈ [0, 1]`)
- **حداکثر سرعت مانور سفینه (`js/ship.js`):**
  $$\text{speedFactor} = (0.35 + 1.00 \cdot \text{attention}) \times \text{wingBonus}$$
  (`baseSpeed = 6.8` واحد/ثانیه، `wingBonus = 1.10` در صورت داشتن ارتقای بال‌ها؛ دامنه پایه `35%` تا `135%`.)
- **واکنش‌پذیری / اینرسی فرمان (`js/ship.js`):**
  $$\text{responsiveness} = (3.2 + 18.8 \cdot \text{attention}) \times \text{wingRespBonus}$$
  (`wingRespBonus = 1.15` با ارتقای بال‌ها؛ در توجه پایین فرمان تنبل و با تاخیر است، در توجه بالا آنی.)
- **زاویه چرخش سفینه (Banking):**
  - `tiltSmoothing = min(1, dt * (4.0 + 8.0 * attention))`
  - هدف `rot.z = -(vx / baseSpeed) * 0.28` و `rot.x = (vy / baseSpeed) * 0.16`
- **مه کابین (`#cockpit-fog` در `js/game.js`):**
  - اگر `attention < 0.50`: `fogOpacity = (0.50 - attention) * 1.7` (حداکثر `0.85` در توجه `0`).
  - در غیر این صورت: `fogOpacity = 0`.
- **رنگ شعله موتور (`attention >= 0.60`):**
  - Ship 1 (`Aegis`): متمرکز `#55ecff` / غیرمتمرکز `#ff9e42`
  - Ship 2 (`Vanguard`): متمرکز `#22ff88` / غیرمتمرکز `#e08833`
  - Ship 3 (`Solaris`): متمرکز `#ff2a85` / غیرمتمرکز `#ff80aa`
- **امتیاز هر شهاب‌سنگ جاخالی‌شده:**
  $$\text{points} = \text{round}\Big(\big(10 + \text{round}(10 \cdot \text{attention})\big) \times \text{rewardMultiplier}\Big)$$
- **شارژ Shield Wave (کنترل تکانه):** جزئیات در بند ۵.۶.

### ۵.۳. ۲. آرامش / ریلکسیشن (`relaxation ∈ [0, 1]`)
- **ضریب پیشرفت و امتیاز (`rewardMultiplier`):**
  $$\text{rewardMultiplier} = \begin{cases} 2.0 & \text{if } \text{relaxation} \ge 0.60 \text{ AND } \text{attention} \ge 0.50 \\ 1.0 & \text{otherwise} \end{cases}$$
- **اثر روی پیشرفت:**
  - عبور از هر شهاب‌سنگ (`onAvoided`): `+4.0 * rewardMultiplier` درصد
  - پیشرفت پیوسته حین پرواز (`tick`، فقط وقتی `!safeDockActive && !familiarActive && !isHitFrozen && !isStationary`): `+0.75 * rewardMultiplier * dt` درصد/ثانیه
- **اثر صوتی:** در `playAvoid(multiplier)`، اگر `multiplier >= 2` فرکانس پایه از `440 Hz` (A4) به `587.33 Hz` (D5) بالا می‌رود.

### ۵.۴. ۳. بار شناختی (`cognitiveLoad ∈ [0, 1]`) — حلقه بسته انطباقی (امدادرسانی در Overload)
در `js/neurofeedback.js → getObstacleModifiers()`:
- **ضریب سرعت شهاب‌سنگ‌ها** (`baseTravelSpeed = 13`):
  $$\text{speedScale} = 1.65 - 0.90 \cdot \text{load}$$
  - بار کم (`0.0`): `1.65×` (سریع‌تر / چالش‌برانگیز)
  - بار متوسط (`0.40`): `1.29×`
  - بار بالا (`1.0`): `0.75×` (کندتر / امدادرسانی)
- **ضریب فاصله زمانی اسپاون** (`baseInterval = 1.25s`، حداقل مطلق `0.42s`):
  $$\text{intervalScale} = \text{clip}(0.40 + 1.40 \cdot \text{load},\ 0.40,\ 1.85)$$
  - بار کم (`0.0`): `0.40×` (`~0.50s`)
  - بار بالا (`1.0`): `1.80×` (`~2.25s`)
- **تراکم خوشه موانع (`density`):**
  - `load >= 0.70` → `1` شهاب‌سنگ (`SPARSE / RELIEF`)
  - `0.30 < load < 0.70` → `2` شهاب‌سنگ (`MODERATE`)
  - `load <= 0.30` → `3` شهاب‌سنگ (`HIGH DENSITY / CHALLENGE`)

*(در فاز **Cognitive Load Benchmark** مقادیر ثابت هستند و توسط `cognitiveLoad` تغییر نمی‌کنند:
`LOAD_EASY`: `density=1, speedScale=0.75, intervalScale=1.65, distraction=0.0, steering=0.75`
`LOAD_HARD`: `density=3, speedScale=1.55, intervalScale=0.48, distraction=0.80, steering=0.75`)*

### ۵.۵. ۴. خستگی ذهنی (`fatigue ∈ [0, 1]`) — ایستگاه امن (Safe Dock)
- **شرایط فعال‌سازی:**
  - هنگام برخورد (`onHit`، وقتی `hits < 3`): اگر `consecutiveHits >= 2` (فاصله دو برخورد `< 10.0s`) **یا** `fatigue >= 0.80`.
  - در هر فریم (`update(dt)`): اگر `fatigue >= 0.85 && !safeDockActive` (در حالت غیر Load Benchmark).
- **رفتار Safe Dock (`12.0s`):**
  - خلبان خودکار (ملایم به مرکز: `targetX = sin(t*1.5)*0.4`, `targetY = cos(t*1.2)*0.3`)، قفل ورودی دستی
  - ترمیم `1` واحد از آسیب بدنه (`if (hits > 0) hits--`)
  - سپر سبز سه‌بعدی چرخان + بنر تنفس + موزیک آرامش‌بخش
  - کنار زدن شهاب‌سنگ‌های موجود با سرعت `±3.5` در محور `X` و توقف اسپاون جدید
  - پاکسازی کامل دیسترکتورها و توقف امتیازدهی / پیشرفت / لول‌آپ / Shield Wave
  - در پایان: `consecutiveHits = 0`, `hitFatigueOffset = 0.0`, `fatigue = max(0.10, fatigue - 0.50)`.

### ۵.۶. ۵. سطح حواس‌پرتی (`distractionLevel ∈ [0, 1]`) و Shield Wave
- **لایه نویز ۲ بعدی حاشیه صفحه (`#peripheral-noise-overlay`):**
  - اگر `shieldCalmSuppression > 0 || distractionLevel <= 0.15`: `opacity = 0`.
  - در غیر این صورت: `opacity = 0.20 + (distractionLevel - 0.15) * 0.75` (محدوده `0.20` تا `0.84`؛ ۷۰٪ مرکز تصویر کاملاً شفاف است).
- **دیسترکتورهای سه‌بعدی پیرامونی (`js/distractors.js`):**
  - وقتی `distractionLevel > 0.15 && shieldCalmSuppression <= 0` اسپاون می‌شوند.
  - بازه اسپاون: `lerp(4.0, 1.1, distractionLevel) * (0.85 + rand * 0.3)` ثانیه.
  - ۳ نوع (خارج از کریدور ممنوعه `|X| <= 9.5, |Y| <= 4.8`):
    - ۴۰٪ شهاب نئونی (`Neon Comet`)
    - ۳۲٪ بوی چشمک‌زن (`Signal Buoy`)
    - ۲۸٪ ترکش هولوگرافیک (`Noise Shards`)
- **پاداش کنترل تکانه (`Shield Wave`):**
  - اگر `(distractors.length > 0 || distractionLevel >= 0.35) && attention >= 0.70 && shieldCalmSuppression <= 0`: تایمر `sustainedFocusTimer += dt`.
  - اگر `attention < 0.60`: تایمر با سرعت `2.0 * dt` کم می‌شود (بین `0.60` تا `0.70` ثابت می‌ماند).
  - با رسیدن به **`3.5s`** پیوسته (و در حالت غیر `safeDock` و غیر `loadBench`):
    - نابودی همه شهاب‌سنگ‌های جلوی سفینه (`z < 2.0`)
    - محو کردن دیسترکتورهای پیرامونی + `3.0s` آرامش (`shieldCalmSuppression = 3.0`)
    - پاداش **`+15.0%`** روی نوار پیشرفت لول
    - انیمیشن موج سه‌بعدی `0.85s` (`scale: 1 → 25`).

### ۵.۷. قوانین محافظتی و گیم‌پلی همراه
- **فاز آشنایی (`Getting Familiar`):** `8.0s` اول هر پرواز (بدون موانع و دیسترکتور، قابل پرش با `Space`).
- **کول‌داون برخورد:** `0.65s` (در `onHit`).
- **فریز پیشرفت بعد از برخورد (`hitFreezeDuration`):** `0.40s` (در طول آن هیچ پیشرفتی و هیچ `onAvoided` ثبت نمی‌شود).
- **ضد ایستایی (`Anti-Idling`):** اگر کاربر `>= 1.0s` بدون ورودی حرکتی و سرعت `<= 0.20` باشد، `isStationary = true` می‌شود (توقف امتیاز/پیشرفت + شلیک هدفمند روی مختصات سفینه با `spawnClock <= 0.65s` و `interval <= 0.75s`).
- **ضد کمپینگ (`Anti-Camping`):** اگر `shipX <= -3.6 && shipY >= 1.5` (۱۰۰٪ هدف‌گیری) یا گوشه‌های دیگر `|shipX| >= 3.8 && |shipY| >= 1.6` (۷۵٪ احتمال هدف‌گیری)، شهاب‌سنگ اول خوشه روی `shipPos ± (0.2, 0.175)` اسپاون می‌شود.
- **فاصله‌گذاری جوایز:** به ازای هر **۴ لول آپ** (لول‌های `5, 9, 13, 17`) یکی از ۴ ارتقا (`wings`, `engine`, `shield`, `pet`) به‌صورت تصادفی اهدا می‌شود؛ پس از تکمیل هر ۴ ارتقا، `+250` امتیاز اضافه داده می‌شود.
- **Game Over:** در `hits >= 3` (در حالت Load Benchmark غیرفعال است).

---

## ۶. ساختار دقیق فایل‌های CSV خروجی

1. **CSV سمت مانیتور پایتون (`ExperimentRecorder` — ۴۴ ستون):**
   - `14` ستون پایه: `timestamp_iso`, `elapsed_sec`, `phase_label`, `phase_elapsed_sec`, `is_task_active`, `sart_digit`, `sart_event`, `sart_rt_ms`, `artifact_status`, `is_frozen`, `att_raw`, `att_pct`, `load_raw`, `load_pct`
   - `25` ستون باند خام: `AF3/theta` تا `AF4/gamma`
   - `5` ستون افزوده: `stillness_z`, `stillness_pct`, `att_log_z`, `load_log_z`, `betaH_gamma_af34`
2. **CSV خودکفای سمت بازی (`GameTelemetryRecorder` — ۸۰ ستون):**
   - `33` ستون گیم‌پلی (`0..32`)
   - `12` ستون لینک/آرتیفکت/پارامتر خام EEG (`33..44`)
   - `8` ستون ویژگی‌های پردازش‌شده و دیباگ (`45..52`)
   - `25` ستون باند خام `pow` (`53..77`)
   - `2` ستون گیت مستقل `Pz` (`78..79`: `pz_is_frozen`, `pz_artifact_status`)
   - پیشوند فایل: `spacefocus_game_*.csv` یا `spacefocus_loadbench_*.csv`.

---

## ۷. پریست‌های شبیه‌سازی داوری (برای تست بدون هدست)

| نام پریست | کلید | `attention` | `relaxation` | `cognitiveLoad` | `fatigue` | `distractionLevel` |
|---|---|---|---|---|---|---|
| `flow` (Deep Flow 2x) | `Z` / `F1` | `0.85` | `0.75` | `0.40` | `0.10` | `0.20` |
| `adhd_inattention` (Low Attention) | `X` / `F2` | `0.25` | `0.35` | `0.50` | `0.40` | `0.65` |
| `high_fatigue` (Trigger Safe Dock) | `C` / `F3` | `0.45` | `0.30` | `0.80` | `0.85` | `0.35` |
| `distractor_storm` (Distractor Storm) | `V` / `F4` | `0.80` | `0.60` | `0.60` | `0.20` | `0.85` |
| `defaults` (Reset All) | `B` / `F5` / `` ` `` | `0.70` | `0.60` | `0.40` | `0.15` | `0.30` |

</div>
