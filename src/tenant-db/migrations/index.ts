import { getTenantMigrations } from '../tenant-schema';
import { commonMigrations } from './common';
import { restaurantMigrations } from './restaurant';

export { commonMigrations } from './common';
export { restaurantMigrations } from './restaurant';
export { salonMigrations } from './salon';
export { clinicMigrations } from './clinic';

export const tenantMigrations = getTenantMigrations();

export { commonMigrations as tenantCommonMigrations };
export { restaurantMigrations as tenantRestaurantMigrations };
