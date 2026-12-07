export declare class ContinuityError extends Error {
    readonly code: string;
    readonly recoveryUnsafe: boolean;
    constructor(code: string, message: string, recoveryUnsafe?: boolean);
}
export declare class UnsupportedCapabilityError extends ContinuityError {
    constructor(message: string);
}
