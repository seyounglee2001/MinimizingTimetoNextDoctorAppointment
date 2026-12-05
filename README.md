# Prosper Medical · Capacity & Licensing Dashboard

Upload **everything in this folder** to the root of your GitHub repo, keeping the folders as they are:

```
index.html        styles.css        app.js        .nojekyll
assets/prosper-logo.png
data/data.js      ← all dashboard data AND the US map shapes (required)
data/*.png        ← model figures shown on the Scheduling tab
data/*.csv        ← raw model outputs (reference)
vendor/chart.umd.min.js   ← chart library (required)
tools/            ← scripts to rebuild data from a new model run
```

Then: Settings → Pages → Deploy from a branch → `main` / `(root)`. After uploading, hard-refresh once (Cmd+Shift+R).

Rebuild data from a new model run (run from this folder): `python tools/build_data.py path/to/model_exports`
