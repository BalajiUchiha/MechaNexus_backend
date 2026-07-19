import pool from './config/db.js';
async function main() {
  try {
    const advisors = await pool.query('SELECT * FROM Advisor;');
    console.log('Advisors:', advisors.rows);
    const assignments = await pool.query('SELECT * FROM AdvisorAssignment;');
    console.log('Assignments:', assignments.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}
main();
