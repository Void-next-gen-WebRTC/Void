import { describe, expect, it } from 'vitest';
import { errorMessage } from '../../lib/error-message';

describe('errorMessage', () => {
    it('returns the message of an Error', () => {
        expect(errorMessage(new Error('boom'))).toBe('boom');
    });

    it('returns strings as-is (Tauri invoke rejections)', () => {
        expect(errorMessage('Unknown public key')).toBe('Unknown public key');
    });

    it('stringifies other values and maps nullish to an empty string', () => {
        expect(errorMessage(404)).toBe('404');
        expect(errorMessage(null)).toBe('');
        expect(errorMessage(undefined)).toBe('');
    });
});
