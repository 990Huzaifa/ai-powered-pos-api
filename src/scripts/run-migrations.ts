import * as dotenv from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { createTenantDataSource } from '../tenant-db/tenant-datasource.factory';

dotenv.config();

type TenantDbRow = {
  code: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  industryType: string;
};

function migrationGlob(folder: string) {
  const ext = __filename.endsWith('.ts') ? 'ts' : 'js';
  return join(__dirname, '..', folder, `*.${ext}`).replace(/\\/g, '/');
}

async function runMasterMigrations() {
  const master = new DataSource({
    type: 'postgres',
    host: process.env.MASTER_DB_HOST,
    port: Number(process.env.MASTER_DB_PORT),
    username: process.env.MASTER_DB_USER,
    password: process.env.MASTER_DB_PASS,
    database: process.env.MASTER_DB_NAME,
    entities: [],
    migrations: [migrationGlob('master-db/migrations')],
    synchronize: false,
    migrationsTransactionMode: 'each',
  });

  await master.initialize();
  try {
    const executed = await master.runMigrations();
    console.log(
      executed.length
        ? `Master: ${executed.map((m) => m.name).join(', ')}`
        : 'Master: no pending migrations',
    );
    return master;
  } catch (error) {
    if (master.isInitialized) await master.destroy();
    throw error;
  }
}

async function runTenantMigrations(master: DataSource) {
  const configs = await master.query<TenantDbRow[]>(`
    SELECT t.code, t."industryType", c.host, c.port, c.database, c.username, c.password
    FROM tenant_db_configs c
    INNER JOIN tenants t ON t.id = c."tenantId"
    WHERE t.status IN ('PROVISIONED', 'SUSPENDED')
    ORDER BY t.code
  `);

  let failed = 0;
  for (const config of configs) {
    const dataSource = createTenantDataSource(
      config.host,
      Number(config.port),
      config.username,
      config.password,
      config.database,
      `migrate-${config.database}`,
      config.industryType,
    );

    try {
      await dataSource.initialize();
      const executed = await dataSource.runMigrations();
      console.log(
        executed.length
          ? `Tenant ${config.code}: ${executed.map((m) => m.name).join(', ')}`
          : `Tenant ${config.code}: no pending migrations`,
      );
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Tenant ${config.code} failed: ${message}`);
    } finally {
      if (dataSource.isInitialized) await dataSource.destroy();
    }
  }

  if (!configs.length) console.log('Tenants: none eligible');
  if (failed) throw new Error(`${failed} tenant migration(s) failed`);
}

async function main() {
  const master = await runMasterMigrations();
  try {
    await runTenantMigrations(master);
  } finally {
    if (master.isInitialized) await master.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
