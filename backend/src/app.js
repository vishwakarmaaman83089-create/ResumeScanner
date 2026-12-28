import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { requireUser, sameOrigin } from './auth.js';
import { config, ROOT } from './config.js';
import { HttpError } from './errors.js';
import { NlpError } from './nlp.js';
import authRoutes from './routes/auth.js';
import candidateRoutes from './routes/candidates.js';
import jobRoutes from './routes/jobs.js';

export const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" });
  if (req.path.startsWith('/api')) res.set('Cache-Control', 'no-store');
  next();
});
app.use(sameOrigin);
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/jobs', requireUser, jobRoutes);
app.use('/api/candidates', requireUser, candidateRoutes);
app.use('/api', (req, res) => { throw new HttpError(404, 'Page not found.'); });
app.use(express.static(path.join(ROOT, '..', 'frontend'), { extensions: ['html'], setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
app.use((req, res) => res.status(404).json({ error: 'Page not found.' }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof NlpError) return res.status(503).json({ error: err.message });
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Each resume must be 5 MB or smaller.'
      : err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT' ? `Upload at most ${config.maxFiles} resumes at a time.` : 'The upload could not be read.';
    return res.status(413).json({ error: message });
  }
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'The request could not be read.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
