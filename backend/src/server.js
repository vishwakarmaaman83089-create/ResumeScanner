import { app } from './app.js';
import { config } from './config.js';
import { query } from './db.js';
import { resumeUnfinished } from './processor.js';

try {
  await query('SELECT skills FROM candidates LIMIT 1');
  await query('SELECT candidate_id FROM resume_files LIMIT 1');
} catch (err) {
  const help = {
    ECONNREFUSED: 'MySQL is not running, or DB_HOST and DB_PORT in .env are wrong.',
    ER_ACCESS_DENIED_ERROR: 'MySQL refused the user name or password in .env.',
    ER_BAD_DB_ERROR: 'The database does not exist yet. Run: npm run setup-db',
    ER_BAD_FIELD_ERROR: 'The database is from an older version. Run: npm run setup-db',
    ER_NO_SUCH_TABLE: 'Some tables do not exist yet. Run: npm run setup-db',
  };
  console.error(`Could not start. ${help[err.code] || err.message}`);
  process.exit(1);
}
await resumeUnfinished();
app.listen(config.port, (err) => {
  if (err) { console.error(`Could not start. ${err.code === 'EADDRINUSE' ? `Port ${config.port} is already in use.` : err.message}`); process.exit(1); }
  console.log(`Smart Resume Screener is running. Open http://localhost:${config.port}`);
});
