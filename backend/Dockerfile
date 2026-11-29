FROM node:20-bookworm-slim

# Install Python 3, pip, and OpenMP runtime (libgomp1 required by XGBoost on Linux)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    libgomp1 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Node.js dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Install Python ML inference dependencies in an isolated venv
COPY src/ml/requirements.txt ./src/ml/requirements.txt
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir -r ./src/ml/requirements.txt

# Copy backend source and assets
COPY . .

EXPOSE 8000
CMD ["npm", "start"]

