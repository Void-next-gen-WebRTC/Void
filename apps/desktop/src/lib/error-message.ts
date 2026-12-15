/**
 * Human-readable message of a caught value. Tauri `invoke` rejects with
 * plain strings, other APIs with `Error` instances.
 * @param err - The value caught by a `catch` clause or a `.catch` handler.
 */
export const errorMessage = (err: unknown): string => {
    if (err instanceof Error) return err.message;
    if (typeof err === 'string') return err;
    return err == null ? '' : String(err);
};
