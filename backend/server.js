require('dotenv').config();
const express = require('express');
const cors = require('cors');
const paths = require('./src/config/paths');
const apiRoutes = require('./src/routes/apiRoutes');
const { mlPredictor } = require('./src/services/mlPredictor');
const { ragRetriever } = require('./src/services/ragRetriever');
const { createDefaultGenerator } = require('./src/services/llmProviders');
const { nurseryLinks } = require('./src/services/nurseryLinks');
const { photoCheckConfig } = require('./src/services/photoCheckService');

const app = express();
app.set('etag', false);
const PORT = Number(process.env.PORT) || 8000;

const allowedOrigins = (
  process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000,http://localhost:8000'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Pragma'],
  })
);

app.use(express.json({ limit: '1mb' }));

// Serve 85 local Creative Commons plant photos at /static/photos/:filename without stale browser caching
app.use('/static/photos', express.static(paths.PHOTOS_DIR, { maxAge: 0, etag: false, lastModified: false }));

// Root health check for container hosts (e.g. Hugging Face Spaces)
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'plantify-karachi-api' });
});

// Mount all REST API endpoints under /api with no-store cache headers
app.use('/api', (_req, res, next) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Surrogate-Control': 'no-store',
  });
  next();
}, apiRoutes);

// Centralized JSON error handler
app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

async function start() {
  // Warm up Python XGBoost worker on startup (falls back gracefully if Python ML libs are absent)
  // XGBoost worker: loads in the background (the first import can be slow on Windows); until it is
  // ready, /api/recommend uses rule scores.
  mlPredictor.init().then((ok) => {
    console.log(`XGBoost worker: ${ok ? 'READY' : `UNAVAILABLE, using rule-score fallback (${mlPredictor.reason})`}`);
  });
  // Chat retrieval worker (BGE-small + FAISS): starts in the background; the first run may download the model.
  ragRetriever.init().then((ok) => {
    const info = ragRetriever.info();
    console.log(`Chat retrieval worker (FAISS): ${ok ? 'READY' : `UNAVAILABLE (${info.reason})`}`);
  });
  const photo = photoCheckConfig();
  console.log(`Photo check (Gemini): ${photo.apiKey ? `configured (${photo.model}, key ${photo.keyName})` : 'off: no GEMINI_API_KEY in backend/.env'}`);
  console.log(`Nursery links: ${nurseryLinks.loaded ? `${nurseryLinks.count} plants` : `not loaded (${nurseryLinks.reason}); cards show no buy links`}`);
  const llm = createDefaultGenerator();
  console.log(`Chat generation: ${llm ? llm.providers.join(' -> ') : 'no GEMINI_API_KEY or GROQ_API_KEY — chat answers with the best passage only'}`);
  return app.listen(PORT, () => {
    console.log(`Plantify Karachi Node.js backend running at http://localhost:${PORT}`);
    console.log('Loading the XGBoost model and the chat retrieval worker in the background...');
  });
}

if (require.main === module) {
  start();
}

module.exports = { app, start };
