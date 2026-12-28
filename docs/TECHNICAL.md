# Waypoint: technical notes

How to use Waypoint is in the [README](../README.md). This file is for whoever changes or runs the code.

Waypoint is a private job search workspace. It has one owner, who can let other people in with their own Google accounts. It collects jobs from five Indian job boards, about 70 public job lists and career pages, ranks them against your profile, and helps you apply from your own Chrome profile.

- **Site:** https://waypoint-tanish.vercel.app

## How it fits together

| Part | Runs on | Does |
| --- | --- | --- |
| Interface (`src/`) | Vercel | React 19 and Vite |
| Engine (`server/`) | The owner's AWS server ([deploy/SERVER-GUIDE.md](../deploy/SERVER-GUIDE.md)) | Express 5 API, matching, workspace storage |
| Database | SQLite on that server, or Postgres | One workspace row and the original résumé PDF |
| Waypoint Helper (`extension/`) | Your Chrome profile | Reads boards you are signed in to and fills applications |

Your board passwords and cookies stay in Chrome. The Helper works only while Chrome is running. Job summaries, message drafts and written answers use Ollama on your Mac when it is running.

The owner signs in with the Google account that they linked under Account. Somebody who is not signed in first sees the welcome page (`src/welcome.jsx`), with a short film of Waypoint (`src/welcome-demo.jsx`); **Get started** leads to `/signin`, which shows only Google. `/welcome` shows the page to everybody. The access key is a spare for the owner, on `/owner`. Do not share the key.

Other people can sign in with Google once the owner opens Waypoint under **Account → Other people**. It is closed by default and only works on a server with its own SQLite database. How it is kept apart:

- `server/person.mjs` knows whose request is running. `server/store.mjs` reads and saves only that person's workspace. Online there is no default: code that does not say whose data it wants gets an error.
- The owner's workspace and everybody else's are in different tables. `server/people.mjs` holds the accounts, the limit on places, deleting an account and the daily backup.
- Other people get the same job boards and the same Helper as the owner, with their own board accounts. One Chrome profile brings a board to one Waypoint account at a time.
- Other people can only use the routes in `guestRoutes` (`server/index.mjs`). A new route is closed to them until it is added there.
- `server/shared-pages.mjs` keeps public job pages for up to an hour, so a board is read once and not once for each person.
- `tests/several-people.spec.mjs` checks all of this against the real engine.
- The website shows them a shorter menu. `ownerPages` in `src/main.jsx` lists the pages that only the owner gets.

## Run it locally

Use Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4317/. Without `DATABASE_URL`, the workspace is a local file in `data/`. On macOS, **Start Waypoint.command** installs, builds and opens the app.

## Connect and apply

### Use the Chrome profile you already sign in with

1. In **Boards**, download Waypoint Helper and unzip it to a folder you will keep.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and select that folder.
3. Choose **Connect** next to a board, in Waypoint or in the Helper's toolbar popup, and approve Chrome's site permission. After you sign in to the board, the Helper finishes linking it.
4. In **Jobs**, press **Get new jobs**. It checks your connected boards, the six remote boards and the company pages. The report shows, for each board, how many listings were read, how many are new and how many fit your profile. Jobicy allows one check an hour, so the report may name the next time instead.

**To update the Helper,** replace the files in the same folder, `manifest.json` last. From 2.4.0 it notices the new version and restarts itself within a few minutes, as long as Developer mode stays on. Older versions need Reload on their card in `chrome://extensions`. Do not load a second copy: Chrome ties the connections to the folder.

The Helper checks connected boards about once an hour in temporary background tabs. It reads the recommendations page and searches for your target roles at your saved experience level, up to eight pages per board. A board can list far more jobs than those pages show. One sync adds at most 70 new listings, the most relevant first, and the next sync continues.

