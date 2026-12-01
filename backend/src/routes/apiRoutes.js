const express = require('express');
const multer = require('multer');
const store = require('../data/store');
const { findNearestSite, getBoundaryGeoJson, isInKarachi } = require('../services/geoService');
const { recommendPlants, formatDisplayName, formatPlantPhoto } = require('../services/hybridEngine');
const { mlPredictor } = require('../services/mlPredictor');
const { runPhotoCheck } = require('../services/photoCheckService');
const { ragRetriever } = require('../services/ragRetriever');
const { nurseryLinks } = require('../services/nurseryLinks');
const { createChatService } = require('../services/chatService');
const { createDefaultGenerator } = require('../services/llmProviders');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Chat assistant (RAG): BGE-small + FAISS retrieval; Gemini writes the answer, with optional backups
// (GEMINI_FALLBACK_MODEL, then Groq). See services/chatService.js and services/llmProviders.js.
const llm = createDefaultGenerator();
const chatService = createChatService({ retriever: ragRetriever, generate: llm, store });

// 1. GET /api/health
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'plantify-karachi-api',
    model_ready: mlPredictor.isModelReady(),
    rag_ready: ragRetriever.isReady(),
    rag_status: ragRetriever.info().status,
    gemini_configured: Boolean(process.env.GEMINI_API_KEY),
    gemini_model: process.env.GEMINI_API_KEY ? llm.modelName : null,
    llm_configured: Boolean(llm),
    llm_chain: llm ? llm.providers : [],
    sites_count: store.sites.length,
    plants_count: store.plants.length,
  });
});

// 2. GET /api/sites
router.get('/sites', (_req, res) => {
  res.json(store.sites);
});

// 2b. GET /api/boundary — GeoJSON boundary for drawing the green dotted border on the map
router.get('/boundary', (_req, res) => {
  res.json(getBoundaryGeoJson());
});

// 3. POST /api/nearest-site
router.post('/nearest-site', (req, res) => {
  const { lat, lon } = req.body || {};
  if (typeof lat !== 'number' || typeof lon !== 'number' || Number.isNaN(lat) || Number.isNaN(lon)) {
    return res.status(400).json({ error: 'Invalid request: numeric lat and lon are required.' });
  }
  if (!isInKarachi(lat, lon, store.sites)) {
    return res.status(422).json({ error: 'Plantify only covers Karachi.' });
  }
  const result = findNearestSite(lat, lon, store.sites);
  return res.json(result);
});

// 4. GET /api/plants
router.get('/plants', (_req, res) => {
  const catalog = store.plants.map((plant) => ({
    ...plant,
    display_name: formatDisplayName(plant),
    photo: formatPlantPhoto(plant.scientific_name),
  }));
  res.json(catalog);
});

// 5. GET /api/model/info
router.get('/model/info', (_req, res) => {
  res.json({
    model_name: store.metrics.best_model || 'XGBoost',
    metrics: store.metrics,
    feature_count: store.featureColumns.length,
    feature_columns: store.featureColumns,
    schema: store.schema,
  });
});

// "Where to buy in Karachi" for each top-6 plant (display only: added after ranking, never a model input).
// Excluded plants get no buy links, and buyInfo() returns null for do_not_plant species.
function withBuyLinks(result) {
  const add = (list) => (list || []).map((p) => ({ ...p, buy: nurseryLinks.buyInfo(p.scientific_name, p.common_name) }));
  return { ...result, recommendations: add(result.recommendations), more_options: add(result.more_options) };
}

// 6. POST /api/recommend
router.post('/recommend', async (req, res, next) => {
  try {
    const body = req.body || {};
    const validSpaces = ['small', 'medium', 'large'];
    const validCare = ['rarely', 'few_times_week', 'daily'];
    const validPurposes = ['shade', 'fruit', 'ornamental', 'carbon', 'any'];

    if (body.water_days === undefined || Number.isNaN(Number(body.water_days))) {
      return res.status(400).json({ error: 'water_days is required (1, 2, 3, 5, or 7).' });
    }
    if (!validSpaces.includes(body.space)) {
      return res.status(400).json({ error: `space must be one of: ${validSpaces.join(', ')}` });
    }
    if (!validCare.includes(body.care)) {
      return res.status(400).json({ error: `care must be one of: ${validCare.join(', ')}` });
    }
    if (body.purpose && !validPurposes.includes(body.purpose)) {
      return res.status(400).json({ error: `purpose must be one of: ${validPurposes.join(', ')}` });
    }
    if (body.children_or_animals === undefined) {
      return res.status(400).json({ error: 'children_or_animals is required (0 or 1).' });
    }

    if (typeof body.lat === 'number' && typeof body.lon === 'number' && !Number.isNaN(body.lat) && !Number.isNaN(body.lon)) {
      if (!isInKarachi(body.lat, body.lon, store.sites)) {
        return res.status(422).json({ error: 'Plantify only covers Karachi.' });
      }
    }

    const result = await recommendPlants(body);
    return res.json(withBuyLinks(result));
  } catch (err) {
    return next(err);
  }
});

// 7. POST /api/photo-check (Advisory Gemini Vision sanity check — never filters plants)
router.post('/photo-check', (req, res) => {
  upload.single('photo')(req, res, async (uploadErr) => {
    if (uploadErr || !req.file) {
      return res.json({ skipped: true });
    }
    let answers = {};
    if (req.body && req.body.answers) {
      try {
        answers = typeof req.body.answers === 'string'
          ? JSON.parse(req.body.answers)
          : req.body.answers;
      } catch (_err) {
        answers = {};
      }
    }
    const result = await runPhotoCheck(req.file.buffer, answers);
    return res.json(result);
  });
});

// 8. POST /api/chat — RAG chat assistant
// Body: { question, site_id?, plants?, history?, recommendation?: { top6, excluded, site_salinity? } }
// Reply: { answer, source, sources, mode }. Degrades to a passage answer when Gemini is unavailable;
// only an empty question gets an error (400).
router.post('/chat', async (req, res) => {
  const { status, body } = await chatService.answer(req.body || {});
  res.status(status).json(body);
});

module.exports = router;
