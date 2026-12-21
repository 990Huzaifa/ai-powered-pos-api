export enum RestaurantStatus {
    ACTIVE = 'ACTIVE',
    SUSPENDED = 'SUSPENDED',
}

export enum BranchStatus {
    ACTIVE = 'ACTIVE',
    SUSPENDED = 'SUSPENDED',
}

export enum WhatsappAccountStatus {
    PENDING = 'PENDING',
    ACTIVE = 'ACTIVE',
    DISCONNECTED = 'DISCONNECTED',
    ERROR = 'ERROR',
}

export enum WhatsappTemplateStatus {
    PENDING = 'PENDING',
    APPROVED = 'APPROVED',
    REJECTED = 'REJECTED',
    PAUSED = 'PAUSED',
}

export enum CartStatus {
    ACTIVE = 'ACTIVE',
    CONFIRMED = 'CONFIRMED',
    CONVERTED = 'CONVERTED',
    EXPIRED = 'EXPIRED',
}

export enum OrderChannel {
    WHATSAPP = 'WHATSAPP',
    POS = 'POS',
}

export enum OrderFulfillmentType {
    SERVING = 'SERVING',
    PICKUP = 'PICKUP',
    DELIVERY = 'DELIVERY',
}

export enum CustomerSource {
    WALK_IN = 'WALK_IN',
    WHATSAPP = 'WHATSAPP',
    POS = 'POS',
}

export const WALK_IN_CUSTOMER_WA_ID = 'walkin';
export const WALK_IN_CUSTOMER_NAME = 'Walk-in';

export enum OrderStatus {
    PENDING_PAYMENT = 'PENDING_PAYMENT',
    PLACED = 'PLACED',
    ACCEPTED = 'ACCEPTED',
    REJECTED = 'REJECTED',
    PREPARING = 'PREPARING',
    READY_FOR_DISPATCH = 'READY_FOR_DISPATCH',
    OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
    DELIVERED = 'DELIVERED',
    DELIVERY_FAILED = 'DELIVERY_FAILED',
    CANCELLED = 'CANCELLED',
    EXPIRED = 'EXPIRED',
}

export enum PaymentMethod {
    COD = 'COD',
    ONLINE = 'ONLINE',
}

export enum PaymentStatus {
    UNPAID = 'UNPAID',
    PENDING = 'PENDING',
    PAID = 'PAID',
    FAILED = 'FAILED',
    EXPIRED = 'EXPIRED',
    PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
    REFUNDED = 'REFUNDED',
}

export enum MessageDirection {
    INBOUND = 'INBOUND',
    OUTBOUND = 'OUTBOUND',
}

export enum ConversationState {
    IDLE = 'IDLE',
    BUILDING_CART = 'BUILDING_CART',
    AWAITING_CLARIFICATION = 'AWAITING_CLARIFICATION',
    AWAITING_ADDRESS = 'AWAITING_ADDRESS',
    AWAITING_PAYMENT_METHOD = 'AWAITING_PAYMENT_METHOD',
    AWAITING_CONFIRMATION = 'AWAITING_CONFIRMATION',
    AWAITING_PAYMENT = 'AWAITING_PAYMENT',
    ORDER_PLACED = 'ORDER_PLACED',
    TRACKING_ORDER = 'TRACKING_ORDER',
    HUMAN_HANDOVER = 'HUMAN_HANDOVER',
}

export enum DeliveryStatus {
    PENDING = 'PENDING',
    DISPATCHED = 'DISPATCHED',
    DELIVERED = 'DELIVERED',
    FAILED = 'FAILED',
}

export enum RiderStatus {
    AVAILABLE = 'AVAILABLE',
    ON_ROUTE = 'ON_ROUTE',
    OFFLINE = 'OFFLINE',
}

export enum MerchantAccountStatus {
    PENDING = 'PENDING',
    ACTIVE = 'ACTIVE',
    DISABLED = 'DISABLED',
}

export enum RefundStatus {
    PENDING = 'PENDING',
    SUCCEEDED = 'SUCCEEDED',
    FAILED = 'FAILED',
}

export enum ActorType {
    CUSTOMER = 'CUSTOMER',
    STAFF = 'STAFF',
    SYSTEM = 'SYSTEM',
    BOT = 'BOT',
}

export enum WebhookEventStatus {
    RECEIVED = 'RECEIVED',
    PROCESSING = 'PROCESSING',
    PROCESSED = 'PROCESSED',
    FAILED = 'FAILED',
    QUARANTINED = 'QUARANTINED',
}

export enum OutboxEventStatus {
    PENDING = 'PENDING',
    PROCESSING = 'PROCESSING',
    SENT = 'SENT',
    FAILED = 'FAILED',
}
