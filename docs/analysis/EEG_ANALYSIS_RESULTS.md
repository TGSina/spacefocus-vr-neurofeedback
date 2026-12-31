# EEG Analysis & Statistical Results

This document is the plain-English summary of the full EEG validation notebook:

- **Source Notebook (with saved figures & outputs):** **[eeg_master_comprehensive_analysis.ipynb](eeg_master_comprehensive_analysis.ipynb)** *(markdown cells inside the notebook are written in Persian; code and printed outputs are in English)*

> **Honest Scope:** All metrics are experimental within-session proxies tested on a small pilot cohort (**4 subjects, 11 valid CSVs, 20 real collisions, 2 counterbalanced Load Benchmark runs**). They are **not** clinical diagnostics.

---

## 1. Data Audit & Hygiene (`11` Valid CSVs, `4` Subjects)

Subjects: **`S1 User`**, **`S2 Amirali`**, **`S3 Amir`**, **`S4 Hossein`**.

| Dataset | Subject | Task | Rows | Duration (s) | Missing Bands | Frontal Frozen % | Decoupled `Pz` Frozen % |
|---|---|---|---:|---:|---:|---:|---:|
| `U: S1 SART` | S1 User | SART | 602 | 75.2 | 0 | 100.0% *(old bug)* | — |
| `U: S2 SART*` | S1 User | SART (no S7) | 1204 | 150.4 | 0 | 74.3% | — |
| `U: S2 S7` | S1 User | `SERIAL_7` | 481 | 60.1 | 0 | 58.0% | — |
| `A2: Bench` | S2 Amirali | SART + S7 | 1682 | 210.2 | 0 | 70.6% | — |
| `H: Bench` | S4 Hossein | SART + S7 | 1681 | 210.1 | 0 | 37.0% | — |
| `A2: SF` | S2 Amirali | Space Focus | 1266 | 158.3 | 0 | 40.4% | — |
| `U: SF` | S1 User | Space Focus + Game | 1266 | 158.3 | 0 | 30.0% | — |
| `Amir: SF` | S3 Amir | Live SF (`3 HIT`) | 2704 | 329.4 | 0 | 87.8% | — |
| `H: SF` | S4 Hossein | Live SF (`9 HIT`) | 1708 | 191.1 | 0 | 28.6% | **3.9%** |
| `H: LB (E→H)` | S4 Hossein | LoadBench (`5 HIT`) | 1294 | 171.4 | 0 | 37.1% | **6.7%** |
| `U: LB (H→E)` | S1 User | LoadBench (`3 HIT`) | 1175 | 142.1 | 0 | 23.1% | **0.0%** |

**Excluded data:**
- The corrupted `SERIAL_7` phase (**391 rows**) inside `eeg_benchmark_20261219_190155.csv` was removed and replaced by `eeg_serial_7_20261219_190533.csv`.
- `eeg relaxed.csv` contained only unlabeled `IDLE` rows and was excluded from task comparisons.

**Key engineering win:** Decoupling the `Pz` artifact gate from frontal eye-blink freezes slashed frozen-sample rates from **`100.0%`** (early bug) and **`23–88%`** (frontal gate) down to **`0.0% – 6.7%`**.

---

## 2. Attention Formula Selection (Winner: **`-z(log1p(Pz/alpha))`**)

Tested on **2-second epochs** against 4 criteria: (1) `REST` vs `PLAY`/`SART` separation across 4 sessions, (2) consistent direction across all players, (3) zero motor contamination, and (4) pre-collision attention-lapse detection across **`n = 20` real-game HITs** (`Hossein 14`, `Amir 3`, `User 3`; window `-2..0 s` vs session play median, Wilcoxon signed-rank test).

### A. `REST` vs `PLAY` / `SART` Directional AUC (Pooled `R1+R2`)

| Candidate Formula | `U: SF` | `A2: SF` | `U: LB (Play vs Rest)` | `H: SART` |
|---|---:|---:|---:|---:|
| **`-z(log1p(Pz/alpha))` *(Selected `v2`)*** | **0.716** | **0.849** | **0.743** | **0.737** |
| `0.5(-z Pz/alpha) + 0.5(z Pz/rel_theta)` *(Old `v1`)* | 0.759 | 0.774 | 0.735 | 0.630 |
| `-z(Pz/rel_alpha)` | 0.609 | 0.819 | 0.627 | 0.571 |
| `z(Pz betaL/(theta+alpha))` *(Rejected)* | 0.304 | 0.788 | 0.431 | 0.644 |
| `-z(log AF3+AF4 gamma)` *(Relaxation only)* | 0.883 | 0.487 | 0.716 | 0.477 |

