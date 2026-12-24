import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { scenario } from '../web/js/scenario.js';
import { scheduledReport } from '../worker/reports.js';
import { reportPdf } from '../worker/pdf.js';

const wasm = readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm');
const font = readFileSync('web/fonts/font-700.ttf');
const state = scenario();
const samples = [
  ['04-10-Ocak-2027', { period: 'previousWeek' }, '2027-01-11', 2357540],
  ['10-25-Ocak-2027', { period: 'custom', from: '2027-01-10', to: '2027-01-25' }, '2027-01-26', 1635984],
];
mkdirSync('output/pdf', { recursive: true });
for (const [file, rule, date, spent] of samples) {
  const [{ pdf }] = scheduledReport(
    state,
    { format: 'pdf', scope: 'all', ...rule },
    { date, time: '09:00' },
  );
  assert.equal(pdf.flow.spent, spent);
  const bytes = await reportPdf(pdf, wasm, font);
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), '%PDF-');
  writeFileSync('output/pdf/Cep-Payi-' + file + '.pdf', bytes);
  console.log(pdf.heading, pdf.scope.from, pdf.scope.to, bytes.length + ' bayt');
}
