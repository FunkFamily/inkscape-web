# SPDX-License-Identifier: GPL-3.0-or-later
# Static editor plus a reverse proxy to the shared document API.
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY web /usr/share/nginx/html
COPY LICENSE /usr/share/nginx/html/LICENSE

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=8 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
