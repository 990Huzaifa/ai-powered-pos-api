import * as dotenv from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { seedPlatformAdminUser } from '../master-db/seeders/platform-admin.seed';
import { seedPlatformPermissions } from '../master-db/seeders/platform-permission.seed';
import { seedRolePermissions } from '../master-db/seeders/platform-role-has-permission.seed';
import { seedPlatformRoles } from '../master-db/seeders/platform-role.seed';

dotenv.config();

function entityGlob() {
  const ext = __filename.endsWith('.ts') ? 'ts' : 'js';
  return join(__dirname, '..', 'master-db', 'entities', `*.${ext}`).replace(/\\/g, '/');
}

async function main() {
  const master = new DataSource({
    type: 'postgres',
    host: process.env.MASTER_DB_HOST,
    port: Number(process.env.MASTER_DB_PORT),
    username: process.env.MASTER_DB_USER,
    password: process.env.MASTER_DB_PASS,
    database: process.env.MASTER_DB_NAME,
    entities: [entityGlob()],
    synchronize: false,
  });

  await master.initialize();
  try {
    console.log('Running master seeders...');
    await seedPlatformRoles(master);
    await seedPlatformPermissions(master);
    await seedRolePermissions(master);
    await seedPlatformAdminUser(master);
    console.log('Master seeders completed.');
  } finally {
    if (master.isInitialized) await master.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
