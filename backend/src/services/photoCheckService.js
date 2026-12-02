const sharp = require('sharp');

const GEMINI_TIMEOUT_MS = 8000;
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

/**
 * Key and model for the photo check. A separate key can be set (PHOTO_CHECK_API_KEY, or the older name
 * photo_consitency_api_key); otherwise the chat's GEMINI_API_KEY is used, so one Gemini key runs both.
 */
function photoCheckConfig(env = process.env) {
  const apiKey = (env.PHOTO_CHECK_API_KEY || env.photo_consitency_api_key || env.GEMINI_API_KEY || '').trim();
  const model = (env.PHOTO_CHECK_MODEL || env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const keyName = env.PHOTO_CHECK_API_KEY ? 'PHOTO_CHECK_API_KEY' : env.photo_consitency_api_key ? 'photo_consitency_api_key' : env.GEMINI_API_KEY ? 'GEMINI_API_KEY' : null;
  return { apiKey, model, keyName };
}
let warnedNoKey = false;
const MAX_IMAGE_PX = 1024;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_outdoor_plantable: { type: 'BOOLEAN' },
    is_paved_or_indoor: { type: 'BOOLEAN' },
    has_surrounding_plants: { type: 'BOOLEAN' },
    burnt_leaf_edges_visible: { type: 'BOOLEAN' },
    approx_space: {
      type: 'STRING',
      enum: ['pot_balcony', 'small', 'medium', 'large'],
    },
    confidence: { type: 'NUMBER' },
    notes: { type: 'STRING' },
  },
  required: [
    'is_outdoor_plantable',
    'is_paved_or_indoor',
    'has_surrounding_plants',
    'burnt_leaf_edges_visible',
    'approx_space',
    'confidence',
    'notes',
  ],
};

const PROMPT = [
  'You are an urban-gardening photo sanity checker for Karachi, Pakistan.',
  'Inspect this uploaded plot/site photo and return STRICT JSON matching the schema.',
  'Only judge visually observable surroundings and plot space (never guess soil salinity or underground water):',
  '- is_outdoor_plantable: true if outdoor open soil, planter bed, balcony/pot space, or yard suitable for planting; false if indoor room or completely unplantable.',
  '- is_paved_or_indoor: true if the scene is indoors or entirely paved/concrete/tiled with no visible soil or planting containers.',
  '- has_surrounding_plants: true if existing trees, shrubs, potted plants, or greenery are visible in or around the plot.',
  '- burnt_leaf_edges_visible: true ONLY if has_surrounding_plants is true AND brown, dry, or scorched leaf edges/tips are clearly visible close enough to inspect; otherwise false.',
  '- approx_space: "pot_balcony" (pots/balcony/tiny terrace), "small" (narrow strip or small courtyard), "medium" (typical home yard/lawn), or "large" (wide open plot/park/farm).',
  '- confidence: number from 0 to 1 for your overall visual assessment.',
  '- notes: one short plain-English sentence describing the plot and surroundings visible in the photo.',
].join('\n');

/**
 * Resize image so longest side <= 1024px and encode as JPEG.
 */
