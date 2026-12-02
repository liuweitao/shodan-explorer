#!/usr/bin/env bash
set -euo pipefail

image="$1"
certs="$(mktemp -d)"
network=''
upstream_id=''
container_id=''

stop_frontend() {
  docker rm --force "$container_id" >/dev/null
  container_id=''
}

cleanup() {
  local status=$?
  if [[ "$status" != 0 ]]; then
    if [[ -n "$upstream_id" ]]; then docker logs "$upstream_id" >&2 || true; fi
    if [[ -n "$container_id" ]]; then docker logs "$container_id" >&2 || true; fi
  fi
  if [[ -n "$container_id" ]]; then stop_frontend || true; fi
  if [[ -n "$upstream_id" ]]; then docker rm --force "$upstream_id" >/dev/null || true; fi
  if [[ -n "$network" ]]; then docker network rm "$network" >/dev/null || true; fi
  rm -rf -- "$certs"
}
trap cleanup EXIT

openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -noenc \
  -subj '/CN=Explorer smoke test CA' -days 1 \
  -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign' \
  -keyout "$certs/ca.key" -out "$certs/ca.crt"
openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -noenc \
  -subj '/CN=smoke-upstream' -keyout "$certs/upstream.key" -out "$certs/upstream.csr"
openssl x509 -req -in "$certs/upstream.csr" -CA "$certs/ca.crt" -CAkey "$certs/ca.key" \
  -CAcreateserial -days 1 -out "$certs/upstream.crt" \
  -extfile <(printf '%s\n' 'subjectAltName=DNS:smoke-upstream' 'extendedKeyUsage=serverAuth')
# The containers run as nginx. The temporary directory and the CA key stay private.
chmod a+r "$certs/ca.crt" "$certs/upstream.crt" "$certs/upstream.key"

network="$(docker network create "shodan-explorer-smoke-$$")"
mock_config='pid /tmp/mock-nginx.pid;
events {}
http {
  server {
    listen 8080;
    listen 8443 ssl;
    ssl_certificate /tmp/smoke-upstream.crt;
    ssl_certificate_key /tmp/smoke-upstream.key;
    location = /tools/myip { return 200 "mock-shodan-upstream"; }
  }
}'
upstream_id="$(docker run --detach --network "$network" \
  --network-alias smoke-upstream --network-alias smoke-wrong-name \
  --mount "type=bind,src=$certs/upstream.crt,dst=/tmp/smoke-upstream.crt,readonly" \
  --mount "type=bind,src=$certs/upstream.key,dst=/tmp/smoke-upstream.key,readonly" \
  --entrypoint /bin/sh "$image" -c \
  'printf "%s\n" "$1" > /tmp/smoke-nginx.conf; exec nginx -c /tmp/smoke-nginx.conf -g "daemon off;"' \
  sh "$mock_config")"

for attempt in {1..20}; do
  if docker exec "$upstream_id" wget -q -O /dev/null http://127.0.0.1:8080/tools/myip; then
    break
  fi
  if [[ "$attempt" == 20 ]]; then
    echo 'Mock upstream did not start' >&2
    exit 1
  fi
  sleep 1
done

start_frontend() {
  local upstream="$1"
  shift
  container_id="$(docker run --detach --read-only --network "$network" \
    --tmpfs /tmp:rw,noexec,nosuid,size=16m,uid=101,gid=101,mode=0750 \
    --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=16m,uid=101,gid=101,mode=0750 \
    --env SHODAN_BASE_URL="$upstream" --publish 127.0.0.1::8080 "$@" "$image")"
  base_url="http://$(docker port "$container_id" 8080/tcp)"
  for attempt in {1..20}; do
    if curl --fail --silent --max-time 3 "$base_url/healthz" >/dev/null; then
      return
    fi
    sleep 1
  done
  printf 'Explorer did not start with upstream %s\n' "$upstream" >&2
  return 1
}

check_upstream() {
  local expected="$1" status
  status="$(curl --silent --show-error --max-time 3 --output "$certs/response" \
    --write-out '%{http_code}' "$base_url/tools/myip?key=shodanproxy")"
  if [[ "$status" != "$expected" ]]; then
    printf 'Expected upstream HTTP %s, got %s\n' "$expected" "$status" >&2
    return 1
  fi
  if [[ "$expected" == 200 ]]; then
    test "$(cat "$certs/response")" = "mock-shodan-upstream"
  fi
}

start_frontend http://smoke-upstream:8080
check_upstream 200
curl --fail --silent --show-error --max-time 3 "$base_url/" \
  | grep --fixed-strings 'id="app"' >/dev/null
curl --fail --silent --show-error --max-time 3 "$base_url/runtime-config.json" \
  | jq -e '.shodanApiKey == "shodanproxy" and .directApiEnabled == false' >/dev/null
test "$(curl --silent --show-error --max-time 3 --output /dev/null --write-out '%{http_code}' \
  "$base_url/admin")" = "404"
test "$(curl --silent --show-error --max-time 3 --output /dev/null --write-out '%{http_code}' \
  "$base_url/data-api/trends/api/v1/search?query=example")" = "503"
test "$(curl --silent --show-error --max-time 3 --output /dev/null --write-out '%{http_code}' \
  "$base_url/data-api/stream/shodan/banners")" = "404"
test "$(curl --silent --show-error --max-time 3 --output /dev/null --write-out '%{http_code}' \
  --request POST "$base_url/data-api/cvedb/cve/CVE-2000-0001")" = "405"
stop_frontend

trusted_ca="type=bind,src=$certs/ca.crt,dst=/etc/ssl/certs/ca-certificates.crt,readonly"
start_frontend https://smoke-upstream:8443 --mount "$trusted_ca"
check_upstream 200
stop_frontend

# Use the same live endpoint without the test CA to check fail-closed behavior.
start_frontend https://smoke-upstream:8443
check_upstream 502
stop_frontend

start_frontend https://smoke-wrong-name:8443 --mount "$trusted_ca"
check_upstream 502
