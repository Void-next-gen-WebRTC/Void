/**
 * Identity payload returned by the Tauri identity commands. The Rust struct
 * (`IdentityMetaPublic`) serializes `public_key`; `publicKey` is accepted too
 * so the mapping survives a switch to camelCase on the Rust side.
 */
export default interface RawIdentity {
    timestamp: number;
    publicKey?: string;
    public_key?: string;
    pseudo: string;
    avatar?: string | null;
}
