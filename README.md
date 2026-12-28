# Waypoint

**Waypoint finds jobs that fit your resume, helps you apply, and keeps track of every application in one place.**

### 👉 Open it: https://waypoint-tanish.vercel.app

It is free to use, and you sign in with your Google account.

**In this manual**

1. [What you need](#1-what-you-need)
2. [Set it up](#2-set-it-up)
3. [Use it every day](#3-use-it-every-day)
4. [Update the Helper](#4-update-the-helper)
5. [If something does not work](#5-if-something-does-not-work)
6. [Your data](#6-your-data)
7. [For developers](#7-for-developers)

---

## 1. What you need

- **A Google account** to sign in.
- **Your resume** as a PDF, Word (DOCX) or text file. A job title is enough to start.
- **Google Chrome on a computer** to connect your job boards. On a phone you can sign in and read your jobs, but you cannot add the Helper there.
- **Your own accounts** on the boards that you want to connect.

| Boards | How they work |
| --- | --- |
| Naukri, Foundit, Instahyre, Hirist, IIM Jobs | You connect them with your own account, through Waypoint Helper |
| Himalayas, We Work Remotely, Remote OK, Jobicy, Real Work From Anywhere, Hacker News | They work at once, without an account |
| 67 company career pages | They work at once, without an account |

---

## 2. Set it up

### Step 1: Sign in

Open https://waypoint-tanish.vercel.app, press **Get started** and then **Continue with Google**.

<img src="docs/images/1-sign-in.png" width="640" alt="The sign-in page with the Continue with Google button">

### Step 2: Add your resume

Press **Add your resume** and choose your file. Waypoint fills in your profile from it. Check the details and save them.

No resume at hand? Press **I have no resume at hand** and enter the job title you want.

<img src="docs/images/2-first-page.png" width="640" alt="The first page with the Add your resume button">

Your first jobs now arrive from the boards that need no account.

### Step 3: Download Waypoint Helper

The Helper is a small Chrome extension. It brings in the jobs from the boards where you have an account, and it applies for you when you ask it to.

1. Open **Boards** in Waypoint and press **Download Helper**.
2. Unzip the file. On a Mac, double-click it. On Windows, right-click it and choose **Extract All**.
3. Put the folder somewhere you will keep it, for example in Documents. **Do not delete or move it later.** Chrome uses the Helper from there.

<img src="docs/images/3-download-helper.png" width="640" alt="The card on the Boards page with the Download Helper button and the three steps">

### Step 4: Add the Helper to Chrome

1. Open a new tab, type `chrome://extensions` in the address bar and press Enter.
2. Switch on **Developer mode** at the top right.
3. Press **Load unpacked** at the top left.
4. Choose the unzipped folder, the one that has `manifest.json` in it.
5. Go back to the **Boards** page in Waypoint. It notices the Helper by itself.

### Step 5: Connect your job boards

1. On **Boards**, press **Connect** next to a board that you use.
2. The first time, Chrome needs your permission for each board. Click the puzzle piece at the top right of Chrome, choose **Waypoint Application Helper**, press **Connect** next to the board and then **Allow**.
3. Sign in to the board if it asks. The Helper does the rest.

<img src="docs/images/allow-board.png" width="420" alt="The Allow Naukri once dialog with its three steps">

When it worked, the board says **Connected**:

<img src="docs/images/4-boards.png" width="640" alt="The Boards page with five connected boards">

---

## 3. Use it every day

**See new jobs.** Your best matches are on **Home**, newest first. All of them are under **Jobs**. Press **Get new jobs** to look again at once. While Chrome is open, the Helper checks your boards about every hour.

<img src="docs/images/5-home.png" width="640" alt="The Home page with the best matches">

**Understand the score.** Open a job and choose **How this score is made**. 75% and above is a strong match.

**Apply.** Open a job:

- **Apply for me:** the Helper opens that one job in your Chrome and applies with your account. If the form asks something that Waypoint does not know, the question appears on **Home** and in **Applications**. Answer it there, and the Helper continues.
- **Apply on site:** the employer has their own form. Waypoint opens it, and you fill it in yourself.

Waypoint never applies on its own. It applies only to jobs for which you press the button.

**Follow your applications.** **Applications** shows every job you applied to and what happens next. If you applied on a board yourself, press **Find jobs I applied to**. For any other website, use **Add one you sent**.

<img src="docs/images/6-applications.png" width="640" alt="The Applications page with one sent application">

> **Good to know:** **Sent** means that the board confirmed it. **Check if sent** means that Waypoint is not sure yet. It looks again by itself, and it does not send the application a second time.

**Jobs disappear after 15 days.** Jobs that you saved or applied to always stay.

---

## 4. Update the Helper

Waypoint tells you on **Boards** when there is a new version.

1. Press **Download Helper** and unzip the file.
2. Copy the new files into your old Helper folder and replace the old ones.
3. Keep Chrome and Waypoint open. The Helper restarts by itself after a few minutes, or press the reload arrow on its card in `chrome://extensions`.

Your boards stay connected. Do not add a second copy of the Helper.

---

## 5. If something does not work

| What you see | What to do |
| --- | --- |
| Google says the app is not available to you | Tell the person who gave you this link |
| Chrome does not accept the folder | Choose the folder that has `manifest.json` in it. Some unzip programs put one folder inside another |
| Waypoint does not notice the Helper | Reload the page. Check in `chrome://extensions` that the Helper and **Developer mode** are switched on |
| A board does not connect | Open that board in the same Chrome, sign in there, and press **Connect** again |
| "Move … to this account?" | Another Waypoint account already uses this board in this Chrome. Use a separate Chrome profile for each person |
| No new jobs | Check the job titles under **Profile → Jobs you want**. Use simple titles such as "Marketing Manager" |
| Nothing comes in from my boards | Chrome must be open on your computer. The Helper cannot work while it is closed |
| I only have a phone | Sign in and use Waypoint there. Connect your boards once on a computer, and their jobs show up on the phone too |

---

## 6. Your data

- Waypoint never sees your board passwords. They stay in your Chrome.
- Other people who use Waypoint cannot see your profile, jobs or applications.
- Your resume goes to an employer only when you press the button to apply.
- Some job boards do not like automatic tools. Read their rules, and decide yourself which boards you connect.
- To leave, press the round button with your initial at the top right, then **Account → Delete my account**. You can download a copy of your data first.

The full text is on the [privacy page](https://waypoint-tanish.vercel.app/privacy).

---

## 7. For developers

| File | What is in it |
| --- | --- |
| [docs/TECHNICAL.md](docs/TECHNICAL.md) | How the code fits together, how to run it on your computer, and the tests |
| [PROJECT-GUIDE.md](PROJECT-GUIDE.md) | The whole project explained in easy words |
| [deploy/SERVER-GUIDE.md](deploy/SERVER-GUIDE.md) | How to set up your own server |

To try it on your own computer with Node.js 24 or later:

```sh
npm ci
npm run dev
```

Then open http://127.0.0.1:4317/.
