import type { SignalingEventHandler, SignalingEventMap } from '../types/signalingEvent.type';

const _target = new EventTarget();

/** Dispatches a signaling event to every subscriber of `type`. */
export const emitSignalingEvent = <K extends keyof SignalingEventMap>(
    type: K,
    payload: SignalingEventMap[K],
): void => {
    _target.dispatchEvent(new CustomEvent(type, { detail: payload }));
};

/** Subscribes to a signaling event; returns the unsubscribe function. */
export const subscribeSignalingEvent = <K extends keyof SignalingEventMap>(
    type: K,
    handler: SignalingEventHandler<K>,
): (() => void) => {
    const _listener = (e: Event) => handler((e as CustomEvent<SignalingEventMap[K]>).detail);
    _target.addEventListener(type, _listener);
    return () => _target.removeEventListener(type, _listener);
};
