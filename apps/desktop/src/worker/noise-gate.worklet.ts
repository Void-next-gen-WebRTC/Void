/// <reference lib="webworker" />

import './polyfill.js';
import initWasm, { SmartGate, TransientSuppressor, rms_volume, activate_rt_context } from '../pkg/core_wasm.js';
import createRNNWasmModuleSync from './rnnoise-sync.js';
import type { RnnoiseModule } from '../types/rnnoiseModule.type';
import type { NoiseGateCommand, NoiseGateVolumeEvent } from '../types/noiseGateMessage.type';

class RingBuffer {
    private buffer: Float32Array;
    private readOffset = 0;
    private writeOffset = 0;
    constructor(size: number) {
        this.buffer = new Float32Array(size);
    }
    push(data: Float32Array) {
        for (let i = 0; i < data.length; i++) {
            this.buffer[this.writeOffset % this.buffer.length] = data[i];
            this.writeOffset++;
        }
    }
    pull(out: Float32Array) {
        for (let i = 0; i < out.length; i++) {
            out[i] = this.buffer[this.readOffset % this.buffer.length];
            this.readOffset++;
        }
    }
    available() {
        return this.writeOffset - this.readOffset;
    }
}

class NoiseGateProcessor extends AudioWorkletProcessor {
    private gate: SmartGate | null = null;
    private transientSuppressor: TransientSuppressor | null = null;
    private initialized = false;
    private rnnoiseMod: RnnoiseModule | null = null;
    private rnnoiseState: number = 0;
    private rnnoiseInPtr: number = 0;
    private rnnoiseOutPtr: number = 0;
    private rnnoiseInArray!: Float32Array;
    private rnnoiseOutArray!: Float32Array;
    
    private inputRingBuffer = new RingBuffer(4096);
    private outputRingBuffer = new RingBuffer(4096);
    
    private frameCount = 0;

    constructor() {
        super();
        this.port.onmessage = async (event: MessageEvent<NoiseGateCommand>) => {
            const msg = event.data;
            if (msg.type === 'UPDATE_THRESHOLD') {
                if (this.gate) {
                    this.gate.set_threshold(msg.threshold);
                    this.gate.set_auto_mode(msg.autoMode);
                }
            } else if (msg.type === 'INIT_WASM') {
                try {
                    await initWasm(msg.wasmBuffer);

                    // Activate DSP runtime context with host seal
                    if (msg.rtSeal != null) {
                        activate_rt_context(msg.rtSeal);
                    }

                    this.gate = new SmartGate(msg.threshold, msg.attack, msg.release);
                    this.gate.set_auto_mode(msg.autoMode);

                    // Init TransientSuppressor for keyboard clicks
                    this.transientSuppressor = new TransientSuppressor();

                    // Init RNNoise
                    const rnnoise = createRNNWasmModuleSync();
                    this.rnnoiseMod = rnnoise;
                    this.rnnoiseState = rnnoise._rnnoise_create(null);
                    this.rnnoiseInPtr = rnnoise._malloc(480 * 4);
                    this.rnnoiseOutPtr = rnnoise._malloc(480 * 4);
                    this.rnnoiseInArray = new Float32Array(rnnoise.HEAPF32.buffer, this.rnnoiseInPtr, 480);
                    this.rnnoiseOutArray = new Float32Array(rnnoise.HEAPF32.buffer, this.rnnoiseOutPtr, 480);

                    this.initialized = true;
                } catch (e) {
                    // eslint-disable-next-line no-console
                    console.error('Erreur d\'initialisation WASM dans le Worklet', e);
                }
            }
        };
    }

    process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
        const input = inputs[0]?.[0];
        const output = outputs[0]?.[0];
        if (!input || !output) return true;

        if (this.initialized && this.gate && this.rnnoiseMod) {
            this.inputRingBuffer.push(input);
            
            while (this.inputRingBuffer.available() >= 480) {
                this.inputRingBuffer.pull(this.rnnoiseInArray);
                for (let i = 0; i < 480; i++) this.rnnoiseInArray[i] *= 32768;
                this.rnnoiseMod._rnnoise_process_frame(this.rnnoiseState, this.rnnoiseOutPtr, this.rnnoiseInPtr);
                for (let i = 0; i < 480; i++) this.rnnoiseOutArray[i] /= 32768;
                this.outputRingBuffer.push(this.rnnoiseOutArray);
            }
            
            if (this.outputRingBuffer.available() >= output.length) {
                this.outputRingBuffer.pull(output);
                
                // Envoi régulier du volume réel (RMS via WASM) au thread principal avant que la gate ne muter le signal
                if (this.frameCount++ % 4 === 0) {
                    const volume = rms_volume(output);
                    this.port.postMessage({ type: 'volume', volume } satisfies NoiseGateVolumeEvent);
                }

                // Suppress high transient clicks (like mechanical keyboards)
                if (this.transientSuppressor) {
                    this.transientSuppressor.process(output);
                }

                // SmartGate processing applied to the output frame (noise suppressed)
                this.gate.process(output);
            } else {
                output.fill(0);
            }
        } else {
            output.set(input);
        }
        return true;
    }
}

registerProcessor('noise-gate-processor', NoiseGateProcessor);