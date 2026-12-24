/** A Fiber node ID is the compressed secp256k1 public key of its identity secret. */
export declare function nodeIdFromSecret(secret: Uint8Array): string;
export declare function secretMatchesNode(secret: Uint8Array, nodeId: string): boolean;
