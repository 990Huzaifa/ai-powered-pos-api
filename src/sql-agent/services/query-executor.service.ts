import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { TenantDbConnectionConfig } from '../types/db-connection.types';

const MAX_ROWS = 50;

@Injectable()
export class QueryExecutorService {
  async execute(
    config: TenantDbConnectionConfig,
    sql: string,
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    const pool = new Pool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      max: 1,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
    });

    const client = await pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      const result = await client.query(sql);
      const rows = (result.rows ?? []).slice(0, MAX_ROWS) as Record<
        string,
        unknown
      >[];
      await client.query('ROLLBACK');
      return { rows, rowCount: rows.length };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Connection may already be closed.
      }
      throw error;
    } finally {
      client.release();
      await pool.end();
    }
  }
}
