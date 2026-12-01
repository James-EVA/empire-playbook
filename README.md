# empire playbook (James Russell): phone-first coaching app

static single-page app. plain HTML/JS, no build step. vendored libs are pinned: supabase-js 2.119.2, html2pdf.js 0.10.3.
- no `config.js` values = **local mode**: data stays in that browser's localStorage. good for preview, not for phone + laptop sync.
- `config.js` with a Supabase URL + publishable key = **synced mode**: magic-link sign-in, locked to james@processperfect.com.au by RLS.
- the app never sends anything. PDFs are offered as download / share sheet, and James chooses where they go.

## screens
workbook (home, `#book`): the handbook in page order. Each page is the form itself (text, ratings, dates, repeating rows), saved per user. p4 library, p6 goals, p7 gratitude, p11–p15 Life DNA, p16–p17 pillars with 90-day rating history, p18 bank zone, p20 branding, p22–29 unpacking, p30–45 mentoring, and per session p46 session focus plan, p47 reflection, p48 return to coach (PDF download / share sheet only). commitments (the checklist) and role sheets are their own sections, not the home screen. this week, progress, settings and sessions sit under the workbook list.

## preview on the box
    cd /workspace/empire-builder/app/empire-playbook && python3 -m http.server 8787 --bind 127.0.0.1
    open http://127.0.0.1:8787/index.html

## go live (needs James)
1. create a NEW Supabase project, e.g. "empire-playbook", ap-southeast-2, in org EVA (pro plan). quoted cost: **US$10/month**. don't touch "Playbook" (spmhgyafadwvtxdosahk).
2. run `supabase/schema.sql` (SQL editor or MCP execute_sql). then run advisors.
3. Auth > URL configuration: set the Site URL + redirect URL to the hosted URL. email provider on. after James's first sign-in, turn OFF "allow new users to sign up" (RLS already blocks any other email).
4. `cp config.example.js config.js`, then fill in supabaseUrl + the **publishable** key. never the secret/service_role key. config.js is gitignored.
5. host the folder (any static host): Netlify Drop / Vercel / Cloudflare Pages (James drags the folder in), or a GitHub Pages repo. open it on the phone, then share > Add to Home Screen.
6. first sign-in seeds session 1 (30 Nov), session 2 (Tue 8 Dec 12:00 PHT / 3pm AEDT), the p48 due date (Mon 7 Dec 12:00 PHT), and the 12 call-01 commitments.

## status 30 Nov 2026, 5:40pm PHT
- supabase create_project was BLOCKED: "overdue invoices in the organization(s) EffortlessVA". James settles the invoice in the Supabase dashboard (org EVA > billing > invoices), then rerun step 1. cost US$10/mo already approved.
- github pages is BLOCKED: no repo `James-EVA/empire-playbook` exists, Cursor can't create GitHub repos, and the box has no push access. James creates an empty repo (public, or private if his GitHub plan allows Pages on private repos), then the folder gets pushed. `.github/workflows/pages.yml` is ready (Settings > Pages > Source: GitHub Actions).
- on first synced sign-in, data typed in local mode on that device is moved up instead of re-seeding.

## status 30 Nov 2026, ~6:10pm PHT
- supabase project `empire-playbook` ref ebifpcndvphlyjinnyto (ap-southeast-2, org EVA) is ACTIVE_HEALTHY. schema.sql + restrict-signups.sql applied. security advisor: 0 lints.
- config.js now holds the project URL + publishable key. it is NOT gitignored any more because Pages needs it, and the publishable key is browser-safe.
- repo James-EVA/empire-playbook: missing / not visible to Cursor's GitHub app. nothing pushed.
