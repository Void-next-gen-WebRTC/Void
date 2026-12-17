import type { RnnoiseModuleFactory } from '../types/rnnoiseModule.type';

/** Emscripten factory of the synchronous RNNoise WASM build. */
declare const createRNNWasmModuleSync: RnnoiseModuleFactory;
export default createRNNWasmModuleSync;
