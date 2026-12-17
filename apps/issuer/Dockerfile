# ISS-001 Cloud Run 이미지. 런타임 의존성 없음(Node 기본 모듈 + 타입 제거 실행). 빌드 위치: apps/issuer
FROM node:24-slim
WORKDIR /app
COPY src/issue.ts src/interaction.ts src/firestore.ts src/server.ts src/payment-webhook.ts src/toss.ts src/waitlist.ts ./src/
COPY src/pages/landing.html ./src/pages/
ENV NODE_ENV=production
USER node
CMD ["node", "src/server.ts"]
