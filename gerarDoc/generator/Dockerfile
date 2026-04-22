FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer \
    libreoffice-common \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

RUN mkdir -p output tmp

ENV NODE_ENV=production

# CLI: node src/index.js <dealId>
# Servidor HTTP: node src/server.js
ENTRYPOINT ["node", "src/server.js"]