### B. `n = 20` Real-Game Collision Lapse Test (Pre-Hit `-2..0 s`, Wilcoxon)

| Candidate | Expected Direction | Hits Matching Direction | Wilcoxon `p` |
|---|---|---:|---:|
| **`Pz/alpha` (UP = lapse)** | UP | **14 / 20** | **`0.0169`** |
| `Pz combo` (DOWN = lapse) | DOWN | 13 / 20 | `0.0362` |
| `Pz/rel_alpha` (UP = lapse) | UP | 12 / 20 | `0.2305` |
| `Pz betaL/(theta+alpha)` (DOWN = lapse) | DOWN | 11 / 20 | `0.5459` |
| `AF3+AF4 log gamma` (UP = tension) | UP | 11 / 20 | `0.2611` |

- **Raw `Pz/alpha` median:** rose from **`1.635`** (normal gameplay) to **`1.851`** in the 2 seconds right before collision!
- **Why `-z(log1p(Pz/alpha))` won:** It was the only candidate passing **all criteria** — consistent `REST→PLAY` shift across all 4 players, significant pre-hit lapse detection (`p = 0.0169`), near-zero motor contamination (`r = -0.04` to `+0.13`), and clean separation from Cognitive Load (by removing `Pz/rel_theta`).

---

## 3. Cognitive Load Formula Selection (Winner: **`T7/att_betaH + Pz/rel_theta`**)

Tested on **2 counterbalanced `LOAD_BENCHMARK` sessions** (eliminating fatigue/order bias):
- **`Hossein (S4)` (`EASY → HARD`):** `0` hits in `EASY` vs `5` hits in `HARD`.
- **`User (S1)` (`HARD → EASY`):** `0` hits in `EASY` (effort rating **`1/9`**) vs `3` hits in `HARD` (effort rating **`6/9`**).

Key feature definition: `T7/att_betaH = T7/betaH / (T7/theta + T7/alpha + 1e-9)`.

| Formula | `User (H→E)` | `Hossein (E→H)` | **Pooled AUC** | `p_pool` | Median Spearman `r` w/ Attention |
|---|---:|---:|---:|---:|---:|
| **`0.5(-z T7/att_betaH) + 0.5(z Pz/rel_theta)` *(Active `v2`)*** | **0.647** | **0.712** | **0.671** | **`0.0043`** | **`+0.16`** |
| `-z(log T7/att_betaH)` | 0.645 | 0.703 | 0.654 | `0.0100` | `-0.14` |
| `-z(T7/rel_betaH)` | 0.621 | 0.683 | 0.639 | `0.0204` | `-0.15` |
| **`z(Pz/rel_theta)` *(Active `Pz_fallback`)*** | **0.578** | **0.694** | **0.633** | **`0.0264`** | `+0.46` |
| `z(log T7/(theta/gamma))` | 0.611 | 0.645 | 0.615 | `0.0562` | `+0.02` |
| `-z(log T7/gamma)` | 0.640 | 0.676 | 0.612 | `0.0628` | `+0.16` |
| `-z(log Pz/gamma)` *(Individual-dependent)* | 0.437 | 0.880 | 0.675 | `0.0035` | `+0.04` |
| `z(log Pz theta/alpha)` *(Old `v1` — Replaced)* | 0.571 | 0.451 | **`0.510`** | **`0.8708`** | **`+0.70`** |

**Why `v2` replaced `v1`:**
- Old `v1` (`Pz theta/alpha`) **failed** `EASY vs HARD` (`AUC = 0.510`, `p = 0.8708`) and overlapped heavily with Attention (`r = +0.70`).
- New `v2` combines `T7/att_betaH` and `Pz/rel_theta`: **both** parts worked in **both** counterbalanced orders (`p <= 0.0264`), pooled AUC reached **`0.671` (`p = 0.0043`)**, overlap with Attention dropped to **`r = +0.16`**, and the code falls back automatically to `z(Pz/rel_theta)` when `T7` fails EMG/contact checks.
- Note on `-z(log Pz/gamma)`: pooled AUC looks high (`0.675`) only because `Hossein` was `0.880` while `User` flipped below chance (`0.437`), so it was rejected as a general formula.

---

## 4. Motor Contamination Check (`is_moving` Spearman `r`, 2s Epochs)

