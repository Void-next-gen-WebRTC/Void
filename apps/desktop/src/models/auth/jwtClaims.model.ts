/** Payload of the JWT issued by the signaling server (`Claims` in `signaling-server/src/models.rs`). */
export interface JwtClaims {
    /** Server-side user id. */
    sub: string;
    /** Expiry, seconds since the Unix epoch. */
    exp: number;
}
