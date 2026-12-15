/// <reference types="vitest/jsdom" />
import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';


/* ── Web Storage ── */

// Node >= 25 defines its own `localStorage`/`sessionStorage` globals (undefined, or
// throwing, without --localstorage-file) and Vitest does not replace globals Node
// already has, so jsdom's storages must be installed explicitly.
vi.stubGlobal('localStorage', jsdom.window.localStorage);
vi.stubGlobal('sessionStorage', jsdom.window.sessionStorage);

// Reset between tests
beforeEach(() => {
    localStorage.clear();
});

// Minimal AudioContext stub
if (typeof globalThis.AudioContext === 'undefined') {
    vi.stubGlobal('AudioContext', vi.fn().mockImplementation(() => ({
        createGain: vi.fn(() => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() })),
        createMediaStreamSource: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() })),
        close: vi.fn(),
        state: 'running',
    })));
}

// Minimal MediaStream stub
if (typeof globalThis.MediaStream === 'undefined') {
    vi.stubGlobal('MediaStream', vi.fn().mockImplementation(() => ({
        getAudioTracks: vi.fn(() => []),
        getVideoTracks: vi.fn(() => []),
        getTracks: vi.fn(() => []),
        addTrack: vi.fn(),
        removeTrack: vi.fn(),
    })));
}

// Minimal RTCPeerConnection stub
if (typeof globalThis.RTCPeerConnection === 'undefined') {
    vi.stubGlobal('RTCPeerConnection', vi.fn().mockImplementation(() => ({
        createOffer: vi.fn(),
        createAnswer: vi.fn(),
        setLocalDescription: vi.fn(),
        setRemoteDescription: vi.fn(),
        addTrack: vi.fn(),
        close: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    })));
}

/* ── Mock import.meta.env ── */
if (!import.meta.env.VITE_SIGNALING_URL) {
    vi.stubEnv('VITE_SIGNALING_URL', 'ws://localhost:8080/ws');
}
if (!import.meta.env.VITE_API_URL) {
    vi.stubEnv('VITE_API_URL', 'http://localhost:8080');
}
