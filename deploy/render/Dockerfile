# Render Free (512 MB RAM) Dockerfile built with repository root (.) as build context.
# Keeps backend/ and main untouched while replacing heavy PyTorch with ONNX FastEmbed.
FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    libgomp1 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1. Install Linux Node.js production dependencies (including Linux sharp native addon)
COPY backend/package*.json ./
RUN npm ci --omit=dev

# 2. Install lightweight Python ML dependencies (XGBoost + FAISS + FastEmbed ONNX, no PyTorch)
COPY deploy/render/requirements.txt ./src/ml/requirements.txt
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir -r ./src/ml/requirements.txt

# 3. Pre-cache quantized BAAI/bge-small-en-v1.5 ONNX weights (~30-40 MB)
ENV OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    FASTEMBED_CACHE_PATH=/app/.cache/fastembed
RUN /app/.venv/bin/python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5', threads=1)"

# 4. Copy backend runtime files explicitly (never leaks local .env, .venv, or macOS node_modules)
COPY backend/server.js ./
COPY backend/src ./src
COPY backend/assets ./assets
COPY deploy/render/rag_worker.py ./src/ml/rag_worker.py

RUN chmod -R a+rX /app

ENV NODE_ENV=production \
    PORT=10000
EXPOSE 10000
CMD ["npm", "start"]
