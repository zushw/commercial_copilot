# Debian rather than Alpine: the library that runs the search model needs glibc.
FROM node:24-bookworm-slim AS builder

WORKDIR /app

# The model runs on CPU: skip the download of the GPU files.
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:24-bookworm-slim

WORKDIR /app

ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY knowledge ./knowledge
# The model is downloaded while building, so the container starts without depending on the network.
RUN node -e "new (require('./dist/adapters/out/ai/E5Embedder').E5Embedder)().embedQuestion('ready')"

ENV PORT=3000

EXPOSE 3000

USER node

CMD ["node", "dist/main/server.js"]
