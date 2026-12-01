# Plantify Karachi — Backend Architecture & File Guide

This document explains the directory structure of `backend/` and what each file does, so you can quickly understand, maintain, or extend the Node.js API.

---

## Directory Structure

```text
backend/
├── BACKEND_STRUCTURE.md           # This guide: folder layout & explanation of every file
├── package.json                   # Node.js metadata, dependencies (express, cors, @google/genai), & scripts
├── .env.example                   # Settings to copy into .env (GEMINI_API_KEY, GROQ_API_KEY, models, PORT, PYTHON_BIN)
├── server.js                      # Application entrypoint (CORS, static photos, routes, ML + chat workers, boot)
├── src/
│   ├── config/
│   │   ├── paths.js               # Centralized file paths to data JSONs, photos, & ML artifacts
│   │   └── python.js              # Finds the Python for the ML workers (PYTHON_BIN, .venv, python/python3)
│   ├── data/
│   │   └── store.js               # Loads JSON data & model schemas into memory at startup
│   ├── services/
│   │   ├── geoService.js          # Haversine distance, 5 km MST-bridged Karachi boundary check/GeoJSON, & nearest site lookup
│   │   ├── hybridEngine.js        # Salinity logic, Stage 1 rule filter, Stage 2 scoring, purpose-first top-6 ranking
│   │   ├── mlPredictor.js         # Builds 68-column feature vectors & manages XGBoost worker process
│   │   ├── ragRetriever.js        # Manages the chat retrieval worker (rag_worker.py) over JSON lines
│   │   ├── chatService.js         # Chat assistant: retrieval + user context + model answer + fallbacks
│   │   ├── priceBands.js          # Sapling prices + optional budget filter (not a model feature)
│   │   ├── nurseryLinks.js        # Karachi nursery & online shop links per plant (not a model feature)
│   │   ├── photoCheckService.js   # Gemini vision sanity check for uploaded site photos
│   │   └── llmProviders.js        # Answer writers: Gemini, backup Gemini model, Groq, tried in order
│   ├── ml/
│   │   ├── predict.py             # Python worker that loads the XGBoost model (.json, else .joblib) & returns probabilities
│   │   ├── build_index.py         # Builds the chat knowledge base: passages.jsonl + FAISS index
│   │   ├── rag_worker.py          # Python worker: embeds questions (BGE-small) & searches the FAISS index
│   │   └── requirements.txt       # Python dependencies (joblib, numpy, scikit-learn, xgboost,
│   │                              #   sentence-transformers, faiss-cpu)
│   └── routes/
│       └── apiRoutes.js           # Express router implementing all 9 endpoints (incl. /api/boundary, /api/photo-check, /api/chat)
├── scripts/
│   ├── build_knowledge.js         # npm run build:knowledge (chat passages + FAISS index)
│   ├── diversity_check.js         # npm run check:diversity (112,320 recommendations, before/after report)
│   ├── merge_plant_sizes.js       # Copies plant_size_classes.csv into plants.json
│   ├── merge_plant_ph.js          # Copies the checked pH ranges (plant_ph_updates.csv) into plants.json
│   └── eval_chat.js               # Asks the running API 20 fixed questions; saves tests/chat_eval_results.md
├── tests/
│   ├── chat.test.js               # node:test tests of the chat service with a mocked Gemini
│   ├── llmProviders.test.js       # node:test tests of the Gemini -> Groq backup chain (mocked, no network)
│   ├── ranking.test.js            # node:test tests of the top-6 ranking and the safety filters (model stubbed)
│   ├── safety.test.js             # node:test exhaustive safety suite across all 104 sites x answer grid & 5 km boundary check
│   ├── safety_results.md          # Summary table from safety.test.js (rules fallback & ML modes, for thesis)
│   ├── diversity_results.md       # Before/after output of scripts/diversity_check.js
│   ├── nurseryLinks.test.js       # node:test tests of the "Where to buy" links (85 rows, never for banned/excluded plants)
│   ├── photo_check_eval.md        # Evaluation notes for the Gemini photo sanity check
│   └── chat_eval_results.md       # Output of eval_chat.js (with Gemini)
└── assets/
    ├── data/
    │   ├── sites.json             # 104 Karachi reference sites (GPS, pH, temp, salinity, soil traits)
    │   ├── plants.json            # 85 Karachi plant species profiles & suitability limits
    │   ├── photos.json            # Photo manifest mapping scientific_name -> image, artist, license
    │   ├── plant_nursery_links.csv # Up to 3 Karachi nursery / online shop links per plant (checked 28 Nov 2026)
    │   ├── plant_size_classes.csv # Typical height, size class and min_space per plant (source; merged into plants.json)
    │   ├── plant_ph_updates.csv   # pH ranges re-checked against sources (before/after + source), v2.7
    │   ├── plant_price_bands.csv  # Price band and usual sapling price per plant (budget filter, Nov 2026)
    │   └── photos/                # 85 Creative Commons .jpg images served at /static/photos
    ├── knowledge/                 # Chat assistant knowledge base (RAG)
    │   ├── karachi_planting_guide.md  # Supervisor's planting guide (plain-language version)
    │   ├── Karachi-Planting-Guide.pdf # Original PDF (not used by the index)
    │   ├── project_faq.md         # "How Plantify works" Q&A, written from the project's own docs
    │   ├── passages.jsonl         # 215 passages: 85 plants, 104 sites, 12 guide, 14 FAQ (generated)
    │   ├── index.faiss            # FAISS IndexFlatIP of BGE-small embeddings, one row per passage (generated)
    │   └── index_meta.json        # Model name, dimension, counts, build time (generated)
    └── model/
        ├── schema.json            # Source of truth for feature groups & categorical columns
        ├── feature_columns.json   # Exact 68-column order expected by the model
        ├── metrics.json           # Evaluation metrics (accuracy, F1, ROC-AUC, top-6 overlap, probability spread)
        ├── plantify_model.joblib  # Trained XGBoost classifier (v2.7, target `top6`)
        └── plantify_model.json    # Same model in XGBoost's own format (loaded first: no version warning, no scikit-learn)
```

