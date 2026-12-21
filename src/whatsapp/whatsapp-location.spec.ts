import { extractLocation, formatLocationText } from './whatsapp-location';

describe('extractLocation', () => {
    it('parses WAHA string latitude/longitude', () => {
        const loc = extractLocation({
            location: {
                latitude: '24.873048782348633',
                longitude: '67.16751861572266',
                name: null,
                address: null,
                live: false,
            },
        });
        expect(loc).toEqual({
            latitude: 24.873048782348633,
            longitude: 67.16751861572266,
            name: null,
            address: null,
            live: false,
        });
    });

    it('parses NOWEB locationMessage degrees*', () => {
        const loc = extractLocation({
            _data: {
                message: {
                    locationMessage: {
                        degreesLatitude: 24.87,
                        degreesLongitude: 67.16,
                        name: 'Home',
                        address: 'Karachi',
                    },
                },
            },
        });
        expect(loc?.latitude).toBe(24.87);
        expect(loc?.longitude).toBe(67.16);
        expect(loc?.name).toBe('Home');
        expect(loc?.address).toBe('Karachi');
        expect(loc?.live).toBe(false);
    });

    it('parses liveLocationMessage', () => {
        const loc = extractLocation({
            _data: {
                message: {
                    liveLocationMessage: {
                        degreesLatitude: 1,
                        degreesLongitude: 2,
                        caption: 'On the way',
                    },
                },
            },
        });
        expect(loc).toMatchObject({
            latitude: 1,
            longitude: 2,
            name: 'On the way',
            live: true,
        });
    });

    it('returns null when missing', () => {
        expect(extractLocation({ body: 'hello' })).toBeNull();
        expect(extractLocation(null)).toBeNull();
    });
});

describe('formatLocationText', () => {
    it('formats coords', () => {
        expect(
            formatLocationText({
                latitude: 24.87304,
                longitude: 67.16751,
                name: null,
                address: null,
                live: false,
            }),
        ).toContain('24.87304');
    });
});
