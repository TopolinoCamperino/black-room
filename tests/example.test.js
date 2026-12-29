import { describe, it, expect } from 'vitest';

describe('Example Test', () => {
    it('should pass', () => {
        expect(1 + 1).toBe(2);
    });

    it('should have mocked globals', () => {
        expect(global.fetch).toBeDefined();
        expect(window.localStorage).toBeDefined();
    });
});
