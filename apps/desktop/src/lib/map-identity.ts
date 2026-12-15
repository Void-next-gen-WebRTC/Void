import Identity from '../models/auth/identity.model';
import RawIdentity from '../models/auth/rawIdentity.model';

/**
 * Maps a raw identity payload from the Rust backend (snake_case)
 * to the frontend Identity model (camelCase).
 * Handles both naming conventions for resilience.
 * @param raw - The raw object returned by a Tauri invoke call.
 * @returns A properly-shaped Identity object.
 * @throws {Error} When the payload carries no public key.
 */
export const mapIdentity = (raw: RawIdentity): Identity => {
    const publicKey = raw.publicKey ?? raw.public_key;
    if (!publicKey) throw new Error('Identity payload has no public key');
    return {
        timestamp: raw.timestamp,
        publicKey,
        pseudo: raw.pseudo,
        avatar: raw.avatar ?? null,
    };
};
