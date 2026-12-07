export declare function bytesToBase64(bytes: Uint8Array): string;
export declare function base64ToBytes(value: string): Uint8Array;
/** Strict RFC 4648-style base64 decoder for untrusted archive fields. */
export declare function base64ToBytesStrict(value: string, label?: string): Uint8Array;
export declare function utf8(value: string): Uint8Array;
export declare function text(bytes: Uint8Array): string;
