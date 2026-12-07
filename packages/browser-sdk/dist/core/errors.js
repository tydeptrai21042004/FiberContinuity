export class ContinuityError extends Error {
    code;
    recoveryUnsafe;
    constructor(code, message, recoveryUnsafe = false) {
        super(message);
        this.name = "ContinuityError";
        this.code = code;
        this.recoveryUnsafe = recoveryUnsafe;
    }
}
export class UnsupportedCapabilityError extends ContinuityError {
    constructor(message) {
        super("UNSUPPORTED_CAPABILITY", message);
    }
}
