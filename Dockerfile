# Fragrance Theory — shop server (storefront + orders + admin) in one small image.
# Needs no packages: Node's built-in SQLite holds the data in /data.
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data

WORKDIR /app
COPY index.html ./
COPY assets ./assets
COPY server ./server

RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null || exit 1

CMD ["node", "--disable-warning=ExperimentalWarning", "server/server.js"]
