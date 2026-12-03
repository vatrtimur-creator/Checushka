FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY server.mjs README.md ./
RUN mkdir -p /app/data && chown -R node:node /app
USER node
ENV NODE_ENV=production PORT=8787 CONNECTOR_DATA_FILE=/app/data/accounts.enc
EXPOSE 8787
CMD ["node", "server.mjs"]
