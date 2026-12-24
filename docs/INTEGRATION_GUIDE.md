# Integration guide

Start with the [quickstart](QUICKSTART.md); each command and file in it is tested.

## Sync

- Build `getView()` from data the user already sees. Only the documented fields are sent; anything else is dropped.
- Call `publish()` when data changes. Close the source with `close()` when the user signs out: it revokes every link.
- Never log or store the link. It is the read permission.
- Show `status`, and show nothing instead of an old balance when `view` is `null`.
- Run your own relay with `redisStore()`. `memoryStore()` loses links on restart and does not work across serverless instances.

## Moving a node

- Serve the page over HTTPS with COOP `same-origin` and COEP `require-corp`.
- Only stopped Testnet nodes with zero channels, Fiber JS 0.10.1. Do not add a "force" option.
- Tell users to keep the profile name and both keys apart from the archive. The archive cannot be used without them.
- `restore()` can be called again after a crash. If it reports `TARGET_OCCUPIED`, choose a new browser profile; do not delete data to get past it.
- Never start the old node again after a move. See the [decision note](MIGRATION_DECISION.md).

More: [pitfalls](TECHNICAL_PITFALLS.md) · [compatibility](COMPATIBILITY.md) · [troubleshooting](TROUBLESHOOTING.md) · [security](SECURITY.md)
