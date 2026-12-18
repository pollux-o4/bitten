FROM node:24-slim AS web
WORKDIR /build
RUN npm install --no-save esbuild@0.28.2
COPY packages/contracts/src/relay.ts packages/contracts/src/e2e.ts packages/contracts/src/e2e-client.ts packages/contracts/src/
COPY scripts/dev/relay-web/ scripts/dev/relay-web/
RUN npx esbuild scripts/dev/relay-web/sw.ts --bundle --format=iife --target=es2022 --minify --outfile=out/sw.js \
 && cp scripts/dev/relay-web/index.html out/index.html

FROM node:24-slim
WORKDIR /app
RUN npm install --no-save --omit=dev ws@8.23.3
COPY --chown=node:node packages/contracts/src/e2e.ts packages/contracts/src/e2e.ts
COPY --chown=node:node scripts/dev/relay-server.ts scripts/dev/relay-server.ts
COPY --chown=node:node --from=web /build/out /app/web
ENV NODE_ENV=production \
    RELAY_HOST=0.0.0.0 \
    RELAY_PORT=8787 \
    RELAY_STATIC_DIR=/app/web
USER node
EXPOSE 8787
CMD ["node", "scripts/dev/relay-server.ts"]