async function resizePhoto(buffer) {
  return sharp(buffer)
    .rotate()
    .resize(MAX_IMAGE_PX, MAX_IMAGE_PX, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();
}

/**
 * Call Gemini Vision API with strict JSON schema and 8s timeout.
 * Returns parsed checks object or null on missing config / timeout / error.
 */
async function analyzePhotoWithGemini(jpegBuffer) {
  const { apiKey, model: primaryModel } = photoCheckConfig();
  if (!apiKey) {
    return null;
  }

  const candidateModels = Array.from(
    new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite'])
  );
  const deadline = Date.now() + GEMINI_TIMEOUT_MS;

  const body = JSON.stringify({
    contents: [
      {
        parts: [
          { text: PROMPT },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: jpegBuffer.toString('base64'),
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  for (const model of candidateModels) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 500) break;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body,
      });

      if (res.status === 503 || res.status === 404 || res.status === 429) {
        console.warn(`[photo-check] Gemini ${model} returned HTTP ${res.status}, trying next fallback model...`);
        continue;
      }

      if (!res.ok) {
        console.warn(`[photo-check] Gemini ${model} returned HTTP ${res.status}`);
        return null;
      }

      const payload = await res.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      return normalizeChecks(JSON.parse(rawText));
    } catch (err) {
      console.warn(`[photo-check] Gemini ${model} error: ${err.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function normalizeChecks(parsed) {
  return {
    is_outdoor_plantable: Boolean(parsed.is_outdoor_plantable),
    is_paved_or_indoor: Boolean(parsed.is_paved_or_indoor),
    has_surrounding_plants: Boolean(parsed.has_surrounding_plants),
    burnt_leaf_edges_visible: Boolean(parsed.burnt_leaf_edges_visible),
    approx_space: ['pot_balcony', 'small', 'medium', 'large'].includes(parsed.approx_space)
      ? parsed.approx_space
      : 'medium',
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
    notes: String(parsed.notes || ''),
  };
}

function normalizeUserSpace(answers = {}) {
  const raw = String(answers.space_id || answers.space || '').toLowerCase();
  if (raw === 'pot_balcony' || raw === 'small') return 'pot_balcony';
  if (raw === 'small_yard' || raw === 'medium') return 'small_yard';
  if (raw === 'large_land' || raw === 'large') return 'large_land';
  return null;
}

function normalizeGeminiSpace(approxSpace) {
  if (approxSpace === 'pot_balcony') return 'pot_balcony';
  if (approxSpace === 'small' || approxSpace === 'medium') return 'small_yard';
  if (approxSpace === 'large') return 'large_land';
  return null;
}

const SPACE_LABELS = {
  pot_balcony: 'Pot / balcony',
  small_yard: 'Small yard',
  large_land: 'Large open land',
};

/**
 * Compare Gemini photo checks against visually verifiable user answers.
 * Strictly advisory: returns warnings only, never filters or removes plants.
 */
function compareWithAnswers(checks, answers = {}) {
  const mismatches = [];

  if (!checks.is_outdoor_plantable || checks.is_paved_or_indoor) {
    mismatches.push({
      field: 'plot',
      message: 'The photo looks paved or indoor without open soil. Please confirm this is where you want to plant.',
    });
  }

  if (
    checks.has_surrounding_plants &&
    checks.burnt_leaf_edges_visible &&
    checks.confidence >= 0.8 &&
    answers?.salt_signs?.burnt === false
  ) {
    mismatches.push({
      field: 'salt_signs.burnt',
      message: 'Nearby leaves in the photo appear to have burnt or scorched edges. Please confirm.',
    });
  }

  const userSpace = normalizeUserSpace(answers);
  const photoSpace = normalizeGeminiSpace(checks.approx_space);
  if (userSpace && photoSpace && userSpace !== photoSpace) {
    mismatches.push({
      field: 'space',
      message: `The photo looks more like "${SPACE_LABELS[photoSpace]}" than "${SPACE_LABELS[userSpace]}". Please confirm your space.`,
    });
  }

  return mismatches;
}

/**
 * Run full advisory photo sanity check.
 * Fails open with { skipped: true } whenever photo/key/Gemini fails or times out.
 */
async function runPhotoCheck(fileBuffer, answers = {}) {
  if (!fileBuffer || !Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    return { skipped: true };
  }
  if (!photoCheckConfig().apiKey) {
    if (!warnedNoKey) {
      warnedNoKey = true;
      console.warn('[photo-check] skipped: no GEMINI_API_KEY (or PHOTO_CHECK_API_KEY) in backend/.env');
    }
    return { skipped: true };
  }

  try {
    const resized = await resizePhoto(fileBuffer);
    const checks = await analyzePhotoWithGemini(resized);
    if (!checks) {
      return { skipped: true };
    }
    const mismatches = compareWithAnswers(checks, answers);
    const suggestedSpaceId = normalizeGeminiSpace(checks.approx_space);
    const suggested = {};
    if (suggestedSpaceId) suggested.space_id = suggestedSpaceId;
    if (checks.has_surrounding_plants && checks.burnt_leaf_edges_visible && checks.confidence >= 0.8) {
      suggested.burnt = true;
    }
    return {
      checks,
      suggested_answers: suggested,
      mismatches,
      skipped: false,
    };
  } catch (err) {
    console.warn(`[photo-check] failed: ${err.message}`);
    return { skipped: true };
  }
}

module.exports = {
  photoCheckConfig,
  resizePhoto,
  analyzePhotoWithGemini,
  compareWithAnswers,
  runPhotoCheck,
};