---

## File-by-File Explanation

### Root Files (`backend/`)
| File | What It Does |
| :--- | :--- |
| `server.js` | Boots the Express server, configures CORS for React (`localhost:5173` / `localhost:3000`), serves `assets/data/photos/` at `/static/photos`, mounts `/api` routes, warms up the ML worker, and handles JSON errors. |
| `package.json` | Defines the Node.js project (`express`, `cors`) and run commands (`npm start`, `npm run dev`). |
| `BACKEND_STRUCTURE.md` | Documentation of the backend layout and each module's responsibility. |

### Configuration & Data Loading (`backend/src/config/`, `backend/src/data/`)
| File | What It Does |
| :--- | :--- |
| `src/config/python.js` | Picks the Python used by `predict.py`, `rag_worker.py` and `build:knowledge`: `PYTHON_BIN`, then `backend/.venv` or `../.venv` (`Scripts\python.exe` on Windows, `bin/python3` elsewhere), then `python` (Windows) / `python3`. Skips a venv copied from another computer, such as the repo's committed macOS `.venv`, whose `bin/python3` symlink becomes a tiny text file on Windows. |
| `src/config/paths.js` | Resolves absolute file paths to `assets/data/*`, `assets/model/*`, and `src/ml/predict.py` so no relative path breaks. |
| `src/data/store.js` | Reads `sites.json`, `plants.json`, `photos.json`, `schema.json`, `feature_columns.json`, and `metrics.json` once at startup and builds fast lookup maps (`sitesById`, `plantsBySciName`). |

