#!/usr/bin/env node
/**
 * Apply supabase/schema.sql to the linked Supabase project through the
 * Management API (no psql / DB password required).
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-schema.mjs
 *
 * The token is read from the environment and is never written to disk.
 */
import fs from 'node:fs';
import path from 'node:path';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const projectRef = process.env.SUPABASE_PROJECT_REF || 'qjyueqvvomgyuvxknlaw';
const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');

if (!token) {
  console.error('Missing SUPABASE_ACCESS_TOKEN environment variable.');
  process.exit(1);
}

const query = fs.readFileSync(schemaPath, 'utf8');
console.log(`Applying ${schemaPath} (${query.length} bytes) to project ${projectRef}...`);

const response = await fetch(
  `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
  {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
  }
);

const body = await response.text();
if (!response.ok) {
  console.error(`Schema apply failed (HTTP ${response.status}):`);
  console.error(body.slice(0, 4000));
  process.exit(1);
}

console.log(`Schema applied successfully (HTTP ${response.status}).`);
if (body.trim()) console.log(body.slice(0, 2000));
