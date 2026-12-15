// Type aliases rather than interfaces: Tauri's `InvokeArgs` is a
// `Record<string, unknown>`, which interfaces are not assignable to.

/** Request handled by the `http_fetch` Tauri command (cert-pinned reqwest client). */
export type NativeHttpRequest = {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: number[];
};

/** Arguments of the `http_fetch` Tauri command. */
export type NativeHttpFetchArgs = {
    request: NativeHttpRequest;
};

/** Raw response of the `http_fetch` Tauri command. */
export type NativeHttpResponse = {
    status: number;
    body: number[];
};
