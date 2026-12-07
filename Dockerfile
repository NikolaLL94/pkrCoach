# One container serves the web app and the websocket game server.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
ENV NODE_ENV=production PORT=8787 TRUST_PROXY=1
EXPOSE 8787
USER node
CMD ["npx", "tsx", "server/index.ts"]
