const { MongoClient } = require('mongodb');
const fs = require('fs');
const path = require('path');

// Simple .env parser
function loadEnv() {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const envConfig = fs.readFileSync(envPath, 'utf8');
      envConfig.split('\n').forEach(line => {
        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
          const key = match[1].trim();
          const value = match[2].trim().replace(/^["']|["']$/g, ''); // Remove quotes
          if (!process.env[key]) {
            process.env[key] = value;
          }
        }
      });
    }
  } catch (e) {
    console.log('Could not load .env file', e);
  }
}

loadEnv();

const uri = process.env.MONGO_DATABASE_URL;

if (!uri) {
  console.error('Please set MONGO_DATABASE_URL in your .env file');
  process.exit(1);
}

async function run() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db('quote_database');
    const collection = db.collection('quotes');

    // Create compound index on source, target, and timestamp (descending)
    // This covers the query: { source: ..., target: ... } sort: { timestamp: -1 }
    console.log('Creating index on { source: 1, target: 1, timestamp: -1 }...');
    const result = await collection.createIndex(
      { source: 1, target: 1, timestamp: -1 },
      { name: 'source_target_timestamp_idx' }
    );

    console.log(`Index created: ${result}`);

  } catch (err) {
    console.error('Error creating index:', err);
  } finally {
    await client.close();
  }
}

run();
