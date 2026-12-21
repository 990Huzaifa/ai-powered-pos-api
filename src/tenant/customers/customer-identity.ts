import { EntityManager, Repository } from 'typeorm';
import { Customer } from 'src/tenant-db/entities/customer.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import {
    CustomerSource,
    WALK_IN_CUSTOMER_NAME,
    WALK_IN_CUSTOMER_WA_ID,
} from 'src/tenant-db/enums';
import { toE164Phone, toPhoneChatId } from 'src/whatsapp/whatsapp-identity';

type CustomerStore = Repository<Customer> | EntityManager;

function customersRepo(store: CustomerStore): Repository<Customer> {
    return store instanceof Repository
        ? store
        : store.getRepository(Customer);
}

export async function ensureWalkInCustomer(
    store: CustomerStore,
    restaurant: Restaurant,
): Promise<Customer> {
    const customers = customersRepo(store);
    const existing = await customers.findOne({
        where: {
            restaurant: { id: restaurant.id },
            waId: WALK_IN_CUSTOMER_WA_ID,
        },
    });
    if (existing) {
        if (existing.source !== CustomerSource.WALK_IN) {
            existing.source = CustomerSource.WALK_IN;
            existing.displayName = existing.displayName || WALK_IN_CUSTOMER_NAME;
            return customers.save(existing);
        }
        return existing;
    }

    return customers.save(
        customers.create({
            restaurant,
            waId: WALK_IN_CUSTOMER_WA_ID,
            phone: null,
            displayName: WALK_IN_CUSTOMER_NAME,
            source: CustomerSource.WALK_IN,
            lastSeenAt: new Date(),
        }),
    );
}

export async function findOrCreateWhatsappCustomer(
    store: CustomerStore,
    restaurant: Restaurant,
    waId: string,
    displayName?: string | null,
    phone?: string | null,
): Promise<Customer> {
    const customers = customersRepo(store);
    const phoneChatId = toPhoneChatId(waId) ?? toPhoneChatId(phone);
    const stableWaId = phoneChatId || waId.trim();
    const e164 = toE164Phone(phone) ?? toE164Phone(phoneChatId) ?? toE164Phone(waId);
    const name = displayName?.trim() || null;

    let existing =
        (await customers.findOne({
            where: { restaurant: { id: restaurant.id }, waId: stableWaId },
        })) ||
        (e164
            ? await customers.findOne({
                  where: { restaurant: { id: restaurant.id }, phone: e164 },
              })
            : null) ||
        (waId !== stableWaId
            ? await customers.findOne({
                  where: { restaurant: { id: restaurant.id }, waId },
              })
            : null);

    const fallbackName = name || e164 || null;

    if (existing) {
        const previousWaId = existing.waId;
        existing.lastSeenAt = new Date();
        existing.source = CustomerSource.WHATSAPP;
        if (phoneChatId && existing.waId !== phoneChatId) {
            existing.waId = phoneChatId;
        }
        if (e164) existing.phone = e164;
        else if (existing.phone?.includes('@')) existing.phone = null;
        if (name) existing.displayName = name;
        else if (
            !existing.displayName ||
            existing.displayName === previousWaId ||
            existing.displayName.includes('@')
        ) {
            existing.displayName = fallbackName;
        }
        return customers.save(existing);
    }

    return customers.save(
        customers.create({
            restaurant,
            waId: stableWaId,
            phone: e164,
            displayName: fallbackName,
            source: CustomerSource.WHATSAPP,
            lastSeenAt: new Date(),
        }),
    );
}
