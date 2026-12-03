#!/usr/bin/env node
// Loads C127's Promise Serves export into the hub's Promise Serves archive (the ps_* tables).
//
//   node scripts/promise-serves.mjs                 dry run: reads the files, prints counts
//   node scripts/promise-serves.mjs --load          signs you in and loads them
//
// Options:  --dir "<folder>"   where the export is (default ../C127 Historic Docs; the
//                              folder and the folders inside it are searched)
//
// The export is the set of CSV files made for HubSpot: churches.csv, families.csv,
// people.csv, communities_teams.csv, events.csv, communications.csv and the assoc_*.csv
// files. Each file is found by its column headings, so the names can differ.
//
// The archive is kept apart from the hub's own records: loading it changes nothing
// staff have entered, each person on the team can hide it in the Live tool, and
// `select remove_promise_serves();` empties it. Running this again adds only what
// is missing. Children are kept as name and type under their family, nothing more.
//
// It never prints a person's or a family's details.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const DIR = path.resolve(option('--dir', path.join(here, '..', '..', 'C127 Historic Docs')));
const LOAD = args.includes('--load');

// People whose record is a child's. Only their name, type and family are kept (ps_children).
const CHILD = new Set(['Adopted Child', 'Biological Child', 'Foster Child', 'Foster Family Child']);

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** RFC 4180 CSV, with quoted fields that may hold commas, quotes and line breaks. */
export function parseCsv(textIn) {
  const text = textIn.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1 || r[0]).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}

function csvFiles(dir, depth = 0) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const st = fs.statSync(p, { throwIfNoEntry: false });
    if (st?.isDirectory() && depth < 2) out.push(...csvFiles(p, depth + 1));
    else if (st?.isFile() && /\.csv$/i.test(e.name)) out.push(p);
  }
  return out;
}

function firstLine(file) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(2048);
  const n = fs.readSync(fd, buf, 0, 2048, 0);
  fs.closeSync(fd);
  return buf.toString('utf8', 0, n).replace(/^﻿/, '').split(/\r?\n/)[0];
}

// Each file, known by the headings that only it has.
const FILES = {
  churches: ['ps_church_denom'],
  families: ['ps_family_status', 'ps_timeline_json'],
  people: ['ps_source_person_id'],
  teams: ['ps_source_community_id'],
  events: ['ps_source_event_id'],
  messages: ['ps_source_msg_id'],
  personOrg: ['contact_external_id', 'company_external_id', 'association_label'],
  personTeam: ['contact_external_id', 'deal_external_id', 'association_label'],
  personEvent: ['contact_external_id', 'event_external_id', 'association_label'],
  eventTeam: ['event_external_id', 'deal_external_id'],
};

export function findFiles() {
  const found = {};
  for (const file of csvFiles(DIR)) {
    const head = firstLine(file).split(',').map((h) => h.trim());
    for (const [key, need] of Object.entries(FILES)) {
      if (need.every((h) => head.includes(h)) && !found[key]) {
        found[key] = file;
      }
    }
  }
  return found;
}

const read = (file) => (file ? parseCsv(fs.readFileSync(file, 'utf8')) : []);

