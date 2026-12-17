/** Decodes a protobuf payload received from the server into its JS shape (WASM bridge). */
export type ProtoDecoder<T> = (bytes: Uint8Array) => T;

/** Encodes a JS value into the protobuf payload sent to the server (WASM bridge). */
export type ProtoEncoder<T> = (body: T) => Uint8Array;
