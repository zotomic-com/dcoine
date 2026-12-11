// Deploy a Supabase edge function through the Management API.
// Usage: node deploy-function.cjs <slug> <entryfile> [verifyJwt]
const fs = require('fs');
const path = require('path');

const [slug, entry] = process.argv.slice(2);
const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF || 'qjyueqvvomgyuvxknlaw';

if (!slug || !entry || !token) {
  console.error('usage: node deploy-function.cjs <slug> <entryfile>');
  process.exit(1);
}

const source = fs.readFileSync(entry, 'utf8');

const metadata = {
  name: slug,
  slug,
  entrypoint_path: 'index.ts',
  verify_jwt: true,
};

const form = new FormData();
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
form.append('file', new Blob([source], { type: 'application/octet-stream' }), 'index.ts');

const url = `https://api.supabase.com/v1/projects/${ref}/functions/deploy?slug=${encodeURIComponent(slug)}`;

fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
  .then(async (res) => {
    const text = await res.text();
    console.log(res.status, text);
  })
  .catch((err) => {
    console.error('deploy failed', err);
    process.exit(1);
  });
