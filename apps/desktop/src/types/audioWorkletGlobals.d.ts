// Globals of the AudioWorkletGlobalScope, which TypeScript ships no lib for.
// They only exist inside `src/worker/noise-gate.worklet.ts`.

/** Base class of a custom audio processor running on the audio rendering thread. */
interface AudioWorkletProcessor {
    readonly port: MessagePort;
    process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean;
}

/** Constructor of {@link AudioWorkletProcessor}, as provided by the worklet scope. */
interface AudioWorkletProcessorConstructor {
    new (options?: AudioWorkletNodeOptions): AudioWorkletProcessor;
    prototype: AudioWorkletProcessor;
}

declare var AudioWorkletProcessor: AudioWorkletProcessorConstructor;

/** Registers a processor class under the name used by `new AudioWorkletNode(ctx, name)`. */
declare function registerProcessor(name: string, processorCtor: AudioWorkletProcessorConstructor): void;
