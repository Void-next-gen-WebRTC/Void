/** Emscripten module of the RNNoise build (`src/worker/rnnoise-sync.js`), members used by the noise gate. */
export interface RnnoiseModule {
    /** View over the module heap; pointers below index into its buffer. */
    HEAPF32: Float32Array;
    /** Allocates `size` bytes on the module heap and returns the pointer. */
    _malloc(size: number): number;
    /** Creates a denoiser state (`null` = built-in model) and returns its pointer. */
    _rnnoise_create(model: number | null): number;
    /** Denoises one 480-sample frame from `input` into `output`; returns the voice probability. */
    _rnnoise_process_frame(state: number, output: number, input: number): number;
}

/** Factory exported by `rnnoise-sync.js` (synchronous build: the module is ready on return). */
export type RnnoiseModuleFactory = () => RnnoiseModule;
