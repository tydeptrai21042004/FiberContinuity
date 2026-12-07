import { bytesToBase64 } from "./encoding.js";
export declare const DEFAULT_KDF_ITERATIONS = 310000;
export declare const MIN_KDF_ITERATIONS = 100000;
export declare const MAX_KDF_ITERATIONS = 2000000;
export declare function sha256Hex(data: Uint8Array | string): Promise<string>;
export declare function encryptBytes(data: Uint8Array, password: string, additionalData?: Uint8Array, iterations?: number): Promise<{
    ciphertext: Uint8Array<ArrayBuffer>;
    salt: Uint8Array<ArrayBuffer>;
    iv: Uint8Array<ArrayBuffer>;
    iterations: number;
}>;
export declare function decryptBytes(ciphertext: Uint8Array, password: string, saltB64: string, ivB64: string, iterations: number, additionalData?: Uint8Array): Promise<Uint8Array>;
export { bytesToBase64 };
