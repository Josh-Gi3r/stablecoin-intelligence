import { startCronJobs } from '../lib/cron/scheduler';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env.local' });
dotenv.config();

console.log('Starting standalone cron worker...');
startCronJobs();

// Keep the process alive
process.stdin.resume();
