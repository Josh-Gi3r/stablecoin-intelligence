import { getDb } from '../server/db';
import { publicStablecoins } from '../drizzle/schema';
import { eq } from 'drizzle-orm';
import * as fs from 'fs';

async function compare() {
  // Read user's list
  const userList = fs.readFileSync('/home/ubuntu/upload/pasted_content_6.txt', 'utf-8')
    .split('\n')
    .filter(line => line.trim())
    .map(line => {
      // Extract ticker from format like "Tether (USDT)" or just "USDT"
      const match = line.match(/\(([^)]+)\)\s*$/);
      if (match) {
        return match[1].trim().toUpperCase();
      }
      // If no parentheses, the whole line might be the ticker
      return line.trim().toUpperCase();
    });

  console.log('User list has', userList.length, 'entries');

  // Get database list
  const db = await getDb();
  const dbCoins = await db.select({
    ticker: publicStablecoins.ticker,
    name: publicStablecoins.name
  })
  .from(publicStablecoins)
  .where(eq(publicStablecoins.live, 1))
  .orderBy(publicStablecoins.ticker);

  const dbTickers = dbCoins.map(c => c.ticker.toUpperCase());
  console.log('Database has', dbTickers.length, 'live coins');

  // Find differences
  const inUserNotInDb = userList.filter(t => !dbTickers.includes(t));
  const inDbNotInUser = dbTickers.filter(t => !userList.includes(t));

  console.log('\n=== IN USER LIST BUT NOT IN DATABASE ===');
  console.log('Count:', inUserNotInDb.length);
  inUserNotInDb.forEach((t, idx) => console.log(`${idx + 1}. ${t}`));

  console.log('\n=== IN DATABASE BUT NOT IN USER LIST ===');
  console.log('Count:', inDbNotInUser.length);
  inDbNotInUser.slice(0, 50).forEach((t, idx) => console.log(`${idx + 1}. ${t}`));
  if (inDbNotInUser.length > 50) {
    console.log(`... and ${inDbNotInUser.length - 50} more`);
  }

  console.log('\n=== SUMMARY ===');
  console.log('User list:', userList.length);
  console.log('Database:', dbTickers.length);
  console.log('Match:', userList.filter(t => dbTickers.includes(t)).length);
  console.log('Lists are', userList.length === dbTickers.length && inUserNotInDb.length === 0 ? 'IDENTICAL' : 'DIFFERENT');
}

compare();
