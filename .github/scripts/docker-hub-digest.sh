#!/usr/bin/env bash
set -euo pipefail

repository="$1"
reference="$2"
headers="$(mktemp)"
trap 'rm -f "$headers"' EXIT

token="$(curl --fail --silent --show-error --retry 3 --max-time 30 --get \
  --data-urlencode 'service=registry.docker.io' \
  --data-urlencode "scope=repository:$repository:pull" \
  'https://auth.docker.io/token' | jq -er '.token')"

status="$(curl --silent --show-error --retry 3 --max-time 30 --head \
  --header "Authorization: Bearer $token" \
  --header 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json' \
  --dump-header "$headers" --output /dev/null --write-out '%{http_code}' \
  "https://registry-1.docker.io/v2/$repository/manifests/$reference")"

case "$status" in
  200)
    digest="$(awk 'tolower($1) == "docker-content-digest:" { sub(/\r$/, "", $2); print $2 }' "$headers")"
    if [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
      echo "Docker Hub did not return a valid manifest digest." >&2
      exit 1
    fi
    printf '%s\n' "$digest"
    ;;
  404)
    # A missing version has no digest. Authentication and registry errors are fatal.
    ;;
  *)
    printf 'Docker Hub returned HTTP %s for %s:%s\n' "$status" "$repository" "$reference" >&2
    exit 1
    ;;
esac
