import { quoteRestaurantTax, taxOnExclusive } from './fbr-tax';

describe('FBR tax', () => {
    it('applies 15% cash tax on exclusive restaurant bills', () => {
        const quoted = quoteRestaurantTax({
            subtotal: 100000n,
            tender: 'CASH',
            cashRate: '15%',
            cardRate: '5%',
            furtherTaxBps: 0,
            pricesIncludeTax: false,
        });
        expect(quoted.tax).toBe(15000n);
        expect(quoted.total).toBe(115000n);
    });

    it('applies 5% card tax', () => {
        const quoted = quoteRestaurantTax({
            subtotal: 100000n,
            tender: 'CARD',
            cashRate: '15%',
            cardRate: '5%',
            furtherTaxBps: 0,
            pricesIncludeTax: false,
        });
        expect(quoted.tax).toBe(5000n);
        expect(quoted.total).toBe(105000n);
    });

    it('rounds tax in paisa', () => {
        expect(taxOnExclusive(333n, 15)).toBe(50n);
    });
});
