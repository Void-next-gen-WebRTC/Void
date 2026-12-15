// AudioWorkletGlobalScope lacks TextDecoder/TextEncoder (needed by the wasm-bindgen glue).
// These minimal Latin-1 stand-ins are not full DOM implementations, hence defineProperty.
if (typeof globalThis.TextDecoder === 'undefined') {
    Object.defineProperty(globalThis, 'TextDecoder', {
        configurable: true,
        writable: true,
        value: class TextDecoder {
            decode(uint8Array?: Uint8Array) {
                if (!uint8Array) return '';
                let str = '';
                for (let i = 0; i < uint8Array.length; i++) {
                    str += String.fromCharCode(uint8Array[i]);
                }
                return str;
            }
        },
    });
}

if (typeof globalThis.TextEncoder === 'undefined') {
    Object.defineProperty(globalThis, 'TextEncoder', {
        configurable: true,
        writable: true,
        value: class TextEncoder {
            encode(str: string) {
                const arr = new Uint8Array(str.length);
                for (let i = 0; i < str.length; i++) {
                    arr[i] = str.charCodeAt(i);
                }
                return arr;
            }
        },
    });
}