| Feature | `S3 Amir` | `S4 Hossein` | `S1 User (LoadBench)` | Assessment |
|---|---:|---:|---:|---|
| **`Pz/alpha`** | `-0.04` | `+0.13` | `-0.04` | Very clean |
| **`Pz/rel_theta`** | `-0.00` | `-0.16` | `+0.11` | Clean |
| `Pz/load_ta` | `+0.05` | `-0.12` | `+0.13` | Clean |
| **`T7/att_betaH`** | `+0.02` | `+0.17` | `-0.22` | Acceptable (guarded by `T7` EMG gate) |
| `T7/rel_betaH` | `-0.01` | `+0.23` | `-0.20` | Acceptable |
| `T7/gamma` | `+0.21` | `+0.30` | `-0.34` | More motion-sensitive |
| `Pz/gamma` | `+0.14` | `+0.13` | `+0.09` | Clean but individual-dependent |

---

## 5. Leave-One-Session-Out (`LOSO`) ML Transfer Benchmark

Tested `LogisticRegression(C=0.2)` with `StandardScaler` across the 3 complete `REST → PLAY → REST` Space Focus sessions (`U: SF`, `A2: SF`, `U: LB`):

| Feature Set | `U: SF` | `A2: SF` | `U: LB` | **Mean ROC AUC** |
|---|---:|---:|---:|---:|
| **`Pz alpha+theta` (2 features)** | `0.700` | **`0.865`** | `0.740` | **`0.768`** |
| `5ch log-band` (25 features) | `0.791` | `0.619` | `0.751` | `0.720` |
| `Pz+T7 core` (4 features) | `0.704` | `0.545` | `0.749` | `0.666` |
| `AF3+AF4 gamma` (2 features) | `0.854` | `0.470` | `0.639` | `0.655` |

**Takeaway:** A compact **2-feature `Pz` rule** generalized better across subjects and sessions (`0.768`) than feeding all 25 spectral bands into Logistic Regression (`0.720`), confirming that simple `REST_1`-normalized interpretable features resist overfitting.

---

## 6. Master 12-Column Synthesis & Honest Limitations

The notebook's **Figure 5** renders the full 12-column directional AUC heatmap spanning `SART` (`U1`, `U2`, `A2`, `H`), `SERIAL_7` (`U2`, `A2`, `H`), `Space Focus REST→PLAY` (`U`, `A2`, `U LB`), and `HARD vs EASY` (`U`, `H`).

**Honest limitations to keep in mind:**
- **`Attention` (`Pz/alpha`)** is well supported across **4 subjects** and **20 real-game collisions**.
- **`Cognitive Load v2` (`T7/att_betaH` + `Pz/rel_theta`)** is currently validated on **2 counterbalanced `LOAD_BENCHMARK` sessions** (`S1` and `S4`). Collecting 1–2 additional `LOAD_BENCHMARK` runs on **`S2 Amirali`** and **`S3 Amir`** is the recommended next step to strengthen cross-subject confidence.
- **Muse 2 vs Emotiv analysis scope:** The quantitative `v2` benchmark above used **Emotiv Insight** recordings (`AF3, T7, Pz, T8, AF4`). Muse 2 uses its own literature-backed `AF7/AF8` frontal formulas (see [../muse2/MUSE2_GUIDE.md](../muse2/MUSE2_GUIDE.md)).

---

## 7. How to Re-Run the Notebook Locally

Raw participant CSV recordings are **not committed to Git** (ignored by `.gitignore` under `eeg_*.csv`, `spacefocus_*.csv`, and `data/`). All figures and printed outputs are already saved inside **[eeg_master_comprehensive_analysis.ipynb](eeg_master_comprehensive_analysis.ipynb)** for viewing.

To re-execute the code cells yourself:
1. Because this notebook sits in `docs/analysis/` (two folders below the repo root), its helper `resolve_data_dir()` searches `.`, `Monitor`, and `../Monitor` relative to the Jupyter working directory — **not** `../../Monitor`. Either:
   - Place the 11 recorded Monitor CSV files directly inside **`docs/analysis/`**, **or**
   - Put them in **`Monitor/`** and start Jupyter with its working directory set to the **repository root**.
2. Install Jupyter + scientific libraries (`pandas`, `numpy`, `scipy`, `matplotlib`, `seaborn`, `scikit-learn`).
3. Open `docs/analysis/eeg_master_comprehensive_analysis.ipynb` in VS Code or Jupyter Lab and run all cells.
