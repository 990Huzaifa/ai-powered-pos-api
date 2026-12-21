import {
    OrderFulfillmentType,
    OrderStatus,
} from 'src/tenant-db/enums';

const SHARED_CANCEL = [OrderStatus.CANCELLED, OrderStatus.REJECTED];

/** Counter / dine-in / direct serving (POS). */
const SERVING_FLOW: Partial<Record<OrderStatus, OrderStatus[]>> = {
    [OrderStatus.PENDING_PAYMENT]: [
        OrderStatus.PLACED,
        OrderStatus.ACCEPTED,
        OrderStatus.EXPIRED,
        ...SHARED_CANCEL,
    ],
    [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, ...SHARED_CANCEL],
    [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, ...SHARED_CANCEL],
    [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_DISPATCH, ...SHARED_CANCEL],
    [OrderStatus.READY_FOR_DISPATCH]: [OrderStatus.DELIVERED, ...SHARED_CANCEL],
};

const PICKUP_FLOW: Partial<Record<OrderStatus, OrderStatus[]>> = {
    [OrderStatus.PENDING_PAYMENT]: [
        OrderStatus.PLACED,
        OrderStatus.ACCEPTED,
        OrderStatus.EXPIRED,
        ...SHARED_CANCEL,
    ],
    [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, ...SHARED_CANCEL],
    [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, ...SHARED_CANCEL],
    [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_DISPATCH, ...SHARED_CANCEL],
    [OrderStatus.READY_FOR_DISPATCH]: [OrderStatus.DELIVERED, ...SHARED_CANCEL],
};

const DELIVERY_FLOW: Partial<Record<OrderStatus, OrderStatus[]>> = {
    [OrderStatus.PENDING_PAYMENT]: [
        OrderStatus.PLACED,
        OrderStatus.ACCEPTED,
        OrderStatus.EXPIRED,
        ...SHARED_CANCEL,
    ],
    [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, ...SHARED_CANCEL],
    [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, ...SHARED_CANCEL],
    [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_DISPATCH, ...SHARED_CANCEL],
    [OrderStatus.READY_FOR_DISPATCH]: [
        OrderStatus.OUT_FOR_DELIVERY,
        ...SHARED_CANCEL,
    ],
    [OrderStatus.OUT_FOR_DELIVERY]: [
        OrderStatus.DELIVERED,
        OrderStatus.DELIVERY_FAILED,
    ],
    [OrderStatus.DELIVERY_FAILED]: [
        OrderStatus.OUT_FOR_DELIVERY,
        OrderStatus.CANCELLED,
    ],
};

export function allowedNextStatuses(
    fulfillmentType: OrderFulfillmentType,
    status: OrderStatus,
): OrderStatus[] {
    if (fulfillmentType === OrderFulfillmentType.DELIVERY) return DELIVERY_FLOW[status] ?? [];
    if (fulfillmentType === OrderFulfillmentType.SERVING) return SERVING_FLOW[status] ?? [];
    return PICKUP_FLOW[status] ?? [];
}

export function assertTransitionAllowed(
    fulfillmentType: OrderFulfillmentType,
    from: OrderStatus,
    to: OrderStatus,
) {
    const allowed = allowedNextStatuses(fulfillmentType, from);
    if (!allowed.includes(to)) {
        const kind = fulfillmentType.toLowerCase();
        throw new Error(
            `Invalid ${kind} transition from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}`,
        );
    }
}

export function statusLabel(status: OrderStatus, fulfillmentType: OrderFulfillmentType) {
    if (status === OrderStatus.READY_FOR_DISPATCH) {
        if (fulfillmentType === OrderFulfillmentType.SERVING) return 'READY_TO_SERVE';
        if (fulfillmentType === OrderFulfillmentType.PICKUP) return 'READY_FOR_PICKUP';
    }
    if (status === OrderStatus.DELIVERED) {
        if (fulfillmentType === OrderFulfillmentType.SERVING) return 'SERVED';
        if (fulfillmentType === OrderFulfillmentType.PICKUP) return 'PICKED_UP';
    }
    return status;
}
