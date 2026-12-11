// Apply the branded invite email template to the Supabase Auth project.
// Usage: SUPABASE_ACCESS_TOKEN=... node scripts/apply-invite-template.cjs
const fs = require('fs');
const path = require('path');

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF || 'qjyueqvvomgyuvxknlaw';

if (!token) {
  console.error('SUPABASE_ACCESS_TOKEN is required');
  process.exit(1);
}

const file = path.join(__dirname, '..', 'supabase', 'email-templates', 'invite.html');
const content = fs.readFileSync(file, 'utf8');

const body = {
  mailer_subjects_invite: "You're invited to Dcoine — set your password",
  mailer_templates_invite_content: content,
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
  })
  .catch((err) => {
    console.error('apply failed', err);
    process.exit(1);
  });
