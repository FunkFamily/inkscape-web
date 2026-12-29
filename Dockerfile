# SPDX-License-Identifier: GPL-3.0-or-later
# MCP server image for linux/amd64 and linux/arm64.
# The browser editor is a separate static image. Pass the token at runtime.
FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/documents \
    && chown -R node:node /data

WORKDIR /app
COPY web/engine /app/web/engine
COPY mcp /app/mcp
COPY LICENSE /app/LICENSE
COPY docker/mcp-entrypoint.sh /app/mcp-entrypoint.sh
RUN chmod 755 /app/mcp-entrypoint.sh \
    && chown -R node:node /app

WORKDIR /app/mcp
RUN npm install --omit=dev && chown -R node:node /app/mcp

ENV CHROME_PATH=/usr/bin/chromium
ENV MCP_HOST=0.0.0.0
ENV MCP_PORT=3333
ENV MCP_DOCUMENT_DIR=/data/documents
ENV MCP_DATA_DIR=/data
ENV MCP_TOKEN_FILE=/data/mcp-token

USER node
EXPOSE 3333
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=8 \
  CMD node -e "fetch('http://127.0.0.1:3333/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/app/mcp-entrypoint.sh"]
