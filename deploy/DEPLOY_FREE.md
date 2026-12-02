# 100% Free Forever Deployment Guide (Render Free + Vercel Free)
All files in `deploy/render/` leave `main` and `backend/` completely untouched.

## Step 1 — Deploy Backend on Render Free (No Credit Card, 512 MB ONNX Build)
1. Sign in at https://dashboard.render.com with GitHub (`suhaibshaikh95`).
2. Click **New + -> Web Service** -> select **`suhaibshaikh95/plantify_karachi`**.
3. Configure exact settings:
   - **Name:** `plantify-karachi-api`
   - **Branch:** `suhaib-mac` *(keeps `main` undisturbed)*
   - **Language / Runtime:** `Docker`
   - **Region:** Closest region (e.g. `Singapore`)
   - **Root Directory:** *(leave blank / repo root)*
   - **Dockerfile Path:** `deploy/render/Dockerfile`
   - **Docker Build Context Directory:** `.`
   - **Instance Type:** `Free ($0 / month — 512 MB RAM, 0.1 CPU)`
   - **Health Check Path:** `/api/health`
4. Under **Environment Variables**, add the values from your local `backend/.env`:
   - `GEMINI_API_KEY`
   - `photo_consitency_api_key` *(exact single-`s` spelling)*
   - `GEMINI_MODEL` *(e.g. `gemini-3.5-flash-lite`)*
   - `GEMINI_FALLBACK_MODEL` *(optional)*
   - `GROQ_API_KEY` *(optional)*
   - `GROQ_MODEL` *(e.g. `llama-3.3-70b-versatile`)*
   - `GEMINI_TIMEOUT_MS` = `12000`
   - `GROQ_TIMEOUT_MS` = `10000`
   - `ML_STARTUP_TIMEOUT_MS` = `600000`
   - `ML_REQUEST_WAIT_MS` = `20000`
   - `CORS_ORIGINS` = `http://localhost:5173` *(update in Step 3 with your live Vercel URL)*
5. Click **Create Web Service**. Once logs show `XGBoost worker: READY` and `Chat retrieval worker (FAISS): READY`, copy your Render URL: `https://<service-name>.onrender.com`.

---

## Step 2 — Deploy Frontend on Vercel Free (`*.vercel.app`)
1. Sign in at https://vercel.com with GitHub -> **Add New... -> Project** -> import **`suhaibshaikh95/plantify_karachi`**.
2. Set:
   - **Root Directory:** `frontend`
   - **Production Branch:** `main` *(or `suhaib-mac` — both already have `frontend/vercel.json` and 45s cold-wake timeout)*
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variable**:
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `https://<service-name>.onrender.com` *(exact Render URL, **no trailing slash**)*
4. Click **Deploy** and copy your live URL (`https://<project>.vercel.app`).

---

## Step 3 — Update `CORS_ORIGINS` on Render
1. In Render Dashboard -> **`plantify-karachi-api`** -> **Environment**, edit `CORS_ORIGINS`:
   ```text
   https://<project>.vercel.app,http://localhost:5173
   ```
2. Save Changes (triggers quick redeploy/restart). Open `https://<project>.vercel.app` and test!
