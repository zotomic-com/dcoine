# Dcoine transactional email setup

All mail credentials live in the backend only. Nothing in this document is shipped
to the browser, and no `VITE_` environment variable contains an SMTP password.

## Addresses

| Address                  | Role                                                        |
| ------------------------ | ----------------------------------------------------------- |
| `noreplay@dcoine.com`    | Automated sender for signup confirmations and password resets |
| `support@dcoine.com`     | Customer support desk (accounts, mining, wallets, P2P)       |
| `team@dcoine.com`        | Partnerships, listings, press                                |
| `admin@dcoine.com`       | Security and compliance reports                              |

Inbound mail for these addresses is routed by Cloudflare Email Routing. Outbound
transactional mail is sent through Google SMTP (`smtp.gmail.com`, port 587, TLS).

> The verified Gmail “Send mail as” alias is spelled **noreplay@dcoine.com**.
> `noreply@dcoine.com` is not verified on the account; Gmail rewrites its From
> header to `dcoine.com@gmail.com`, so do not use it.

## How the flow works

1. A visitor signs up with email + password. Supabase Auth creates the user with
   `email_confirmed_at = null` and the database trigger provisions the profile.
2. Supabase sends the branded confirmation email from `noreplay@dcoine.com`
   using the Google SMTP credentials stored in the Supabase backend.
3. The email link opens `https://dcoine.vercel.app/auth/confirm?token_hash=…&type=signup`.
4. `src/components/AuthLinkView.tsx` verifies the token with Supabase, activates
   the account, and shows an “Email confirmed” screen.
5. Until the link is opened, sign-in is rejected with “Please confirm your email
   address before signing in.” The sign-in dialog offers **Resend confirmation
   email**.

Password reset uses the same mechanism (`type=recovery`): the link opens
`/auth/confirm`, the user chooses a new password, and Supabase signs them in.

## Backend configuration

The credentials are applied with the Supabase Management API:

```powershell
$env:SUPABASE_ACCESS_TOKEN = 'sbp_...'
$env:SMTP_USER = 'dcoine.com@gmail.com'
$env:SMTP_PASS = 'the 16-character app password for noreplay'
node scripts/configure-email.mjs
Remove-Item Env:SUPABASE_ACCESS_TOKEN, Env:SMTP_USER, Env:SMTP_PASS
```

The script sets:

- `smtp_host=smtp.gmail.com`, `smtp_port=587`
- `smtp_user=dcoine.com@gmail.com` (the Google account that owns the aliases)
- `smtp_admin_email=noreplay@dcoine.com`, `smtp_sender_name=Dcoine`
- `mailer_autoconfirm=false` (confirmation is mandatory)
- `rate_limit_email_sent=30` (projects default to 2 emails/hour until custom SMTP)
- `site_url=https://dcoine.vercel.app`
- allowed redirect URLs for `/auth/confirm`
- the branded confirmation and recovery templates from `supabase/email-templates/`

Equivalent dashboard path:
**Authentication → Emails → SMTP Settings** and **Authentication → Providers → Email**.
Template HTML lives in `supabase/email-templates/`.

## Gmail account notes

- Sign in as `dcoine.com@gmail.com` and confirm under
  **Settings → Accounts and Import → Send mail as** that
  `noreplay@dcoine.com`, `support@dcoine.com`, `admin@dcoine.com`, and
  `team@dcoine.com` are marked **(verified)**.
- The Google account must keep 2-Step Verification enabled for app passwords.
- Free Gmail SMTP allows roughly 500 recipients per day. That is enough for early
  signup volume; revisit a dedicated transactional provider before high volume.

## DNS (Cloudflare)

Current SPF: `v=spf1 include:_spf.mx.cloudflare.net ~all` (inbound routing only).

Because outbound mail leaves through Google, add Google to SPF for better
deliverability:

```
v=spf1 include:_spf.mx.cloudflare.net include:_spf.google.com ~all
```

There is no DMARC record today. A monitoring policy is safe to add once sending
is stable:

```
_dmarc.dcoine.com TXT "v=DMARC1; p=none; rua=mailto:admin@dcoine.com"
```

Cloudflare Email Routing is inbound only; it cannot send these confirmations.

## Security

- SMTP passwords exist only in the Supabase Auth backend configuration.
- The frontend uses the public Supabase anon key. It never receives SMTP
  credentials and cannot read the auth config.
- `scripts/configure-email.mjs` reads secrets from environment variables and does
  not write them to disk.
- Confirmation and recovery links are single-use and expire after one hour.
