/** Message posted to the noise-gate AudioWorklet through its `port`. */
export type NoiseGateCommand = NoiseGateInitCommand | NoiseGateThresholdCommand;

/** Loads the WASM DSP (SmartGate, TransientSuppressor, RNNoise) inside the worklet. */
export interface NoiseGateInitCommand {
    type: 'INIT_WASM';
    /** Bytes of `core_wasm_bg.wasm`. */
    wasmBuffer: ArrayBuffer;
    /** DSP runtime seal from the Tauri host; `null` in a plain web context. */
    rtSeal: number | null;
    /** Linear gate threshold (0–1). */
    threshold: number;
    /** Attack time, seconds. */
    attack: number;
    /** Release time, seconds. */
    release: number;
    autoMode: boolean;
}

/** Changes the gate threshold after initialisation. */
export interface NoiseGateThresholdCommand {
    type: 'UPDATE_THRESHOLD';
    /** Linear gate threshold (0–1). */
    threshold: number;
    autoMode: boolean;
}

/** Message posted back by the noise-gate AudioWorklet: the raw mic level, about every 4 render quanta. */
export interface NoiseGateVolumeEvent {
    type: 'volume';
    /** RMS level of the denoised signal before gating (0–1). */
    volume: number;
}
