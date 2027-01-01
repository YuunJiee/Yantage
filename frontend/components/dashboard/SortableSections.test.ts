import { describe, it, expect } from 'vitest';
import { toSectionOrder } from './SortableSections';

describe('toSectionOrder (docs/specs/navigation.md — saved section order)', () => {
    it('keeps a saved order of the known sections', () => {
        expect(toSectionOrder(['performers', 'goals', 'chart'])).toEqual(['performers', 'goals', 'chart']);
    });

    it('drops a section that no longer exists and keeps the rest of the order', () => {
        // 'assets' moved to its own page.
        expect(toSectionOrder(['assets', 'chart', 'goals', 'performers'])).toEqual(['chart', 'goals', 'performers']);
    });

    it('appends a known section missing from the saved order', () => {
        expect(toSectionOrder(['chart', 'goals'])).toEqual(['chart', 'goals', 'performers']);
    });

    it('ignores duplicates', () => {
        expect(toSectionOrder(['chart', 'chart', 'goals', 'performers'])).toEqual(['chart', 'goals', 'performers']);
    });

    it('returns undefined when nothing was saved', () => {
        expect(toSectionOrder(undefined)).toBeUndefined();
    });
});
