# syntax=docker/dockerfile:1.29.0@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

COPY . .
RUN pnpm run build

FROM nginx:1.31.11-alpine3.24@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8 AS runtime

RUN apk upgrade --no-cache && \
    apk add --no-cache ca-certificates && \
    rm -f /etc/nginx/conf.d/default.conf && \
    mkdir -p /var/cache/nginx /docker-entrypoint.d && \
    chown -R nginx:nginx /var/cache/nginx /docker-entrypoint.d /usr/share/nginx/html

COPY nginx-main.conf /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY shodan-data-routes.conf /etc/nginx/templates/shodan-data.inc.template
COPY shodan-data-proxy.conf /etc/nginx/shodan-data-proxy.conf
COPY shodan-proxy-params.conf /etc/nginx/shodan-proxy-params.conf
COPY env.sh /docker-entrypoint.d/05-runtime-config.sh
COPY --from=build --chown=nginx:nginx /app/dist/ /usr/share/nginx/html/

RUN chmod 0555 /docker-entrypoint.d/05-runtime-config.sh

ENV NGINX_ENVSUBST_OUTPUT_DIR=/tmp/nginx-conf.d
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
ENV SHODAN_API_KEY=shodanproxy
ENV SHODAN_DIRECT_API_KEY=""
ENV SHODAN_BASE_URL=http://shodan-proxy:8080

USER nginx

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --quiet --output-document=/dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
