// Talks to the Python analysis service
import { config } from './config.js';

export class NlpError extends Error {}

async function call(path, options) {
  let res;
  try {
    res = await fetch(config.nlpUrl + path, { ...options, signal: AbortSignal.timeout(60000) });
  } catch {
    throw new NlpError('The analysis service is not running. Start the Python service, then try again.');
  }
  if (!res.ok) throw new NlpError(`The analysis service could not handle this request (${res.status}).`);
  return res.json();
}

export const parseJob = (text) => call('/parse-job', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
});

export function analyzeResume(fileName, data, job) {
  const form = new FormData();
  form.append('files', new Blob([data]), fileName);
  form.append('job', JSON.stringify(job));
  form.append('blind', 'false');
  return call('/analyze', { method: 'POST', body: form });
}
