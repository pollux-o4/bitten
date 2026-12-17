FROM node:24-slim

WORKDIR /app

RUN npm install --no-save --omit=dev ws@8.23.3

COPY --chown=node:node packages/contracts/src/relay.ts packages/contracts/src/relay.ts
COPY --chown=node:node scripts/dev/relay-server.ts scripts/dev/relay-server.ts

ENV NODE_ENV=production \
    RELAY_HOST=0.0.0.0 \
    RELAY_PORT=8787

USER node

EXPOSE 8787

CMD ["node", "scripts/dev/relay-server.ts"]
