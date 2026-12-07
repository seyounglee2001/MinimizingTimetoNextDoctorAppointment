# Licensing & Physician Scheduling Optimization

> **⚠️ All data in this repository is fake.**
> Every number, physician, state assignment, cost and schedule in the final output files and in the dashboard comes from **synthetic (fabricated) model outputs** created for demonstration. None of it describes real patients, physicians, bookings, prices or business results. Physicians appear only under anonymous labels (P1–P10).

This repository contains an interactive dashboard (published with GitHub Pages) and documents the optimization model behind it. The model answers two questions for a virtual-first healthcare platform:

1. **Licensing:** Which physician–state license pairings should be purchased next to maximize revenue adjusted for patient waiting time, while keeping each physician at least 85% utilized?
2. **Scheduling:** How should existing physician schedules be shifted, or supplemented with extra paid slots, to better match when patients want appointments?

A physician can see a patient only if they are licensed in the patient's state **and** have an open slot when the patient wants one. Licensing decides *which* patients a physician can serve; scheduling decides *when*. The model optimizes both together.

---

## Contents

- [How the model was built](#how-the-model-was-built)
- [What the model optimizes](#what-the-model-optimizes)
- [Decision variables](#decision-variables)
- [Key constraints](#key-constraints)
- [How the model was run](#how-the-model-was-run)
- [Outputs](#outputs)
- [The dashboard](#the-dashboard)
- [Limitations](#limitations)

---

## How the model was built

The model has three stages: **(1) reconstruct demand, (2) forecast it, (3) optimize capacity against it.**

### 1. Data preparation and demand reconstruction

Ten source datasets were used: patient shopping activity (appointment-list views, Time to Next Appointment (TiNA) events, landing-page visits and identity matches), bookings, advertising data (state ad-targeting changes and campaign clicks), license purchase costs, physician shifts and licenses.

- **Shopping sessions.** Appointment-list views and TiNA events were grouped into sessions per user and state. A new session starts after more than 30 minutes of inactivity. The first TiNA event in a session counts as one patient **arrival**.
- **Booking match.** Each booking with a known user was linked to that user's most recent session in the same state within the previous 24 hours.
- **Advertising adjustment.** Hourly arrivals were scaled up to what they would have been with ads running all the time. The adjustment assumes 20% of traffic is organic and continues during ad blackouts.
- **Booking probability.** A logistic regression of booking (yes/no) on the displayed wait time gives the probability of booking when **no wait** is shown.
- **Reconstructed demand.** Ad-adjusted arrivals × booking probability at zero wait. For each state-week, reconstructed demand is the larger of this estimate and the observed number of bookings.

### 2. Forecasting

- Two methods were compared on the same six held-out weeks: a **four-week moving average** and a **twelve-week linear trend**.
- The linear trend performed better (19.5% vs 23.5% weighted absolute percentage error) and was used to forecast the target week for all 50 states and Washington, D.C.
- **Scenarios:** the point forecast is the central case (**P50**). The 10th and 90th percentiles of held-out forecast errors define a low (**P10**) and a high (**P90**) case.
- Each state's weekly forecast was spread across the 168 hours of the week using its historical arrival pattern, then converted to Pacific Time to line up with physician schedules.

### 3. Baseline capacity

- The baseline schedule comes from the most recent historical week with the largest active physician roster.
- Overlapping shifts were merged so the same time isn't counted twice.
- Each physician's available minutes per hour were divided by 15 and rounded down to whole **15-minute appointment slots**. The baseline in this run has **1,287 slots across 10 physicians**.

---

## What the model optimizes

The final stage is a **mixed-integer linear program** solved with **Gurobi**, using two objectives in priority order.

**Primary objective: maximize wait-adjusted revenue.** Each served appointment earns $80, minus $10 for every hour the patient waits (up to 3 hours):

$$\max \sum_{d,s,t,k} (80 - 10k)\, y_{dstk}$$

**Secondary objective: minimize implementation cost**, while keeping the primary objective at its optimal value:

$$\min \sum_{(d,s)} c_s\, x_{ds} \;+\; 25 \sum_{d,h} g_{dh} \;+\; \tfrac{1}{2} \sum_{d,h} \Delta_{dh}$$

The three cost terms are the full upfront cost of each new license, $25 per added 15-minute slot, and $1 per regular slot moved. A move lowers one hour and raises another, so the sum of changes is halved to count each move once.

> "Wait-adjusted revenue" is a planning score, not profit. Implementation costs are handled separately in the secondary objective.

### Indices

| Symbol | Meaning |
|---|---|
| $d$ | physician |
| $s$ | patient state (50 states + D.C.) |
| $t$ | hour when demand arrives (0–167, Pacific Time) |
| $h$ | hour when the patient is served, $h = t + k$ |
| $k$ | wait in hours, $k \in \{0,1,2,3\}$ |

---

## Decision variables

| Variable | Type | Meaning |
|---|---|---|
| $x_{ds}$ | binary | 1 if a license is purchased for physician $d$ in state $s$ |
| $z_{dh}$ | integer ≥ 0 | regular appointment slots for physician $d$ in hour $h$ (lets slots move) |
| $g_{dh}$ | integer ≥ 0 | **added** (paid) slots for physician $d$ in hour $h$ |
| $y_{dstk}$ | integer ≥ 0 | appointments from state $s$ arriving in hour $t$, served by physician $d$ after a $k$-hour wait |
| $u_{st}$ | integer ≥ 0 | forecast appointments left unserved (helper) |
| $\Delta_{dh}$ | continuous ≥ 0 | absolute change in regular slots vs. the baseline (helper) |

## Key constraints

| Constraint | In plain terms |
|---|---|
| **Demand balance** | Every forecast appointment is either served within 3 hours or counted as unmet. |
| **Licensing** | A physician can serve a state's patients only with an existing or newly purchased license there. |
| **Hourly capacity** | Appointments in an hour can't exceed that physician's regular + added slots. Each hour holds at most 4 slots, and only in hours the physician has historically worked. |
| **Schedule changes** | Each physician keeps the same number of regular weekly slots (they move, not grow). At most **129** slots may move in total (about 10% of baseline). |
| **Added capacity** | At most **41** added slots across all physicians. Added slots in an hour can't exceed the appointments assigned to it, and weekly workload limits apply. |
| **License budget** | Total new-license spend ≤ 5 × the median state license cost ($3,315 in this run). |
| **Utilization** | In the final integrated plan, every physician must be at least **85%** booked. This rule is relaxed in sensitivity runs. |

---

## How the model was run

### Run settings (this output)

| Setting | Value |
|---|---|
| Data cutoff | Nov 23, 2026 |
| Forecast (target) week | Nov 30 – Dec 6, 2026 (Pacific Time) |
| Baseline schedule week | Nov 16 – 22, 2026 |
| Demand case | P50 (sensitivity: P10, P90) |
| Max moved slots / added slots | 129 / 41 |
| License budget | $3,315 |
| Minimum physician utilization | 85% (integrated plan only) |

### Pipeline steps

1. **Clean and join** the source datasets (timestamps standardized to UTC and patient-local time, duplicates and invalid records removed, overlapping shifts merged, licenses expanded to daily eligibility).
2. **Reconstruct demand** (sessions → arrivals → advertising adjustment → zero-wait booking probability).
3. **Forecast** the target week by state and hour; build P10/P50/P90 scenarios.
4. **Build baseline capacity** in 15-minute slots from the representative week.
5. **Solve five scenarios** under P50 demand:

   | Scenario | Licenses | Move slots | Add slots | 85% utilization rule |
   |---|:-:|:-:|:-:|:-:|
   | Baseline | – | – | – | – |
   | Licensing only | ✓ | – | – | – |
   | Shift reallocation only | – | ✓ | – | – |
   | Added capacity only | – | – | ✓ | – |
   | **Integrated (recommended)** | ✓ | ✓ | ✓ | ✓ |

6. **Sensitivity:** re-solve the integrated model under P10 and P90 demand and with baseline capacity scaled to 0.8×, 1.0× and 1.2× (utilization rule relaxed).
7. **License leave-one-out test:** for each selected license, forbid it, re-solve, and measure the visits and revenue lost.
8. **Export** the results as CSV and PNG files (see [Outputs](#outputs)).

**Requirements:** Python with the usual data stack (pandas, NumPy) and **Gurobi (`gurobipy`) with a valid license** for the optimization step.

---

## Outputs

> Reminder: these outputs are **fake data**. Physician identifiers in the raw files are anonymized hashes; the dashboard shows them only as P1–P10.

### Output files

| File | What it contains |
|---|---|
| `scenario_summary.csv` | One row per scenario: demand, visits served, unmet, coverage, revenue, wait penalty, licenses, moved/added slots, utilization, and whether the 85% rule is met |
| `state_results.csv` | Per state: forecast demand, served, unmet, share met |
| `selected_licenses.csv` | Licenses the integrated plan buys, with cost and appointments assigned |
| `license_decisions.csv` | Every physician × state pair: `EXISTING`, `BUY` or `DO_NOT_BUY`, with cost |
| `license_marginal_value.csv` | Leave-one-out result for each selected license (visits and revenue lost without it) |
| `shift_reallocation_plan.csv` | Each slot move: physician, from day/time → to day/time, number of slots |
| `added_capacity_plan.csv` | Each block of added slots: physician, day/time, slots, physician-hours, weekly cost |
| `physician_utilization.csv` | Per physician: scheduled, added and used slots, and utilization |
| `doctor_weekly_schedule_by_minute.csv` | Minute-by-minute recommended schedule: off shift / available / with patient, and the patient's state |
| `demand_sensitivity.csv`, `capacity_sensitivity.csv` | Integrated plan re-solved under P10/P90 demand and 0.8×/1.2× capacity |
| `roster_audit.csv` | Which physicians were included and why |
| `run_manifest.csv` | Run settings (dates, objectives, budget, limits) |
| `*.png` | Demand vs. capacity chart, before/after schedule heatmap, scenario comparison |

### Example rows (anonymized)

`shift_reallocation_plan.csv`

| physician | from | to | moved slots |
|---|---|---|---|
| P1 | Wednesday 13:00 | Monday 10:00 | 2 |
| P1 | Saturday 10:00 | Wednesday 06:00 | 2 |

`added_capacity_plan.csv`

| physician | day | time | added slots | physician-hours | weekly cost |
|---|---|---|---|---|---|
| P8 | Tuesday | 10:00 | 3 | 0.75 | $75 |
| P8 | Saturday | 05:00 | 4 | 1.00 | $100 |

### Headline results (P50, fake data)

| Scenario | Visits served | Coverage | Wait-adjusted revenue | New licenses | Slots moved | Slots added |
|---|---:|---:|---:|---:|---:|---:|
| Baseline | 1,073 | 89.7% | $80,760 | 0 | 0 | 0 |
| Licensing only | 1,082 | 90.5% | $81,140 | 1 | 0 | 0 |
| Shift reallocation only | 1,151 | 96.2% | $88,450 | 0 | 125 | 0 |
| Added capacity only | 1,111 | 92.9% | $83,960 | 0 | 0 | 40 |
| **Integrated** | **1,154** | **96.5%** | **$88,850** | **1** | **129** | **20** |

- **Scheduling drives the improvement.** Moving existing slots alone serves 78 more visits than the baseline. The integrated plan adds only 3 more.
- **Licensing has little effect.** The plan selects one license ($1,500) that serves one appointment. Its leave-one-out test showed no loss of visits or revenue, so it should be reviewed before purchase.
- **Sensitivity.** At P90 demand the plan uses all 41 added slots and still meets 87.3% of demand. At P10 it adds none. The 1.2× capacity case is infeasible because hours would exceed the 4-slot ceiling with only 129 moves allowed.

---

## The dashboard

The dashboard is a static site (no build step) that runs on GitHub Pages.

| Tab | What it shows |
|---|---|
| **01 Licensing** | Recommended license purchases, a US map of each state's share of demand met, a physician × state license grid, and licenses that could still be bought |
| **02 Scheduling** | Capacity by hour (previous vs. recommended), previous vs. recommended schedule heatmaps, physician utilization, and the list of slot moves. Filter by physician and day. |
| **03 Sensitivity** | P10/P50/P90 demand and 0.8×/1.0×/1.2× capacity runs |
| **04 About the model** | This README |

### Publish

Upload all files and folders in this repository to the root of a GitHub repo, then go to **Settings → Pages → Deploy from a branch → `main` / `(root)`**.

```
index.html  styles.css  app.js  .nojekyll
assets/      logo
data/        data.js (dashboard data + US map shapes), about.js (this README), model CSVs and charts
vendor/      Chart.js
tools/       scripts to rebuild the data and the About tab
```

### Update with a new model run

```bash
python tools/build_data.py path/to/new_model_outputs
```

This rewrites `data/data.js` and the CSV copies in `data/`. Copy any new `.png` charts into `data/` by hand, then upload the changed files.

After editing this README, refresh the dashboard's **About the model** tab with:

```bash
pip install markdown
python tools/build_about.py
```

---

## Limitations

- **One-week horizon.** Results apply to a single forecast week; long-term license value isn't captured.
- **Uncertain demand.** Demand is reconstructed from observed activity plus assumptions about advertising and booking behavior, so forecasts can miss.
- **Slot-level scheduling.** The model moves 15-minute slots, while physicians work in shifts. Changes must be confirmed against real availability, shift length and break rules before use.
- **Runtime.** Each cycle requires refreshed data and a full re-run, early enough to confirm hours with physicians before schedules are published.
