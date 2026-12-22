export const FBR_MODULE_KEY = 'FBR_SALES_TAX';

export const FBR_DI_BASE = 'https://gw.fbr.gov.pk';

export const FBR_PROVINCES = [
    'PUNJAB',
    'SINDH',
    'KHYBER PAKHTUNKHWA',
    'BALOCHISTAN',
    'CAPITAL TERRITORY',
    'GILGIT BALTISTAN',
    'AZAD JAMMU AND KASHMIR',
] as const;

export const FBR_SALE_TYPES = [
    'Services',
    'Goods at standard rate (default)',
    'Goods at Reduced Rate',
    'Exempt goods',
    'Goods at zero-rate',
    '3rd Schedule Goods',
    'Services (FED in ST Mode)',
] as const;

export const FBR_DEFAULTS = {
    hsCode: '9801.2000',
    uom: 'Numbers, pieces, units',
    saleType: 'Services',
    sandboxScenarioId: 'SN019',
    cashRate: '15%',
    cardRate: '5%',
    sroScheduleNo: 'ICTO TABLE I',
    sroItemSerialNo: '1(ii)(ii)(a)',
};
