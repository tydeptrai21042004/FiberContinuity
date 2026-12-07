# Troubleshooting

- `RUNTIME_NOT_VERIFIED`: expected for every real runtime in this preview. Use observation or synthetic examples; do not bypass the policy.
- `OPERATION_CONFLICT`: finish the current operation; do not run two operations or simulate loss concurrently.
- Wrong password or authentication error: obtain the original intact archive and password. No recovery bypass.
- Occupied target: do not delete real data to make preflight pass. For the synthetic example use the explicit simulation action.
- Browser isolation failure: inspect actual response headers on the document, worker and WASM resources. Check HTTPS, COOP/COEP and resource policy.
- RPC failure: use a verified Testnet endpoint, inspect CORS and JSON-RPC chain information. Do not switch to Mainnet.
- Interrupted real lab recovery: keep the node stopped and profile quarantined; follow the existing cold-recovery guide and investigate storage integrity before restarting.
- npm installation failure: verify connectivity/DNS to npm registry, Node version and package availability. The supplied SDK tarball works offline without React; the full app and React examples require dependencies.
