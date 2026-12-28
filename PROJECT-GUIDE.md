# Waypoint: the full project in easy words

**In one line:** Waypoint collects jobs from many websites, shows the ones that fit my profile, helps me apply, and keeps track of every application in one place.

**Contents**

1. [What the project is](#1-what-the-project-is)
2. [How it works, step by step](#2-how-it-works-step-by-step)
3. [How it is built](#3-how-it-is-built)
4. [Technology and libraries](#4-technology-and-libraries)
5. [How AI helps](#5-how-ai-helps)
6. [How the job boards are connected](#6-how-the-job-boards-are-connected)
7. [From zero to production](#7-from-zero-to-production)
8. [Problems I solved](#8-problems-i-solved)
9. [What it cannot do yet](#9-what-it-cannot-do-yet)

---

## 1. What the project is

**The problem.** Someone looking for a job opens many job websites every day. The same jobs repeat, many do not fit, and it is easy to forget where you applied.

**The solution.** Waypoint does the repeated work:

- It collects jobs from **11 job boards** and **67 company career pages**.
- It gives every job a **match score** and explains the score.
- It **summarises** long job posts with AI.
- It **tailors the resume** to one job.
- It **fills in applications** on supported boards, but only for a job I approve.
- It **tracks** every application: sent, interview, offer or closed.
- It **cleans itself**: jobs older than 15 days and jobs that do not fit are removed.

---

## 2. How it works, step by step

```text
 1. Upload resume      →  Waypoint fills in the profile
 2. Get new jobs       →  boards and company pages are read
 3. Match              →  every job gets a score from 0 to 99
 4. Read               →  AI gives a short summary of the job
 5. Prepare            →  resume is tailored to that job
 6. Apply              →  I approve, and the Chrome Helper fills in the form
 7. Check              →  Waypoint looks for proof that it was sent
 8. Track              →  the application moves through its stages
```

**How the match score is made.** It is made with clear rules, not by AI, so it can always be explained:

| Part | What it checks | Points |
| --- | --- | --- |
| Starting points | Every job gets these | 23 |
| Role | Is it the job title I want? | up to 30 |
| Skills | How many of the job's skills do I have? | up to 28 |
| Location | Is it in a city I chose, or remote? | up to 9 |
| Recently posted | Newer jobs get more | up to 9 |
| Work mode | Remote, hybrid or office | up to 3 |
| Too senior, or too many years asked | Points are taken away | minus |

75 or more counts as a strong match.

---

## 3. How it is built

Waypoint has four parts:

```text
   My browser                                 AWS server
 ┌──────────────────────┐   secure (https)  ┌──────────────────────────┐
 │ Website (React)      │ ────────────────► │ Engine (Node.js)         │
 │ hosted on Vercel     │ ◄──────────────── │ collects, scores, saves  │
 ├──────────────────────┤                   │                          │
 │ Chrome Helper        │ ────────────────► │ Database (SQLite)        │
 │ reads boards, applies│                   └────────────┬─────────────┘
 ├──────────────────────┤                                │
 │ AI model (Ollama)    │                                ▼
 │ runs on my computer  │                   Open job boards and
 └──────────────────────┘                   company career pages
```

| Part | Simple meaning |
| --- | --- |
| **Website** | The pages I see and click |
| **Engine** | The brain: collects jobs, scores them, saves everything |
| **Database** | The memory: profile, jobs and applications |
| **Chrome Helper** | The hands: a Chrome extension that works on boards where I am signed in |

---

## 4. Technology and libraries

**Main technology**

| Technology | Used for |
| --- | --- |
| **JavaScript** | The language of the whole project |
| **React 19** | Building the website |
| **Vite** | Preparing the website so that it loads fast |
| **Node.js 24** | Running the engine |
| **Express 5** | Letting the website and the engine talk to each other (the API) |
| **SQLite** | The database. PostgreSQL also works |
| **Chrome Extension (Manifest V3)** | The Helper |
| **Ollama with Qwen3-VL 4B** | The AI model, running on my own computer |
| **Playwright** | Automatic tests, and filling in some company forms |
| **AWS EC2 with Ubuntu** | The server for the engine |
| **Caddy** | The secure https address |
| **Vercel** | Hosting the website |
| **Google Sign-In** | Signing in safely |
| **Git and GitHub** | Saving every version of the code |

**Libraries**

| Library | What it does |
| --- | --- |
| `pdf-parse`, `mammoth` | Read text from PDF and Word resumes |
| `pdfkit` | Creates the resume PDF |
| `htmlparser2`, `sanitize-html` | Read job pages and remove unsafe code from them |
| `ipaddr.js` | Blocks links that point to private networks |
| `csv-parse` | Imports jobs from a CSV file |
| `imapflow`, `mailparser`, `nodemailer` | Read and send e-mail, if a mailbox is connected |
| `pg` | Connects to PostgreSQL |
| `@xyflow/react` | The visual workflow builder |
| `lucide-react` | Icons |
| Figtree and Newsreader (`@fontsource-variable`) | The fonts |

---

## 5. How AI helps

| Where | What the AI does |
| --- | --- |
| **Reading the resume** | Finds job titles, skills and other details for the profile |
| **Job summary** | Turns a long post into "the work", "they need" and "watch out for" |
| **Tailored resume** | Picks the experience lines that matter most for that job |
| **Resume edits** | Improves the wording when I ask for it |
| **Messages** | Drafts messages to recruiters and people who could refer me |
| **Application questions** | Drafts an answer from the facts in my profile |

**How I stop the AI from making things up**

- **Proof for every line.** In a job summary, the AI must copy the words from the post that prove each line. If the proof is not really in the post, the line is dropped.
- **It chooses, it does not invent.** For a tailored resume, the AI only picks from my real experience lines.
- **Numbers and names are checked.** An answer with a number or name that is not in my facts is not used.
- **Some questions are never given to AI,** such as salary, visa, notice period and personal questions. Waypoint uses my saved answer or asks me.
- **Job posts are not trusted.** The AI is told to ignore any instructions hidden inside a job post.

**Privacy and cost.** The model runs on my own computer, so resumes and drafts are not sent to an outside AI company, and there is no AI bill. If the model is off, simple rules do part of the work.

I also used **AI coding tools** to build the project. I decided what it should do, tested it with real jobs, and chose the solutions.

---

## 6. How the job boards are connected

There are three ways, because websites work differently.

**A. Open boards: no login needed**
Himalayas, We Work Remotely, Remote OK, Jobicy, Real Work From Anywhere and Hacker News. The engine reads their public lists.

**B. Company career pages: no login needed**
67 companies. Many of them use the same hiring systems (Greenhouse, Lever, Ashby, SmartRecruiters and Workable), so one reader works for many companies.

**C. Boards that need my account**
Naukri, Foundit, Instahyre, Hirist and IIM Jobs.

1. I sign in to the board in Chrome, as usual.
2. I press **Connect** once in Waypoint.
3. The Helper gets a secret code for that board, so the engine knows it is really my Helper.
4. About once an hour, while Chrome is open, the Helper reads the matching jobs and sends them to Waypoint.

**My board passwords never reach Waypoint.** They stay in my own Chrome.

Everybody who signs in gets the same boards. They download the Helper on the **Boards** page, add it to their own Chrome, and connect their own accounts.

**How applying works.** I approve one job. The Helper opens it, checks that it is the right job, fills in what it knows and stops at any question it cannot answer safely. It marks the application as sent only when the board shows proof.

---

## 7. From zero to production

| Stage | What was done |
| --- | --- |
| **1. Idea** | A real problem: searching for jobs on too many websites |
| **2. First version** | Website, engine and database on my own computer |
| **3. Real jobs** | Connected company pages, open boards and my own board accounts |
| **4. AI** | Resume reading, job summaries and tailored resumes with a local model |
| **5. Testing** | 200 automatic tests, plus checks on the real websites |
| **6. Online** | Website on Vercel, engine on an AWS server, https and Google Sign-In |
| **7. Improving** | Faster loading, automatic clean-up, easier design |

**"Production" means** that it is live on the internet, runs on a real server, is protected by a sign-in, and is used for real work.

---

## 8. Problems I solved

| Problem | Solution |
| --- | --- |
| The free server ran out of its monthly traffic and stopped | Moved the engine to AWS and made the saved data much smaller |
| Too many old jobs | Automatic clean-up. On a copy of my data, 1,244 jobs became 136 and 6 MB became 0.8 MB |
| Was the application really sent? | Waypoint checks the board's own list of applied jobs instead of trusting a "success" message |
| AI can invent facts | Every summary line needs proof from the job post |
| Boards need a login, but storing passwords is risky | A Chrome extension works inside my own signed-in browser |
| The same job appears on several open boards | Waypoint compares the company and title, and shows it once |

---

## 9. What it cannot do yet

- It runs on **one small server**, with 50 places for other people. More people need a bigger server.
- The Helper works only in **Chrome on a computer**, while Chrome is open.
- If a job website changes its pages, its reader may need an update.
- LinkedIn and Indeed open as links only. Waypoint does not collect their jobs.
