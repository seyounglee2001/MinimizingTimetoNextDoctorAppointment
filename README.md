# Prosper Medical · Capacity & Licensing Dashboard

Static dashboard (no build step) for the licensing (Problem 1) and scheduling (Problem 2) model outputs.

## Publish on GitHub Pages
1. Create a repo and upload everything in this folder (keep the folder structure).
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
3. Open `https://<your-user>.github.io/<repo>/`.

You can also just open `index.html` locally — it works without a server.

## Files
- `index.html`, `styles.css`, `app.js`: the dashboard
- `vendor/chart.umd.min.js`: Chart.js 4.4.1 (bundled so the site has no external dependencies)
- `data/data.js`: all model outputs bundled for the page (generated from the CSVs + minute-level schedule, aggregated to hourly)
- `data/*.csv`, `data/*.png`: original model outputs (source data)

## Updating with a new model run
Re-run `build_data.py` (in `tools/`) pointing at the new CSV exports; it rewrites `data/data.js` and `data/*.csv`.

Deep links: `#licensing`, `#scheduling`, `#sensitivity`.
- `data/us_states.js`: US state borders (from the us-atlas project, Albers projection)
