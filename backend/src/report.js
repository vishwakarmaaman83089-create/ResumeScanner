// The one-page candidate report as a PDF
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { ROOT } from './config.js';

const font = (weight) => path.join(ROOT, 'assets', `figtree-latin-${weight}-normal.ttf`);
const INK = '#17204a', MUTE = '#4b5478', MAIN = '#3346e0', GOLD = '#ffe066', LINE = '#d5dbf2';
const L = 50, W = 495;       // left edge and width on A4

export function resultText(r) {
  const section = r.evidence[0]?.section;
  if (r.status === 'Evidence found') return section === 'experience' ? 'Proven in a job' : 'Proven in a project';
  if (r.status === 'Limited evidence') return 'Course or education';
  return r.points ? 'Evidence not found' : 'Not mentioned';
}

export function nextStep(c) {
  if (c.hidden_talent) return c.hidden_talent.recommendation;
  const musts = c.requirements.filter((r) => r.type === 'must');
  const ask = musts.filter((r) => r.points && r.status !== 'Evidence found').map((r) => r.skill);
  const missing = musts.filter((r) => !r.points).map((r) => r.skill);
  const join = (x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`);
  const parts = [];
  if (ask.length) parts.push(`Ask for examples of work with ${join(ask)}.`);
  if (missing.length) parts.push(`The resume does not mention ${join(missing)}.`);
  return parts.join(' ') || 'Every must-have is supported by a job or project. Use the interview to explore depth.';
}

export function sendReport(res, { jobTitle, minYears, candidate: c }) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 50, left: L, right: 50 }, info: { Title: `${c.label}, ${jobTitle}` } });
  doc.registerFont('r', font(400)).registerFont('b', font(700)).registerFont('x', font(800));
  res.attachment(`${c.label.replace(/[^\p{L}\p{N} ._-]/gu, '')} report.pdf`);
  doc.pipe(res);
  const bottom = 780;
  const room = (h) => { if (doc.y + h > bottom) doc.addPage(); };
  const heading = (t) => { room(60); doc.moveDown(0.9).font('x').fontSize(14).fillColor(INK).text(t, L, undefined, { width: W }).moveDown(0.35); };

  doc.font('b').fontSize(11).fillColor(MAIN).text('Candidate report', L, 50);
  doc.font('x').fontSize(26).fillColor(INK).text(c.label, L, 66, { width: 390 });
  doc.font('r').fontSize(12).fillColor(MUTE).text(`For ${jobTitle}`, { width: 390 });
  const y = Math.max(doc.y, 118) + 12;
  // Score ring
  doc.lineWidth(7).strokeColor('#e3e8fb').circle(505, 82, 32).stroke();
  if (c.score > 0) {
    const turn = Math.min(c.score, 99.99) / 100 * 2 * Math.PI - Math.PI / 2;
    doc.strokeColor(MAIN).path(`M 505 50 A 32 32 0 ${c.score > 50 ? 1 : 0} 1 ${505 + 32 * Math.cos(turn)} ${82 + 32 * Math.sin(turn)}`).stroke();
  }
  doc.font('x').fontSize(20).fillColor(INK).text(String(c.score), 465, 71, { width: 80, align: 'center' });
  doc.rect(L, y, W, 2.5).fill(MAIN);
  doc.y = y + 4;

  heading('Summary');
  doc.font('r').fontSize(12).fillColor(INK).text(c.summary, { width: W });
  heading('Proof for each skill');
  const X = [L, L + 110, L + 250], widths = [100, 130, 245];
  const rows = c.requirements.map((r) => ({ name: r.skill, note: r.type === 'nice' ? 'Nice to have' : '', result: resultText(r), good: r.status === 'Evidence found',
    line: r.evidence[0]?.line || (r.points ? 'Listed under skills only' : 'Nothing in the resume') }));
  rows.push({ name: 'Experience', result: c.relevant_years ? `${c.relevant_years} relevant years` : 'No relevant years', good: minYears > 0 && c.relevant_years >= minYears, line: minYears ? `The job asks for ${minYears} or more years` : 'The job sets no minimum' });
  for (const r of rows) {
    doc.fontSize(10.5);
    const h = Math.max(doc.font('b').heightOfString(r.name, { width: widths[0] }) + (r.note ? 12 : 0), doc.font('r').heightOfString(r.line, { width: widths[2] })) + 13;
    room(h);
    const top = doc.y;
    doc.font('b').fillColor(INK).text(r.name, X[0], top + 5, { width: widths[0] });
    if (r.note) doc.font('r').fontSize(9).fillColor(MUTE).text(r.note, X[0], doc.y, { width: widths[0] });
    doc.font('b').fontSize(10.5);
    if (r.good) doc.roundedRect(X[1] - 5, top + 2.5, doc.widthOfString(r.result) + 10, 17, 4).fill(GOLD);
    doc.fillColor(r.good ? INK : MUTE).text(r.result, X[1], top + 5, { width: widths[1] });
    doc.font('r').fillColor(INK).text(r.line, X[2], top + 5, { width: widths[2] });
    doc.rect(L, top + h - 1, W, 0.7).fill(LINE);
    doc.y = top + h;
  }
  heading('What to do next');
  doc.font('r').fontSize(12).fillColor(INK).text(nextStep(c), L, undefined, { width: W });
  room(50);
  doc.moveDown(1.4).fontSize(9).fillColor(MUTE).text('The score uses balanced weights and shows what this resume can prove. "Evidence not found" describes the resume, not the person. A recruiter makes the final decision.', L, undefined, { width: W });
  doc.end();
}
