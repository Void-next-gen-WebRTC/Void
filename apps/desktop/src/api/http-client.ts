import { invoke } from '@tauri-apps/api/core';
import { config } from '../lib/config';
import type { ApiErrorBody } from '../types/apiError.type';
import type { NativeHttpFetchArgs, NativeHttpResponse } from '../types/nativeHttp.type';

const TOKEN_KEY = 'void_jwt';

let _token: string | null = localStorage.getItem(TOKEN_KEY);

/** @returns The current JWT or null. */
export const getToken = (): string | null => _token;

/** Stores a JWT in memory and localStorage. */
export const setToken = (token: string): void => {
    _token = token;
    localStorage.setItem(TOKEN_KEY, token);
};

/** Clears the JWT from memory and localStorage. */
export const clearToken = (): void => {
    _token = null;
    localStorage.removeItem(TOKEN_KEY);
};

/**
 * Routes an HTTP request through Tauri's cert-pinned reqwest client.
 * Bypasses the webview fetch which rejects self-signed certificates.
 */
async function nativeFetch(
    url: string,
    method: string,
    headers: Record<string, string>,
    body?: Uint8Array | string,
): Promise<{ status: number; body: Uint8Array }> {
    let _bodyBytes: number[] | undefined;
    if (body instanceof Uint8Array) {
        _bodyBytes = Array.from(body);
    } else if (typeof body === 'string') {
        _bodyBytes = Array.from(new TextEncoder().encode(body));
    }

    const args: NativeHttpFetchArgs = {
        request: { method, url, headers, body: _bodyBytes },
    };
    const res = await invoke<NativeHttpResponse>('http_fetch', args);

    return { status: res.status, body: new Uint8Array(res.body) };
}

/**
 * JSON API call routed through the native TLS client.
 * @param path - Relative path (e.g. `/api/auth/login`).
 * @param options - Standard RequestInit overrides.
 * @returns Parsed JSON response.
 * @throws {Error} On non-ok responses with the server error message.
 */
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = getToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> ?? {}),
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const _body = typeof options.body === 'string' ? options.body : undefined;
    const res = await nativeFetch(`${config.apiUrl}${path}`, options.method ?? 'GET', headers, _body);

    if (res.status < 200 || res.status >= 300) {
        const _text = new TextDecoder().decode(res.body);
        let _msg: string;
        try { _msg = (JSON.parse(_text) as ApiErrorBody).error ?? `HTTP ${res.status}`; }
        catch { _msg = `HTTP ${res.status}`; }
        throw new Error(_msg);
    }

    return JSON.parse(new TextDecoder().decode(res.body)) as T;
}

/**
 * Binary fetch for protobuf content negotiation, routed through native TLS.
 * @param path - Relative API path.
 * @param options - Standard RequestInit; `body` should be a Uint8Array.
 * @returns Raw response bytes for WASM protobuf decoding.
 */
export async function apiFetchProto(
    path: string,
    options: RequestInit = {},
): Promise<Uint8Array> {
    const token = getToken();
    const headers: Record<string, string> = {
        'Accept': 'application/x-protobuf',
        ...(options.headers as Record<string, string> ?? {}),
    };
    if (options.body instanceof Uint8Array) {
        headers['Content-Type'] = 'application/x-protobuf';
    }
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const _body = options.body instanceof Uint8Array ? options.body : undefined;
    const res = await nativeFetch(`${config.apiUrl}${path}`, options.method ?? 'GET', headers, _body);

    if (res.status < 200 || res.status >= 300) {
        const _text = new TextDecoder().decode(res.body);
        let _msg: string;
        try { _msg = (JSON.parse(_text) as ApiErrorBody).error ?? `HTTP ${res.status}`; }
        catch { _msg = `HTTP ${res.status}`; }
        throw new Error(_msg);
    }

    return res.body;
}

