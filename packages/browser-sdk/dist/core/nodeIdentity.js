import { getPublicKey } from "@noble/secp256k1";
const hex = (bytes) => [...bytes].map(x => x.toString(16).padStart(2, "0")).join("");
const plain = (value) => value.replace(/^0x/i, "").toLowerCase();
/** A Fiber node ID is the compressed secp256k1 public key of its identity secret. */
export function nodeIdFromSecret(secret) { return hex(getPublicKey(secret, true)); }
export function secretMatchesNode(secret, nodeId) { return nodeIdFromSecret(secret) === plain(nodeId); }
