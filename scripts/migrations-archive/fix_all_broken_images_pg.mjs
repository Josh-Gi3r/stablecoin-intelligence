import pg from "pg";
const { Client } = pg;

const client = new Client({ connectionString: process.env.POSTGRES_URL });

// Map of article IDs to correct CDN image URLs
// For articles that share the same image (CLARITY Act series), use the correct image
// For Wise article (ID 210), use the correct Wise image
const CLARITY_ACT_IMAGE = "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/jKukipPycXixmPoG.png";
const DTCC_IMAGE = "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/XlYwTOuOPEJXDguU.png";
const WISE_IMAGE = "https://files.manuscdn.com/user_upload_by_module/session_file/310519663196404015/OgfFIDMIDaYRsAcz.png";

async function main() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  // Fix articles with /manus-storage/ image paths
  const fixes = [
    // CLARITY Act related articles — all use the CLARITY Act senate markup image
    { id: 200, image: CLARITY_ACT_IMAGE, note: "CLARITY Act Final Text Released" },
    { id: 147, image: CLARITY_ACT_IMAGE, note: "David Sacks Exits White House" },
    { id: 138, image: CLARITY_ACT_IMAGE, note: "Circle Suffers Worst Day / CLARITY" },
    { id: 125, image: CLARITY_ACT_IMAGE, note: "Senators Alsobrooks and Tillis" },
    { id: 79, image: CLARITY_ACT_IMAGE, note: "Clarity Act Misses White House" },
    // Wise article — use the asset managers/Wise image
    { id: 210, image: WISE_IMAGE, note: "Wise Begins Nasdaq Trading" },
    // Tokenization article — use DTCC image
    { id: 56, image: DTCC_IMAGE, note: "Tokenization Goes Mainstream" },
  ];

  for (const { id, image, note } of fixes) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE id = $2 RETURNING id, title`,
      [image, id]
    );
    if (result.rows.length > 0) {
      console.log(`✓ ID ${id} (${note}): updated`);
    } else {
      console.log(`✗ NOT FOUND: ID ${id} (${note})`);
    }
  }

  // Verify all articles with /manus-storage/ paths are gone
  const remaining = await client.query(
    `SELECT id, title, image FROM articles WHERE image LIKE '/manus-storage/%' ORDER BY id`
  );
  if (remaining.rows.length === 0) {
    console.log("\n✓ No more /manus-storage/ image paths in DB");
  } else {
    console.log(`\n✗ Still ${remaining.rows.length} articles with /manus-storage/ paths:`);
    remaining.rows.forEach(r => console.log(`  ID ${r.id}: ${r.title.substring(0, 50)} | ${r.image}`));
  }

  await client.end();
  console.log("Done.");
}

main().catch(console.error);