**Apply for me** opens the one posting you approved in a background tab, checks that the title matches, fills in facts from your profile and pauses for anything it cannot answer safely. Questions appear on **Home** and in **Applications**. An application counts as sent only when the board shows a confirmation for that job. Otherwise Waypoint looks at the posting and the board’s own list again, at once, several times in the first ten minutes, and up to an hour later. Until that settles it, the application is marked **Check if sent** and is not sent again.

**Jobs you applied to yourself** show up as well. The Helper reads each board's own list of applied jobs after every check and when you come back from a board. **Applications → Find jobs I applied to** does it at once. For an employer's own website nobody but you can tell, so Waypoint asks whether you finished. **Add one you sent** records an application from any other site, such as LinkedIn.

### Where jobs come from

- **Your boards:** Naukri, Foundit, Instahyre, Hirist and IIM Jobs, through the Helper.
- **Remote and freelance boards, without a sign-in:** [Himalayas](https://himalayas.app/), [We Work Remotely](https://weworkremotely.com/), [Remote OK](https://remoteok.com/), [Jobicy](https://jobicy.com/), [Real Work From Anywhere](https://www.realworkfromanywhere.com/) and the monthly hiring thread on Hacker News. These boards let other apps read their lists. Every job names its board and links to the posting there. Each board has its own card on **Boards**, where you can switch it off.
- **Company career pages:** 67 employers on Greenhouse, Lever, Ashby, SmartRecruiters, Workable and their own sites. **More → Integrations** switches them on or off.
- **By link only:** LinkedIn, Indeed, Glassdoor, Wellfound, Cutshort, Y Combinator, Upwork, Freelancer, Contra, Toptal, Braintrust, micro1, Turing, Arc, Uplers and Crossover. **Boards → Search these too** opens them, filled in with your roles where the site allows it.

### Worldwide, US and freelance jobs

**Jobs** has a tab for each kind. **Worldwide** shows remote jobs that are open to people in India. **US remote** shows remote jobs meant for people in the US. **Freelance** shows contract, freelance and temporary work. Jobs from other countries are left out.

A US-only job never counts as a strong match, because many of these employers need somebody who lives there. It scores at most 69%, and at most 49% when the posting asks for the right to work in the US. Jobs that need US citizenship or a security clearance are left out. A switch on **Boards** turns US jobs off.

### How the match score works

Open a job and choose **How this score is made** to see the points for role, skills, location, work mode and recency, and what was taken off for seniority or missing experience. 75% and above counts as a strong match. A job that asks for at least two more years than your profile lists cannot score above 74%. A senior or lead role that doesn’t state its years is capped the same way while you have under three years. Internships are left out of **For you** once you have a year of work, unless one of your target roles is an internship.

### Use Waypoint’s separate browser (local installation)

A local installation can also keep board sessions in its own Chrome window.

1. In **Boards**, choose **Connect** next to your board. Waypoint opens it in its own window.
2. Sign in on the board in Waypoint’s Chrome window. Complete any password, OTP, or verification step there. Open your board profile or applications page if requested, then return to Waypoint. The board will display **Connected** once Waypoint sees a signed-in candidate page.
3. After connection, Waypoint syncs the board’s recommendations or search results, then checks hourly while running. **Check now** refreshes a board immediately. To follow a different search, open its results in the Waypoint Chrome window and choose **More → Use the open results page**. An expired sign-in pauses work until you reconnect. Previously imported jobs remain available.
4. To add a listing immediately, open it in Waypoint’s Chrome window and use **More → Add the open job** for that board. A listing can also be added by URL. Greenhouse and Ashby employer feeds provide a live starting list.
5. Select **Apply for me** on a supported job to authorize that single application. Employer forms use your saved original PDF by default, or a resume already selected for that job. Candidate boards use their active profile and resume. **Apply on site** opens listings that require an external form.
6. The browser fills supported fields and pauses for sign-in, verification, unsupported consent, and unanswered questions. Follow the application’s activity and look for an employer confirmation. If a submit action produces an ambiguous result, check the original site before reopening the attempt.
7. **Select several** can queue multiple roles or apply to up to five supported selections after a single approval. The run starts with the strongest match and reports each result separately.

The browser adapters cover supported direct Naukri, Workday, and Ashby forms, with a Greenhouse candidate-form path and native apply controls for Foundit, Instahyre, Hirist, and IIM Jobs. Forms vary by site and employer. Candidate accounts, CAPTCHA or email-code entry, and any unrecognized form steps can require you to continue in Chrome. Employer-issued Ashby or Greenhouse API keys are optional and scoped to the configured employer board.

## Local AI

The hosted site uses **Ollama** on your Mac through the Helper, and picks the best model you have installed (`ollama pull qwen3-vl:4b-instruct` is a good one). Ollama only answers extensions on its allowed list, so add `chrome-extension://<the Helper’s ID>` to `OLLAMA_ORIGINS` and restart it.

A local server also detects **Qwen3.5-4B 4-bit via Apple MLX**. Start it with **Start Local AI.command** or run the script from a terminal. It needs Apple Silicon and `uv`, and downloads model weights on the first run. If MLX is offline, Waypoint checks for the configured local Ollama model. Job ranking and resume preparation also have deterministic local fallbacks.

Open **More → Integrations → Check model** to see the active model. To choose another compatible endpoint, copy `.env.example` to `.env` and set `WAYPOINT_MODEL_URL`, `WAYPOINT_MODEL`, and the optional `WAYPOINT_MODEL_KEY`, then restart. Use a loopback model URL for on-device inference.

## Tools and optional services

- **Jobs and matching.** **For you**, **Worldwide**, **US remote** and **Freelance** start with the newest jobs that score 60 or more against your profile. Jobs without a posting date follow, and the less close ones come last under their own heading. **Best match first** stays a choice. Filter by location, role, experience, and posting windows from one hour to eight days. Date-only listings stay out of the hourly windows. Unverified dates stay out of the fresh feed. The job detail shows the original link, source, profile alignment, and gaps. Add live public employer boards or authorized RSS, Atom or JSON feeds in Integrations. Jobs also supports CSV import. Connected mailbox alerts can supply direct job links for review and import.
- **Resume studio.** Import a PDF, DOCX, TXT or Markdown master resume from Profile. Create role-specific versions, check ATS keyword and formatting heuristics, review edits, and download a PDF.
- **Recruiter inbox.** Connect Gmail or Outlook with a registered OAuth app, or use a dedicated TLS IMAP and SMTP mailbox. Recruiter replies are linked to applications where identifiable. Inbox also supports manually logged messages.
- **Referrals and outreach.** Add contacts manually or by CSV, or configure the optional public search and work-email providers listed in `.env.example`. Waypoint can draft referral requests and editable sequences. Review drafts before sending from your connected mailbox. Reply, bounce, and opt-out detection stops follow-ups.
- **WhatsApp.** An optional official Cloud API sender can deliver a job digest and activity. With the signed webhook and approved account configured, replies can add a role to the review queue or save an answer to an existing screening question. Provider charges may apply. The dedicated webhook listener can be forwarded separately from the private workspace.
- **Workflows.** Use the step list or visual canvas, add conditions, schedule a run locally, and replay the recorded steps. Workflows prepare drafts and queue applications. Browser submission requires approval of the specific roles.

Provider references are available in the [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html), [Ashby public posting API](https://developers.ashbyhq.com/docs/public-job-posting-api), [Google OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server), [Microsoft Graph mail docs](https://learn.microsoft.com/en-us/graph/api/user-sendmail), and [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).

## Tests

```sh
npm test                # one after another
npm run test:parallel   # the same tests in three isolated groups
npm run build
```

Tests use their own in-memory workspace, never your `data/` folder or the cloud database, and never apply to a real job. Board pages are fixtures copied from the structure of the live sites. One test loads the real Helper in Chromium and is skipped if no Chromium build is installed (`npx playwright install chromium`).

Fixtures cannot prove that a live board still looks the same, or that an employer accepted an application. Check those with a signed-in refresh, and with a job you really want to apply for.
