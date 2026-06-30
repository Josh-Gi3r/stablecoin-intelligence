/**
 * Export full PostgreSQL database to SQL file using Node.js pg driver.
 * Exports all tables as INSERT statements.
 */
import pg from 'pg';
import { createWriteStream } from 'fs';

const { Client } = pg;
const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

const OUT = '/home/ubuntu/stablecoinintel_media_backup/stablecoinintel_database_backup.sql';
const ws = createWriteStream(OUT);

const write = (s) => ws.write(s + '\n');

write(`-- Stablecoin Intelligence PostgreSQL Database Backup`);
write(`-- Generated: ${new Date().toISOString()}`);
write(`-- Source: Manus managed PostgreSQL`);
write(`\nSET client_encoding = 'UTF8';`);
write(`SET standard_conforming_strings = on;\n`);

// Get all tables
const tablesRes = await client.query(`
  SELECT tablename FROM pg_tables 
  WHERE schemaname = 'public' 
  ORDER BY tablename
`);
const tables = tablesRes.rows.map(r => r.tablename);
console.log(`Found ${tables.length} tables: ${tables.join(', ')}`);

for (const table of tables) {
  console.log(`Exporting table: ${table}`);
  
  // Get column info
  const colRes = await client.query(`
    SELECT column_name, data_type, udt_name
    FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = $1
    ORDER BY ordinal_position
  `, [table]);
  const cols = colRes.rows;
  
  write(`\n-- Table: ${table}`);
  write(`TRUNCATE TABLE "${table}" CASCADE;`);
  
  // Get all rows
  const rows = await client.query(`SELECT * FROM "${table}" ORDER BY 1`);
  console.log(`  ${rows.rows.length} rows`);
  
  if (rows.rows.length === 0) continue;
  
  const colNames = cols.map(c => `"${c.column_name}"`).join(', ');
  
  for (const row of rows.rows) {
    const values = cols.map(col => {
      const val = row[col.column_name];
      if (val === null || val === undefined) return 'NULL';
      if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
      if (typeof val === 'number') return String(val);
      if (val instanceof Date) return `'${val.toISOString()}'`;
      if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
      return `'${String(val).replace(/'/g, "''")}'`;
    });
    write(`INSERT INTO "${table}" (${colNames}) VALUES (${values.join(', ')});`);
  }
}

// Export sequences (for auto-increment IDs)
write(`\n-- Reset sequences`);
const seqRes = await client.query(`
  SELECT sequence_name FROM information_schema.sequences 
  WHERE sequence_schema = 'public'
`);
for (const seq of seqRes.rows) {
  const name = seq.sequence_name;
  const valRes = await client.query(`SELECT last_value FROM "${name}"`);
  write(`SELECT setval('"${name}"', ${valRes.rows[0].last_value}, true);`);
}

await client.end();
ws.end();

await new Promise(resolve => ws.on('finish', resolve));

import { statSync } from 'fs';
const size = statSync(OUT).size;
console.log(`\nDatabase exported to: ${OUT}`);
console.log(`File size: ${(size / 1024 / 1024).toFixed(2)} MB`);
