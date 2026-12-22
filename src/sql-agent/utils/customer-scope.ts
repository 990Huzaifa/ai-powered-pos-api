export type SqlAgentAudience = 'customer' | 'staff';
export type SqlAgentIndustry = 'restaurant' | 'salon';

export const RESTAURANT_CUSTOMER_TABLES = [
  'restaurants',
  'branches',
  'restaurant_hours',
  'menu_categories',
  'menu_items',
  'menu_item_aliases',
  'item_variants',
  'modifier_groups',
  'modifiers',
  'menu_item_modifier_groups',
  'deals',
  'deal_items',
  'customers',
  'orders',
  'order_items',
  'order_status_history',
  'payments',
  'carts',
  'cart_items',
  'delivery_zones',
];

export const SALON_CUSTOMER_TABLES = [
  'salons',
  'salon_branches',
  'salon_service_categories',
  'salon_services',
  'salon_deals',
  'salon_deal_items',
  'salon_customers',
  'salon_appointments',
  'salon_appointment_items',
  'salon_payments',
];

const BLOCKED_TABLES = [
  'users',
  'roles',
  'permissions',
  'user_branches',
  'salon_user_branches',
  'whatsapp_accounts',
  'outbox_events',
  'webhook_events',
  'merchant_accounts',
  'vendor_contacts',
  'whatsapp_templates',
];

const CUSTOMER_PRIVATE_TABLES = [
  'customers',
  'orders',
  'order_items',
  'order_status_history',
  'payments',
  'carts',
  'cart_items',
  'salon_customers',
  'salon_appointments',
  'salon_appointment_items',
  'salon_payments',
];

export type SqlAgentScope = {
  audience?: SqlAgentAudience | null;
  industry?: SqlAgentIndustry | null;
  restaurantId?: string | null;
  salonId?: string | null;
  customerId?: string | null;
};

export function allowedTablesForScope(scope: SqlAgentScope): string[] | null {
  if (scope.audience !== 'customer') {
    return null;
  }
  return scope.industry === 'salon'
    ? [...SALON_CUSTOMER_TABLES]
    : [...RESTAURANT_CUSTOMER_TABLES];
}

export function scopePrompt(scope: SqlAgentScope): string {
  const lines: string[] = [];
  if (scope.industry === 'salon' && scope.salonId) {
    lines.push(
      `This is a salon database. When a table has "salonId", filter with "salonId" = '${scope.salonId}'.`,
    );
  } else if (scope.restaurantId) {
    lines.push(
      `This is a restaurant database. When a table has "restaurantId", filter with "restaurantId" = '${scope.restaurantId}'.`,
    );
  }
  if (scope.audience === 'customer' && scope.customerId) {
    lines.push(
      `This question is from one customer. Customer-owned tables (orders, payments, carts, customers, salon_appointments, salon_payments, salon_customers) MUST filter the current customer id '${scope.customerId}'. Never return other customers' data.`,
    );
  }
  if (scope.audience === 'customer') {
    lines.push(
      'Use only catalog, order, appointment, payment, and hours data. Never query staff, tokens, or internal event tables.',
    );
  }
  return lines.join(' ');
}

export function validateCustomerScope(
  sql: string,
  scope: SqlAgentScope,
): string | null {
  const lower = sql.toLowerCase();
  if (scope.audience === 'customer') {
    for (const table of BLOCKED_TABLES) {
      if (new RegExp(`\\b${table}\\b`, 'i').test(sql)) {
        return `Table ${table} is not available for customer questions`;
      }
    }
  }

  const businessId = scope.salonId || scope.restaurantId;
  if (scope.audience === 'customer' && businessId && !sql.includes(businessId)) {
    return 'Query must stay inside the current business';
  }

  if (scope.audience === 'customer' && scope.customerId) {
    const touchesPrivate = CUSTOMER_PRIVATE_TABLES.some((table) =>
      new RegExp(`\\b${table}\\b`, 'i').test(lower),
    );
    if (touchesPrivate && !sql.includes(scope.customerId)) {
      return 'Query must stay inside the current customer';
    }
  }

  return null;
}
