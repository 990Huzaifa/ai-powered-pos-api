import { DataSource } from 'typeorm';
import { Restaurant } from '../../entities/restaurant.entity';
import { ensureWalkInCustomer } from 'src/tenant/customers/customer-identity';

export async function seedWalkInCustomers(dataSource: DataSource): Promise<void> {
    const restaurants = await dataSource.getRepository(Restaurant).find();
    for (const restaurant of restaurants) {
        await ensureWalkInCustomer(dataSource.manager, restaurant);
    }
    console.log(`Walk-in customers ensured for ${restaurants.length} restaurant(s)`);
}