### Core Business Logic & ML Inference (`backend/src/services/`, `backend/src/ml/`)
| File | What It Does |
| :--- | :--- |
| `src/services/geoService.js` | Implements `haversineKm()`, `findNearestSite()`, `isInKarachi()`, and `getBoundaryGeoJson()`. Matches `(lat, lon)` to the closest of the 104 Karachi sites, validates points against the merged `5 km` coverage zone (sites + Prim's MST corridor bridges for sparse NE sites + interior hole fill), and exports the single continuous `MultiLineString` GeoJSON border for the map. |
| `src/services/hybridEngine.js` | Runs the core recommendation pipeline: computes effective `site_salinity` from `salt_signs`, runs **Stage 1** deterministic safety/environmental exclusions (`do_not_plant`, `poisonous`, `salinity`, `ph`, `temperature`, `water`, `space`), calculates explainability `sub` scores, the displayed `score` (capped at 100) and the uncapped `raw_score`, invokes Stage 2 ML predictions, ranks the top 6 (see **Ranking** below), and attaches `traits` + `photo` URLs/credits. |
| `src/services/ragRetriever.js` | Starts `rag_worker.py` with the server and sends it `{ question, k, plants, site_id }` over JSON lines; returns the top passages, or `[]` if the worker is unavailable (10 s timeout per request). |
| `src/services/chatService.js` | The RAG chat assistant. Retrieves the 6 most similar passages, adds the user's live context (site profile from `site_id`, top-6 plants and excluded plants with reasons from the optional `recommendation` object), and asks the language model (Gemini, or a backup from `llmProviders.js`; temperature 0.2, last 6 history turns) to answer only from them and name its sources. Declines off-topic questions. If no API key is set or every model fails or times out, it returns the best passage (or the user's exclusion reason) with a note; it never returns a 500. |
| `src/services/mlPredictor.js` | Builds the exact **68-column feature vector** per plant using `schema.json` + `feature_columns.json` (`-1` imputation for `null` traits, `site_` one-hot prefix) and communicates with `predict.py` over JSON lines (with graceful fallback to Stage 2 rule scores if Python ML packages aren't installed). |
| `src/services/priceBands.js` | Loads `plant_price_bands.csv` once: `price_band` and `typical_sapling_price_pkr` for each plant in the response, and the optional budget filter (`under_500` → low, `500_2000` → low + medium). A filter only, never a model feature. Missing CSV: no budget filter. |
| `src/services/nurseryLinks.js` | Loads `plant_nursery_links.csv` once and gives each top-6 plant a `buy` field: up to 3 links (Karachi-based first) and a Google Maps "plant nursery Karachi" search as a fallback. Display only: it is not a model feature and the rule engine never reads it. `do_not_plant` species and excluded plants never get links; if the CSV is missing, `buy` is `null`. To update the links, edit the CSV and restart the server. |
| `src/services/photoCheckService.js` | Runs a Gemini vision sanity check on uploaded site photos (detecting indoor/non-planting/invalid scenes before running recommendations). |
| `src/services/llmProviders.js` | The models that write the chat answer, tried in order until one answers: Gemini (`GEMINI_MODEL`), an optional second Gemini model (`GEMINI_FALLBACK_MODEL`, which has its own free-tier quota), then Groq (`GROQ_API_KEY`, `GROQ_MODEL`, OpenAI-compatible API over HTTPS). Each gets its own time limit (Gemini 12 s, Groq 10 s). All receive the same system instruction and passages, so a backup answers by the same rules. |
| `src/ml/predict.py` | Lightweight Python worker that loads the model once (`--serve` mode): `plantify_model.json` if present (XGBoost's own format, works on any XGBoost version, does not import scikit-learn), else `plantify_model.joblib`; computes batch probabilities in milliseconds. |
| `src/ml/build_index.py` | Turns `plants.json`, `sites.json`, `karachi_planting_guide.md` (split by `## ` sections, long ones further split) and `project_faq.md` into 80–200-word passages with metadata (id, source_type, title, scientific_name / site_id), embeds them with `BAAI/bge-small-en-v1.5` (normalized) and saves `passages.jsonl` + `index.faiss`. Null traits are written as "unknown"; estimated traits are flagged. Run with `npm run build:knowledge`. |
| `src/ml/rag_worker.py` | Long-running retrieval worker (`--serve`, JSON lines, like `predict.py`). Loads BGE-small and the index once; embeds each question with the BGE query instruction; boosts passages about the user's plants (+0.05), their site (+0.05) and plants named in the question (+0.06); keeps at most 4 plant passages and 1 other-site passage; returns the top k with similarity scores. |
| `src/ml/requirements.txt` | Lists the minimal Python packages (`joblib`, `numpy`, `scikit-learn`, `xgboost`) used inside `backend/.venv` to run `plantify_model.joblib`. |

### HTTP Routes (`backend/src/routes/`)
| File | What It Does |
| :--- | :--- |
| `src/routes/apiRoutes.js` | Defines all 9 REST endpoints:<br>• `GET /api/health` — Server & model readiness check<br>• `GET /api/sites` — Returns all 104 Karachi sites<br>• `GET /api/boundary` — Returns the merged `5 km` Karachi coverage GeoJSON contour (`MultiLineString`)<br>• `POST /api/nearest-site` — Finds nearest site from `{ lat, lon }` (returns `422` outside coverage)<br>• `GET /api/plants` — Returns all 85 plants with photo URLs & credits<br>• `GET /api/model/info` — Returns training metrics, schema, & 68 feature names<br>• `POST /api/recommend` — Validates inputs (`422` outside coverage) and returns the top 6 plants and 6 `more_options` (each with `buy` links and price) + excluded plants<br>• `POST /api/photo-check` — Checks uploaded site photo with `photoCheckService.js`<br>• `POST /api/chat` — RAG chat assistant: `{ question, site_id?, plants?, history?, recommendation? }` → `{ answer, source, sources, mode }` |

---

## How to Run & Test

```bash
cd backend
npm install
pip install -r src/ml/requirements.txt   # Python packages for the model and the chat retrieval
cp .env.example .env                     # then put your GEMINI_API_KEY in .env
npm start
```

Server starts at `http://localhost:8000` (override with `PORT=...`). The startup log and `GET /api/health`
show the state of each part: `model_ready` (XGBoost), `rag_ready` (chat retrieval), `gemini_configured`, `llm_chain` (the models the chat will try, in order).
If a part is unavailable, the log says why and which Python it tried. Recommendations then fall back to
rule scores and chat to the best passage.

Both Python workers load in the background, so the server answers at once. On Windows the first import
of numpy / scikit-learn / xgboost (with antivirus scanning) can take a minute or more: until the model
is ready, `/api/recommend` waits up to 20 s (`ML_REQUEST_WAIT_MS`) and then uses rule scores for that
request; the log prints `XGBoost worker: READY` when it is ready.

### Windows setup (one time)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r src\ml\requirements.txt
npm install
copy .env.example .env      # then put your GEMINI_API_KEY in .env
npm start
```

The backend finds `backend\.venv\Scripts\python.exe` by itself (or set `PYTHON_BIN` in `.env`).
The very first start downloads the BGE-small model (about 130 MB), so the chat can take a few minutes
to show `READY`; after that it loads from the local cache in a few seconds.

### Gemini model and limits

The default model is `gemini-3.5-flash-lite` (set `GEMINI_MODEL` to change it). In testing on
27 Nov 2026 it answered every evaluation question in 0.5–1.3 seconds (`tests/chat_eval_results.md`).
`gemini-2.5-flash` also answered well (about 2 seconds), but its free tier allows only **20 requests a
day**; the `gemini-3.x` Flash models returned "high demand" (503) errors or took 50–140 seconds.
Free-tier keys have per-minute and per-day limits for each model. When a limit is hit, the chat falls
back to passage answers until it resets; `npm run eval:chat` waits 15 s between questions for this
reason. Use a paid key for a demo with several users.

### Ranking (Stage 2)

Stage 1 removes plants that are unsafe or cannot survive (do_not_plant, poisonous + children, salinity,
pH, temperature, water, needs_large_space; these are unchanged) and, since v2.6, plants that grow too big
for the space: `min_space` from `plant_size_classes.csv` (small = pot/balcony takes shrubs and small trees,
medium = small yard up to medium trees, large = any). Reason: `space: grows to about X m, too big for a
pot/balcony`, code `size`. Then the optional **budget** filter (`priceBands.js`, code `budget`). Stage 2
orders the rest (`rankEligible` in `hybridEngine.js`) and never uses the plant's position in `plants.json`:

1. only **suitable** plants (rule score ≥ 70) are shown, and plants that serve the chosen purpose come first
   (`purpose_match`; purpose "any" matches every plant; v2.7: shrubs are not a shade match). 3-5 matches: the
   list is shorter, not padded ("Only N plants suit this purpose at your site"). Fewer than 3 matches: the
   best suitable plants for other purposes are added up to 6 with `purpose_match: false`
   (`other_purpose_fill`; the app shows them under "No exact match for your purpose here: these will still
   grow well"). No suitable plant at all: the best plants that passed the filters (`below_suitable`), so
   the list is never empty while any plant is safe;
2. the XGBoost probability (the model is trained on the `top6` label, `schema.json` target `top6`);
3. the uncapped `raw_score` (weighted sub-scores + bonuses), then the scientific name;
4. at most one plant per genus in the top 6 (e.g. not both Salvadora species); only if there are not
   enough genera do the best skipped matching plants fill the 6. `more_options` = ALL other matching plants
   with a rule score of at least 70, in the same order (the app's "+ N more plants that can grow here").

Rule score (v2.6/v2.7): `sub.space` is 1.0 when the plant's `min_space` equals the user's space and 0.8
when the plant is smaller than the space allows. Bonuses are tie-breakers: native +2, guide good +2, proven
in Karachi +1. v2.7: plants proven in Karachi get a pH sub-score of at least 0.8; plants with
`trait_confidence` "low" get score × 0.95 (`estimated_traits: true`). pH ranges of common species were
re-checked against sources (`assets/data/plant_ph_updates.csv`, applied by `scripts/merge_plant_ph.js`;
each plant has `ph_source`).

The card's big number is the rule score (`score`, label "Suitability"). The model's `probability` is the
chance of being in the top 6, so the app shows it only inside "Why this score" as "Model rank confidence".

Without the model (offline) or with an older model trained on `suitable`, the order is purpose match,
`raw_score`, then probability. `ranking_method` says which: `purpose + XGBoost ranking (rule score
tie-break)`, `rules+purpose (model tie-break)` or `rules+purpose (model offline)`. If a budget leaves fewer than 6 plants,
`few_budget_matches` is `true`; if it leaves none, the 3 cheapest suitable plants are shown instead
(`budget_relaxed: true`, "Nothing fits this budget here; the cheapest suitable options are:").

**Budget** (`budget`: `under_500` keeps price band low, `500_2000` low + medium, `any`/null no filter) is a
filter only: it is never a model feature and is not in the training data. Each plant in the response has
`price_band` and `typical_sapling_price_pkr` from `plant_price_bands.csv` (indicative, Nov 2026). Without
the CSV the budget filter is skipped.

`npm run check:diversity` runs 112,320 recommendations (104 sites x water 1/2/3/5/7 x space x care x
4 purposes x children x salt signs none/crust/three) without a budget and again for each budget, and
writes `tests/diversity_results.md` (before vs after).
After v2.7 (`tests/diversity_results.md`):
0 empty lists (was 11.2%), 0 cards below 70, Neem in 66% of non-saline shade lists on a yard or open land
(was 0.5%), 0 shrubs counted as shade, 0 plants too big for the space, 0 above the budget, 0 banned or
poisonous, purpose match 100% when 6 matching plants are eligible, space changes the list in 93% of cases.
Not met: 29 of 81 allowed plants never reach the top 6 (target < 25; 9 are Ficus, at most one per list),
and the average overlap between purposes is 2.04 of 6 (target ≤ 2): when fewer than 3 plants match, the
same good plants for other purposes are added, which the grid's "carbon" purpose triggers often (the app
now sends Greenery as "any").

The model is retrained with `python train.py` from the repository root (dataset
`training_dataset/training_data/plantify_dataset_v2.7`, whose `scripts/generate_training_data_v27.py`
applies the same filters, scores and top-6 rule as `hybridEngine.js`; 20,000 sampled rows were checked
to give identical removals and raw scores, and 400 scenarios the same top 6). It trains Random Forest and XGBoost; the backend uses XGBoost.
Copy `plantify_model.joblib`, `plantify_model.json`, `metrics.json`, `schema.json` and
`feature_columns.json` from `training_dataset/outputs/outputs_v2.7/` to `assets/model/`. After editing
`plant_size_classes.csv`, run `node scripts/merge_plant_sizes.js` (copies sizes into `plants.json`).

### Backup models (Groq)

So that a Gemini limit or outage does not stop the chat, backups can be added in `backend/.env`:

```
GEMINI_FALLBACK_MODEL=gemini-2.5-flash      # optional: a second Gemini model (its own daily quota)
GROQ_API_KEY=...                            # optional: free key from https://console.groq.com/keys
GROQ_MODEL=llama-3.3-70b-versatile          # check https://console.groq.com/docs/models
```

The chat tries Gemini, then the backup Gemini model, then Groq, and uses the first answer it gets;
only if all fail does it fall back to the best passage. The reply's `mode` (`gemini` / `groq`) and
`model` say which one answered, and the server log shows `[chat] gemini (...) failed: ...` when it
switches. The retrieval and the instructions are the same for every model, so the answer is still
based only on the retrieved passages. Groq is used only as a backup: the evaluation results in
`tests/chat_eval_results.md` were produced by Gemini.

### Chat knowledge base

`assets/knowledge/passages.jsonl` and `index.faiss` are committed, so the chat works after `npm install`.
Rebuild them whenever `plants.json`, `sites.json`, `karachi_planting_guide.md` or `project_faq.md` change:

```bash
npm run build:knowledge
```

It prints how many passages came from each source. The first run downloads `BAAI/bge-small-en-v1.5`
(about 130 MB) from Hugging Face; later runs use the local cache.

### Tests

```bash
npm test                 # chat, backup-chain, ranking, nursery-link, and exhaustive safety tests -> tests/safety_results.md
npm run check:diversity  # 112,320 recommendations x 3 budgets -> tests/diversity_results.md (about 8 min, needs the Python model)
npm run eval:chat        # with the server running: 20 fixed questions -> tests/chat_eval_results.md
```