// ---------------------------------------------------------------------------
// Shaping
// ---------------------------------------------------------------------------
const t = (v) => (v ?? '').trim() || null;
const when = (v) => {
  const s = t(v);
  if (!s) return null;
  if (/^\d{9,11}$/.test(s)) return new Date(Number(s) * 1000).toISOString();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const day = (v) => when(v)?.slice(0, 10) ?? null;
const state = (v) => {
  const s = t(v);
  if (!s) return null;
  return /^fl/i.test(s) ? 'FL' : s.toUpperCase().slice(0, 2);
};

function timeline(json) {
  if (!t(json)) return null;
  try {
    const list = JSON.parse(json);
    if (!Array.isArray(list)) return null;
    return list.map((e) => ({ event: e.id_tp_event ?? null, note: e.tp_note ?? null, date_start: when(String(e.date_start ?? '')), date_end: when(String(e.date_end ?? '')), date_add: when(String(e.date_add ?? '')) }));
  } catch {
    return null;
  }
}

export function shape(files) {
  const raw = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, read(f)]));
  const children = new Set();
  for (const p of raw.people ?? []) if (CHILD.has(p.ps_contact_type)) children.add(p.external_id);
  for (const l of raw.personOrg ?? []) if (CHILD.has(l.association_label)) children.add(l.contact_external_id);
  const adult = (id) => !!id && !children.has(id);
  const keptMessages = new Set((raw.messages ?? []).filter((r) => !r.contact_external_id || adult(r.contact_external_id)).map((r) => r.external_id));

  const out = {
    ps_churches: (raw.churches ?? []).map((r) => ({
      id: r.external_id, name: t(r.name) ?? '(no name)', campus: t(r.ps_campus_name), phone: t(r.phone),
      street: [t(r.address), t(r.address2)].filter(Boolean).join(', ') || null, city: t(r.city), state: state(r.state), zip: t(r.zip),
      partner_type: t(r.ps_partner_type), created_at: when(r.createdate),
    })),
    ps_families: (raw.families ?? []).map((r) => ({
      id: r.external_id, name: t(r.name) ?? '(no name)', status: t(r.ps_family_status), church_ps_id: t(r.parent_company_external_id),
      created_at: when(r.createdate), closed_at: when(r.closedate), timeline: timeline(r.ps_timeline_json),
    })),
    ps_people: (raw.people ?? []).filter((r) => adult(r.external_id)).map((r) => ({
      id: r.external_id, first_name: t(r.firstname), last_name: t(r.lastname), email: t(r.email)?.toLowerCase() ?? null, phone: t(r.phone),
      street: [t(r.address), t(r.address2)].filter(Boolean).join(', ') || null, city: t(r.city), state: state(r.state), zip: t(r.zip),
      contact_type: t(r.ps_contact_type), home_church_ps_id: t(r.ps_home_church_id) ? `church-${t(r.ps_home_church_id)}-aff${r.ps_affiliate_id}` : null,
      created_at: when(r.createdate),
    })),
    ps_links: (raw.personOrg ?? []).filter((r) => adult(r.contact_external_id)).map((r) => ({ person_ps_id: r.contact_external_id, org_ps_id: r.company_external_id, label: t(r.association_label) ?? '' })),
    ps_teams: (raw.teams ?? []).map((r) => ({
      id: r.external_id, name: t(r.dealname), stage: t(r.dealstage), family_ps_id: t(r.ps_family_external_id), church_ps_id: t(r.ps_church_external_id),
      created_at: when(r.createdate), started_on: day(r.ps_date_start), ended_on: day(r.ps_date_end), family_update: t(r.ps_family_update),
    })),
    ps_team_members: (raw.personTeam ?? []).filter((r) => adult(r.contact_external_id)).map((r) => ({ person_ps_id: r.contact_external_id, team_ps_id: r.deal_external_id, label: t(r.association_label) ?? '' })),
    ps_events: (raw.events ?? []).map((r) => ({
      id: r.external_id, name: t(r.eventName), kind: t(r.eventType)?.replace(/^event_/, '') ?? null, starts_at: when(r.startDateTime), ends_at: when(r.endDateTime),
      organizer: t(r.eventOrganizer), church_ps_id: t(r.ps_church_external_id), is_virtual: r.ps_is_virtual === '1' ? true : r.ps_is_virtual === '0' ? false : null,
      created_at: when(r.createdate),
    })),
    ps_event_teams: (raw.eventTeam ?? []).map((r) => ({ event_ps_id: r.event_external_id, team_ps_id: r.deal_external_id })),
    ps_event_people: (raw.personEvent ?? []).filter((r) => adult(r.contact_external_id)).map((r) => ({ person_ps_id: r.contact_external_id, event_ps_id: r.event_external_id, label: t(r.association_label) ?? '' })),
    // A message is kept unless every person it went to is a child.
    ps_messages: (raw.messages ?? []).filter((r) => !r.contact_external_id || keptMessages.has(r.external_id)).map((r) => ({
      id: r.external_id, body: t(r.body), sent_at: when(r.hs_timestamp), author_name: t(r.ps_author_name),
    })),
    // Children: name and type only, one row per family Promise Serves had them in.
    ps_children: (raw.people ?? []).filter((r) => children.has(r.external_id)).flatMap((r) => {
      const fams = (raw.personOrg ?? []).filter((l) => l.contact_external_id === r.external_id && l.company_external_id.startsWith('family-'));
      const type = (label) => (CHILD.has(label) ? label : CHILD.has(r.ps_contact_type) ? r.ps_contact_type : t(label) ?? t(r.ps_contact_type));
      const base = { id: r.external_id, first_name: t(r.firstname), last_name: t(r.lastname), created_at: when(r.createdate) };
      return fams.length ? fams.map((l) => ({ ...base, family_ps_id: l.company_external_id, child_type: type(l.association_label) })) : [{ ...base, family_ps_id: '', child_type: type('') }];
    }),
    ps_message_links: (raw.messages ?? []).flatMap((r) =>
      [r.contact_external_id, r.deal_external_id, r.church_external_id]
        .filter((id) => t(id) && !children.has(id))
        .map((id) => ({ message_ps_id: r.external_id, target_ps_id: id, kind: t(r.ps_assignment_type)?.replace(/^msg_/, '') ?? '' })),
    ),
  };
  // One row per key, as the tables require.
  const keys = { ps_links: ['person_ps_id', 'org_ps_id', 'label'], ps_team_members: ['person_ps_id', 'team_ps_id', 'label'], ps_event_teams: ['event_ps_id', 'team_ps_id'], ps_event_people: ['person_ps_id', 'event_ps_id', 'label'], ps_message_links: ['message_ps_id', 'target_ps_id', 'kind'], ps_children: ['id', 'family_ps_id'] };
  for (const [table, rows] of Object.entries(out)) {
    const k = keys[table] ?? ['id'];
    const seen = new Set();
    out[table] = rows.filter((r) => {
      const key = k.map((c) => r[c]).join('|');
      if (!r[k[0]] || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return { out, children: children.size };
}

// ---------------------------------------------------------------------------
// Signing in and loading
// ---------------------------------------------------------------------------
function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) process.stdout.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

// Rows go up in batches small enough for one request each (messages can be long).
function batches(rows, maxRows = 1000, maxBytes = 2_000_000) {
  const out = [];
  let cur = [];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length;
    if (cur.length && (cur.length >= maxRows || size + n > maxBytes)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(r);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function main() {
  console.log(LOAD ? 'Promise Serves archive: LOAD' : 'Promise Serves archive: dry run (nothing is written to the hub)');
  console.log(`Looking in ${DIR}`);
  const files = findFiles();
  for (const key of Object.keys(FILES)) console.log(`    ${key.padEnd(12)} ${files[key] ? path.relative(DIR, files[key]) : '(not found, skipped)'}`);
  if (!files.people) throw new Error('No Promise Serves people.csv found in that folder.');

  const { out, children } = shape(files);
  console.log(`\nChildren: ${children}, kept as name and type under their family only`);
  console.log('Rows by table:');
  for (const [table, rows] of Object.entries(out)) console.log(`    ${String(rows.length).padStart(6)}  ${table}`);

  if (!LOAD) {
    console.log('\nNothing was written. When the counts look right, run:  node scripts/promise-serves.mjs --load');
    return;
  }
  const { default: config } = await import('../next.config.mjs');
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(config.env.NEXT_PUBLIC_SUPABASE_URL, config.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  console.log(`\nSign in to ${config.env.NEXT_PUBLIC_SUPABASE_URL} with your own C127 Hub account.`);
  const who = await ask('Email: ');
  const password = await ask('Password: ', true);
  const { error: signInError } = await sb.auth.signInWithPassword({ email: who, password });
  if (signInError) throw new Error('That email and password did not match.');
  const go = await ask('\nType LOAD to add these to the Promise Serves archive, or anything else to stop: ');
  if (go !== 'LOAD') return console.log('Stopped. Nothing was written.');

  for (const [table, rows] of Object.entries(out)) {
    let added = 0;
    for (const chunk of batches(rows)) {
      const { data, error } = await sb.rpc('import_promise_serves', { kind: table, rows: chunk });
      if (error) throw new Error(`${table} was refused part way (${added} added so far; running again carries on): ${error.message}`);
      added += data;
      process.stdout.write(`\r    ${String(added).padStart(6)}  ${table}`);
    }
    process.stdout.write(`\r    ${String(added).padStart(6)}  ${table} (new)\n`);
  }
  const { data, error } = await sb.rpc('link_promise_serves');
  if (error) throw new Error(`Loaded, but matching to hub records failed: ${error.message}`);
  console.log(`\nTied to hub records: ${data.people} people, ${data.churches} churches, ${data.families} families.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(`\n${e.message}`);
    process.exit(1);
  });
}
