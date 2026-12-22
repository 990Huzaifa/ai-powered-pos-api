import { DataSource } from 'typeorm';
import { Salon } from 'src/tenant-db/entities/salon.entity';

export const isSalonDb = (db: DataSource) => db.hasMetadata(Salon);
