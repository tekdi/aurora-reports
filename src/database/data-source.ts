import 'dotenv/config';
import 'reflect-metadata';
import { DataSource } from 'typeorm';

// Used only by the TypeORM CLI (npm run migration:*) and db:setup. The application
// itself connects through src/app.module.ts and never runs migrations on startup.
const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  synchronize: false,
  logging: false,
  entities: [],
  migrations: [__dirname + '/../migrations/*.{ts,js}'],
});

export default AppDataSource;
