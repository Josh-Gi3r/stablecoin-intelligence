import pg from "pg";
const { Client } = pg;

const client = new Client({ connectionString: process.env.POSTGRES_URL });

// Map of article IDs to permanent public CDN URLs
const updates = [
  { id: 220, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/jKukipPycXixmPoG.png" }, // CLARITY Act
  { id: 221, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/hYcZfwxpKobAivfk.png" }, // Xi-Trump Summit
  { id: 222, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/YUbcXWVlrLNIzsBZ.png" }, // Circle Agent Stack
  { id: 223, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/uqiRHPbOJVZdOyXG.png" }, // Circle Q1
  { id: 224, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/XlYwTOuOPEJXDguU.png" }, // DTCC Tokenization
  { id: 225, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/winoSdSrtczAneYq.png" }, // BlackRock
  { id: 226, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/ecdykOqsNzylFYdP.png" }, // x402
  { id: 227, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/OgfFIDMIDaYRsAcz.png" }, // Asset Managers / Wise
  { id: 228, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/ozjCkWXdEppZTgXP.png" }, // Tokenized Gold
  { id: 229, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/KcEbRORNWveylPqo.png" }, // Korea Gold
  { id: 230, image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/VgSQUGoWcVZoxJvl.png" }, // RedotPay
];

async function main() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  for (const { id, image } of updates) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE id = $2 RETURNING id, title`,
      [image, id]
    );
    if (result.rows.length > 0) {
      console.log(`✓ ID ${id}: ${result.rows[0].title.substring(0, 55)}`);
    } else {
      console.log(`✗ NOT FOUND: ID ${id}`);
    }
  }

  // Verify featured articles
  const featured = await client.query(
    `SELECT id, title, image, featured FROM articles WHERE featured > 0 ORDER BY featured DESC`
  );
  console.log("\n=== Featured articles ===");
  for (const row of featured.rows) {
    const ok = row.image && row.image.startsWith("https://") ? "✓" : "✗";
    console.log(`${ok} [${row.featured}] ID ${row.id}: ${row.title.substring(0, 50)}`);
    console.log(`  ${row.image}`);
  }

  await client.end();
  console.log("\nDone.");
}

main().catch(console.error);
