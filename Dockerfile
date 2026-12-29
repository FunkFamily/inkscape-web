# SPDX-License-Identifier: GPL-3.0-or-later
# MCP server image. The browser editor stays a static site and is not served here.
FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY web/engine /app/web/engine
COPY web/js /app/web/js
COPY mcp /app/mcp
COPY LICENSE /app/LICENSE

WORKDIR /app/mcp
RUN npm install --omit=dev

ENV CHROME_PATH=/usr/bin/chromium
ENV MCP_HOST=0.0.0.0
ENV MCP_PORT=3333
ENV MCP_DOCUMENT_DIR=/data/documents

# Pass MCP_TOKEN at runtime. Do not bake a token into the image.
EXPOSE 3333
CMD ["node", "src/server.js"]
