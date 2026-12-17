/** JSON body of a non-2xx REST response (`{ "error": message }`, see signaling-server `errors.rs`). */
export type ApiErrorBody = {
    error?: string;
};
