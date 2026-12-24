# Vercel deployment (v1.6.0)

## Build and runtime

Import the repository into the existing Vercel project. Use the Vite framework, Node 22 or 24, install command `npm ci --no-audit --no-fund`, build command `npm run build` and output directory `dist`. The committed `vercel.json` includes rewrites, security headers and the daily cron schedule. Do not weaken COOP/COEP, CSP or TLS verification to work around runtime startup errors.

The deterministic demo can run without credentials. Public CKB observation requires reachable Testnet RPC; multi-device sharing requires Redis.

## Server-only variables

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | Dedicated HTTPS Redis REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Server REST credential with write access |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Accepted instead of the two above; some Vercel Storage setups create these names |
| `CRON_SECRET` | Authorizes daily public observation cron (min. 16 characters) |
| `EVIDENCE_INGEST_TOKEN` | Authorizes optional redacted hosted evidence ingestion (min. 24 characters) |

Use Vercel environment settings and the corresponding GitHub Actions secret where evidence ingestion is enabled. Do not prefix secrets with `VITE_` or expose them in source, logs or screenshots. Configure the Actions variable `FIBER_CONTINUITY_URL` to the intended HTTPS deployment where necessary.

## Deployment check

1. Apply the patch, review all changes and run local tests.
2. Push the intended branch and deploy the exact checkout. Confirm application version v1.6.0.
3. Test public capacity observation and the pairing workflow on the deployed site. Without Redis, link creation must fail explicitly; there is no production in-memory fallback.
4. Trigger **FiberContinuity CI and Spark verification** after deployment. Inspect the Week 2 and hosted Testnet artifacts; the exact source fingerprint must match the deployed application.
5. Review server quotas, firewall/rate controls and actual desktop/phone testing before sharing widely.

See [verification](HOW_TO_VERIFY.md) and [multi-device continuity](MULTI_DEVICE_SYNC.md). 
## When pairing fails

Open `https://YOUR-SITE/api/health`.

| `relay` | What to do |
| --- | --- |
| `ok` | Storage works |
| `RELAY_NOT_CONFIGURED` | Set both Redis variables for **Production**, then **redeploy**. Variables do not reach an existing deployment |
| `RELAY_BAD_URL` | Use the `https://` REST address, not `redis://` |
| `RELAY_STORAGE_AUTH` | Copy the REST token again, not the read-only one |
| `RELAY_STORAGE_QUOTA` | The Upstash plan limit is reached |
| `RELAY_STORAGE_UNREACHABLE` | The database is paused or deleted, or the URL is wrong |

Then run `npm run check:live-relay -- https://YOUR-SITE`. The **Live pairing check** workflow repeats it every 6 hours.
