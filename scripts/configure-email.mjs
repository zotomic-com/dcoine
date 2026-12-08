#!/usr/bin/env node
/**
 * Configure Dcoine transactional email through the Supabase Management API.
 *
 * Sends signup confirmations and password resets through Google SMTP using the
 * verified `noreply@dcoine.com` alias, and installs the branded templates in
 * supabase/email-templates/.
 *
 * Usage (secrets are read from the environment only, never written to disk):
 *
 *   SUPABASE_ACCESS_TOKEN=sbp_... \
 *   SMTP_USER=dcoine.com@gmail.com \
 *   SMTP_PASS="xxxx xxxx xxxx xxxx" \
 *   node scripts/configure-email.mjs
 *
 * Optional:
 *   SUPABASE_PROJECT_REF  (defaults to the Dcoine project)
 *   SMTP_FROM             (defaults to noreply@dcoine.com)
 *   SMTP_NAME             (defaults to Dcoine)
 *   SITE_URL              (defaults to https://dcoine.com)
 */
import fs from 'node:fs';
import path from 'node:path';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const projectRef = process.env.SUPABASE_PROJECT_REF || 'qjyueqvvomgyuvxknlaw';
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const smtpFrom = process.env.SMTP_FROM || 'noreply@dcoine.com';
const smtpName = process.env.SMTP_NAME || 'Dcoine';
const siteUrl = (process.env.SITE_URL || 'https://dcoine.com').replace(/\/+$/, '');
const fallbackSites = (process.env.SITE_URL_FALLBACKS || 'https://dcoine.vercel.app')
  .split(',')
  .map((value) => value.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (!token || !smtpUser || !smtpPass) {
  console.error('Missing SUPABASE_ACCESS_TOKEN, SMTP_USER or SMTP_PASS.');
  process.exit(1);
}

function readTemplate(name) {
  return fs.readFileSync(path.resolve(process.cwd(), 'supabase/email-templates', name), 'utf8');
}

const payload = {
  smtp_host: 'smtp.gmail.com',
  smtp_port: '587',
  smtp_user: smtpUser,
  smtp_pass: smtpPass.replace(/\s+/g, ''),
  smtp_admin_email: smtpFrom,
  smtp_sender_name: smtpName,
  smtp_max_frequency: 60,

  // Email confirmation is mandatory: users activate accounts via the emailed link.
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  mailer_otp_exp: 3600,

  // Supabase caps projects at 2 emails/hour until custom SMTP is configured.
  // Google SMTP allows far more, so raise the project limit to a sane value.
  rate_limit_email_sent: 30,

  site_url: siteUrl,
  uri_allow_list: [
    siteUrl,
    ...fallbackSites,
    `${siteUrl}/**`,
    ...fallbackSites.map((value) => `${value}/**`),
  ].join(','),

  mailer_subjects_confirmation: 'Confirm your Dcoine account',
  mailer_templates_confirmation_content: readTemplate('confirm-signup.html'),
  mailer_subjects_recovery: 'Reset your Dcoine password',
  mailer_templates_recovery_content: readTemplate('reset-password.html'),
};

console.log(`Configuring email for project ${projectRef}`);
console.log(`  sender: ${smtpName} <${smtpFrom}>`);
console.log(`  smtp:   smtp.gmail.com:587 as ${smtpUser}`);
console.log(`  site:   ${siteUrl}`);

const response = await fetch(
  `https://api.supabase.com/v1/projects/${projectRef}/config/auth`,
  {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  }
);

const body = await response.text();
if (!response.ok) {
  console.error(`Email configuration failed (HTTP ${response.status}):`);
  console.error(body.slice(0, 4000));
  process.exit(1);
}

const result = body ? JSON.parse(body) : {};
console.log('Email configuration applied.');
for (const key of [
  'smtp_host',
  'smtp_port',
  'smtp_user',
  'smtp_admin_email',
  'smtp_sender_name',
  'mailer_autoconfirm',
  'site_url',
  'uri_allow_list',
  'mailer_subjects_confirmation',
]) {
  if (key in result) console.log(`  ${key} = ${result[key]}`);
}
console.log(`  smtp_pass = ${result.smtp_pass ? 'set' : 'not returned'}`);
