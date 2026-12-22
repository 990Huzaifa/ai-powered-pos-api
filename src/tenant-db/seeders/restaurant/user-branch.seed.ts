import { DataSource } from 'typeorm';
import { Restaurant } from '../../entities/restaurant.entity';
import {
    allBranchUsers,
    assignUserToBranches,
    ensureDefaultBranch,
} from 'src/tenant/branches/branch-identity';

/** Default branch per restaurant; owners/super admins assigned to all of them. */
export async function seedUserBranches(dataSource: DataSource): Promise<void> {
    const restaurants = await dataSource.getRepository(Restaurant).find();
    const branches = [];
    for (const restaurant of restaurants) {
        branches.push(await ensureDefaultBranch(dataSource, restaurant));
    }
    const users = await allBranchUsers(dataSource);
    for (const user of users) {
        await assignUserToBranches(dataSource, user, branches);
    }
    console.log(
        `Branches ensured for ${restaurants.length} restaurant(s); ${users.length} user(s) assigned`,
    );
}
