import { isWithinRadiusKm } from 'src/common/geo/geo.util';

export type CircleZoneRules = {
    type: 'circle';
    lat: number;
    lng: number;
    /** Delivery radius from pin, in meters. */
    radiusMeters: number;
    label?: string | null;
};

export function parseCircleRules(
    rules: Record<string, unknown> | null | undefined,
): CircleZoneRules | null {
    if (!rules || rules.type !== 'circle') return null;
    const lat = Number(rules.lat);
    const lng = Number(rules.lng);
    // Prefer meters; accept legacy radiusKm
    const radiusMeters = Number.isFinite(Number(rules.radiusMeters))
        ? Number(rules.radiusMeters)
        : Number.isFinite(Number(rules.radiusKm))
          ? Number(rules.radiusKm) * 1000
          : NaN;
    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        !Number.isFinite(radiusMeters) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180 ||
        radiusMeters <= 0
    ) {
        return null;
    }
    return {
        type: 'circle',
        lat,
        lng,
        radiusMeters,
        label: typeof rules.label === 'string' ? rules.label : null,
    };
}

export function pointInCircleZone(
    lat: number,
    lng: number,
    rules: Record<string, unknown> | null | undefined,
): boolean {
    const circle = parseCircleRules(rules);
    if (!circle) return false;
    return isWithinRadiusKm(
        lat,
        lng,
        circle.lat,
        circle.lng,
        circle.radiusMeters / 1000,
    );
}

export function normalizeCircleRules(
    rules: Record<string, unknown> | null | undefined,
): CircleZoneRules | Record<string, unknown> {
    const circle = parseCircleRules(rules);
    if (!circle) return rules ?? {};
    return circle;
}
