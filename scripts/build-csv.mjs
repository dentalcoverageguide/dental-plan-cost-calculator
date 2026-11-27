// Regenerates data/procedures.csv from data/procedures.json (the JSON is the source of truth).
import { readFileSync, writeFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../data/procedures.json', import.meta.url), 'utf8'));
const cell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const header = ['id', 'name', 'class', 'fee_usd', 'unit', 'class_note', 'source_name', 'source_url', 'accessed', 'guide_url'];
const rows = data.procedures.map((p) => [p.id, p.name, p.class, p.fee, p.unit, p.classNote, p.source.name, p.source.url, p.source.accessed, p.guide]);
writeFileSync(new URL('../data/procedures.csv', import.meta.url), [header, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n');
console.log(`Wrote ${rows.length} rows to data/procedures.csv`);
