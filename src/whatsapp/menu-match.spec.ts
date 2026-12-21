import {
    cartQuantityMode,
    matchMenuUtterance,
    normalizeMenuText,
} from './menu-match';

const biryani = {
    kind: 'item' as const,
    id: 'item-1',
    name: 'Chicken Biryani',
    basePrice: '45000',
    aliases: ['biryani', 'چکن بریانی'],
};

const tikka = {
    kind: 'item' as const,
    id: 'item-2',
    name: 'Chicken Tikka',
    basePrice: '25000',
    aliases: ['tikka'],
};

const familyDeal = {
    kind: 'deal' as const,
    id: 'deal-1',
    name: 'Family Deal',
    basePrice: '199900',
    aliases: ['family'],
    detailSnapshot: '2 Burger, 1 Fries',
};

describe('matchMenuUtterance', () => {
    it('normalizes punctuation and case', () => {
        expect(normalizeMenuText('  Chicken, BIRYANI! ')).toBe('chicken biryani');
    });

    it('matches an English alias with a leading quantity', () => {
        const result = matchMenuUtterance('2 biryani please', [biryani, tikka]);

        expect(result.lines).toEqual([
            {
                kind: 'item',
                id: 'item-1',
                name: 'Chicken Biryani',
                quantity: 2,
                unitPrice: '45000',
                detailSnapshot: null,
            },
        ]);
    });

    it('matches an Urdu alias inside a voice transcript', () => {
        const result = matchMenuUtterance('مجھے چکن بریانی چاہیے', [biryani]);

        expect(result.lines).toHaveLength(1);
        expect(result.lines[0].name).toBe('Chicken Biryani');
        expect(result.lines[0].quantity).toBe(1);
    });

    it('does not add a phrase that belongs to more than one item', () => {
        const other = { ...tikka, aliases: ['biryani'] };
        const result = matchMenuUtterance('biryani', [biryani, other]);

        expect(result.lines).toEqual([]);
        expect(result.ambiguous).toContain('biryani');
    });

    it('prefers the longer item name over a shorter alias inside it', () => {
        const result = matchMenuUtterance('chicken biryani', [
            biryani,
            { ...tikka, name: 'Chicken', aliases: [] },
        ]);

        expect(result.lines.map((line) => line.id)).toEqual(['item-1']);
    });

    it('matches a deal by name', () => {
        const result = matchMenuUtterance('1 family deal', [biryani, familyDeal]);

        expect(result.lines).toEqual([
            {
                kind: 'deal',
                id: 'deal-1',
                name: 'Family Deal',
                quantity: 1,
                unitPrice: '199900',
                detailSnapshot: '2 Burger, 1 Fries',
            },
        ]);
    });

    it('sets qty when an explicit number is given', () => {
        expect(cartQuantityMode('I want 3 zinger')).toBe('set');
        expect(cartQuantityMode('2 biryani please')).toBe('set');
    });

    it('adds qty for additive language or bare item names', () => {
        expect(cartQuantityMode('add 2 more zinger')).toBe('add');
        expect(cartQuantityMode('zinger please')).toBe('add');
    });
});
