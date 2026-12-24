# Moving a Fiber node to another device: go or no-go

**Go**, as an experimental tool, for a stopped Testnet node with zero channels, on the same Fiber version (0.10.1).
**No-go** for any node with channels, for Mainnet, and for moves between Fiber versions.

## Why it is a go for zero channels

`npm run test:migration` creates a real Fiber WASM node in browser A, backs it up, closes A, and restores it in a clean browser B. All 10 of 10 runs kept the same node identity. In every run, these were refused before anything was written: a wrong password, a damaged file and a wrong identity key. An occupied profile was never overwritten.

Every run was also cut off in the middle, at one of three points: before the write, after the empty database was created, and after the data was written. Each one could be completed.

The chain RPC in those runs is a local stand-in. The same command with `--live-rpc` uses the public Testnet; the hosted workflow runs it.

## What this work fixed

- A restore cut off after creating the empty database could never be finished. It can now.
- A mistyped identity key was only noticed after the data had been written. It is now refused first.

## Why it is a no-go for channels

A channel's state is shared with a peer. If a backup is even one update old, restarting from it can publish a revoked state, and the peer can then take the funds. A matching checksum cannot show that a backup is the latest state.

These would have to exist first:

1. An upstream Fiber feature that proves a backup holds the latest state, or safely closes channels from an old one.
2. A way to stop the old device for good. The current block covers one browser and is lost when its site data is cleared.
3. An independent security review.

## Known limits

- The user must move two secret keys and the profile name by hand, separately from the archive.
- After the move, select **After a move: block this node in this browser** on the old device (SDK: `retire()`). It works for that browser only; it cannot stop a copy elsewhere.
