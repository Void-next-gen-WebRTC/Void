/** Fields of an `RTCIceCandidateStats` report used for diagnostics (not declared in lib.dom). */
export default interface IceCandidateStats extends RTCStats {
    /** `host`, `srflx`, `prflx` or `relay`. */
    candidateType?: string;
    /** `udp` or `tcp`. */
    protocol?: string;
    address?: string;
    /** Deprecated alias of `address`, still sent by older Chromium. */
    ip?: string;
    port?: number;
}
