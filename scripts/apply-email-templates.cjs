// Apply the branded confirmation / invite / recovery email templates.
// Usage: SUPABASE_ACCESS_TOKEN=... node scripts/apply-email-templates.cjs
const fs = require('fs');
const path = require('path');

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF || 'qjyueqvvomgyuvxknlaw';

if (!token) {
  console.error('SUPABASE_ACCESS_TOKEN is required');
  process.exit(1);
}

const templatesDir = path.join(__dirname, '..', 'supabase', 'email-templates');
const read = (name) => fs.readFileSync(path.join(templatesDir, name), 'utf8');

const body = {
  mailer_subjects_confirmation: 'Confirm your Dcoine account',
  mailer_templates_confirmation_content: read('confirm-signup.html'),
  mailer_subjects_invite: "You're invited to Dcoine — set your password",
  mailer_templates_invite_content: read('invite.html'),
  mailer_subjects_recovery: 'Reset your Dcoine password',
  mailer_templates_recovery_content: read('reset-password.html'),
};

fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: 'PATCH',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(body),
})
  .then(async (res) => {
    const text = await res.text();
    console.log(res.status, text.slice(0, 400));
    if (!res.ok) process.exit(1);
  })
  .catch((err) => {
    console.error('apply failed', err);
    process.exit(1);
  });
