# Migrating from Shodan Explorer v1 to v2

Version 2 changes the Explorer port, its frontend toolchain, and how Nginx loads
configuration and forwards requests. Use the v2 Compose file with the v2 image.
The Docker Hub `latest` tag remains on v1 during this rollout. To keep an older
installation on v1, set its frontend image to `liuweitao/shodan-explorer:v1.0.0`
in the v1 Compose file.

## Breaking changes

- Vue 2 and Vue CLI are replaced by Vue 3, TypeScript, and Vite.
- Local frontend builds require Node.js 24.22.1 or newer in the Node 24 line and
  the pnpm version pinned in `frontend/package.json`. The project uses a frozen lockfile.
- The Explorer address changes from port 80 to `http://127.0.0.1:8080`. The
  container port also changes to 8080.
- Proxy administration moves to `http://127.0.0.1:8081/admin`. It is bound to
  localhost and blocked on the Explorer listener.
- The browser loads configuration from the non-cacheable
  `/runtime-config.json` endpoint.
- Nginx forwards only the supported Shodan API paths to the proxy.
- The Explorer image supports Linux amd64 and arm64. The full Compose stack
  requires amd64 because the bundled `shodan-proxy:1.0.3` image is amd64-only.

## Upgrade an existing deployment

1. From the v1 checkout, record the image digests of the running Explorer and
   proxy for rollback. Stop the old stack with `docker compose down` and keep
   a protected backup of its Compose file, any `.env` file, and the entire
   `config/` directory. The configuration contains administrator settings and
   Shodan keys.
2. Check out the `v2.0.1` Git tag and create a v2 `.env` from `.env.example`.
   Carry over the live `config/config.yaml` and `config/shodan_keys.yaml`, then
   compare them with the shipped examples. Confirm that `allowed_ips` is
   nonempty, `trusted_proxies` is narrow, and the proxy administrator password
   has been changed from its documented default.
3. Use the default Explorer image `liuweitao/shodan-explorer:2.0.1` or set
   `SHODAN_EXPLORER_IMAGE` to the digest reference in the
   [GitHub Release](https://github.com/liuweitao/shodan-explorer/releases/tag/v2.0.1).
   Pull the release images and start the v2 stack without rebuilding:

   ```sh
   docker compose pull frontend shodan-proxy
   docker compose up --no-build -d
   ```

   To build from the checked-out source, use `docker compose up --build -d` instead.
4. Run `docker compose ps` to check both services. Open
   <http://127.0.0.1:8080> and check that `/healthz` responds. Verify that
   `/admin` returns 404 on port 8080 and is available only through
   <http://127.0.0.1:8081/admin>. Test a read-only API route permitted by your
   `blocked_paths` configuration.

The bundled proxy only forwards request bodies for `POST`. Operations that
require a `PUT` body, such as updating a notifier, may fail through that proxy.

## Roll back

Stop v2 with `docker compose down`. Restore the saved v1 Compose file, environment,
and backed-up proxy configuration if it changed. Use the recorded v1 image digests
for both services or keep the v1 Explorer on `liuweitao/shodan-explorer:v1.0.0`.
Start the v1 stack with `docker compose up --no-build -d` and verify the old
port and configuration before putting it back into service.
