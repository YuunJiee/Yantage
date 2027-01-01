import { describe, it, expect } from 'vitest';
import { activeTab, parentOf } from './navConfig';

describe('activeTab (docs/specs/navigation.md)', () => {
    it.each([
        ['/', 'overview'],
        ['/assets', 'assets'],
        ['/history', 'assets'],
        ['/budget', 'budget'],
        ['/more', 'more'],
        ['/subscriptions', 'more'],
        ['/settings', 'more'],
    ])('%s → %s', (path, tab) => {
        expect(activeTab(path)).toBe(tab);
    });

    it('has no active tab on an unknown route', () => {
        expect(activeTab('/prototype/nav')).toBeNull();
    });
});

describe('parentOf', () => {
    it.each([
        ['/history', { href: '/assets', label: '資產' }],
        ['/subscriptions', { href: '/more', label: '更多' }],
        ['/settings', { href: '/more', label: '更多' }],
    ])('sub-page %s goes back to its tab', (path, parent) => {
        expect(parentOf(path)).toEqual(parent);
    });

    it('tab pages have no parent', () => {
        expect(parentOf('/budget')).toBeNull();
        expect(parentOf('/')).toBeNull();
    });
});
