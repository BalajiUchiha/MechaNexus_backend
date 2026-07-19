import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const { Client } = pg;

const run = async () => {
  const c = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  await c.connect();

  const tables = ['AppUser', 'Student', 'Advisor', 'HOD', 'Tutor'];
  for (const table of tables) {
    try {
      const res = await c.query(`SELECT COUNT(*) FROM "${table}"`);
      console.log(`Table ${table} has ${res.rows[0].count} rows.`);
    } catch (e) {
      console.error(`Error querying table ${table}:`, e.message);
    }
  }

  try {
    const users = await c.query(`
      SELECT u.user_id, u.email, u.role, u.is_active,
             s.student_id, s.profile_completed as student_pc,
             a.advisor_id,
             h.hod_id,
             t.tutor_id
      FROM AppUser u
      LEFT JOIN Student s ON u.user_id = s.user_id
      LEFT JOIN Advisor a ON u.user_id = a.user_id
      LEFT JOIN HOD h ON u.user_id = h.user_id
      LEFT JOIN Tutor t ON u.user_id = t.user_id
      ORDER BY u.user_id
    `);
    console.log('\nUsers List:');
    console.table(users.rows);
  } catch (e) {
    console.error('Error listing users:', e.message);
  }

  await c.end();
};

run();
