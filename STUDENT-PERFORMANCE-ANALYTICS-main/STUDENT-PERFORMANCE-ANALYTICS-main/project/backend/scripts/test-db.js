const { initializeDatabase } = require('../config/db');
const { seedDatabase } = require('../config/seed');

async function test() {
  console.log('Testing MySQL Database connection and seeding...');
  try {
    await initializeDatabase();
    await seedDatabase();
    console.log('SUCCESS: Connection and Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('FAILED: Database test failed:', error);
    process.exit(1);
  }
}

test();
