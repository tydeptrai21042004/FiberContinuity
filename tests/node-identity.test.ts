import { describe, expect, it } from "vitest";
import { nodeIdFromSecret, secretMatchesNode } from "../src/core/nodeIdentity";
const key = (n: number) => { const k = new Uint8Array(32); k[31] = n; return k; };
describe("node identity derived from its secret", () => {
  it("matches the published secp256k1 generator points for 1 and 2", () => {
    expect(nodeIdFromSecret(key(1))).toBe("0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798");
    expect(nodeIdFromSecret(key(2))).toBe("02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5");
  });
  it("accepts 0x and upper case, refuses another key", () => {
    expect(secretMatchesNode(key(1), "0x0279BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798")).toBe(true);
    expect(secretMatchesNode(key(2), nodeIdFromSecret(key(1)))).toBe(false);
  });
});
