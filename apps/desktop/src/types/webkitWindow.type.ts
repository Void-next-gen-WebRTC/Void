/** `window` on older WebKit builds, which only expose the prefixed Web Audio constructor. */
export type WebkitAudioWindow = Window & { webkitAudioContext?: typeof AudioContext };
