#!/usr/bin/env tsx
import { getDb } from '../server/db';
import { publicStablecoins } from '../drizzle/schema';
import { sql } from 'drizzle-orm';

async function main() {
  const db = await getDb();
  if (!db) {
    console.error('Database not available');
    process.exit(1);
  }
  
  const result = await db.execute(sql`SELECT COUNT(*) as total FROM publicStablecoins`);
  console.log('Total rows in publicStablecoins:', result[0][0].total);

  const liveResult = await db.execute(sql`SELECT COUNT(*) as total FROM publicStablecoins WHERE live = 1`);
  console.log('Live rows:', liveResult[0][0].total);
  
  process.exit(0);
}

main();
