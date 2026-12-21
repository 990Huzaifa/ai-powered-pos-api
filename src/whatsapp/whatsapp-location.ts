/** Extract lat/lng from WAHA top-level `location` or NOWEB `_data` payloads. */

export type ExtractedLocation = {
    latitude: number;
    longitude: number;
    name: string | null;
    address: string | null;
    live: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function toCoord(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
        const n = Number(value.trim());
        return Number.isFinite(n) ? n : null;
    }
    return null;
}

function firstString(...values: unknown[]): string | null {
    for (const value of values) {
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
}

function fromLatLngFields(
    source: Record<string, unknown> | null | undefined,
    latKeys: string[],
    lngKeys: string[],
): { latitude: number; longitude: number } | null {
    if (!source) return null;
    let latitude: number | null = null;
    let longitude: number | null = null;
    for (const key of latKeys) {
        latitude = toCoord(source[key]);
        if (latitude != null) break;
    }
    for (const key of lngKeys) {
        longitude = toCoord(source[key]);
        if (longitude != null) break;
    }
    if (latitude == null || longitude == null) return null;
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return { latitude, longitude };
}

function enrich(
    coords: { latitude: number; longitude: number },
    source: Record<string, unknown> | null,
    liveHint = false,
): ExtractedLocation {
    return {
        ...coords,
        name: firstString(source?.name, source?.description, source?.caption),
        address: firstString(source?.address, source?.comment),
        live:
            liveHint ||
            source?.live === true ||
            source?.isLive === true ||
            source?.live === 'true',
    };
}

/**
 * WAHA may send:
 * - `payload.location.latitude` / `longitude` as **strings**
 * - NOWEB `_data.message.locationMessage.degreesLatitude`
 * - NOWEB `_data.message.liveLocationMessage.degreesLatitude`
 */
export function extractLocation(
    message: Record<string, unknown> | null | undefined,
): ExtractedLocation | null {
    if (!message) return null;

    const top = asRecord(message.location);
    const topCoords = fromLatLngFields(
        top,
        ['latitude', 'lat', 'degreesLatitude'],
        ['longitude', 'lng', 'lon', 'degreesLongitude'],
    );
    if (topCoords) {
        return enrich(topCoords, top);
    }

    const data = asRecord(message._data);
    const nestedMessage = asRecord(data?.message) ?? data;
    const locationMessage = asRecord(nestedMessage?.locationMessage);
    const liveLocationMessage = asRecord(nestedMessage?.liveLocationMessage);

    const locCoords = fromLatLngFields(
        locationMessage,
        ['degreesLatitude', 'latitude', 'lat'],
        ['degreesLongitude', 'longitude', 'lng', 'lon'],
    );
    if (locCoords) {
        return enrich(locCoords, locationMessage);
    }

    const liveCoords = fromLatLngFields(
        liveLocationMessage,
        ['degreesLatitude', 'latitude', 'lat'],
        ['degreesLongitude', 'longitude', 'lng', 'lon'],
    );
    if (liveCoords) {
        return enrich(liveCoords, liveLocationMessage, true);
    }

    // Some engines flatten lat/lng onto opaque data
    const flat = fromLatLngFields(
        nestedMessage,
        ['lat', 'latitude', 'degreesLatitude'],
        ['lng', 'lon', 'longitude', 'degreesLongitude'],
    );
    if (flat) {
        return enrich(flat, nestedMessage);
    }

    return null;
}

export function formatLocationText(location: ExtractedLocation): string {
    const pin = location.live ? 'Live location' : 'Location';
    const label = [location.name, location.address].filter(Boolean).join(' — ');
    const coords = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
    return label ? `📍 ${pin}: ${label} (${coords})` : `📍 ${pin} (${coords})`;
}
