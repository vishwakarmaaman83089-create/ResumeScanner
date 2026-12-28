// Uploaded resumes live in a folder, with a copy in the database.
// Free hosting empties the folder whenever the site restarts, so a missing file is put back from the copy.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { query } from './db.js';

const pathOf = (candidate) => path.join(config.uploadDir, candidate.stored_name);

export async function readResume(candidate) {
  try {
    return await fs.readFile(pathOf(candidate));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const [copy] = await query('SELECT data FROM resume_files WHERE candidate_id = ?', [candidate.id]);
    if (!copy) throw err;
    await fs.mkdir(config.uploadDir, { recursive: true });
    await fs.writeFile(pathOf(candidate), copy.data);
    return copy.data;
  }
}
