#!/usr/bin/env bash
set -euo pipefail

image="$1"
network="$(docker network create "shodan-explorer-smoke-$$")"
upstream_id=''
container_id=''

cleanup() {
  if [[ -n "$container_id" ]]; then
    docker rm --force "$container_id" >/dev/null || true
  fi
  if [[ -n "$upstream_id" ]]; then
    docker rm --force "$upstream_id" >/dev/null || true
  fi
  docker network rm "$network" >/dev/null || true
}
trap cleanup EXIT

mock_config='pid /tmp/mock-nginx.pid;
events {}
http {
  server {
    listen 8080;
    location = /tools/myip { return 200 "mock-shodan-upstream"; }
  }
}'
upstream_id="$(docker run --detach --network "$network" --network-alias smoke-upstream \
  --entrypoint /bin/sh "$image" -c \
  'printf "%s\n" "$1" > /tmp/smoke-nginx.conf; exec nginx -c /tmp/smoke-nginx.conf -g "daemon off;"' \
  sh "$mock_config")"

container_id="$(docker run --detach --read-only --network "$network" \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m,uid=101,gid=101,mode=0750 \
  --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=16m,uid=101,gid=101,mode=0750 \
  --env SHODAN_BASE_URL=http://smoke-upstream:8080 \
  --publish 127.0.0.1::8080 "$image")"
base_url="http://$(docker port "$container_id" 8080/tcp)"

for attempt in {1..20}; do
  if curl --fail --silent --max-time 3 "$base_url/healthz" >/dev/null &&
     [[ "$(curl --fail --silent --max-time 3 "$base_url/tools/myip?key=shodanproxy")" == "mock-shodan-upstream" ]]; then
    break
  fi
  if [[ "$attempt" == 20 ]]; then
    docker logs "$upstream_id"
    docker logs "$container_id"
    exit 1
  fi
  sleep 1
done

curl --fail --silent --show-error --max-time 3 "$base_url/" \
  | grep --fixed-strings 'id="app"' >/dev/null
curl --fail --silent --show-error --max-time 3 "$base_url/runtime-config.json" \
  | jq -e '.shodanApiKey == "shodanproxy"' >/dev/null
test "$(curl --silent --show-error --max-time 3 --output /dev/null --write-out '%{http_code}' \
  "$base_url/admin")" = "404"
