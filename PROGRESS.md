# HireSorted: what's built so far

Last updated: 1 Jan 2027

HireSorted is a web app for HR teams at small and mid-size companies. HR connects the inbox where CVs arrive, imports the CVs for one job, and gets a ranked shortlist in which every score points to the line in the CV that proves it. The AI ranks and drafts; HR makes every decision. The full requirements are in [PLAN.md](PLAN.md), and the working rules are in [CLAUDE.md](CLAUDE.md).

This file records everything built so far, screen by screen, with the exact words used on buttons and messages.

## Contents

1. [Where the project is](#where-the-project-is)
2. [How to try it](#how-to-try-it)
3. [Screens at a glance](#screens-at-a-glance)
4. [Part 1: Home page, signing up and workspace setup](#part-1-home-page-signing-up-and-workspace-setup)
5. [Part 2: Moving around the app, Dashboard and Jobs](#part-2-moving-around-the-app-dashboard-and-jobs)
6. [Part 3: Inbox and All CVs](#part-3-inbox-and-all-cvs)
7. [Part 4: AI screening, Candidates and Emails](#part-4-ai-screening-candidates-and-emails)
8. [Part 5: Settings](#part-5-settings)
9. [Part 6: Look and feel, building blocks, test data and technology](#part-6-look-and-feel-building-blocks-test-data-and-technology)
10. [Known gaps found while writing this](#known-gaps-found-while-writing-this)
11. [Testing done](#testing-done)
12. [Supabase](#supabase)
13. [Step 3: Database and login](#step-3-database-and-login)
14. [Login fix and new password rules](#login-fix-and-new-password-rules)
15. [Step 4: Jobs](#step-4-jobs)
16. [Step 5A: Connecting the inbox and real emails](#step-5a-connecting-the-inbox-and-real-emails)
17. [Step 5B: Importing and uploading CVs](#step-5b-importing-and-uploading-cvs)
18. [Step 6A: The AI key and reading CVs](#step-6a-the-ai-key-and-reading-cvs)
19. [Step 6B: Scoring CVs for each job](#step-6b-scoring-cvs-for-each-job)
20. [Not built yet](#not-built-yet)
21. [Project history](#project-history)

## Where the project is

**Step 1 of 10, Design, is done.** Every screen in the plan is built and works in the browser, on phones, tablets and laptops, using an invented company (Chenab Logistics), an invented HR person (Ayesha Siddiqui) and invented candidates with Pakistani names. Nothing is connected to real services yet. That comes in steps 2 to 10 (see [Not built yet](#not-built-yet)).

**Step 2 of 10, Supabase setup, is done.** The online Supabase project now has the database: 15 tables with their access rules, the encrypted inbox password and AI key, and a private storage bucket for CV files. A test with two invented companies passed all 40 checks on the online project, and Supabase's security advisor found no errors or warnings. The app has its two Supabase connections and a check page, but the screens still use the invented data in the browser: they start using the database in step 3. See [Supabase](#supabase).

**Step 3 of 10, Database and login, is done.** Accounts are real now. People sign up with their name and email, then type a 6-digit code from the email and choose a password, log in, log out, and reset a forgotten password from a link. Each person sets up one workspace, saved in the database, and Settings saves the name, the company details, how long to keep CVs and a new password, and deletes the workspace. Every app page and action checks on the server who is signed in. A new workspace starts empty: the other screens (jobs, inbox, CVs, screening, candidates, emails) aren't connected yet, so in development a switch fills them with the invented data. A test with two invented companies passed, and the test accounts were deleted afterwards. After step 3, a sign-up weakness was fixed and stronger password rules were added: see [Login fix and new password rules](#login-fix-and-new-password-rules). See also [Step 3: Database and login](#step-3-database-and-login).

**Step 4 of 10, Jobs, is done.** Jobs are saved in the database: add, edit, close, reopen and delete. The server checks the person, the workspace and every field. A job and its requirements are saved together or not at all. The Dashboard and the job lists on the other screens show the real jobs. Two invented companies couldn't see, change or delete each other's jobs, and the test accounts were deleted afterwards. See [Step 4: Jobs](#step-4-jobs).

**Step 5A, the first half of step 5 of 10, is done.** A company inbox can be connected for real, in workspace setup and in Settings, and the Inbox lists its real job applications, matched to the open jobs. The mailbox is only read. Other emails are never saved. See [Step 5A](#step-5a-connecting-the-inbox-and-real-emails).

**Step 5B, the second half, is done, so step 5 of 10 is complete.** CVs are imported from the inbox and uploaded for real, without AI. All CVs, Jobs and the Dashboard show real people. In the live app importing and uploading stay switched off until a virus scanner is connected (step 9). See [Step 5B](#step-5b-importing-and-uploading-cvs).

**Step 6A, the first half of step 6 of 10, is done.** An admin can save the company's own AI key (OpenAI, Claude or Gemini), and each CV is then read once: name, email, phone, city, jobs, education and skills. Our own code counts the years of experience. See [Step 6A](#step-6a-the-ai-key-and-reading-cvs).

**Step 6B, the second half of step 6 of 10, is done.** Everyone in an open job is checked against its requirements. The AI answers met, partly met or missing, with the line from the CV that proves it, and our own code works out the score, the label and the relevant experience. Draft with AI for jobs is real too. See [Step 6B](#step-6b-scoring-cvs-for-each-job).

### What works now

- Real accounts: sign up with a 6-digit code, log in, log out, forgot password and choosing a new password (see [Step 3](#step-3-database-and-login)).
- Workspace setup, saved in the database: one workspace per person.
- In Settings: your name, the company details, how long to keep CVs, changing your password and deleting the workspace, all saved in the database.
- Jobs, saved in the database: add, edit, close, reopen and delete, with the real jobs on the Dashboard and in the job lists of the other screens (see [Step 4](#step-4-jobs)).
- Connecting the company inbox, changing its app password, testing it and disconnecting it, and an Inbox with its real job applications (see [Step 5A](#step-5a-connecting-the-inbox-and-real-emails)).
- Importing CVs from the inbox and uploading them, with private files, one person for each email address, and "Possible duplicate" (see [Step 5B](#step-5b-importing-and-uploading-cvs)). On your own computer it works now. The live app needs a virus scanner first.
- All CVs with the real people: search, every filter, opening files, adding someone to a job, and deleting people for good.
- The AI key: test, save, change and remove it, for admins only. With a key, CVs are read and the Experience, City, Education and Skill filters work (see [Step 6A](#step-6a-the-ai-key-and-reading-cvs)).
- Scoring: the ranked list with proof lines on AI screening, and real scores on the Dashboard, All CVs and Candidates. Draft with AI for jobs (see [Step 6B](#step-6b-scoring-cvs-for-each-job)).
- Every app page is locked: signed-out visitors go to log in, and people without a workspace go to setup.
- Every screen, menu and link, on every screen size.
- Every form, with its checks and error messages.
- Filters, search and sorting, with counts that follow the filters.
- With the invented data on: statuses and decisions, which show up on every screen straight away.
- Windows that ask before anything is deleted, and Undo messages (deleting a job is permanent, so it has no Undo).

### What is pretend for now

| What | What happens now |
| --- | --- |
| Changing a status, notes, and Emails | Not connected yet (steps 7 and 8). AI screening and Candidates show real people with their scores and statuses, but a status can't be changed yet. In development, the "Invented data" switch fills these screens with the invented company's data. |
| Change email and two-step sign-in | Shown in Settings as "Coming later". Two-step sign-in is needed before launch (step 9). |
| Checking files for viruses | There is no scanner yet. Files say "Not scanned yet" and are never called clean. The live app keeps Import, Upload and files without a scan locked until one is connected (step 9). |
| Importing and uploading with the invented data on | Pretend, as before: 26 invented emails to careers@example.com, and only the names of the files you choose are used. |
| Scoring with the invented data on | Scores are worked out from invented requirement results, and no AI is called. |
| Draft with AI for jobs with the invented data on | The draft is written from a fixed pattern. No AI is called. |
| Draft with AI for emails | Says "Drafting emails with AI is coming later." With the invented data on, the draft is written from a fixed pattern. |
| Sending emails | The email is added to the Sent list. Nothing is sent. |
| The AI key with the invented data on | Pretend: a key ending in `0000` is turned down and any other well-formed key works. Your real key is never used, and the server refuses to read CVs. |
| Moving emails to Trash | Marked "Coming later" for a real inbox. Nothing in a real mailbox is moved. |
| Remembering | Accounts, workspaces, jobs, the inbox connection, its emails, the people with their CV files what the AI read from them and their requirement results, the AI key (encrypted), and the Settings above are saved in the database. Everything else (and all the invented data) is kept in the browser's memory only, and **resets when the page is reloaded**. |

## How to try it

1. Open a terminal in the project folder and run `npm run dev`.
2. Open http://localhost:3000 in a browser.
3. Click **Sign up** and create an account with an email address you can open. Supabase emails a 6-digit code; type it on the "Check your email" page and choose a password there, then set up the workspace. Connect a test inbox there, or skip it and do it later in Settings.
4. The new workspace is empty. Open **Jobs** and add one: it is saved, and still there after a refresh. To see the other screens with the invented data, turn on **Invented data** at the bottom of the side menu (or of the phone menu). It works only with `npm run dev` and in a demo. Reloading puts the invented data back to how it started.
5. Try **Log out**, **Forgot password?** on the login page, and **Settings**. More checks are listed under [How to check step 3](#how-to-check-step-3), [How to check step 4](#how-to-check-step-4), [How to check step 5A](#how-to-check-step-5a), [How to check step 5B](#how-to-check-step-5b), [How to check step 6A](#how-to-check-step-6a) and [How to check step 6B](#how-to-check-step-6b).

## Screens at a glance

| Address | Screen | What HR does there |
| --- | --- | --- |
| `/` | Home page | Reads what HireSorted does, then logs in or signs up |
| `/login` | Log in | Signs in |
| `/signup` | Create account | Starts an account with a name and email |
| `/verify-email` | Check your email | Types the 6-digit code and chooses a password |
| `/forgot-password` | Reset password | Asks for a reset link |
| `/create-workspace` | Set up your workspace | Adds company details, then connects an inbox or chooses to upload CVs |
| `/dashboard` | Dashboard | Sees open jobs, new CVs and what needs a decision |
| `/jobs` | Jobs | Adds, edits, closes, reopens and deletes jobs |
| `/inbox` | Inbox | Filters emails by job, imports CVs and deletes emails |
| `/cvs` | All CVs | Searches every CV, uploads more, opens a person, adds them to a job, deletes one or many |
| `/screening` | AI screening | Sees one job's candidates, best match first, with the CV lines that prove each score, and decides |
| `/candidates` | Candidates | Works through the status tabs and emails a group |
| `/emails` | Emails | Writes emails from templates or AI drafts, sees what was sent, edits templates |
| `/settings` | Settings | Profile, company, email inbox, AI provider and key, privacy and data |
| any other address | Page not found | Finds the way back |

## Part 1: Home page, signing up and workspace setup

### Home page (/)

The public landing page that explains the product. Browser tab title: "HireSorted: read the best CVs first". Search engine description: "HireSorted brings in the CVs from your inbox, ranks them for each job and highlights the line in every CV that shows why. You make every decision."

Everything on this page is fixed text and pictures. Nothing on it reads from the app's invented data, and the people shown are invented.

#### Skip link

- A "Skip to content" link is hidden until someone presses Tab on the keyboard. It then appears in the top left corner and jumps past the header to the main content.

#### Header

- Stays stuck to the top of the screen while scrolling, so "Log in" is always one click away. Its background is slightly see-through with a blur, and it has a thin line underneath.
- **Logo** on the left: goes back to the top of the home page.
- **Section links** "How it works", "The score", "Fairness" and "Privacy": jump down to those sections (smooth scrolling, unless the device is set to reduce motion; the section heading is not hidden behind the header). Shown only on wide screens (1024 pixels and up).
- **"Log in"** (a quiet text-style button): goes to the login page.
- **"Create account"** (blue button): goes to the sign-up page. Hidden on narrow phones (under 640 pixels), where only "Log in" shows in the header.

#### Hero (top section)

- Big heading: "Read the best CVs first."
- Text: "HireSorted brings in the CVs from your email inbox, ranks them for the job, and highlights the line in each CV that shows why. The AI suggests. You decide."
- Two large buttons:
  - "Create account" (blue): goes to the sign-up page.
  - "See how it works" (white with a border): scrolls down to the "From inbox to shortlist" section.
- A small line with an inbox icon: "Works with Gmail and most company email."

#### Hero picture: a marked-up CV

A picture of how a CV looks in HireSorted. It is only a picture; nothing in it can be clicked.

- **Top strip**: "MERN Stack Developer", then "best match, 1 of 9" in grey, and a small score of 91 "Strong" on the right.
- **The CV** (in the serif font used for words from a CV):
  - Name "Hira Baig", then "Frontend developer, Lahore".
  - "Experience": "Kohsar Tech, Lahore. 2022 to now", with three lines:
    - "Built and maintained a React dashboard used by 40 branch managers."
    - "Wrote REST APIs in Node.js and Express for the online ordering system."
    - "Designed MongoDB collections for 200,000 orders."
  - "Education": "BS Computer Science, 2021".
- **Animation**: when the page opens, the first part of each of the three lines is swept with yellow highlighter, one line after another (starting after about half a second, then roughly every two-thirds of a second). Just after each highlight, a grey margin note slides in next to it with a filled dot: "React met", "Node.js and Express met", "MongoDB met". If the device is set to reduce motion, the highlights and notes simply appear with no animation.
- **Bottom row**: pretend decision buttons "Shortlist" (filled blue), "Pending", "Save" and "Reject" (outlined), with "Your call" on the right. These are drawn only and hidden from screen readers.
- **Caption** under the picture: "How a CV looks in HireSorted. Hira Baig is an invented candidate."

#### Section: "From inbox to shortlist" (How it works)

- Heading "From inbox to shortlist" and text: "Built for HR teams at small and mid-size companies who get more CVs than they can read."
- Four numbered steps ("Step 1" to "Step 4"), each with a thick line above it:

| Step | Title | What it says |
|---|---|---|
| 1 | "Connect your inbox" | Link the inbox where CVs arrive, or upload CVs yourself. HireSorted reads your mail and leaves it as it is, unless you turn on moving emails to Trash. |
| 2 | "Add the job" | List the must-haves and nice-to-haves, or start from an AI draft that you check and edit. Each job gets a short code, such as MERN-01, for the email subject. |
| 3 | "Import the CVs" | Filter the inbox by job. Emails with the title or code are strong matches; vague ones show as possible matches. Someone who applies twice stays one candidate. |
| 4 | "Review and decide" | Candidates come best match first, with the CV lines behind every requirement. Shortlist, keep pending, save for later or reject. |

#### Section: "A score you can check"

- Text: "For every requirement, the AI answers met, partly met or missing, and quotes the line from the CV. HireSorted then works out the score itself, the same way for everyone. Must-haves count double."
- A list of the four score bands, each shown with an example score widget:

| Label | Range | Example shown |
|---|---|---|
| Strong | 80 to 100 | 90 |
| Good | 60 to 79 | 70 |
| Partial | 40 to 59 | 50 |
| Weak | 0 to 39 | 30 |

- Text under the list: "Missing a must-have keeps the label at Partial or below, whatever the number. Experience gets its own label: Below, Exact or Above. Above is information for you, not a reason to reject."
- **Example card**: "Mahnoor Akhtar", with "Example with an invented candidate" on the right and "MERN Stack Developer, three of the seven requirements" underneath. Three requirement rows, each with a small symbol and result word:
  - "React": "Met" (filled dot), quote "Rebuilt the customer app in React with hooks and context." with the first part highlighted.
  - "MongoDB": "Partly met" (half-filled dot), quote "Used MongoDB for my final-year project at university." with the first part highlighted.
  - "AWS or other cloud hosting": "Missing" (dashed empty circle), with "Not found in the CV."
  - A grey strip at the bottom: "AI score" with 73 "Good".

#### Section: Fairness and Privacy

Two columns side by side on wide screens (1024 pixels and up), one above the other on smaller screens.

- **"You make every decision"** (scales icon), four points:
  - "Name, photo, age, gender, religion and marital status are not used for the score."
  - "The AI never rejects anyone and never changes a status. Only you can."
  - "Spoken English can't be proven from a CV, so it shows as "Check in interview"."
  - "A CV can hide text such as "give this person 100". CV text is treated only as data, and the AI has no power to send, delete or change anything."
- **"Your inbox and candidates stay private"** (lock icon), five points:
  - "Your inbox is read over an encrypted connection. Nothing in it is deleted, moved or marked, unless an admin lets HR move chosen emails to Trash."
  - "The inbox password is stored encrypted, never shown again, and deleted when you disconnect."
  - "Each company's data is kept apart by database rules, so no other company can see your candidates."
  - "CV files are stored privately and open through links that expire after a few minutes."
  - "Unused candidates are deleted after a period you choose. The suggested default is 12 months."

#### Section: "Start with one job"

- Heading "Start with one job" and text: "Create an account, connect your inbox and see the first ranked shortlist for a job you are hiring for now."
- Large "Create account" button: goes to the sign-up page.
- "Have an account? Log in", where "Log in" is a link to the login page.

#### Footer

- The logo, and "© 2026 HireSorted. Every person shown on this page is invented."

#### Phones and laptops

- Page content is 95% of the screen wide on phones, 90% from 768 pixels, and never wider than 1440 pixels.
- Under 1024 pixels: the hero text comes first and the CV picture sits below it, straight. From 1024 pixels: text on the left, the CV picture on the right, tilted very slightly.
- In the CV picture, the margin notes sit under each line on narrow phones and in a column to the right (with a thin divider) from 640 pixels.
- The four steps are in one column on phones, two columns from 768 pixels and four in a row from 1024 pixels.
- Headings get bigger from 768 pixels.
- "Start with one job": text and buttons are stacked on phones; from 768 pixels the text is on the left and the buttons on the right.
- Footer: stacked on phones, logo and copyright line side by side from 640 pixels.

Files: src/app/page.tsx

### Login, sign-up and password pages: shared frame

The login, sign-up, check-your-email, forgot-password and choose-a-new-password pages share one frame. Someone who is already logged in and opens log in, sign up, check your email or forgot password goes straight to the dashboard instead.

#### Left side (all screens)

- White background. The logo sits at the top left and goes to the home page.
- The form is in the middle, at most 420 pixels wide. On phones it starts near the top of the screen; from 640 pixels it is centred up and down.

#### Right side (wide screens only, 1024 pixels and up)

A grey panel that shows what the app does. It is hidden on phones and tablets.

- Heading: "Your best matches first, with the proof".
- Text: "Import CVs from your inbox. HireSorted ranks them for each job and highlights the line in every CV that shows why. You make every decision."
- An example card: "MERN Stack Developer" with "Example shortlist" on the right, then three numbered people with small score widgets:

| # | Name | City | Score |
|---|---|---|---|
| 1 | Hira Baig | Lahore | 91 Strong |
| 2 | Usman Qureshi | Islamabad | 86 Strong |
| 3 | Areeba Khalid | Karachi | 77 Good |

- Under the list, a grey box: "React" "Met", and the quote "Built and maintained a React dashboard used by 40 branch managers." with the first part highlighted.
- This panel is fixed text; it does not change.

#### How fields behave on these pages (and on workspace setup)

- Every field has a bold label above it.
- When something is wrong, the field's border turns red and a red message with a warning icon appears underneath it. Screen readers are told the field has a problem and read the message.
- Password boxes have an eye button on the right. Its tooltip and spoken label say "Show password" or "Hide password", and it switches between dots and plain text.
- The forms do not use the browser's own pop-up checks; HireSorted shows its own messages instead.

Files: src/app/(auth)/layout.tsx

### Log in (/login)

Browser tab title: "Log in | HireSorted".

#### What you see

- Heading: "Log in to HireSorted".
- "New here? Create an account", where "Create an account" goes to the sign-up page.
- **Email** field.
- **Password** field (with the show/hide eye button). On the right of the "Password" label is a "Forgot password?" link to the reset-password page.
- A large full-width blue **"Log in"** button.

#### Rules and messages

Checked when "Log in" is pressed:

| Problem | Message |
|---|---|
| Email empty | "Enter your email address." |
| Email not in the form name@company.com | "Enter an email address like name@company.com." |
| Password empty | "Enter your password." |

- The cursor moves to the email box if it has a problem, otherwise to the password box.
- On this page the messages stay until "Log in" is pressed again (they do not disappear while typing).

#### What happens next

- The button greys out and changes to "Logging in…" while the server checks the email and password with Supabase.
- Right: the dashboard opens, or workspace setup if the person hasn't set up a workspace yet.
- Wrong email, wrong password, or an email with no account: one message, always the same, so nobody can find out who has an account: "The email or password is wrong. Check them and try again." Under it, also for everyone: "If you didn’t finish signing up, use “Forgot password?” to choose a password." The password box is emptied.
- The new password rules are not checked here, so people with older passwords can still log in.
- Right password but the email was never confirmed with its code: a new code is sent and the "Check your email" page opens. That earlier password isn't trusted. The person must type the code, their name and a new password.
- Too many tries: "Too many tries. Wait a few minutes and try again." (the same whether or not the account exists).
- Supabase can't be reached: "Something went wrong on our side. Try again in a minute."
- When you leave the page, the password is cleared and the button returns to normal, so they are not there if you come back.

Files: src/app/(auth)/login/page.tsx, src/app/(auth)/login/login-form.tsx

### Create account (/signup)

Browser tab title: "Create account | HireSorted". This is the first of four screens: Create account, then Check your email, then Set up your workspace (2 steps), then the dashboard.

#### What you see

- Heading: "Create your account".
- "Already have an account? Log in", where "Log in" goes to the login page.
- **Full name** field.
- **Work email** field.
- A large full-width blue **"Create account"** button.
- Under the button: "Next, we’ll email you a 6-digit code. You choose your password after that."

#### Rules and messages

Everything is checked when "Create account" is pressed:

| Field | Problem | Message |
|---|---|---|
| Full name | empty (or only spaces) | "Enter your full name." |
| Work email | empty | "Enter your email address." |
| Work email | not in the form name@company.com | "Enter an email address like name@company.com." |
| Full name | over 100 characters | "Use 100 characters or fewer." |

- All problems show at once, and the cursor moves to the first field with a problem (name, then email).
- Each message disappears as soon as you start changing that field.
- Any email address in the right form is accepted; there is no check that it is really a work address.

#### What happens next

- The button greys out and changes to "Creating account…". The server checks everything again, then asks Supabase to create the account. Supabase emails a 6-digit code, and the "Check your email" page opens.
- Sign up asks for no password. Supabase needs one, so the server gives it a long random one that nobody ever sees or keeps.
- The email address and name are kept for an hour in a cookie that only the server can read (`hs_signup`), not in the page address. The name is saved with the account only after the code is accepted.
- An email that already has a confirmed account carries on to "Check your email" just the same, so the page never says who has an account. (No code arrives for it.)
- Too many tries: "Too many tries. Wait a few minutes and try again."
- When you leave the page, the button returns to normal.

Files: src/app/(auth)/signup/page.tsx, src/app/(auth)/signup/signup-form.tsx

### Check your email (/verify-email)

Browser tab title: "Check your email | HireSorted". Reached after pressing "Create account". The code and the password are on the same page, so only someone who can read the email can choose the password.

#### What you see

- Heading: "Check your email".
- Text: "We sent a 6-digit code to **[email]**. Enter it below and choose a password to finish creating your account." The email is the one typed on the sign-up page (read by the server from its cookie), in bold. Long addresses wrap onto the next line.
- If the page is opened without signing up first, or after more than an hour, it says instead: "This page has expired. Sign up again to get a new code. If you already finished signing up, log in instead.", with the buttons **"Sign up again"** and **"Log in"**.
- Label "6-digit code" above **six separate boxes**, one per digit, in a row. Large bold digits, centred.
- Under the boxes, a hint: "You can paste the whole code at once."
- **Full name**, only when this browser doesn't have it from the sign-up page (for example after coming from the log in page).
- **Password** (with the show/hide eye button). Under it, a live checklist of the five password rules. Each rule has a grey circle while not met; as soon as the typed password meets it, the circle becomes a green tick and the text turns dark. Screen readers hear "(done)" or "(not yet)" after each rule.
  - "At least 10 characters"
  - "An uppercase letter (A to Z)"
  - "A lowercase letter (a to z)"
  - "A number"
  - "A special character, such as ! @ # $"
- **Confirm password** (with its own eye button).
- A large full-width blue **"Finish creating account"** button.
- "Didn't get it? Check your spam folder, or send a new code." where "send a new code" is a link-style button.
- A "Use a different email" link, which goes back to the sign-up page.

#### Typing the code

- Phones show the number keypad. The first box can accept the code that the phone offers from the email (one-time code autofill).
- Only digits are taken; letters and other characters are ignored.
- Typing a digit fills the box and moves on to the next one. Typing into a box that already has a digit replaces it.
- **Backspace** clears the current box; if it is already empty, it clears the box before it and moves there.
- **Delete** clears the current box.
- **Left and right arrow keys** move between boxes; **Home** goes to the first box and **End** to the last.
- Clicking or moving into a box selects its digit, so typing replaces it.
- **Pasting**: a whole code (6 or more digits) always fills the boxes from the first one. A shorter paste fills from the box you are in.
- When all six boxes are filled (by typing, pasting or autofill), the cursor moves on to the next field. Nothing is sent until the button is pressed.
- Screen readers hear each box as "Digit 1 of 6", "Digit 2 of 6" and so on.

#### Rules and messages

Checked when "Finish creating account" is pressed:

| Problem | Message |
|---|---|
| All boxes empty | "Enter the 6 digits from the email." |
| Some boxes empty | "Enter all 6 digits. 3 are still empty." (the number changes; with one left it says "1 is still empty.") |
| Full name empty (when asked) | "Enter your full name." |
| Password empty | "Choose a password." |
| Password breaks a rule | "Choose a password that meets all five rules." |
| Password over 72 characters | "This password is too long. Use 72 characters or fewer." |
| Confirm password empty | "Type your password again." |
| The two passwords differ | "The passwords don’t match. Type the same password in both boxes." |

- The code's message replaces the hint under the boxes. The empty boxes get a red border and a light red background, and the cursor moves to the first empty box.
- The message goes away as soon as a digit is typed or pasted.

#### Sending a new code

- The link starts as a countdown, "send a new code in 60s", because a code was just sent and Supabase allows one email a minute to the same address. At zero the link comes back.
- Pressing "send a new code" asks Supabase for a new code, empties all six boxes, puts the cursor in the first box and shows the message "We sent a new code. It may take a minute to arrive." (announced to screen readers). The countdown starts again from 60.
- The message is the same whether or not an email really went out. Only "Too many tries. Wait a few minutes and try again." is shown differently.

#### What happens next

- The button shows a spinning ring and "Checking the code…". The server checks the password rules first, then the code, then saves the password and name together, then logs out every other device. A password that breaks a rule never uses up the code.
- All right: the person is logged in, the sign-up cookie is removed and workspace setup opens.
- Wrong or old code: "That code is wrong or has expired. Check the newest email, or send a new code." The six boxes are emptied and the cursor goes to the first one. The typed password stays.
- The code is right but the password can't be saved: "Your email is confirmed, but we couldn’t save your password. Try again in a minute." The heading changes to **"Choose your password"** and the code boxes go away, because no new code is needed. Until a password is saved, no password works for the account, and the dashboard, workspace setup and every app page lead back here. A **"Log out"** link is under the button.
- Too many tries: "Too many tries. Wait a few minutes and try again."
- When you leave the page, everything is reset: empty boxes and passwords, no message, button back to normal.
- Someone who is logged in and already has a password goes to the dashboard instead.

Files: src/app/(auth)/verify-email/page.tsx, src/app/(auth)/verify-email/verify-form.tsx

### Reset password (/forgot-password)

Browser tab title: "Reset password | HireSorted". Reached from the "Forgot password?" link on the login page.

#### What you see first

- A "Back to log in" link with a left arrow, at the top. Goes to the login page.
- Heading: "Reset your password".
- Text: "Enter the email you log in with. We'll send you a link to set a new password."
- **Email** field.
- A large full-width blue **"Send reset link"** button.

#### Rules and messages

| Problem | Message |
|---|---|
| Email empty | "Enter your email address." |
| Email not in the form name@company.com | "Enter an email address like name@company.com." |

- The cursor moves back to the email box. The message disappears as soon as you start typing again.

#### After pressing "Send reset link"

- The button shows "Sending the link…" while the server asks Supabase to email a reset link. The link opens the "Choose a new password" page below.
- Then the form is replaced by:
  - Heading: "Check your email".
  - Text: "If there's an account for **[email]**, we've sent it a link to set a new password. The link works once." The email is shown in bold.
  - "Nothing there? Check your spam folder, or wait a minute and ask again."
  - A large full-width white **"Back to log in"** button, which goes to the login page.
- The same message shows whether or not the email has an account. Only "Too many tries. Wait a few minutes and try again." is different.
- Leaving and coming back shows the form again, not the "Check your email" message.

Files: src/app/(auth)/forgot-password/page.tsx, src/app/(auth)/forgot-password/forgot-password-form.tsx

### Choose a new password (/reset-password)

Browser tab title: "Choose a new password | HireSorted". Opened from the link in the reset email (`/reset-password?token_hash=…`). The page tells the browser not to pass its address on to other sites.

#### What you see

- A "Back to log in" link with a left arrow.
- Heading: "Choose a new password".
- Text: "Use one you don’t use anywhere else. You’ll be logged out on your other devices."
- **New password** (with the eye button and the same five rules as sign-up, ticking green as you type) and **Type the new password again**.
- A large full-width blue **"Save new password"** button ("Saving…" while busy).

#### The link is used only when you save

Some email scanners open links to check them before the person does. So opening the page uses nothing up: the link is checked with Supabase only when "Save new password" is pressed. If Supabase turns the new password down (for example "Choose a password you haven’t used here before."), the person can try another one straight away without a new email, for up to 15 minutes, on the same device.

#### Messages

| Problem | Message |
|---|---|
| New password empty | "Choose a new password." |
| New password breaks a rule | "Choose a password that meets all five rules." |
| Second box empty | "Type your password again." |
| The two differ | "The passwords don’t match. Type the same password in both boxes." |
| Same as the old password | "Choose a password you haven’t used here before." |

#### After saving

- Done: heading "Your password is changed", with a **"Go to the dashboard"** button. The person is logged in on this device, and every other device is logged out.
- If the email had never been confirmed, the reset link confirms it. Any password and name saved before that are thrown away, and workspace setup asks for the name.
- A used or old link: heading "This link has expired", text "Each reset link works once, and only for a limited time. This one was already used or is too old. Ask for a new link and use the newest email.", and the buttons **"Send a new link"** (goes to forgot password) and **"Back to log in"**.
- A link with its code missing: heading "This link isn’t complete", text "Part of the link is missing. Open it again from the email, or ask for a new one. Ask for a new link and use the newest email.", with the same two buttons.

Files: src/app/(auth)/reset-password/page.tsx, src/app/(auth)/reset-password/reset-password-form.tsx, src/app/(auth)/actions.ts

### Set up your workspace (/create-workspace)

Browser tab title: "Set up your workspace | HireSorted". Two steps: company details, then the inbox.

#### When you see it

- After entering the right code and choosing a password on the "Check your email" page. Without a password, this page and its save action send the person back there.
- After logging in, for someone who hasn't set up a workspace yet. Every app page sends them here until they do.
- After deleting the workspace in Settings.
- Someone who already has a workspace and opens this page goes to the dashboard: each person has one workspace.

#### Page layout

- Grey background with the logo at the top left (goes to the home page) and **"Log out"** at the top right. There is no side menu or bottom menu on this page.
- A white card, at most 600 pixels wide, centred.
- **Step indicator** at the top of the card: "Step 1 of 2" or "Step 2 of 2", then two bars labelled "Company details" and "Connect email". Bars up to the current step are blue, the rest grey, and the current step's label is bold. Screen readers hear, for example, "Step 1 of 2: Company details".

#### Step 1: Company details

- Heading: "Set up your workspace".
- Text: "Welcome, [first name]. Tell us about the company you hire for. You can change this later in Settings." The first name is the one typed at sign-up (or the newest one saved in Settings).
- Fields:

| Field | Type | Starts as | Required? |
|---|---|---|---|
| Your full name (only when we don't have it, after a password reset on an unfinished sign-up) | text, with the hint "Candidates see it at the end of emails." | empty | yes |
| Company name | text, with the faint example "For example, Chenab Logistics" | empty | yes |
| Industry | dropdown | "Choose an industry" (cannot be picked) | yes |
| Company size | dropdown | "Number of people" (cannot be picked) | yes |
| Country | dropdown | "Pakistan" | always has a value |

- Dropdown choices:
  - **Industry**: Logistics and transport, Software and IT, Retail and e-commerce, Manufacturing, Textiles, Healthcare, Education, Banking and finance, Food and hospitality, Other.
  - **Company size**: "1–10 people", "11–50 people", "51–200 people", "201–500 people", "More than 500 people".
  - **Country**: Pakistan, United Arab Emirates, Saudi Arabia, Qatar, United Kingdom, Other.
- A large blue **"Continue"** button.

Messages, checked when "Continue" is pressed:

| Field | Message |
|---|---|
| Your full name empty (when asked) | "Enter your full name." |
| Company name empty (or only spaces) | "Enter your company name." |
| No industry chosen | "Choose an industry." |
| No size chosen | "Choose how many people work at the company." |

- All problems show at once and the cursor moves to the first one. Each message goes away as soon as that field is changed.
- When everything is filled in, "Continue" moves to step 2. The page scrolls to the top and keyboard focus moves to the new heading (so screen readers announce it).

#### Step 2: Connect email

- Heading: "Connect the inbox where CVs arrive".
- Text: "HireSorted finds the job applications in it and lists them for you. It only reads your mail. Nothing in the mailbox is changed."
- The same form as in Settings: inbox address, app password, server for reading (port 993, fixed) and server for sending (port 465 or 587). See [Step 5A](#step-5a-connecting-the-inbox-and-real-emails).
- **"Test and connect"** signs in first. If it works, the workspace is created with the inbox and the Inbox opens. If not, the message says what went wrong and nothing is created.
- **"Back"** returns to step 1 with everything kept. **"Skip for now"** creates the workspace without an inbox, then the dashboard opens with the message "[Company name] is ready. Add a job to get started."
- If it fails: "We couldn’t create the workspace. Try again in a minute." If the server finds a problem with the details, the page goes back to step 1 and shows it there.

#### What is saved

- The server checks the details again (the same lists, a name of 1 to 100 characters), then calls `create_workspace` in the database. That creates the company, makes the person its admin with their sign-up name, and adds the 3 built-in email templates.
- One workspace per person: a double click, a second tab or a repeat call returns the same workspace instead of making a second one. The database itself also refuses a second workspace made by the same person.
- The new workspace starts empty: no jobs, candidates or emails.
- When you leave this page, it starts again at step 1 next time.

#### The message at the bottom of the screen (toast)

- Dark box with a yellow tick, the message text and a close (X) button labelled "Dismiss".
- Goes away by itself after 6 seconds, but waits while the mouse pointer is over it or it has keyboard focus.
- On phones it appears centred near the bottom, above the bottom menu; from 768 pixels it appears in the bottom right corner.

#### Phones and laptops

- Under 640 pixels: Industry and Company size are stacked; "Continue" stretches the full width; at the bottom of step 2, "Skip for now" is on top and "Back" is underneath, both full width.
- From 640 pixels: Industry and Company size sit side by side; "Continue" sits on the right; "Back" is on the left and "Skip for now" on the right.

Files: src/app/(app)/create-workspace/page.tsx, src/app/(app)/create-workspace/workspace-setup.tsx, src/app/(app)/create-workspace/actions.ts, src/lib/workspace-options.ts

### Page not found

Shown for any web address that does not exist. Browser tab title: "Page not found | HireSorted".

- Centred on the screen: the logo (not a link here), the heading "We can't find that page", the text "Check the address, or go back to the dashboard." and a large blue **"Go to dashboard"** button that opens the dashboard.
- It uses the plain page background, with no side menu.

Files: src/app/not-found.tsx

### Checking rules and choice lists

The same rules are used on every page above.

#### Email addresses

- Spaces at the start and end are ignored.
- Empty: "Enter your email address."
- Must look like something@something.something with no spaces, otherwise: "Enter an email address like name@company.com."
- The form is checked in the browser and again on the server. No page ever says whether an address has an account.

#### Passwords (sign-up, choosing a new password and changing it in Settings)

- At least 10 characters.
- An uppercase letter (A to Z).
- A lowercase letter (a to z).
- A number (0 to 9).
- A special character. Exactly these 32 count, the same list Supabase uses: `` !@#$%^&*()_+-=[]{};'\:"|<>?,./`~ ``. A space, £ or an emoji is allowed in a password but doesn't count as special.
- At most 72 characters. (Supabase counts bytes, so letters outside A to Z, such as Urdu, count as more than one.)
- The rules are kept in one place, `src/lib/validation.ts`, and shown by one component, `src/components/password-rules.tsx`. They are checked in the browser, on the server and by Supabase, which has the same rules in its dashboard: change both together.
- They are for new passwords only. Log in and "Current password" never check them.
- Supabase can also turn down passwords that have appeared in data leaks ("This password has appeared in a data leak elsewhere. Choose a different one."), but that check is off for now (it needs Supabase's Pro plan; see step 9).

#### Company choices

- The industry, company size and country lists shown in step 1 of workspace setup. The same lists are used again in Settings.

Files: src/lib/validation.ts, src/components/password-rules.tsx, src/lib/workspace-options.ts

## Part 2: Moving around the app, Dashboard and Jobs

### App frame (the navigation around every screen)

Every screen after login sits inside the same frame. Before any of it is shown, the server checks the sign-in with Supabase: signed-out visitors go to the login page, and people without a workspace go to workspace setup. While that check runs, a plain grey page with an empty side menu shows. Each screen checks again on the server, so no screen relies on the frame alone.

The person's name and email, the company details and how long to keep CVs come from the database. The jobs come from the database too, so closing one shows straight away on every screen. The rest isn't connected yet: those screens share one set of data in the browser, empty for a new workspace, and reloading the page puts it back to how it started.

The browser tab shows the screen name followed by "| HireSorted", for example "Dashboard | HireSorted" and "Jobs | HireSorted".

#### Laptop and tablet (768px wide and up): the sidebar

A white menu runs down the left side. It is 240px wide (256px from 1024px up) and stays in place while the page scrolls. From top to bottom:

- The HireSorted logo and name. Clicking it goes to the Dashboard.
- "Workspace", with the workspace name under it in bold ("Chenab Logistics" to start with). It comes from the workspace settings, so a change there shows here at once.
- The main menu: Dashboard, Jobs, Inbox, All CVs, AI screening, Candidates, Emails. Each has an icon.
- At the bottom, under a thin line: Settings, then a round badge with the person's initials, their name and their login email, then "Log out". In development and in a demo, the "Invented data" switch sits under them (see below).

The current screen is highlighted with a light blue background and bold blue text. It stays highlighted on any page under that screen's address. Long names and emails are cut short with "…" so they fit.

#### Phones (narrower than 768px): top bar, menu and bottom tabs

There is no sidebar on a phone. Instead:

- **Top bar** (stays at the top while scrolling): the small HireSorted mark and the workspace name, which together go to the Dashboard, and a menu button on the right. The button is labelled "Open menu" and shows three lines. When the menu is open it shows a cross and is labelled "Close menu".
- **The menu** drops down under the button. It holds the screens that have no bottom tab: All CVs, Emails and Settings. Below them are the user's name and email, then "Log out". The menu closes when you press Escape (the cursor goes back to the menu button), tap anywhere outside it, choose an item, or leave the page.
- **Bottom tabs** (always visible along the bottom): Home, Jobs, Inbox, Screening, Candidates, each with an icon above the word. The current tab is bold and blue with a thicker icon. The others are grey. The bar leaves room for the phone's home bar on phones that have one.

| Screen | On a laptop or tablet | On a phone |
|---|---|---|
| Dashboard | Sidebar "Dashboard" | Bottom tab "Home" |
| Jobs | Sidebar "Jobs" | Bottom tab "Jobs" |
| Inbox | Sidebar "Inbox" | Bottom tab "Inbox" |
| All CVs | Sidebar "All CVs" | Menu "All CVs" |
| AI screening | Sidebar "AI screening" | Bottom tab "Screening" |
| Candidates | Sidebar "Candidates" | Bottom tab "Candidates" |
| Emails | Sidebar "Emails" | Menu "Emails" |
| Settings | Sidebar, bottom section | Menu "Settings" |

#### "Soon" items

The menu can mark a screen that isn't built yet: it shows in grey with a small "Soon" tag and can't be clicked. All screens are built now, so no "Soon" tags appear.

#### Log out

"Log out" (sidebar, phone menu, or the top of workspace setup) ends the sign-in on this device only and opens the login page. Other devices stay logged in. (Changing or resetting the password logs out the other devices.)

#### "Invented data" switch (development and demo only)

At the bottom of the side menu and of the phone menu, in a dashed box: a switch labelled **"Invented data"**, with the text "Development only. Fills the screens that aren’t connected yet." In a demo the text is "Fills every screen with invented people. Changes in Settings are still real." Your name, company details, password, "Keep CVs for" and "Delete workspace" in Settings are the real ones, also with the switch on.

- On: Jobs and the screens that aren't connected yet (Inbox, All CVs, AI screening, Candidates, Emails, the inbox and AI key settings) show the invented company's data, as built in step 1. The person's real name, email and company details stay. It stays on after a reload, for 30 days, in a cookie only the server can read.
- With it on, only invented jobs show. Changes to them stay in the browser, and the server refuses to save, change or delete a real job.
- Off: the real jobs show, and the screens that aren't connected are empty.
- The switch, and the server action behind it, exist with `npm run dev` and in a demo. In the live app (`npm run build`) the switch isn't shown and the invented data can't be turned on.
- **A demo** is a copy of the app put online with the setting `NEXT_PUBLIC_DEMO` = `on` (added on 1 Jan 2027, so the owner can show the app on Vercel). It isn't a secret and changes nothing else: importing and opening real CVs stay off without a virus scanner. The setting counts from the next deploy. It has to go before customers use the app (step 10). Checked in the browser: 15 checks on a build with the setting (every screen, laptop and phone, on and off), 14 on the invented screens, and 4 on a build without it, where the switch isn't there and the cookie does nothing.

#### Skip link

Someone using the keyboard sees a "Skip to content" link in the top-left corner when they first press Tab. It jumps past the menu straight to the page content.

#### Moving between screens

Screens are kept in memory after you leave them. When you come back, filters, searches and chosen tabs are as you left them, until the page is reloaded. Pop-up windows and the phone menu close when you leave a screen, so they are never still open when you come back.

#### Page width

- Phones: the content is 95% of the screen width.
- 768px and up: 90% of the space next to the sidebar.
- On very large screens the content is never wider than 1440px, and it is centred.
- On phones there is extra space at the bottom of each page so the bottom tabs never cover content.

#### Messages, pop-up windows and buttons (used across the Dashboard and Jobs)

- **Messages (toasts):** a short dark message with a tick (or a warning sign when something didn't work), at the bottom centre of a phone (just above the tabs) and the bottom right on larger screens. It goes away after 6 seconds, but waits while the pointer is over it or it has keyboard focus. It can carry an "Undo" button or a link. Choosing either closes the message. A cross ("Dismiss") closes it at once. At most three show at a time, and the oldest goes first.
- **Pop-up windows:** a larger window, such as the job form, fills the whole screen on screens narrower than 640px. From 640px up it is a centred window, at most 90% of the screen height, that scrolls inside. A small question window, such as "Delete…?", is always a small centred window, even on a phone. Every window closes with its cross ("Close"), with Escape, or with a click on the dark area around it. While a window is open, the keyboard stays inside it.
- **Busy buttons:** while something is happening, a button shows a spinning ring and its busy text, and can't be clicked again.

Files: `src/app/(app)/layout.tsx`, `src/app/(app)/(shell)/layout.tsx`, `src/app/(app)/actions.ts`, `src/components/app-shell/sidebar.tsx`, `src/components/app-shell/phone-nav.tsx`, `src/components/app-shell/invented-data-switch.tsx`, `src/lib/invented-data.ts`, `src/lib/nav.ts`, `src/lib/page-width.ts`

### Dashboard

This is the first screen after login. It gives an overview of CVs for **open** jobs only. Closed jobs and their candidates are left out of every number on it.

With real people, "Imported" is called "Added", "CVs imported" is "Candidates", and "Recently imported CVs" is "Newest candidates". Someone who has no score yet shows why, such as "Waiting to be scored" (see [Step 6B](#step-6b-scoring-cvs-for-each-job)). The rest of this part describes the invented data.

#### Filters

Next to the "Dashboard" heading:

- **"Job"** dropdown: "All open jobs" (the default), then each open job as "Title (CODE)", for example "MERN Stack Developer (MERN-01)". Closed jobs are not listed.
- **"Imported"** dropdown: "Last 7 days", "Last 30 days" (the default) or "All time". This filters by the day each CV was imported. "Last 7 days" means today plus the 6 days before it.
- **"Clear filters"**: shows only when either dropdown is not on its default. It puts both back.

The filters are not saved in the page address. They stay set when you go to another screen and come back, until the page is reloaded. Every number and list on the page uses the same filters, so they always match each other.

#### Summary

- A sentence that says what is shown, for example "Showing all open jobs, CVs imported in the last 30 days.", "Showing HR Officer, CVs imported in the last 7 days." or "…CVs imported at any time." Screen readers read it out when it changes.
- Three numbers in a row (always three across, even on a phone):
  - "CVs imported": every CV for the open jobs in the filter, whatever its status, rejected ones included.
  - "Not reviewed yet": those with the status New.
  - "Reviewed, not decided": those with the status Pending.

#### Inbox reminder

A box with an inbox icon: "**19 emails with a CV** haven’t been imported yet." The wording changes for one email: "1 email with a CV hasn’t been imported yet." The box is hidden when the number is 0.

- It counts emails in the inbox that are not imported yet, have at least one attached file, and arrived within the "Imported" time.
- With a job chosen, it counts emails matched to that job plus vague emails that match no job (a "possible" match). Emails clearly about a job HireSorted doesn't have are left out.
- It counts any email with a file. An invoice or a file that can't be read still counts, because problems only show up when the CV is read.
- The count is worked out the same way as "with a CV to import" on the Inbox screen.
- **"Open inbox"** opens the Inbox with the same time range and job already chosen in its filters.

#### Open jobs

The heading "Open jobs" with a count on the right, such as "4 of 4" (jobs shown out of all open jobs). Each job is one row:

- The job title, a link to AI screening for that job, with the job code in bold and the city under it.
- "Not reviewed": the number of New CVs. "Pending": the number of Pending CVs. Both use the filters.
- "Best match": the name and AI score of the best candidate in the filter. Rejected candidates are skipped. The best is chosen by label first (Strong, then Good, Partial, Weak), then by the higher number, then by name. If the job has no CVs in the time range, this shows "No CVs imported in the last 30 days." (or "in the last 7 days" or "at any time").
- A **"Review"** button that goes to AI screening for that job.

With no jobs at all, a box says "No jobs yet." and "Add a job first. Candidates are ranked against its requirements.", with "Add a job". When every job is closed, it says "No open jobs." and "Reopen a job or add a new one. Open jobs show here with their best match.", with "See jobs". If the chosen job is closed or deleted, the filter goes back to "All open jobs".

#### Recently imported CVs

Up to 6 CVs, newest first. CVs imported on the same day are ordered by higher score. On the right of the heading are "Showing 6 of 22" (hidden on screens narrower than 640px) and a "See all CVs" link to All CVs. Both are hidden when there are no CVs.

On 768px and up there are column headings: Candidate, Job, Imported, AI score, Status. Each row shows:

- The candidate's name, with their city under it. The whole row is clickable and opens AI screening for that job with this candidate already open.
- The job title.
- The import date: "Today", "Yesterday" or a short date such as "28 Dec".
- The AI score: the number, four small grey bars (4 filled for Strong, 3 for Good, 2 for Partial, 1 for Weak) and the label. The score is grey on purpose: it is a suggestion, not a decision.
- The status: a small coloured dot and the word (New, Shortlisted, Pending, Hired, Rejected or Saved). A small arrow shows on larger screens.

On a phone, each row shows the name and city, then a line such as "HR Officer, imported today", then the score and status side by side.

If no CVs match the filters, an empty box says "No CVs imported in the last 30 days." (or the chosen time), then "Import CVs from your inbox, or choose a longer time in the filters." and an "Open inbox" button. That button opens the Inbox without filters.

#### How the AI score is worked out

The app works out the score from what the AI found for each requirement. A must-have counts twice as much as a nice-to-have. A requirement that is only partly met counts half. The labels are Strong (80 and up), Good (60 to 79), Partial (40 to 59) and Weak (under 40). A candidate missing a must-have is never labelled higher than Partial, whatever the number.

#### What the Dashboard starts with

With the default filters (all open jobs, last 30 days):

| Imported | CVs imported | Not reviewed yet | Reviewed, not decided | Inbox reminder |
|---|---|---|---|---|
| Last 7 days | 11 | 8 | 3 | 15 emails |
| Last 30 days (default) | 22 | 12 | 6 | 19 emails |
| All time | 25 | 13 | 6 | 20 emails |

Open jobs with the default filters ("4 of 4"):

| Job | Not reviewed | Pending | Best match |
|---|---|---|---|
| MERN Stack Developer (MERN-01, Lahore) | 5 | 2 | Hira Baig, 91 Strong |
| HR Officer (HRO-02, Karachi) | 3 | 2 | Kamran Yousaf, 89 Strong |
| Accounts Assistant (ACC-03, Islamabad) | 1 | 1 | Laiba Imtiaz, 94 Strong |
| Customer Support Lead (CSL-04, Lahore) | 3 | 1 | Fatima Awan, 94 Strong |

With "Last 7 days", Accounts Assistant shows "No CVs imported in the last 7 days."

Recently imported CVs with the default filters ("Showing 6 of 22"): Fatima Awan (Customer Support Lead, today, 94 Strong), Rabia Saleem (HR Officer, today, 72 Good), Hira Baig (MERN Stack Developer, yesterday, 91 Strong), Bilal Anwar (Customer Support Lead, yesterday, 50 Partial), Usman Qureshi (MERN Stack Developer, 28 Dec, 86 Strong) and Hamza Malik (Customer Support Lead, 28 Dec, 72 Good). All six are New.

#### Phones compared with larger screens

- Under 640px, the two dropdowns sit side by side in two columns, with "Clear filters" below them. From 640px they sit in one row. From 1024px the heading and the filters share one line.
- The three numbers are smaller on a phone.
- The inbox reminder stacks its text above the button under 640px, and puts them side by side from 640px.
- Under 768px each open job is a stacked card, with the two counts side by side. From 768px each job is a single row lined up in columns.

Files: `src/app/(app)/(shell)/dashboard/page.tsx`, `src/app/(app)/(shell)/dashboard/dashboard-view.tsx`

### Jobs

#### Top of the screen

- The heading "Jobs" and the line "Each job has its own requirements, and its own ranked list."
- An **"Add job"** button with a plus sign. It opens the "Add a job" window (see below).

#### Status tabs and search

- **"Status"**: two buttons, "Open" and "Closed", each with a count. Open is chosen at the start.
- **"Title or code"** search box (placeholder "Search jobs"). It finds jobs whose title or code contains what you type, ignoring capitals. A cross ("Clear search") empties it. The counts on the Open and Closed buttons change to match the search.
- A line under them says what is shown, for example "4 open jobs.", "1 closed job." or "2 open jobs matching “dev”." Screen readers read it out when it changes.
- On screens narrower than 640px the tabs and search are stacked and the search is full width. From 640px they sit side by side.

#### Empty states

- A search with no results: "No open jobs match “xyz”." (or "closed"), then "Check the spelling, or search by job code, such as MERN-01." and a "Clear search" button.
- No closed jobs: "No closed jobs." and "When you close a job, it moves here. You can reopen it at any time."
- No open jobs: "No open jobs." and "Add a job, then import the CVs for it from your inbox.", with an "Add job" button.

#### Job cards

Each job is a white card:

- **Title.** For an open job it is a link to AI screening for that job. For a closed job it is plain text.
- **Details line:** the job code in bold with a copy button next to it ("Copy job code MERN-01"). After copying, the icon turns into a green tick for about 1.6 seconds and is labelled "Copied". If the browser refuses to copy, nothing happens. Then the city, the years ("2 to 4 years", or "3 years" when the fewest and most are the same, and "1 year" when both are 1) and when it was added ("Added today", "Added yesterday" or "Added 6 Dec").
- **Three numbers:** "candidates" ("candidate" when there is one), "not reviewed" (status New) and "shortlisted". They count every candidate in the job, from any date. For real jobs the database counts them, so they are 0 until CVs are imported (step 5).
- **"Must-haves"**: shown as filled, bold tags. **"Nice-to-haves"**: shown as outlined tags. This row is left out when the job has none.
- **Buttons:** "Review candidates" (open jobs only; it opens AI screening for the job), "Edit" (pencil icon), "Close job" or "Reopen job", and a red "Delete" (bin icon). From 640px, "Close job" or "Reopen job" sits on the right, apart from the others.
- The job description is not shown on the card. It is only in the Edit window.
- Under 640px the three numbers go under the title, and each requirements label goes above its tags.

New jobs go to the top of the list.

#### The invented jobs (development switch on)

A real workspace starts with no jobs. With the invented data on, the screen shows these:

| Job | Code | City | Years | Added | Status | Candidates | Not reviewed | Shortlisted |
|---|---|---|---|---|---|---|---|---|
| MERN Stack Developer | MERN-01 | Lahore | 2 to 4 | 6 Dec | Open | 9 | 5 | 1 |
| HR Officer | HRO-02 | Karachi | 1 to 3 | 30 Nov | Open | 6 | 3 | 1 |
| Accounts Assistant | ACC-03 | Islamabad | 1 to 3 | 15 Nov | Open | 6 | 2 | 1 |
| Customer Support Lead | CSL-04 | Lahore | 3 to 5 | 21 Dec | Open | 4 | 3 | 0 |
| Warehouse Supervisor | WHS-05 | Karachi | 3 to 6 | 11 Oct | Closed | 2 | 0 | 0 |

So the tabs start as "Open 4" and "Closed 1". The closed Warehouse Supervisor job has one hired and one rejected candidate.

| Job | Must-haves | Nice-to-haves |
|---|---|---|
| MERN Stack Developer | React; Node.js and Express; MongoDB; REST APIs | TypeScript; AWS or other cloud hosting; Git and code reviews |
| HR Officer | Recruitment and interviews; Employee records and HR files; Labour law basics | HR software; Payroll support; Excel reports |
| Accounts Assistant | Bookkeeping and ledgers; Bank reconciliations; Sales tax and withholding filing | Accounting software; Audit support; B.Com or ACCA |
| Customer Support Lead | Leading a support team; Ticketing or helpdesk tools; Writing in English and Urdu | Tracking support KPIs; Training new agents; E-commerce experience |
| Warehouse Supervisor | Warehouse stock control; Supervising shift staff; Health and safety | Forklift licence; Excel stock reports; Cold chain |

Each job also has a short description, which you only see in the Edit window.

#### Closing and reopening a job

- "Close job" or "Reopen job" asks no question first. The button is busy until the database has answered.
- A message says "MERN Stack Developer closed." or "… reopened.", with "Undo". Undo puts the job back to how it was.
- If it fails, a message with a warning sign says "That didn’t work, so nothing changed. Try again in a minute." and the job stays where it was. A job that someone else deleted says "This job was already deleted."
- The job moves to the other tab. You stay on the tab you were on, so the card disappears from view.
- A closed job is left out of the Dashboard and out of the job choices in the Inbox. Its title is no longer a link and it has no "Review candidates" button. Its candidates, scores and requirements are all kept.

#### Deleting a job

"Delete" opens a small question window titled "Delete MERN Stack Developer?" (the job's title). What it says depends on the job:

- If the job has candidates: "The job and its requirements are deleted, with the scores and statuses of its 9 candidates. Their CVs stay in All CVs." ("candidate" when there is one.)
- If it has none: "The job and its requirements are deleted. It has no candidates yet."
- Then always, in bold: "This can’t be undone."
- If emails were sent about the job: "The 3 emails you sent about this job stay in Emails." ("email" when there is one). This counts every email linked to the job, failed ones included. To start with: MERN Stack Developer 3, HR Officer 1, Accounts Assistant 3 (one of them failed), Customer Support Lead none (so the line is left out), Warehouse Supervisor 2.
- For an open job only: "Only want to stop new CVs? **Close the job instead**. You can reopen it at any time." The link closes the window and closes the job, with the usual "closed" message and Undo.

The buttons are "Cancel" and a red "Delete job". Escape, the cross or a click outside also cancel.

After "Delete job":

- The job, its requirements and every candidate's score and status for it are removed.
- Nobody's CV is lost. Anyone who was only in this job, and not already in All CVs, moves to All CVs as a CV that isn't in any job. With the starting data nobody is in two jobs, so all of a deleted job's candidates move there.
- Emails already sent about the job stay in Emails. Inbox emails are not changed.
- A message says "MERN Stack Developer deleted." There is no Undo.
- If it fails, the question stays open and says "That didn’t work, so nothing changed. Try again in a minute."

Files: `src/app/(app)/(shell)/jobs/page.tsx`, `src/app/(app)/(shell)/jobs/jobs-view.tsx`, `src/app/(app)/(shell)/jobs/actions.ts`, `src/lib/jobs.ts`

### The "Add a job" and "Edit job" window

#### Opening and closing

- "Add job" (on the Jobs screen or in its empty state) opens "Add a job", with the line "Candidates for this job are ranked against the requirements you add here."
- "Edit" on a card opens "Edit job", with the line "Changes to the requirements update every candidate’s score for this job." The form is filled with that job's details.
- It is a large window: full screen under 640px, a centred window up to 768px wide from 640px.
- The form starts fresh every time the window opens. Closing it with "Cancel", the cross, Escape or a click outside throws away anything typed, with no warning. While a job is being saved, the window can't be closed.
- The "Cancel" and "Add job" (or "Save changes") buttons stay fixed at the bottom of the window while the form scrolls. On a phone they are stacked with the main button on top. From 640px they sit side by side on the right.

#### Fields, in order

| Field | What it is |
|---|---|
| "Job title" | Placeholder "For example, Graphic Designer". |
| Draft with AI | Appears once a title is typed. It opens a small form for the years and key skills (see [Step 6B](#draft-with-ai-for-jobs)). |
| "City" | Placeholder "For example, Lahore". As you type it suggests Lahore, Karachi, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar and Remote, but you can type any city. |
| "Job code" | Hint: "Ask applicants to put it in the email subject. It makes matching more reliable." Always shown in capitals, and letters you type become capitals. |
| "Years of experience" | Two small boxes, "Fewest years" "to" "Most years" "years". Each takes only digits, at most two. 50 is the most, as in the database. The placeholder is "0". |
| "Description" | A five-line text box. |
| "Must-haves" | Hint: "A candidate missing one can’t be labelled higher than Partial." At most 20. |
| "Nice-to-haves" | Hint: "These raise the score but are not required." Optional, at most 20. |

City and Job code sit side by side from 640px.

#### Job codes

- For a new job, the code fills itself in from the title as you type, until you type in the code box yourself.
  - With two or more words, it uses the first letter of each of the first three words: "Graphic Designer" gives "GD" and "Customer Support Lead" gives "CSL".
  - With one word, it uses the first three letters: "Driver" gives "DRI".
  - Only letters are kept. If none are left, it uses "JOB".
  - Then comes a dash and the next free number for those letters: "GD-01" for the first, "GD-02" when GD-01 is in use.
- Clearing the title also clears a code that filled itself in.
- When editing, the code never changes on its own.
- Two jobs in a workspace can't have the same code (capitals don't matter). An edited job can keep its own code. The form checks first and the database has the final say. The message comes with a button for the next free code, such as "Use MERN-02". Another company can use the same code.

#### Must-haves and nice-to-haves

- Each list has a text box ("Add a must-have" or "Add a nice-to-have") and an Add button. On phones the button shows only a plus sign. From 640px it also says "Add".
- Pressing Enter in the box also adds the item. An empty box does nothing.
- If the item is already in that list (capitals don't matter), you see "That’s already in the list." The same item can still go in both lists.
- Each item shows as a tag with a cross ("Remove React", for example) that takes it out.
- Tags can't be renamed. To change one, remove it and add a new one.
- Each list takes at most 20 items of up to 200 characters. A 21st isn't added: "You can add up to 20. Remove one to add another."
- Text typed in the box but not added is ignored when you save.

#### Checks when you press "Add job" or "Save changes"

All the checks run at once. Each problem shows in red under its field, and the cursor jumps to the first one, in this order:

| Field | Message |
|---|---|
| Job title empty | "Enter a job title." |
| Job code empty | "Enter a short code for applicants to put in the subject line." |
| Job code used by another job | "Another job already uses this code. Choose a different one." |
| City empty | "Enter the city, or Remote." |
| Either years box empty | "Enter the fewest and the most years of experience." |
| Years not whole numbers | "Enter the years as whole numbers, such as 2 and 4." (The boxes only accept digits, so this is a safety net.) |
| Most years less than fewest | "The most years can’t be less than the fewest." |
| Years over 50 | "Use 50 years or fewer." |
| Description empty | "Write a short description." |
| No must-haves | "Add at least one must-have, so candidates can be ranked." |
| Too long | "Use 200 characters or fewer." (title), 20 (code), 100 (city), 20,000 (description) |

The server runs the same checks again (`src/lib/job-rules.ts` is used by both), and the database has its own limits behind them.

A message goes away as soon as you change that field. Spaces at the start and end of the title, city, code and description are trimmed.

#### Saving

- The button shows a spinner and "Saving…" until the database has answered, then the window closes. Pressing twice saves once.
- **If it fails**, the window stays open with everything you typed, and says "The job wasn’t saved. Nothing you typed is lost. Try again in a minute." Without internet: "We couldn’t reach HireSorted. Check your internet connection and try again." If you were logged out: "You’ve been logged out, so the job wasn’t saved. Log in again in another tab, then save it here."
- **New job:** the message "Graphic Designer added." with an "Import CVs" link to the Inbox. The new job goes to the top of the Open tab with "Added today" and 0 candidates. The screen switches to the Open tab and clears the search so you can see it.
- **Edited job:** the message "Graphic Designer saved." Its status and "Added" date don't change.

#### What editing a job does to candidates

In the database, requirements that didn't change keep their id, because candidate results will point to them. The rest of this part is about the invented data; real results come in steps 5 and 6.

- Requirements you keep keep each candidate's result (met, partly met or missing). Moving one between must-have and nice-to-have keeps the result but changes how much it counts.
- Removed requirements drop out of every candidate's score.
- For a new requirement, each existing candidate gets a made-up result, as if the AI had read their CV again. Must-haves come out met about 6 times in 10, partly met 3 in 10 and missing 1 in 10. Nice-to-haves come out met 4 in 10, partly met 3 in 10 and missing 3 in 10.
- A new requirement also gets invented proof lines from the CV for the AI screening screen, such as "[requirement] in the current role, used every day."
- So scores and labels can change everywhere as soon as you save.

#### Draft with AI

Real since step 6B: see [Draft with AI for jobs](#draft-with-ai-for-jobs). With the invented data on, the draft is written from a fixed pattern.

Files: `src/app/(app)/(shell)/jobs/job-dialog.tsx`, `src/lib/job-rules.ts`

## Part 3: Inbox and All CVs

### Inbox

The Inbox lists the emails that arrived in the company inbox, so HR can pick the ones with CVs and import them into a job. Only the sender, subject, date and attached file names are shown. You can't open or read an email here. With a real inbox connected, the emails are its real job applications: what's different then is under [Step 5A](#step-5a-connecting-the-inbox-and-real-emails) and, for importing, [Step 5B](#step-5b-importing-and-uploading-cvs). The rest of this part describes the invented data.

#### Getting there

- "Inbox" in the left menu on a laptop, and the "Inbox" tab in the bottom bar on a phone.
- On the dashboard, the "Open inbox" button next to the count of CVs waiting in the inbox carries the dashboard's job and date choice in the page address (for example `/inbox?date=30&job=mern-01`). The Inbox then opens with those Job and Date filters already set. Only the date values "Any time", "Today", "Last 7 days" and "Last 30 days" are recognised.
- Other screens link here with "Import CVs" or "Open inbox" buttons, and the toast after adding a job has an "Import CVs" link.

#### When no inbox is connected

If the workspace chose to upload CVs by hand (or the inbox was disconnected in Settings), the screen shows only the title "Inbox" and a box:

- "No inbox connected yet."
- "You chose to upload CVs yourself for now. Connect your company inbox and CVs arrive here by themselves."
- Buttons: "Upload CVs" (hidden in the live app until there's a virus scanner; opens All CVs with the upload window already open) and "Connect your inbox" (opens Settings at the email section). On a phone the two buttons are stacked. From 640px wide they sit side by side.

#### Top of the screen

- Title "Inbox". Under it: the inbox address in bold, then "A CV is read only when you import it." With the starting data the address is careers@example.com.
- "Check for new emails" button (with a refresh icon). Pressing it shows a spinner and "Checking…" for about one second, then the toast "No new emails since the last check." This is simulated: no new emails ever arrive.

#### AI key notice

If the workspace has no AI key, a note appears under the title: "No AI key is added, so CVs can’t be read, scored or imported." with an "Add an AI key" link to Settings. While there's no key, all import buttons are greyed out. Deleting emails still works. The starting data has a key, so the note doesn't show at first.

#### Filters

| Filter | Options | Starts at |
|---|---|---|
| Job | "Any job", then each open job as "Title (CODE)", for example "MERN Stack Developer (MERN-01)". Closed jobs are not listed. | Any job |
| Search | Free text, placeholder "Sender, subject or file name". An "x" button clears it. | Empty |
| Date | "Any time", "Today", "Last 7 days", "Last 30 days" (when the email arrived) | Any time |
| Imported | "Not imported yet", "Imported", "All emails" | Not imported yet |
| File type | "Any type", "PDF", "Word", "Image or scan" (an email matches if any of its files is that type) | Any type |
| Attachment | "With or without", "Has attachment", "No attachment" | With or without |

- Search looks in the sender's name, sender's email address, subject and file names. It ignores capital letters, but it looks for the exact phrase you typed, not each word separately.
- Under the filters, a count line: "22 emails, 20 with a CV to import." When a job is chosen it reads, for example, "12 emails for MERN Stack Developer, 11 with a CV to import." The "with a CV to import" part only shows when that number differs from the total. "With a CV" means "not imported yet and has at least one attached file". So an invoice still counts, and a CV sent as a link doesn't.
- "Clear filters" (small text button) appears next to the count whenever any filter has changed or the search box has text. It puts every filter and the search back to the starting values.
- The emails are always sorted newest first.

#### How emails are matched to a job

Each invented email already carries the job it points to and how sure the match is. No matching is worked out on screen.

- **Strong match**: the subject or file name contains the job title or job code, for example "Application for MERN Stack Developer (MERN-01)" or "Re: MERN-01".
- **Possible match**: vague emails that name no job, for example "Please find my CV" or "Job application". These count as a possible match for every job.
- **No match**: an email about a job the company doesn't have ("Application for Graphic Designer"). It only shows when Job is "Any job".

When a job is chosen in the Job filter, the list splits into two groups, each with a heading, a count and a line of help:

- "Strong match (n)": "The email or its file name has the job title or code."
- "Possible match (n)": "Vague emails, such as “Please find my CV”. Check them before you import."

A group with nothing in it is hidden. When Job is "Any job" there are no groups, just one list. A possible-match email still counts as a possible match for every job after it has been imported into one, so with "Imported" or "All emails" chosen it shows under every job.

#### The email list

Each row shows:

- A checkbox to choose the email. Clicking anywhere on the row's text also ticks or unticks it. A chosen row is tinted blue.
- The sender's name in bold. From 640px wide the sender's email address shows next to it. On phones it's hidden.
- The date on the right: the time (for example "09:12") for today's emails, "Yesterday", or a short date such as "27 Dec".
- The subject.
- A small chip for each attached file with its name. Images get a picture icon, other files a document icon.
- Labels, depending on the email:

| Label | When it shows |
|---|---|
| "CV is a link" (amber, link icon) plus the line "Open the link in your email, download the CV and upload it." | The applicant sent a link instead of a file |
| "No attachment" (grey text) | No file and no link |
| "Scanned. Text recognition is used" | The CV is a scan or photo and hasn't been imported yet |
| "Already a candidate" (blue) | The sender is already a candidate, not yet imported |
| "No job in the subject" | A possible-match email, not yet imported |
| "Imported" | Imported as a new candidate |
| "Added to the existing candidate" (blue) | Imported, and the sender was already a candidate for that job |
| "Could not read" (red) | Imported, but the file was password-protected or damaged |
| "Not a CV. Skipped" | Imported, but the attachment wasn't a CV |

"Could not read" and "Not a CV. Skipped" only appear after an import. Before that, those emails look like any other.

- A bin button at the right end of each row (tooltip "Delete email") deletes that one email. It's greyed out while an import is running.

#### Choosing emails

Above the list is a bar that stays at the top of the screen while you scroll. On a phone it sits just under the top bar and stretches edge to edge.

- A checkbox labelled "Select all" ticks every email the filters show. Once some are chosen, the label changes to "n selected". If only some are chosen, the box shows a dash.
- Any email can be chosen, so that it can be deleted. Only emails that haven't been imported and have a file can be imported.
- Only the emails the current filters show count as chosen. If you choose emails and then change a filter so they're hidden, they aren't counted or acted on.
- Buttons on the right:
  - "Delete (n)" (red outline): greyed out until at least one email is chosen, and while an import runs.
  - "Import all filtered (n)": imports every importable email the filters show. Greyed out when there are none, while an import runs, or when there's no AI key.
  - "Import selected (n)": imports only the importable emails among those chosen. The number counts only those. Same greyed-out rules.

#### Importing

**Choosing the job.** If a job is set in the Job filter, the import starts straight away into that job, with no window. If Job is "Any job", a window opens first:

- Title "Import 3 emails" (or "Import 1 email"). Under it: "Each CV is read and scored against the job you choose."
- A "Job" dropdown starting at "Choose a job", listing open jobs as "Title (CODE)". If all the chosen emails that point to a job point to the same one, that job is already picked. Otherwise you have to choose.
- If you press "Import" without a job: "Choose the job these CVs are for."
- Buttons "Cancel" and "Import". On a phone the window fills the screen and the buttons stack with "Import" on top.
- Every email in that import goes into the one job chosen, even emails whose subject named a different job.

**Progress (simulated).** A panel appears above the list with a progress bar, a percentage and "Importing 4 of 12 into MERN Stack Developer…", plus "You can keep working. The import carries on in the background." The fake import moves two emails forward about every half second, then finishes. While it runs, the import and delete buttons are greyed out. "Check for new emails" and the filters still work.

**What happens to each email**

| Email | Result |
|---|---|
| No file attached (this includes the CV sent as a link) | Can be ticked but is never imported. It's left out of the import counts and buttons. |
| File that can't be read (password-protected or damaged) | No candidate is made. The email is marked as handled with "Could not read". Not scored. |
| Attachment that isn't a CV (for example an invoice) | No candidate is made. The email is marked "Not a CV. Skipped". |
| Sender already a candidate for this same job | No second candidate. The existing candidate keeps one entry with one more CV stored ("2 CVs stored" in All CVs). The email shows "Added to the existing candidate". A sender counts as the same person if the email is marked as a duplicate of that candidate or comes from the same email address. |
| Anything else | A new candidate in the chosen job, status "New", added today. The email shows "Imported". |

- An email with several files (a CV plus a portfolio or cover letter) still makes one candidate.
- A new candidate's name and email address come from the sender. Their current role, city and years of experience are what the invented data says the AI "reads" from the CV. If there's nothing, they get "Role not stated in the CV", "City not stated" and no experience.
- Scores: for strong-match emails imported into their own job, the invented results are used. In every other case (possible matches, or importing into a different job) results are made up, but the same email and job always give the same results. The score is worked out from those results in the same way as for every candidate.
- Handled emails (imported, merged, could not read, not a CV) are marked as imported, so they drop out of the "Not imported yet" view.

**When it finishes**

- The chosen emails are unticked.
- A toast: "3 new candidates for MERN Stack Developer." with a "Review" link to AI screening for that job. It shows even when the number is 0.
- A summary box, "Import finished: MERN Stack Developer" with a green tick, listing only the lines that apply:
  - "3 new candidates, scored and ranked."
  - "Usman Qureshi sent another CV. Kept as one candidate with both CVs stored."
  - "1 file could not be read: password-protected or damaged. Not scored."
  - "1 attachment was not a CV. Skipped."
  - "1 CV was a link. Download them from the email, then upload them in All CVs." (In the invented data, the only email with a link has no file, so it's never part of an import and this line doesn't appear.)
- If any candidate was added or merged, a "Review candidates" button opens AI screening for that job.
- An "x" button ("Dismiss import summary") closes the box. It also clears when the next import starts.

#### Deleting emails

Deleting always asks first, from a row's bin button or from "Delete (n)". The question is a small window in the middle of the screen, also on phones.

- Title "Delete this email?" (with "From Ali Raza: Application for MERN Stack Developer (MERN-01)" under it) or "Delete 5 emails?".
- **When moving to Trash is off** (the starting setting): the window says "It’s removed from HireSorted only. It stays in careers@example.com." (or "They’re removed… They stay in…"). The red button is "Remove from HireSorted".
- **When moving to Trash is on** (Settings, "Let HR move emails to Trash"): a "Delete from" choice appears:
  - "HireSorted only": "It stays in careers@example.com." This is picked every time the window opens.
  - "HireSorted and careers@example.com": "It goes to the inbox’s Trash. You can get it back from there for 30 days."
  - The red button reads "Move to Trash" when the second choice is picked, otherwise "Remove from HireSorted".
- If some of the emails were imported as candidates (including merged ones), an extra line: "The candidate imported from this email stays in HireSorted.", "The candidates imported from these emails stay in HireSorted.", or "2 of these emails were imported. Those candidates stay in HireSorted." Emails that couldn't be read or weren't CVs don't count here, because they made no candidate.
- "Cancel", the "x" button, Escape or a click outside closes the window without deleting.
- After deleting, the emails leave the list and are unticked. A toast with an "Undo" button says either "Email removed from HireSorted. It’s still in careers@example.com." / "3 emails removed from HireSorted. They’re still in careers@example.com." or "Email moved to Trash in careers@example.com." / "3 emails moved to Trash in careers@example.com."
- "Undo" puts the emails back as they were, including their imported label. The toast goes after about 6 seconds, unless the pointer or keyboard focus is on it.
- Only the emails are removed. Candidates imported from them stay. Nothing is really removed from or moved in a mailbox: both choices only take the email out of HireSorted's list.
- You can't start a delete while an import is running.

#### Empty list

- With filters or search in use: "No emails match these filters." and "Try a longer date range, or choose “All emails” under Imported.", with a "Clear filters" button.
- With the starting filters: "No emails waiting." and "Every CV in the inbox has been imported. New emails show up here."

#### Phones and laptops

- Below 768px: a search box and a "Filters" button sit side by side. The button shows how many filters are in use, for example "Filters (2)" (search isn't counted). Tapping it opens a box with Job (full width), then Date, Imported, File type and Attachment in two columns.
- From 768px: all filters are always shown in four columns: Job and Search on the first row, then Date, Imported, File type and Attachment.
- Pop-up windows and the phone filter box close when you leave the page.

#### Starting data

26 invented emails, all to careers@example.com. 4 are already imported (Hira Baig, Rabia Saleem, Junaid Aslam, Fatima Awan), so the screen opens with 22 emails, 20 of them with a file.

- Strong matches not yet imported: 7 for MERN Stack Developer, 4 for HR Officer, 2 for Accounts Assistant, 3 for Customer Support Lead.
- 5 vague emails (possible match for any job): Imran Shaukat "Please find my CV", Saba Karim "Job application", Saddar Stationers "Documents attached", Usama Bashir "CV for any suitable position", Komal Rasheed "Looking for opportunities".
- Special cases:
  - Usman Qureshi "MERN-01 updated CV": already a candidate, so he merges.
  - Taimoor Shah: CV is a link.
  - Bushra Naz "Question about the HR Officer job": no attachment.
  - Zubair Hussain "CV_protected.pdf": can't be read.
  - Saddar Stationers "Invoice_2291.pdf": not a CV.
  - Kashif Mehmood "Scan_0012.jpg" and Nadia Hameed "Nadia-Hameed-CV.jpg": scans.
  - Hina Javed (CV and portfolio) and Owais Qadir (CV and cover letter): two files each.
  - Areej Malik "Application for Graphic Designer": no matching job.
  - Naveed Akram: 40 days old, so it only shows under "Any time".

Files: `src/app/(app)/(shell)/inbox/page.tsx`, `src/app/(app)/(shell)/inbox/inbox-view.tsx`; store actions planImport, applyImport, removeEmails, restoreEmails in `src/lib/store.tsx`; emails in `src/lib/fake-data.ts`.

### All CVs

All CVs lists every person whose CV is in HireSorted, whether it came from the inbox or was uploaded, across all jobs, and including people not in any job yet.

What's different with real people is under [Step 5B](#step-5b-importing-and-uploading-cvs) and [Step 6A](#step-6a-the-ai-key-and-reading-cvs): until a CV is read, its row shows the email, phone and CV files instead of experience and skills; the filters are off until the first CV is read; and deleting is permanent. The rest of this part describes the invented data.

#### Getting there

- "All CVs" in the left menu on a laptop. On a phone it's in the menu, not in the bottom tabs.
- The dashboard's "See all CVs" link opens it too.
- `/cvs?upload=1` opens the page with the upload window already open (used by "Upload CVs" on the Inbox and the "upload CVs" link in Settings). Closing that window tidies the address back to `/cvs`, so reloading doesn't open it again.

#### Top of the screen

- Title "All CVs" and "Every CV from your inbox or uploaded here, across all jobs."
- "Upload CVs" opens the upload window. In the live app it's switched off until a virus scanner is connected, and a note says why.
- If there are no CVs at all: "No CVs yet." and "Import CVs from your inbox, or upload them here. Every CV you add shows up in this list.", with "Upload CVs" and "Open inbox" buttons. The filters and list are hidden.

#### One row per person

- Someone who applied for several jobs shows once, with a status for each job. People are matched by email address.
- Their "Added" date is their most recent import or upload. Their CV count is the highest of their entries, and they count as scanned if any CV was a scan.
- Skills and education come from what the invented data says the AI read from their CV. For someone with no stored details (for example a person imported from the Inbox during the session), education is "Not stated in the CV" and skills are the requirements they fully met in their jobs (up to 6).

#### Filters and search

| Filter | Options |
|---|---|
| Search | Placeholder "Name, job title or skill". Looks in name, current role, email address, CV file name and skills. Each word is checked separately and all must be found, in any order. Capital letters are ignored. |
| Job | "Any job", "Not in a job yet", then "Open jobs" and "Closed jobs" groups, each job shown as "Title (CODE)" |
| Status | "Any status", "New", "Shortlisted", "Pending", "Hired", "Rejected", "Saved". With a job chosen, it checks the status for that job. Otherwise any of the person's jobs. |
| Experience | "Any experience", "Less than 1 year", "1 to 2 years", "3 to 5 years", "More than 5 years" |
| City | "Any city", then every city in the list, A to Z |
| Education | "Any education", "Matric or intermediate", "Bachelor’s degree", "Master’s degree", "Professional, such as ACCA". People whose education level wasn't read only show under "Any education". |
| Added | "Any time", "Today", "Last 7 days", "Last 30 days" |

- Changing any filter goes back to the first 20 rows.
- Count line: "29 CVs" when nothing is filtered out, otherwise "Showing 6 of 29 CVs".
- "Clear filters" appears next to the count when any filter or search is in use. It resets filters and search, but not the sort.
- "Sort by" dropdown: "Newest first" (the default, by Added date then name), "Name, A to Z", "Most experience" (most years first, then name).
- No results: "No CVs match “react lahore”." if there's search text, otherwise "No CVs match these filters.", then "Try fewer words, such as one skill, or a longer time under Added." and a "Clear filters" button.

#### The list

Each row shows:

- A checkbox ("Select Sana Ahmed").
- The name in bold, the current role and the city. Clicking anywhere on the row opens the person's window. The name is the actual button and underlines on hover.
- Experience as "4 years", "1 year" or "No relevant experience", and the education text (up to two lines).
- Up to 4 skills as chips, then "and 2 more". When searching, skills that match the search move to the front and show in bold with a dark border. If there are none: "No skills read yet".
- Jobs: each job code in bold with a coloured status dot and the status word, for example "MERN-01" followed by a dot and "Shortlisted". If none: "Not in a job yet". Closed jobs are listed too.
- The Added date: "Today", "Yesterday" or a date such as "18 Dec".
- A bin button (tooltip "Delete candidate").

The list shows 20 people at a time. A "Show 9 more" button (never more than 20) adds the next lot.

#### Choosing and deleting

- A bar that stays at the top while scrolling has a checkbox "Select all 29" (the number is everyone the filters show, not just the 20 on screen). Once some are chosen it changes to "n selected", with a dash in the box if only some are chosen.
- "Delete (n)" (red outline) is greyed out until someone is chosen.
- Deleting always asks first, in a small window in the middle of the screen:
  - One person: title "Delete Sana Ahmed?", button "Delete candidate", text "Their CVs, the details read from them, their scores and statuses for every job, and the list of emails sent to them are deleted."
  - Several: title "Delete 5 candidates?", button "Delete 5 candidates", the names in bold ("Sana Ahmed, Yasir Iqbal and Hira Baig", or "Sana Ahmed, Yasir Iqbal and 3 more" when there are more than three), then the same text with "lists of emails".
  - Both end with "The original emails stay in your inbox."
- After deleting: a toast "Sana Ahmed deleted." or "5 candidates deleted." with "Undo".
- What's deleted: every job entry for that person (with scores and statuses), their place in All CVs, the details read from their CV, and the record of emails HireSorted sent them (shown on the Emails screen).
- What's kept: their emails in the Inbox, which stay marked "Imported".
- "Undo" brings all of it back.

#### Phones, tablets and laptops

- This screen hides its filters below 1024px, not 768px like the Inbox. Below 1024px, a search box sits next to a "Filters" button (with a count such as "Filters (2)", search not counted). The button opens a box with Job (full width), then Status, Experience, City, Education and Added in two columns.
- When that box is closed and filters are in use, each filter shows as a chip under the search, for example "Job: MERN-01", "Not in a job", "Status: Shortlisted", "1 to 2 years", "City: Lahore", "Bachelor’s degree", "Added: Last 7 days". Tapping a chip's "×" removes that filter.
- From 1024px the filters are always shown in four columns: Search across two, then Job and Status, then Experience, City, Education and Added.
- From 1280px the list becomes a table with column headings "Candidate", "Experience and education", "Skills", "Jobs", "Added". Below that each row is stacked: the Added date sits next to the name, and experience is labelled "Experience:".

#### Starting data

29 people: 27 from the seeded candidates (each in one job) plus 2 not in a job yet.

- People per job: MERN Stack Developer 9, HR Officer 6, Accounts Assistant 6, Customer Support Lead 4, Warehouse Supervisor (closed) 2.
- Not in a job yet: Sana Ahmed (Sales coordinator at Gulberg Traders, Lahore, added 18 Dec, Word CV) and Yasir Iqbal (Logistics coordinator at Port Qasim Movers, Karachi, added 4 Dec).
- 8 cities: Faisalabad, Gujranwala, Hyderabad, Islamabad, Karachi, Lahore, Multan, Rawalpindi.
- Four CVs were uploaded: Omer Farooq Malik, Arsalan Khan, Sana Ahmed, Yasir Iqbal. The rest came from email. One is a scan: Danish Mirza.
- Added today: Fatima Awan and Rabia Saleem. The screen opens with 20 rows and "Show 9 more".

Files: `src/app/(app)/(shell)/cvs/page.tsx`, `src/app/(app)/(shell)/cvs/cvs-view.tsx`, `src/lib/people.ts`; store actions deletePerson and restorePerson in `src/lib/store.tsx`; people and CV details in `src/lib/fake-data.ts`.

### All CVs: person window

Clicking a row in All CVs opens a large window about that person. On a phone it fills the screen. The title is the name, with "Current role, City" under it, and an "x" button. Escape or a click outside also closes it. A "Show" switch at the top flips between "Details" and "CV". It starts on "Details".

#### Details

- Facts, in two columns from 640px:
  - "Email": the address, with a copy button. After copying, a tick shows briefly.
  - "City".
  - "Experience".
  - "Education".
  - "Added": "Uploaded today" or "Imported from email 18 Dec", depending on how the CV came in.
  - "CV files": a chip with the CV file name, plus a blue "2 CVs stored" label when the person sent more than one CV.
- For people imported during the session, the file name is made from their name (for example "Maryam_Tariq_CV.pdf"), not the actual attachment name.
- "Skills": the skills as chips, or "No skills read yet. They are read when the CV is scored for a job." Under them: "Read by the AI from the CV. Check the CV if something looks wrong." If the CV was a scan: "The CV was a scan, read with text recognition."
- "Jobs": one line per job with the job title and code, "Closed" if the job is closed, the score (a number, four bars and a label such as "Strong" or "Partial") and the status. Each has an "Open in AI screening" button that opens that person in AI screening. With no jobs: "Not in any job yet. Add them to a job to score this CV against its requirements."
- "Add to a job" (in a grey box): a dropdown starting at "Choose a job", listing only open jobs the person isn't already in, and an "Add to job" button.
  - Pressing it with no job chosen: "Choose the job to add them to."
  - After adding: toast "Sana Ahmed added to HR Officer. Their CV is scored against it." with a "Review" link to that person in AI screening. They join the job as "New", with made-up results that are the same every time. Their Added date becomes today, and they move out of "Not in a job yet".
  - If there are no open jobs: "There are no open jobs. Add a job to score this CV." with a link to Jobs. If they're already in every open job: "They are already in every open job."
- "Delete candidate": "Removes their CVs, the details read from them, and their scores and statuses for every job. The original emails stay in your inbox." and a red "Delete candidate" button. It asks first:
  - Title "Delete Sana Ahmed?" and "This removes everything HireSorted holds about Sana:"
  - The list: "The CV and the details read from it" (or "2 CVs and the details read from them"), "Scores and statuses for 1 job" (or "Their place in All CVs" if they're in no job), and "The list of emails sent to them".
  - Then "The original emails stay in your own inbox." Buttons "Cancel" and "Delete candidate".
  - After deleting, the window closes and the toast "Sana Ahmed deleted." offers "Undo". It works the same as deleting from the list.

#### CV

- A page-like view in a serif font showing the person's name, "Current role, City", email address, "Experience" ("Current role. 4 years"), "Education" and "Skills".
- Under Experience it shows up to 7 bullet lines. They are the CV quotes the AI found for each requirement the person met or partly met, across their jobs. People in no job get no bullet lines. This text is put together from the invented data, not from a real file.
- Under the page: "Text read from" with the file chip, and "CV files are stored privately. The original file opens through a link that expires after a few minutes." There is no button to open the original file yet.

Files: `src/app/(app)/(shell)/cvs/person-dialog.tsx`; store actions addToJob, deletePerson and restorePerson in `src/lib/store.tsx`.

### All CVs: upload window

Real uploads are described under [Step 5B](#step-5b-importing-and-uploading-cvs): the window looks the same, but says nothing about AI and closes when the upload starts, and the progress shows on the page. This part describes the invented data.

For CVs that didn't come through the inbox. It opens from "Upload CVs" on All CVs, or from any link to `/cvs?upload=1`. On a phone it fills the screen.

#### Choosing files

- Title "Upload CVs" and "Add CVs that didn’t come through your inbox, such as ones handed in on paper and scanned."
- If there's no AI key: "No AI key is added, so uploaded CVs can’t be read." with "Add an AI key". The upload button is then greyed out.
- A dashed drop area: "Drag CV files here" (hidden on phones). While files are dragged over it, it turns blue and says "Drop the files to add them".
- A "Choose files" button opens the file picker. It becomes "Choose more files" once some are chosen, and is full width on phones. The picker offers PDF, Word (.doc, .docx) and images (.jpg, .jpeg, .png), several at once. On a phone it opens the phone's files or camera roll.
- "PDF, Word or image files, up to 10 MB each. You can choose several at once."
- Chosen files appear in a list with a line such as "3 ready to upload." or "3 ready to upload. 1 can’t be uploaded."
  - Each file shows its name and size ("2.4 MB", "830 KB"), or a red reason: "Not a PDF, Word or image file", "12.3 MB. The limit is 10 MB" or "The file is empty".
  - Each has an "x" button to remove it. Choosing the same file again (same name and size) is ignored.
- Up to 50 files at a time. Beyond that: "Choose up to 50 files at a time. The first 50 are kept."
- "Add to a job" dropdown: "Don’t add to a job yet" (the default) or any open job. The help line under it:
  - With no job: "The CVs stay in All CVs. You can add them to a job later."
  - With a job: "The AI reads each CV and scores it against this job."
  - Always followed by "Someone who is already in All CVs stays one person, with both CVs stored."
- Errors when pressing upload: "Choose at least one CV to upload." with no files, or "None of these files can be uploaded. Choose PDF, Word or image files up to 10 MB." when every file has a problem. Files with a problem are skipped.
- At the bottom (it stays in view while scrolling): "Cancel" and "Upload 3 CVs" (or "Upload 1 CV", or "Upload CVs" with nothing chosen). On a phone they stack with the upload button on top.

#### Uploading (simulated)

- A progress bar with a percentage and "Checking and reading 2 of 3 CVs…", plus "Each file is checked for viruses before the AI reads it."
- The fake upload moves one file about every 0.4 seconds. No virus check or AI reading really happens.
- The window can't be closed during this step.

#### Finished

- Title "Upload finished" and "3 CVs uploaded" with a green tick (this counts every file that was uploaded, merged ones included). Then only the lines that apply:
  - Without a job: "2 new CVs added to All CVs. Add them to a job when you are ready."
  - With a job: "2 new candidates added to HR Officer, scored and ranked."
  - "Sana Ahmed was already in All CVs. Kept as one person, with both CVs stored." If someone already in All CVs comes up in two or more files of the same upload, it ends "with every CV stored" instead.
  - "Zoya Kareem was in more than one file. Kept as one person, with every CV stored." for a new person whose name comes up in two or more files of the same upload.
  - "1 file was skipped: not a PDF, Word or image file, or larger than 10 MB." Empty files are counted here too.
- Buttons:
  - "Upload more": back to choosing, with an empty list. The job choice stays.
  - "Review candidates": only when a job was chosen. Opens AI screening for that job.
  - "Done".

#### How an uploaded CV is "read" (simulated)

- **Name**: taken from the file name. The extension is dropped, and words such as CV, resume, final, updated, new, latest, scan, copy, version numbers like "v2" and plain numbers are ignored. The first three words remain, with capital letters: "Sana_Ahmed_CV_final.pdf" becomes "Sana Ahmed".
- **No name in the file name** (for example "scan-0042.jpg"): a name is taken from a fixed list of invented names (Nida Farooq, Usman Tariq, Mahnoor Aslam, Faisal Qureshi, Saba Javed, Danish Rafiq, Amna Yousaf, Haris Mehmood), choosing one nobody in the workspace already has.
- **Already in All CVs** (same name, ignoring capitals): kept as one person and listed in the "already in All CVs" line. Their CV count goes up by one for each file. If a job was chosen and they weren't in it yet, they're also added to that job as "New".
- **The same new name twice in one upload**: kept as one new person, with every file counted, so two files show "2 CVs". They are listed in the "in more than one file" line.
- **A new person** gets an invented email address made from their name (for example sana.ahmed@example.com). Their current role (for example "Executive at Ravi Textiles"), city (Lahore, Karachi, Islamabad, Rawalpindi, Faisalabad or Multan) and 0 to 6 years of experience are picked from the file name, so the same file always gives the same person. Education is "Not stated in the CV". Image files count as scans. Added shows as "Uploaded today".
  - With a job: they join that job as "New", with made-up results. Their skills are the requirements they met (up to 5).
  - Without a job: they appear in All CVs as "Not in a job yet", with no skills.

Files: `src/app/(app)/(shell)/cvs/upload-dialog.tsx`; store actions planUpload and applyUpload in `src/lib/store.tsx`; name, email and file-size helpers in `src/lib/people.ts`.

## Part 4: AI screening, Candidates and Emails

### AI screening (/screening)

Ranks the CVs for one job, best match first, and shows the proof from each CV. Browser tab title: "AI screening". Heading "AI screening", with the line "Best match first. The AI suggests; you decide." With real people, the AI checks each requirement: see [Step 6B](#step-6b-scoring-cvs-for-each-job). This part describes the invented data, where what each CV "says" is invented and the app works out the score from that.

While the page is starting up, it briefly shows the heading with two grey, gently pulsing boxes in place of the content.

#### How you get here

- "AI screening" in the side menu (on phones, the "Screening" tab at the bottom).
- Links from other screens that open a job, and sometimes one candidate. For example, clicking a name on the Candidates screen opens that candidate here. The chosen job and candidate are stored in the page address, so a link can open exactly that view.
- If the address names no job, or a job that no longer exists, the first open job is shown (MERN Stack Developer with the starting data).

#### Choosing a job

- A "Job" dropdown (beside the heading on screens 1024 pixels and up, under it on smaller ones) lists every job as "Title (CODE)", in two groups: "Open jobs" and "Closed jobs" (the closed group only appears when there are closed jobs). Closed jobs can still be screened.
- Choosing another job clears all filters and closes the open candidate. It does not add a step to the browser's Back history.

#### The ranked list

- Above the list, a count: "9 candidates" (or "1 candidate"), or "Showing 3 of 9 candidates" when filters hide some.
- Each row shows:
  - the position in the list as it is currently filtered (1, 2, 3…), so the numbers change when you filter
  - the candidate's name
  - the AI score (number, four grey bars and the label)
  - their current role
  - their status badge (dot and word) and their city
  - a purple "Saved earlier" badge, if it applies (see below)
  - on phones, an arrow on the right showing the row opens a new screen
- On a laptop, the open candidate's row has a blue border and a light blue background. Rows get a light grey background on hover, and the name turns blue.

#### Filters

- A "Filters" button sits beside the count. When filters are on it shows how many, for example "Filters (2)". Clicking it opens or closes a filter panel with six dropdowns in two columns:

| Filter | Options | What it does |
|---|---|---|
| Score | "Any score", "80 and up", "60 and up", "40 and up", "Below 40" | Uses the score number, not the label. Someone scoring 73 but labelled Partial still appears under "60 and up". |
| Experience | "Any", "Below", "Exact", "Above" | Uses the experience label (see the rules below). |
| Must-haves | "Any", "All met or partly met", "Missing one or more" | Whether any must-have requirement is missing. |
| Skill met | "Any skill", then every requirement of this job (must-haves and nice-to-haves) | Keeps only people who fully meet that requirement. Partly met does not count. |
| City | "Any city", then every city that this job's candidates live in, A to Z | |
| Status | "Any status", "New", "Shortlisted", "Pending", "Hired", "Rejected", "Saved" | |

- When at least one filter is on, a "Clear filters" button appears at the bottom of the panel.
- When the panel is closed but filters are on, each filter shows as a small removable tag above the list, for example "Score: 80 and up ×", "Experience: Below ×", "No must-have missing ×" or "Missing a must-have ×", "Skill: React ×", "City: Lahore ×", "Status: Pending ×". Clicking a tag removes just that filter.
- Filters are forgotten when you change job. The panel closes when you leave the page.
- If the filters hide everyone: "No candidates match these filters." with "9 candidates are hidden by the filters." (or "1 candidate is hidden…") and a "Clear filters" button.

#### Phones and laptops

- **Laptop and tablet (768 pixels wide and up):** the list is on the left (a little wider from 1024 pixels) and the open candidate is on the right. If no candidate has been chosen, the first one in the filtered list is open. Clicking another row swaps the candidate on the right without adding Back history. The candidate panel has a frame, stays in view as the page scrolls, and scrolls on its own if it is taller than the screen.
- **Phone (under 768 pixels):** only the list shows. Tapping a candidate opens them as a screen of their own, scrolled to the top, with the heading, job dropdown, filters and list hidden. At the top: a "Back to list" button and the job title. "Back to list", and the phone's own Back button, return to the list.

#### The candidate's details

**Top part**

- Name, current role, then city and email address.
- A "Status" box showing the current status badge. It is always visible, on phones as well.
- Badges, when they apply:
  - "Saved earlier" (purple)
  - "Scanned CV, read with text recognition" (grey), for CVs that were a scan or photo
  - "Sent 2 CVs. Both are stored" (blue), when the person sent more than one CV file. From three files it reads, for example, "Sent 3 CVs. All are stored"
- If the open candidate is hidden by the current filters: "This candidate is hidden by the filters on the list."
- Previous and next arrows with "3 of 9" between them, to step through the filtered list. The left arrow is greyed out on the first candidate and the right arrow on the last. If the open candidate is hidden by the filters, it says "Not in list" and both arrows are greyed out. On screens 640 pixels wide and up the arrows sit at the top right; on narrower phones they sit under the badges.

**Decision buttons**

- Four buttons: "Shortlist", "Pending", "Save", "Reject". The current status is filled blue with a tick (the tick is hidden on very narrow phones). On hover, "Reject" turns red and the others turn blue.
- Hovering shows a short explanation: Shortlist "Selected for interview", Pending "Reviewed, not decided", Save "Good for a future role", Reject "Not going ahead".
- On a laptop, a line under the buttons says "Not reviewed yet. Choose what happens next." for a New candidate, otherwise "Now: " plus the explanation, for example "Now: selected for interview." This line is hidden on phones.
- On a laptop the buttons sit under the name and stay at the top of the panel while you scroll. On a phone they sit in a bar fixed to the bottom of the screen, just above the bottom tabs, four in a row. Space is left at the end of the page so the bar never covers content.
- "Hired" and "New" have no button here. They can only be set from the Candidates screen.

**AI score and experience** (a grey box, two columns on screens 640 pixels and up)

- "AI score": the score, bars and label. Under it, either "A must-have is missing, so the label can’t go above Partial." (with a warning icon) or "A suggestion from the CV, not a decision."
- "Experience": the label in bold ("Below", "Exact" or "Above"), then for example "4 years. The job asks for 2 to 4 years." Zero years reads "No relevant experience. The job asks for 1 to 3 years."; one year reads "1 year". If the job's minimum and maximum are the same: "The job asks for 3 years." For "Above" it adds: "More experience is information, not a reason to reject."

**Must-haves and Nice-to-haves**

- Two lists, each with a count of fully met requirements on the right, for example "3 of 4 met". The Nice-to-haves list is left out if the job has none.
- Each requirement shows its name and the result, marked by a shape rather than a colour (all in pencil grey):

| Result | Mark |
|---|---|
| "Met" | a filled circle |
| "Partly met" | a half-filled circle |
| "Missing" | an empty dashed circle |

- Under each requirement, the proof from the CV: one line, in the serif font and in curly quotes, with the key words marked in yellow highlighter. For example, a React line might read "Built and maintained a React dashboard used by 40 branch managers." with "Built and maintained a React dashboard" highlighted.
- A met requirement uses one of the job's "met" lines, a partly met one uses a "partly" line. The same candidate always gets the same line. A missing requirement says "Not found in the CV."
- For a requirement HR types in when adding or editing a job, the proof lines are general ones built from its name. For a requirement called "Excel": met reads "Excel in the current role, used every day." or "Two years of Excel at a previous company.", and partly met reads "Some Excel in a short course." The highlighted words are "Excel", "Two years of Excel" and "Some Excel".

**Check in interview**

- A dashed box for each thing a CV can't prove. There is one, the same for every job: "Spoken English", with "A CV can’t prove this. Ask about it in the interview."

**Fairness note** at the bottom: "Name, photo, age, gender, religion and marital status are not used for the score. The AI never changes a status: only you can."

#### Making a decision

- Clicking a decision button changes the status straight away. Clicking the button that is already chosen does nothing.
- A message appears at the bottom of the screen with an "Undo" button: "Hira Baig shortlisted.", "… kept pending.", "… saved for a future role." or "… rejected." Undo puts back the status the person had before.
- The candidate stays open. If a Status filter is on and the new status doesn't match, they drop out of the list. If you had clicked on them, they stay open and the panel shows "Not in list". On a laptop, if they were only open because they were first in the list, the new first candidate opens instead.
- A status belongs to one candidate in one job. The change shows straight away on the Candidates screen and elsewhere in the app. Changing a status sends no email and does not change the score.
- Messages like this sit at the bottom centre on phones (above the bottom tabs) and the bottom right on laptops. They go away after 6 seconds, but stay while the pointer or keyboard focus is on them. At most three show at once, and each has a close button.

#### Scores, labels and ranking (the rules)

- **Score:** out of 100, worked out by the app the same way for everyone. Each requirement is worth 1 point if met, half a point if partly met and nothing if missing. Must-haves count double. The total is turned into a percentage and rounded to a whole number. Example: the MERN job has 4 must-haves and 3 nice-to-haves (11 points in all). Hira Baig meets everything except cloud hosting, so she earns 10 of 11 points, which is 91.
- **Label:**

| Score | Label | Bars |
|---|---|---|
| 80 to 100 | Strong | 4 |
| 60 to 79 | Good | 3 |
| 40 to 59 | Partial | 2 |
| 0 to 39 | Weak | 1 |

- **Must-have rule:** if any must-have is missing (not even partly met), a Strong or Good label drops to Partial. The number stays the same. For example, Zainab Rafiq scores 73 but is labelled Partial because React is missing.
- **Experience label:** "Below" if the CV's years are under the job's minimum, "Above" if over the maximum, otherwise "Exact" (the minimum and maximum both count as Exact).
- **Ranking ("best match first"):** by label first (Strong, Good, Partial, Weak), then by score from high to low, then by name A to Z. So a Good 64 ranks above a Partial 73.
- **"Saved earlier":** a mark stored with a candidate meaning they were saved for a future role from an earlier job. In the starting data only Faraz Haider has it. It has no effect on the score or the ranking. Choosing "Save" does not add it.
- **CVs imported later** (from the inbox or All CVs) get invented results too, which stay the same each time for the same CV. If HR adds a requirement to a job, every candidate in that job gets an invented result for it.

#### Empty states

- No job to show: "No jobs yet." with "Add a job first. Candidates are ranked against its requirements." and an "Add a job" button that goes to Jobs. This shows only when there are no jobs at all. When every job is closed, the screen opens the first closed job instead, and the dropdown shows only the "Closed jobs" group.
- A job with no candidates: "No CVs imported for [job title] yet." with "Import the CVs for this job from your inbox. They are ranked here as soon as they are read." and an "Open inbox" button. Every starting job has candidates, so this only shows for a job you add.

#### Starting data

27 invented candidates across 5 jobs, in the order they rank:

| Job (requirements, experience asked) | # | Candidate | Score | Label | Experience | Status | Notes |
|---|---|---|---|---|---|---|---|
| MERN Stack Developer, MERN-01 (4 must, 3 nice; 2 to 4 years) | 1 | Hira Baig | 91 | Strong | Exact (4) | New | |
| | 2 | Usman Qureshi | 86 | Strong | Above (7) | New | |
| | 3 | Areeba Khalid | 77 | Good | Exact (3) | Shortlisted | |
| | 4 | Mahnoor Akhtar | 73 | Good | Exact (2) | Pending | |
| | 5 | Talha Rehman | 73 | Good | Above (5) | Pending | |
| | 6 | Faraz Haider | 64 | Good | Below (1) | New | Saved earlier |
| | 7 | Zainab Rafiq | 73 | Partial | Exact (3) | New | Missing a must-have (React) |
| | 8 | Iqra Naveed | 32 | Weak | Below (0) | Rejected | Missing a must-have |
| | 9 | Danish Mirza | 23 | Weak | Below (0) | New | Missing must-haves; scanned CV |
| HR Officer, HRO-02 (3 must, 3 nice; 1 to 3 years) | 1 | Kamran Yousaf | 89 | Strong | Above (4) | New | |
| | 2 | Waleed Chaudhry | 78 | Good | Exact (3) | Shortlisted | |
| | 3 | Rabia Saleem | 72 | Good | Exact (2) | New | Imported today |
| | 4 | Sobia Nadeem | 72 | Good | Exact (2) | Pending | |
| | 5 | Asad Butt | 44 | Partial | Below (0) | Pending | |
| | 6 | Nimra Shafiq | 17 | Weak | Below (0) | New | Missing must-haves |
| Accounts Assistant, ACC-03 (3 must, 3 nice; 1 to 3 years) | 1 | Laiba Imtiaz | 94 | Strong | Exact (3) | Shortlisted | |
| | 2 | Junaid Aslam | 78 | Good | Exact (2) | Pending | |
| | 3 | Omer Farooq Malik | 78 | Good | Above (4) | Saved | |
| | 4 | Saad Hashmi | 67 | Good | Exact (1) | New | |
| | 5 | Mehwish Anjum | 61 | Good | Above (5) | New | |
| | 6 | Noor ul Ain Sheikh | 28 | Weak | Below (0) | Rejected | Missing a must-have |
| Customer Support Lead, CSL-04 (3 must, 3 nice; 3 to 5 years) | 1 | Fatima Awan | 94 | Strong | Exact (4) | New | Imported today |
| | 2 | Hamza Malik | 72 | Good | Exact (3) | New | |
| | 3 | Sara Imran | 61 | Good | Below (2) | Pending | |
| | 4 | Bilal Anwar | 50 | Partial | Below (2) | New | Missing a must-have |
| Warehouse Supervisor, WHS-05, closed (3 must, 3 nice; 3 to 6 years) | 1 | Arsalan Khan | 94 | Strong | Exact (6) | Hired | |
| | 2 | Shahid Latif | 56 | Partial | Below (2) | Rejected | |

- Cities include Lahore, Karachi, Islamabad, Rawalpindi, Multan, Faisalabad, Hyderabad and Gujranwala. Every email address ends in @example.com.
- No starting candidate has sent two CVs. Usman Qureshi gets "Sent 2 CVs. Both are stored" once his updated CV is imported from the inbox into the MERN job.

Files: src/app/(app)/(shell)/screening/page.tsx, screening-view.tsx, candidate-detail.tsx; src/lib/candidates.ts; store action setStatus in src/lib/store.tsx

### Candidates (/candidates)

Everyone, grouped by status, across all jobs. Browser tab title: "Candidates". Heading "Candidates", with "Work through each status. A status belongs to a candidate and a job together." Someone who applied for two jobs appears twice, once for each job, and can have a different status in each.

#### Filters

| Filter | Options |
|---|---|
| Job | "All jobs", then each job as "Title (CODE)", with ", closed" after closed ones, for example "Warehouse Supervisor (WHS-05), closed" |
| Score | "Any score", "80 and up", "60 and up", "40 and up", "Below 40" (by the number, as in AI screening) |
| Imported | "Any time", "Last 7 days" (imported today or in the 6 days before), "Last 30 days" |

- A "Clear filters" button appears when any filter is on.
- The filters apply before the tabs, so the counts on the tabs always match them.
- On phones the Job dropdown takes the full width, with Score and Imported side by side under it. From 640 pixels wide they sit in one row.

#### Status tabs

- Six tabs with counts: "New", "Shortlisted", "Pending", "Hired", "Rejected", "Saved". "New" is chosen when the page opens. The chosen tab is dark with white text.
- On phones narrower than 640 pixels the tab row runs edge to edge and scrolls sideways.
- Starting counts (no filters): New 13, Shortlisted 3, Pending 6, Hired 1, Rejected 3, Saved 1.

#### Summary line and "Email these candidates"

- Under the tabs, for example "13 new candidates for all jobs. Not reviewed yet." or "3 shortlisted candidates for MERN Stack Developer. Selected for interview." The second sentence (the status explanation) is hidden on phones narrower than 640 pixels.
- On every tab except "New", when the list isn't empty, a button reads "Email these 3 candidates" (or "Email this candidate"). It is full width on narrow phones. It goes to the Emails screen with the "Write email" window already open, the status and job (if one is filtered) already chosen, and exactly the candidates in the list already ticked (see "Write email window"). New candidates get no button, because nothing has been decided about them yet.

#### The list

- Sorted best match first (label, then score, then name), with all jobs mixed together. On the New tab this starts with Fatima Awan (94), Hira Baig (91), Kamran Yousaf (89) and Usman Qureshi (86).
- **Laptop (768 pixels and up):** a table with the column headings "Candidate", "Job", "AI score", "Imported", "Status".
- **Phone:** each person is a card: name, role and badge; then the job, for example "MERN Stack Developer, MERN-01"; then the score with "Imported Yesterday" on the same line; then the status dropdown.
- Each person shows:
  - the name as a link, which opens AI screening for that job with this person open
  - their current role
  - a "Saved earlier" badge if it applies
  - the job title and code, with ", closed" for a closed job
  - the AI score (number, bars and label)
  - when the CV was imported: "Today", "Yesterday" or a date such as "24 Dec"
  - a status dropdown with the status dot, offering all six statuses
- Rows get a light grey background on hover.

#### Changing a status

- Choosing a new status in a row's dropdown moves the person straight away. They leave the current tab and the counts update.
- A message appears: "Hira Baig moved to Shortlisted." with "Undo", which puts back the previous status.
- This is the only screen where you can set "Hired", or put someone back to "New".

#### Empty states

- New tab, no filters: "No new candidates." with "Everyone has been reviewed. New CVs show up here after you import them." and an "Import CVs" button that goes to the Inbox.
- Any tab with filters on: for example "No shortlisted candidates with these filters." with a "Clear filters" button. The line under it is the New-tab text above on the New tab, or the text below on the others.
- Shortlisted, Pending, Saved and Rejected tabs, no filters: for example "No shortlisted candidates." with "When you mark someone as shortlisted in AI screening, they show up here." and no button.
- Hired tab, no filters: "No hired candidates." with "When you change someone’s status to Hired, they show up here." and no button. (Hired can only be set on this screen.)

Files: src/app/(app)/(shell)/candidates/page.tsx, candidates-view.tsx; src/lib/candidates.ts; store action setStatus in src/lib/store.tsx

### Emails (/emails)

Sent emails and reusable templates. Browser tab title: "Emails". Nothing is really sent yet: sending is acted out in the browser.

#### Top of the page

- Heading "Emails". The line under it depends on whether the company inbox is connected (it is in the starting data):
  - connected: "Emails go from careers@example.com. Replies come to that inbox."
  - not connected: "Write to candidates and keep the words you use often."
- A blue "Write email" button with a send icon, top right (full width on phones narrower than 640 pixels). It is greyed out and can't be clicked when the inbox isn't connected.
- When connected: "Today: 0 of 200 emails sent. The limit keeps your company email from being marked as spam." The count includes today's emails that are still sending, but not ones that failed.
- When not connected: a note box instead, "Emails go from your company inbox, so replies reach you. Connect it to write to candidates.", with a "Connect your inbox" link to the email part of Settings.
- Two tabs with counts: "Sent" (9 at the start) and "Templates" (4). The Sent tab keeps its filters when you switch to Templates and back.

#### Sent tab

**Filters**

| Filter | Options |
|---|---|
| Job | "Any job", then "Open jobs" and "Closed jobs" groups, each job as "Title (CODE)" |
| Written with | "Anything", a "Templates" group listing every current template by name, "AI draft", "Written by you" |
| Sent | "Any time", "Today", "Last 7 days", "Last 30 days" |

- A count: "9 emails. 1 not delivered". The "not delivered" part counts every failed email, whatever the filters.
- A "Clear filters" link appears when any filter is on.

**The list**, newest first (by day, then time):

- On screens 1024 pixels wide and up, a table with the headings "To", "Email", "Written with", "Sent". On narrower screens each email is a stacked row.
- Each email shows:
  - the recipient's name
  - the job code, or "Job deleted" if the job has been deleted since
  - the subject, and the start of the message on one line
  - how it was written: the template's name, "Written by you", "Template, since deleted", or "AI draft" in grey with a pencil icon
  - the date and time, for example "23 Dec, 10:14" or "Today, 14:02"
  - the delivery status: "Sending" with a spinning ring, "Sent" with a green tick, or "Not delivered" in bold red with a warning icon
- Clicking anywhere on a row opens the email.
- **"Cancel"** link, while an email is still "Sending": removes it from the list. Message: "Email to Hira Baig cancelled. It was not sent." (no Undo).
- **"Try again"** link, on a "Not delivered" email (only when the inbox is connected). Message: "Sending again to Noor ul Ain Sheikh…". The email shows "Sending" and turns to "Sent" after about 2.5 seconds. A retry always succeeds.

**Empty states**

- Nothing sent at all: "No emails sent yet" with "Emails you send to candidates show here, with whether they were delivered." and a "Write your first email" button (only when the inbox is connected).
- Filters hide everything: "No emails match these filters" with a "Clear filters" button.

#### Opening a sent email

- A wide window titled "Email to [name]". Under the title: "[Job title]. Sent [today / yesterday / 23 Dec] at [time]." For a deleted job it says "Job since deleted." instead of the title.
- The delivery status, then how it was written ("Written from an AI draft" with a pencil icon, or the template name, or "Written by you").
- The email as the candidate sees it: "From" (the company inbox), "To" as "Name <email>", "Subject", and the message in the serif font.
- If it was not delivered, a pink box:
  - connected: "The email server turned this one away. Check the address, then try again." with a "Try again" button (the same message as above; the window stays open and the status updates)
  - not connected: "The email server turned this one away. Connect your inbox to try again." with a link
- There is no Cancel button in this window.

#### Templates tab

- Intro: "Words you send often. Details in blue, such as First name, are filled in for each candidate." A "New template" button with a plus icon sits beside it (full width on narrow phones).
- Templates are cards, two per row on screens 1024 pixels and up. Each card shows:
  - the name, plus a grey "Comes with HireSorted" badge on the three built-in templates
  - a line such as "For shortlisted candidates. Used 3 times. Changed 10 Dec." ("Not used yet" if never used, "Changed today" after an edit). The use count includes every email sent with it, failed ones too.
  - a grey box with the subject in bold and the message (cut off after four lines). Placeholders show as small blue tags with their plain name, for example "First name" instead of {first_name}.
  - buttons: "Use" (blue; opens Write email with this template; greyed out when the inbox isn't connected), "Edit", and "Delete" (red, only on templates you added; built-in templates can't be deleted)
- **Deleting:** a small window asks "Delete “Documents before joining”?" with "Emails already sent with it stay in Sent." and the buttons "Cancel" and "Delete template" (red). After deleting, the message "Template “Documents before joining” deleted." has "Undo", which puts it back in the same place. Sent emails that used a deleted template show "Template, since deleted".

#### New template and Edit template window

- Title "New template" or "Edit “Invite to interview”". Under it: "Words in curly brackets, such as {first_name}, are filled in for each candidate when you send."
- Fields:
  - "Template name"
  - "Used for": "For shortlisted candidates", "For candidates you reject", "For candidates you save", "Other". New templates start on "Other". On built-in templates this dropdown is greyed out, with the note "This template comes with HireSorted, so what it is used for can’t change. You can change the words."
- A "Write" / "Preview" switch.
- **Write:**
  - "Add a detail that changes for each candidate:" with six buttons: "First name", "Full name", "Job title", "Job code", "Company", "Your name". A button puts the matching placeholder, such as {first_name}, where the cursor is in Subject or Message, whichever you were last in (Message if you haven't clicked either). The cursor then sits just after it.
  - "Subject"
  - "Message", in the serif font. A new template's message starts as "Dear {first_name}," followed by blank lines, then "Kind regards," / {your_name} / {company}.
- **Preview:** "How it reads for Hira Baig, who applied for MERN Stack Developer." followed by the email filled in for that example person, with From and To lines. The example is the first candidate in the list of everyone (Hira Baig with the starting data, or the most recently imported person after an import). An empty subject shows "No subject yet" and an empty message "No message yet".
- Buttons at the bottom: "Cancel" and "Add template" (new) or "Save template" (edit).
- **Checks when saving**:
  - no name: "Give the template a name, such as “Invite to second interview”."
  - no subject: "Write a subject line."
  - no message: "Write the message."
  - an unknown word in braces: "{frist_name} isn’t a placeholder. Use the buttons above to add one, or remove the braces." (with several: "… aren’t placeholders. …")
  - If anything is wrong, the window switches back to Write and puts the cursor in the first field with a problem.
- **After saving:** "“Invite to interview” saved." (edit) or "Template “Second interview” added." (new). The template's changed date becomes today. New templates go at the end of the list.
- **Closing** with the X, Escape, a click on the dark area outside, or "Cancel": after any change, a small window asks "Discard your changes?" with "The template stays as it was." and the buttons "Cancel" and "Discard changes" (red). With no changes it just closes.

#### Placeholders

| Placeholder | Button | Filled in with |
|---|---|---|
| {first_name} | First name | The first word of the candidate's name |
| {full_name} | Full name | The candidate's full name |
| {job_title} | Job title | The job they applied for ("the role" if the job is missing) |
| {job_code} | Job code | The job's code (blank if the job is missing) |
| {company} | Company | The workspace name, Chenab Logistics ("our company" if the name is blank) |
| {your_name} | Your name | The signed-in user's name, Ayesha Siddiqui |

#### Windows on phones

- On phones narrower than 640 pixels, the large windows (an opened email, a template, Write email) fill the whole screen. The bottom buttons stack, with the main button on top. Confirmation questions are always a small window in the middle.
- Every window closes with its X, with Escape, or with a click on the dark area outside, and keeps keyboard focus inside while open.

#### Starting data

Workspace "Chenab Logistics". The connected inbox is careers@example.com. The signed-in user is Ayesha Siddiqui. Today is 30 Dec 2026, and nothing has been sent today.

**Templates**

| Template | Used for | Subject | Built in | Used | Changed |
|---|---|---|---|---|---|
| Invite to interview | For shortlisted candidates | "Interview for {job_title} at {company}" | Yes | 3 times | 10 Dec |
| Not going ahead | For candidates you reject | "Your application for {job_title}" | Yes | 3 times | 10 Dec |
| Saved for a future role | For candidates you save | "Keeping your CV on file at {company}" | Yes | 1 time | 10 Dec |
| Documents before joining | Other | "Documents needed before you join {company}" | No | 1 time | 30 Oct |

- "Invite to interview" asks the candidate to reply with two or three times next week. "Not going ahead" politely declines. "Saved for a future role" offers to keep the CV on file and says the candidate can reply to have their details deleted. "Documents before joining" asks for a CNIC copy, the last degree or certificate, and two passport-size photos.

**Sent emails** (9, with the placeholders already filled in)

| To | Job | Written with | Sent | Status |
|---|---|---|---|---|
| Areeba Khalid | MERN-01 | Invite to interview | 23 Dec, 10:14 | Sent |
| Waleed Chaudhry | HRO-02 | Invite to interview | 20 Dec, 15:40 | Sent |
| Laiba Imtiaz | ACC-03 | Invite to interview | 13 Dec, 09:05 | Sent |
| Talha Rehman | MERN-01 | AI draft ("MERN Stack Developer: a question about your Node.js work", asking for a Node.js project link and notice period) | 11 Dec, 12:30 | Sent |
| Iqra Naveed | MERN-01 | Not going ahead | 9 Dec, 17:02 | Sent |
| Noor ul Ain Sheikh | ACC-03 | Not going ahead | 26 Nov, 11:48 | Not delivered |
| Omer Farooq Malik | ACC-03 | Saved for a future role | 16 Nov, 14:15 | Sent |
| Shahid Latif | WHS-05 | Not going ahead | 3 Nov, 10:00 | Sent |
| Arsalan Khan | WHS-05 | Documents before joining | 1 Nov, 16:20 | Sent |

Files: src/app/(app)/(shell)/emails/page.tsx, emails-view.tsx, template-dialog.tsx, email-parts.tsx; src/lib/emails.ts; store actions saveTemplate, deleteTemplate, restoreTemplate, cancelEmails, retryEmail in src/lib/store.tsx

### Write email window (on the Emails screen)

A wide window titled "Write email" that takes you through three steps. At the top: "Step 1 of 3" and three bars labelled "Candidates", "Message", "Preview and send". Finished and current steps have blue bars, and the current step's name is in bold. When you change step, keyboard focus moves to the new step's heading. Going back keeps what you entered.

#### Ways to open it, and what is already filled in

| Opened from | Job | Status | Ticked | Template |
|---|---|---|---|---|
| "Write email" or "Write your first email" | All jobs | Any status | Nobody | None |
| "Use" on a template | All jobs | The template's status (for example Shortlisted for "Invite to interview"); Any status for "Other" templates | Nobody | That template |
| "Email these candidates" on Candidates | The filtered job, or All jobs | The tab's status | Exactly the people listed there | The template for that status: "Invite to interview" (Shortlisted), "Not going ahead" (Rejected), "Saved for a future role" (Saved); none for Pending or Hired |

- The "Email these candidates" link only opens the window when the inbox is connected. When the window closes, the page address is tidied back to plain /emails.
- If several templates share a "Used for" status, the first one in the template list is picked.
- The page address can also name a template, but no screen links that way.

#### Step 1: "Who is this email for?"

- "Job" dropdown ("All jobs", then the "Open jobs" and "Closed jobs" groups) and "Status" dropdown ("Any status", "New", "Shortlisted", "Pending", "Hired", "Rejected", "Saved").
- A list of matching candidates, A to Z by name, with a checkbox on each. Each row shows the name, job code, email address, status badge, and "Emailed today" or "Emailed 23 Dec" if they have been sent an email before (failed ones don't count). Ticked rows are tinted blue. The list scrolls once it is long.
- "Select all" ticks or unticks everyone in the list. When only some are ticked it shows a dash. On the right: "3 of 9 chosen".
- Only ticked people who are in the list as currently filtered are counted and emailed. Someone ticked and then hidden by changing Job or Status stays ticked but is left out.
- No matches: "No candidates with this job and status. Choose another status, or All jobs."
- Buttons: "Cancel" and "Next: write the message". With nobody ticked: "Choose at least one candidate."
- **Who an email can go to:** any candidate in any job (open or closed) with any status, New and Hired included. It always goes to the email address stored for that candidate. You can't type in an address. A person in two jobs is listed once for each job, and gets one email for each row ticked.

#### Step 2: "Write the message for 3 candidates"

- "Start from a template": "No template" or any template. Choosing a template replaces the subject and message with its words. Choosing "No template" keeps the words already there.
- "Draft with AI" button with a pencil icon. It is only shown when the workspace has an AI key (it does in the starting data) and the AI panel is closed. Without a key, a small note says "To draft emails with AI, add a key first." with an "Add an AI key" link to the AI part of Settings.
- The same six placeholder buttons as in the template window, then "Subject" and "Message" (in the serif font).
- A line under the message says where the words came from:
  - "From the template “Invite to interview”. Changes here don’t change the template."
  - "From an AI draft. Check every line before you send."
  - "Written by you."
  - Editing a template's words here still records the email as sent with that template.
- Buttons: "Back" and "Next: preview". Checks:
  - no subject: "Write a subject line, or choose a template."
  - no message: "Write the message, or choose a template."
  - an unknown word in braces: the same message as in the template window
  - The cursor moves to the field with the problem.

**Draft with AI** (simulated)

- A grey panel titled "Draft with AI", with a close button.
- Field "What should the email say?", with the example text "For example, ask for their salary expectations and notice period". Hint: "The draft uses each candidate’s name and job. Nothing changes below until you use it."
- "Write draft" button (pressing Enter in the field does the same). For about a second it shows a spinner and "Writing the draft…". If the field is empty: "Tell the AI what the email should say."
- The draft appears in a white box headed "AI draft. Check it before you use it.", filled in for the first ticked candidate. The button now reads "Write it again".
- "Use this draft" puts the draft's subject and message into the fields (with placeholders, so each candidate gets their own name and job), sets the template to "No template", and closes the panel. "Discard" throws the draft away.
- No AI is called. Every draft follows one fixed pattern built from your request:
  - Subject: "{job_title} at {company}: a quick question"
  - Message: "Dear {first_name}, Thank you for applying for the {job_title} role at {company}. Before we decide on next steps, could you please tell us about [your request]? A short reply to this email is all we need. Kind regards, {your_name} {company}"
  - Your request is tidied first: a leading "please", "ask", "ask them", "ask for", "ask about", "request" or "find out" is dropped, along with full stops or exclamation marks at the end; "their" becomes "your" and "they" becomes "you"; and the first letter is made small. "Ask for their salary expectations and notice period" becomes "could you please tell us about your salary expectations and notice period?"

#### Step 3: "Check the email before it goes"

- "Preview for [name]", with previous and next arrows and "1 of 3" to check each ticked candidate's copy (only when more than one is ticked; each arrow is greyed out at its end).
- The email exactly as that candidate will get it: From, To ("Name <email>"), Subject and message, with every placeholder filled in.
- A grey summary box:
  - "3 emails will go out from careers@example.com, one every few seconds. Replies come to that inbox."
  - "You can send 200 more emails today."
  - If a template is used and some ticked people have already been sent that same template (failed sends don't count): "Areeba Khalid, Waleed Chaudhry already got “Invite to interview”. They will get it again."
- Buttons: "Back" and "Send 3 emails" (or "Send 1 email"), with a send icon.
- **Daily limit:** 200 emails a day. Emails sent or still sending today count; failed ones don't. If more people are ticked than are left today, sending is blocked: "You can send 12 more emails today. Choose fewer candidates, or send the rest tomorrow." The limit is checked only when you press Send.

#### What sending does (simulated)

- The window closes, the page switches to the Sent tab, and one email per ticked candidate appears at the top of the list with "Sending". The date is today, and the time is your computer's clock time.
- A message says "Sending 3 emails…" with "Undo". Undo removes those emails that are still "Sending".
- After 7 seconds the first email turns to "Sent", and each next one follows 1.2 seconds later. Nothing actually leaves the browser, and new emails never fail.
- Each email records: the recipient's name and address, the job, the template (if any), how it was written ("template", "AI draft" or "written by you"), the subject and message already filled in for that person, the date, the time, and the delivery status. The "Today: … of 200" count and the template's "Used … times" go up.

#### Closing without sending

- With the X, Escape, a click on the dark area outside, or "Cancel" on step 1. If anything has been changed (a tick, a template choice, typing, or using an AI draft), a small window asks "Discard this email?" with "Nothing has been sent. The candidates you chose and the message are cleared." and the buttons "Cancel" and "Discard email" (red). If nothing has been changed, for example when it was opened from Candidates and closed straight away, it just closes.

Files: src/app/(app)/(shell)/emails/compose-dialog.tsx, email-parts.tsx; src/lib/emails.ts; src/components/ai-key-notice.tsx; store actions sendEmails, cancelEmails in src/lib/store.tsx

## Part 5: Settings

### Settings page

The Settings page holds everything about the person, the company, the inbox, the AI key and privacy. It is reached from "Settings" in the app's main menu, and from links on other screens (listed below). The browser tab reads "Settings | HireSorted".

#### Sections and their links

At the top is the heading "Settings" with the company name under it (for example "Chenab Logistics"). Below that is a menu of five sections. The chosen section shows its name as a heading and one line explaining it.

| Menu item | Page address | Line under the heading |
|---|---|---|
| Your profile | /settings | "How you log in, and the name candidates see." |
| Company | /settings?section=workspace | "Your company details, and who can sign in." |
| Email inbox | /settings?section=email | "Where CVs arrive, and where emails to candidates go from." |
| AI provider | /settings?section=ai | "The AI that reads and scores CVs, using your company’s own key." |
| Privacy and data | /settings?section=privacy | "How long CVs are kept, and deleting the workspace." |

- A missing or unknown section in the address opens "Your profile".
- Clicking a menu item changes the address without reloading the page. It does not add a step to the browser history, so the Back button leaves Settings instead of going to the previous section.
- All five sections stay loaded in the background. Unsaved changes in one section are still there when you switch to another section and come back.

Links from other screens that open a section directly:

| Where | Link text | Opens |
|---|---|---|
| Inbox page, when no inbox is connected | "Connect your inbox" (button) | Email inbox |
| Emails page, when no inbox is connected | "Connect your inbox" (link in the note) | Email inbox |
| A failed sent email on the Emails page, when no inbox is connected | "The email server turned this one away. Connect your inbox to try again." | Email inbox |
| Every "Add an AI key" notice (see the last section of this part) | "Add an AI key" | AI provider |

#### Phones and laptops

- Below 1024px wide the menu is one row that scrolls sideways. Below 640px it stretches to the edges of the screen with a line above and below; from 640px it sits in a rounded box only as wide as it needs. When a link opens a section that is off to the side (such as "Privacy and data"), the row scrolls by itself to show it.
- From 1024px the menu becomes a list down the left side, with a small icon by each item (a person, a building, an envelope, a pencil, a shield). The list stays in place while the page scrolls.
- The chosen menu item is shown in white bold text on a dark background.
- Buttons beside a value (such as "Change email") sit on the right from 640px, and on phones drop under the value and stretch to the full width.
- Pop-up windows: below 640px a normal window fills the whole screen; from 640px it is a window in the middle. Confirmation questions (such as "Turn off two-step sign-in?") are always a small window in the middle, even on a phone. Every window has a "Close" (X) button, and closes with the Escape key or a click on the dark area around it. On phones the buttons at the bottom of a window are stacked with the main action on top.
- Confirmation messages (toasts) appear at the bottom of the screen: in the middle above the bottom tabs on phones, in the bottom right from 768px. They go away after 6 seconds.

#### Where the values come from

| Setting | Where it comes from now |
|---|---|
| Your name | The database (the person's name in this workspace) |
| Login email | The login |
| Password | Changed for real (see below) |
| Change email, two-step sign-in | "Coming later" |
| Company name, industry, people at the company, country | The database |
| Keep CVs for | The database (12 months for a new workspace) |
| Company inbox, Trash setting, sent today, AI key | Not connected yet. A new workspace shows no inbox and no AI key. With the development "Invented data" switch on, they show the invented values from step 1 (careers@example.com connected, a Claude key "sk-ant-••••x7Qa"), kept in the browser's memory only |

Every save goes through the server, which checks who is asking before the database rules check again. Only the workspace's admin (the person who made it) can change the company details or how long CVs are kept, or delete it; anyone else gets "Only the workspace owner can change this."

Files: `src/app/(app)/(shell)/settings/page.tsx`, `settings-view.tsx`, `settings-panel.tsx`

### Your profile

Two white panels: "Your name" and "Sign-in".

#### Your name

- Panel text: "Shown in the menu, and at the end of emails you send."
- Field "Full name", filled with the current name. From 640px the field is limited to a medium width.
- At the bottom is a save bar:
  - Status text: "All changes saved." or, once the name differs from the saved one, "You have changes that aren’t saved." Spaces added at the start or end don't count as a change.
  - "Save name" button. It is dimmed and can't be pressed until something has changed.
  - "Discard" appears only when there is a change. It puts the saved name back.
- Saving an empty name shows "Enter your name. Candidates see it at the end of emails." and puts the cursor in the field. The error goes as soon as you type.
- "Save name" shows "Saving…" while the server saves it in the database (and with the login, so a workspace made later uses it too). It trims spaces from the ends and shows the toast "Name saved." The new name shows in the menu and in the Company section's Team panel, and stays after a reload.

#### Sign-in

The panel has three rows, divided by thin lines:

| Row | Shows | Action |
|---|---|---|
| Email | The login email | "Change email" in grey with a "Coming later" tag (no button) |
| Password | "Changing it logs you out on your other devices." | "Change password" button, opens the "Change your password" window |
| Two-step sign-in | "When you log in on a new device, we’ll also email you a 6-digit code. Someone who learns your password still can’t get in." | A "Coming later" tag |

Changing the email and two-step sign-in come later. Two-step sign-in is on the list of things needed before launch (step 9).

#### Change your password window

Title: "Change your password".

- Fields, each with the show/hide eye button:
  - "Current password"
  - "New password", with the five rules listed under it that tick themselves green as you type (an empty circle until met):
    - "At least 10 characters"
    - "An uppercase letter (A to Z)"
    - "A lowercase letter (a to z)"
    - "A number"
    - "A special character, such as ! @ # $"
  - "Type the new password again"
- Buttons: "Cancel" and "Change password".
- Checks, all shown at once, with the cursor put in the first wrong field:
  - Current password empty: "Enter your current password."
  - New password empty: "Choose a new password."
  - New password breaks a rule: "Choose a password that meets all five rules."
  - New password the same as the current one: "Choose a password you haven’t used here before."
  - Second box empty: "Type your password again."
  - The two new passwords differ: "The passwords don’t match. Type the same password in both boxes."
  - The current password is only checked for being right, not against the rules, so an older password works here
- The button shows "Changing…" while the server checks the current password with Supabase. A wrong one gets "That isn’t your current password. Check it and try again." Too many tries gets "Too many tries. Wait a few minutes and try again."
- Then the new password is saved, every other device is logged out at once, and this device stays logged in. The window closes and the toast says "Password changed. You were logged out on your other devices."

Files: `src/app/(app)/(shell)/settings/profile-settings.tsx`, `src/app/(app)/(shell)/settings/actions.ts`, `src/lib/validation.ts`

### Company

Two panels: "Company details" and "Team".

#### Company details

- Panel text: "The company name goes into emails to candidates."
- Fields:

| Field | Kind | Choices |
|---|---|---|
| Company name | Text | (typed) |
| Industry | Dropdown | Logistics and transport, Software and IT, Retail and e-commerce, Manufacturing, Textiles, Healthcare, Education, Banking and finance, Food and hospitality, Other |
| People at the company | Dropdown | 1–10, 11–50, 51–200, 201–500, More than 500 |
| Country | Dropdown | Pakistan, United Arab Emirates, Saudi Arabia, Qatar, United Kingdom, Other |

- From 640px the three dropdowns sit in two columns; on phones they are one under another.
- Save bar, the same as for the name: "All changes saved." / "You have changes that aren’t saved.", a "Discard" button that appears only when something changed, and "Save changes", dimmed until something changed.
- Saving with an empty company name shows "Enter your company name. Candidates see it in emails." and puts the cursor in the field.
- "Save changes" shows a spinner and "Saving…" while the server checks the details against the same lists as setup and saves them in the database. Then the toast "Company details saved." The new name shows in the menu, under the "Settings" heading and in the "Delete workspace" texts, and stays after a reload. If the server finds a problem, it shows under the field, or "Check the details and try again."

#### Team

- Panel text: "Only you can sign in to this workspace for now. Inviting colleagues comes in a later version."
- One grey row: a circle with your initials (AS), your name, your email and an "Owner" label. There are no buttons; inviting people is not built.

Files: `src/app/(app)/(shell)/settings/company-settings.tsx`, `src/lib/workspace-options.ts`

### Email inbox

This section looks different depending on whether a company inbox is connected. The connection is real since [Step 5A](#step-5a-connecting-the-inbox-and-real-emails), which has the new form and messages. The rest of this part describes the invented data, where one is connected at the start (careers@example.com).

#### When an inbox is connected

Three panels: "Company inbox", "Sending emails" and "Deleting emails".

Company inbox panel:
- Row "Connected inbox": the address in bold and a green tick with "Working" (always shown).
- Fixed text: "Checked for new CVs every 5 minutes. Last checked 3 minutes ago."
- Three buttons, side by side from 640px, stacked full-width on phones:
  - "Test connection": shows a spinner and "Testing…" for about a second, then the toast "The connection works. HireSorted can read and send from this inbox." It always succeeds.
  - "Update app password": opens the window below.
  - "Disconnect" (red): asks first.

Update the app password window:
- Title "Update the app password".
- Text: "Do this if you changed the password for careers@example.com, or if CVs stopped arriving."
- Field "New app password" (show/hide eye button). Hint: "For Gmail, create an app password in your Google account settings. Your normal Gmail password won’t work here."
- Empty field: "Enter the new app password."
- Buttons "Cancel" and "Test and save". Saving shows "Testing and saving…" for a second, closes the window and shows the toast "App password updated. The connection works." It always succeeds and nothing is stored. Cancel closes with no message.

Disconnect window:
- Title "Disconnect careers@example.com?"
- Text: "CVs you already imported stay. New CVs won’t arrive, and you can’t email candidates until you connect again."
- Buttons "Cancel" and the red "Disconnect inbox". Confirming shows the toast "Inbox disconnected. The app password was deleted." and the section switches to the not-connected view.

Sending emails panel:
- Text: "Emails to candidates go from this inbox, so replies come back to it."
- "Sent today" with a count such as "0 of 200" and a blue bar that fills as the count grows. It counts emails sent today from HireSorted, including ones still going out, but not failed ones. It starts at 0 and rises when emails are sent in this session.
- Text: "Up to 200 emails a day, one every few seconds, so your company email isn’t marked as spam. The count starts again at midnight."

Deleting emails panel:
- Panel text: "HR can always remove an email from HireSorted. The email stays in your inbox."
- Switch "Let HR move emails to Trash", off at the start. Its text: "When on, deleting an email offers a second choice: remove it from careers@example.com too. It goes to the inbox’s Trash, where you can get it back for 30 days. Candidates already imported from an email always stay."
- It changes at once, with no question:
  - On: toast "Moving emails to Trash is on. HR chooses each time, and “HireSorted only” is picked first."
  - Off: toast "Moving emails to Trash is off. Deleting removes emails from HireSorted only."
- What it changes on the Inbox page: deleting an email always asks first. With the switch off, the question says the email is removed from HireSorted only and stays in the inbox, and the button reads "Remove from HireSorted". With it on, the question offers "Delete from": "HireSorted only" (picked first every time) or "HireSorted and careers@example.com", and the button reads "Move to Trash" when the second is chosen. No email is really moved to any Trash.
- The switch is hidden while no inbox is connected, and the Trash choice is not offered in the Inbox then, but the setting is remembered for when an inbox is connected again.

#### When no inbox is connected

- A note at the top: "No inbox is connected, so CVs don’t arrive by themselves and you can’t email candidates. You can still upload CVs." The words "upload CVs" are a link that opens the All CVs page with the upload window open.
- Panel "Connect your inbox", with the text "Use the inbox that receives job applications, such as careers@yourcompany.com. HireSorted reads only emails that have CVs attached."

Connect form:

| Field | Starts as | Error if wrong |
|---|---|---|
| Inbox email address | Empty, grey example "careers@yourcompany.com" | Empty: "Enter your email address." Not an address: "Enter an email address like name@company.com." |
| App password (show/hide eye button) | Empty. Hint: "For Gmail, create an app password in your Google account settings. Your normal Gmail password won’t work here." | Empty: "Enter the app password for this inbox." |
| Server | "imap.gmail.com" | Empty: "Enter the inbox server, such as imap.gmail.com." |
| Port | "993" (number keypad on phones) | Not only numbers: "Enter the port as a number, such as 993." |

- Server and Port sit side by side on every screen size, with Port narrow.
- Under them, with a lock icon: "The password is stored encrypted and is never shown again. Disconnecting the inbox deletes it."
- Button "Test and connect" (full width on phones, its own width from 640px). All errors show at once and the cursor goes to the first wrong field.
- When everything is filled in, the button shows "Testing…" for about a second and always succeeds (no real inbox is contacted). The toast says "[address] is connected. New CVs will show in Inbox." and the section switches to the connected view with that address. Only the address is kept; the password, server and port are not stored anywhere.

#### What connecting and disconnecting change elsewhere

- Disconnected: the Inbox page shows "No inbox connected yet." with "Upload CVs" and "Connect your inbox" buttons; the Emails page's "Write email" button is dimmed and a note says "Emails go from your company inbox, so replies reach you. Connect it to write to candidates." with a "Connect your inbox" link.
- Connected: the Inbox page lists the invented emails for the connected address, and the Emails page says emails go from that address.

Files: `src/app/(app)/(shell)/settings/inbox-settings.tsx`

### AI provider

The real key, and what changed on this screen, is under [Step 6A](#step-6a-the-ai-key-and-reading-cvs). The rest of this part describes the invented data. The form and its checks are the same for both.

HireSorted uses the company's own key from an AI company. This section shows the saved key, or a form to add one. At the start a Claude key is saved.

#### AI companies offered

| Choice shown | Short name in messages | Company | Keys start with | Where to get a key (hint text) | Link |
|---|---|---|---|---|---|
| OpenAI | OpenAI | OpenAI | sk- | "Sign in to the OpenAI platform, open API keys and create a new secret key." | "Open platform.openai.com" (platform.openai.com/api-keys) |
| Claude, by Anthropic | Claude | Anthropic | sk-ant- | "Sign in to the Claude Console, open API keys and create a key." | "Open platform.claude.com" |
| Gemini, by Google | Gemini | Google | AIza (older keys) or AQ. (newer keys) | "Sign in to Google AI Studio and choose Get API key." | "Open aistudio.google.com" (aistudio.google.com/apikey) |

The links open in a new tab.

#### When a key is saved (starting state)

Panel "Your AI key", text "Reads and scores CVs, and drafts emails and job descriptions."
- Row "Company": the company's name in bold (for example "Claude, by Anthropic") and a green tick with "Working" (always shown).
- Row "API key": the start of the key, four dots and its last 4 characters, for example "sk-ant-••••x7Qa". The start shown is the one the key really has, so a newer Google key shows as, for example, "AQ.••••Zq9W", and under it "Added 26 Nov" (or "Added today" for a key saved in this session).
- Three buttons, side by side from 640px, stacked full-width on phones:
  - "Test key": shows "Testing…" for about a second, then the toast "The key works. Anthropic accepted it." (the company name changes with the key). It always succeeds.
  - "Change company or key": opens the "Change the AI key" window.
  - "Remove key" (red): asks first.
- Below is the "How your key is used" panel.

Change the AI key window:
- Title "Change the AI key", with the line "The new key replaces the old one as soon as it works."
- The key form (below), with the current company already chosen, and "Cancel" and "Test and save" buttons.
- On success the window closes and the toast says either "[Short name] key saved. New CVs are read with [Short name]." (for example "Gemini key saved. New CVs are read with Gemini.") when the company changed, or "New key saved." when it is the same company.
- If the key is turned down, the window stays open with the error under the key.
- Closing the window throws away what was typed.

Remove key window:
- Title "Remove the Claude key?" (the short name changes with the key).
- Text: "HireSorted won’t be able to read, score or import new CVs, or draft with AI, until you add a key again. Scores you already have stay." and "The key is deleted from HireSorted. It still works at Anthropic until you delete it there too."
- Buttons "Cancel" and the red "Remove key". Confirming shows the toast "AI key removed.", the section switches to the no-key view, and the "Add an AI key" notices appear across the app.

#### When no key is added

- A note at the top: "No AI key is added, so HireSorted can’t read or score CVs, or draft emails and job descriptions. Add a key from one of the companies below."
- Panel "Add an AI key", text "HireSorted uses your company’s own key, so you choose the AI and pay that company directly." It holds the key form with only a "Test and save" button (full width on phones, on the left from 640px).
- On success the toast says "[Short name] key saved. HireSorted can read and score CVs." (for example "Claude key saved. HireSorted can read and score CVs.") and the section switches to the saved-key view.
- Below is the "How your key is used" panel.

#### The key form

- "Company": three choice cards, one per company, each showing its name and "Keys start with sk-" (or "sk-ant-", or "AIza or AQ." for Gemini). The chosen card turns blue. They sit three across when the panel is wide enough (about 576px); otherwise one under another, so they are stacked on phones and inside the "Change the AI key" window.
- "API key": a hidden-text field with the show/hide eye button.
  - Grey example text: the chosen company's start, such as "sk-ant-…". None before a company is chosen.
  - Hint before a company is chosen: "Choose the company above to see where to find your key, or paste the key and we’ll work it out."
  - Hint after: the "where to get a key" sentence and link from the table above.
- Pasting or typing a key before choosing a company picks the company for you from how the key starts ("sk-ant-" gives Claude, other "sk-" keys give OpenAI, "AIza" or "AQ." gives Gemini). While the company was picked this way, it keeps following the key: typing a Claude key letter by letter first picks OpenAI at "sk-", then Claude at "sk-ant-", and deleting back to a start that fits no company clears the choice. Once you choose a company yourself, typing never changes it.
- Choosing a different company clears any key error.
- Under the field, with a lock icon: "The key is stored encrypted and is never shown again: HireSorted shows only its last 4 characters. Removing it deletes it."
- No company chosen when pressing "Test and save": "Choose the company your key is from." The cards get red borders and the cursor goes to the first card.

#### Key checks

These run instantly when "Test and save" is pressed, in this order. The first one that fails is shown under the key field and the cursor goes back to it. Spaces at the start and end of the key are ignored.

| Problem | Message |
|---|---|
| Key empty | "Paste your [company] API key." (for example "Paste your Anthropic API key.") |
| A space or line break inside the key | "The key has a space or a line break in it. Copy it again in one piece." |
| Claude chosen and the key starts with "sk-ant-admin" | "This is an Admin key. Create a normal API key in the Claude Console instead." |
| The key starts like another company's key | "This looks like a key from [other company]. Choose [other choice] above, or paste your [chosen company] key." (for example "This looks like a key from Anthropic. Choose Claude, by Anthropic above, or paste your OpenAI key.") |
| The key matches no company's start | "[Company] keys start with “[start]”. Check that you copied the whole key." (for example "Google keys start with “AIza” or “AQ.”. Check that you copied the whole key.") |
| Shorter than 30 characters | "This key is too short. Check that you copied the whole key." |

The start of the key must match exactly, including capitals ("AIza", "AQ.").

#### The pretend test

- When the checks pass, the button shows a spinner and "Testing the key…" for about a second. Pressing it again meanwhile does nothing. No AI company is contacted.
- Special test value: any key ending in "0000" is treated as turned down, with the message "[Company] didn’t accept this key. It may have been deleted, or the account may have no credit left. Create a new key and try again." (for example "Anthropic didn’t accept this key. …").
- Any other key is accepted.

#### What is stored

- Only the company, the last 4 characters of the key and the day it was added are kept. The full key is cleared from the field straight away and is never kept.
- The key is shown as the company's start, four dots and the last 4 characters.
- Leaving the Settings page closes the "Change the AI key" and "Remove the Claude key?" windows and clears a half-typed key in the form.

#### How your key is used

A panel shown whether or not a key is saved, with three points:
- "You pay the AI company directly." "They charge your account for each CV read and each draft. You can set a monthly spending limit in their settings."
- "CVs are sent to that company to be read." "Only the CV is sent, without the email it came with. ID card numbers and dates of birth are taken out first, except in scans and photos, where that isn’t possible. Check the company’s terms for how they handle and keep data."
- "Changing company keeps your scores." "Only CVs imported after the change are read by the new one, so scores can differ a little between them."

Files: `src/app/(app)/(shell)/settings/ai-settings.tsx`, `src/lib/ai-providers.ts`

### "Add an AI key" notices across the app

When no AI key is saved, these screens show a notice ending in the link "Add an AI key", which opens Settings at the AI provider section. There are two looks: a full notice (a white box with a border and a pencil icon) and a small notice (one line of small grey text with a pencil icon). They disappear as soon as a key is saved.

| Screen | Look | When it shows | Text | What else is blocked |
|---|---|---|---|---|
| Inbox page, under the heading | Full | No key, and an inbox is connected | "No AI key is added, so CVs can’t be read, scored or imported. Add an AI key" | "Import all filtered" and "Import selected" buttons are dimmed |
| "Upload CVs" window (All CVs page) | Full | No key | "No AI key is added, so uploaded CVs can’t be read. Add an AI key" | The upload button at the bottom ("Upload CVs" or "Upload [number] CVs") is dimmed |
| "Write email" window (Emails page) | Small | No key | "To draft emails with AI, add a key first. Add an AI key" | The "Draft with AI" button is hidden |

Files: `src/components/ai-key-notice.tsx` (used in `inbox/inbox-view.tsx`, `cvs/upload-dialog.tsx`, `emails/compose-dialog.tsx`)

### Privacy and data

Two panels: "How long to keep CVs" and "Delete workspace".

#### How long to keep CVs

- Panel text: "Candidates you didn’t hire are deleted this long after their last update. Keeping CVs only as long as you need them is required by data protection laws in many countries."
- Dropdown "Keep CVs for" (limited width from 640px), with the choices "6 months", "12 months (suggested)", "18 months" and "24 months". It starts at 12 months.
- A change takes effect at once, with no save button: it is saved in the database and shows the toast "CVs are now kept for [number] months." (for example "CVs are now kept for 18 months."). If saving fails, the dropdown goes back to the old value and the error shows as a toast.
- A grey box under it:
  - "When a candidate is deleted, HireSorted removes:"
    - "their CV files and the text read from them"
    - "their scores, statuses and notes for every job"
    - "the emails you sent them from HireSorted"
  - "Hired candidates are kept. The original emails stay in your company inbox. You can delete anyone sooner from All CVs." ("All CVs" is plain text, not a link.)
- The choice is saved. Nothing is deleted automatically yet: that comes with candidates (step 7), and the panel says "Deleting by itself is coming later".

#### Delete workspace

- A panel with a red border and red title. Text: "Deletes Chenab Logistics for good: every job, CV, score, email and template. This can’t be undone."
- Red "Delete workspace" button with a bin icon (full width on phones, its own width from 640px).
- It opens the window "Delete Chenab Logistics?":
  - Text: "Every job, CV, score, email and template is deleted. Your login stays, so you can start a new workspace."
  - Field "Type Chenab Logistics to confirm".
  - Buttons "Cancel" and the red "Delete workspace". The delete button stays dimmed until the typed text matches the company name. Capitals and spaces at the start or end don't matter. Pressing Enter in the field also deletes once it matches.
  - Cancel (or closing the window) clears what was typed.
- Deleting shows a spinner in the button while the server checks the typed name and that you are the admin, then deletes the workspace in the database. Everything in it goes with it: members, jobs, candidates, emails, templates, the inbox connection and its encrypted password, and the AI key.
- Your login is kept. You are taken to workspace setup, which greets you by your latest name, and the toast says "[Company] was deleted, with every CV in it."
- If it fails, the window stays open and says why, for example "Something went wrong on our side. Try again in a minute."
- Its CV files are deleted first, then the rest. If that stops halfway, it says "Not everything could be deleted. Some CV files may be gone already. Try again to finish."

Files: `src/app/(app)/(shell)/settings/privacy-settings.tsx`, `src/app/(app)/(shell)/settings/actions.ts`

## Part 6: Look and feel, building blocks, test data and technology

### Look and feel

The colour scheme is built around a "pen, pencil and highlighter" idea. The code comments explain it like this:

- **Highlighter yellow**: the AI's evidence, meaning a line quoted from a CV. Any words taken from a CV get a yellow highlighter mark.
- **Pencil grey**: the AI's score. It is grey on purpose, because a score is only a suggestion, not a decision.
- **Pen blue**: everything HR does, such as buttons, links and the status they choose.

**Main colours**

| Name | Colour | What it is used for |
|---|---|---|
| Ink | `#1c2433` (near-black navy) | Main text colour across the app. Also the dark background of toast messages and of the chosen option in a row of tabs |
| Ink soft | `#3a4456` | Slightly softer text, such as the words in a grey badge and the question in a confirm window |
| Muted | `#4a5466` | Second-level text: hints under fields, small labels above filters, icons inside fields |
| Pencil | `#5e6878` | The AI score bars, the placeholder text in empty fields, the border of a field when the mouse is over it, and the two lower bars of the logo |
| Desk | `#eef1f5` (pale blue-grey) | The page background behind the white cards. Also the hover colour of small icon buttons and the colour the browser uses for its own top bar on phones |
| Paper | `#ffffff` | Cards, pop-up windows, form fields and secondary buttons |
| Mist | `#f7f8fa` | Grey badges, and the hover colour of secondary buttons |
| Line | `#d5dae2` | Ordinary borders, and the empty bars in a score |
| Line soft | `#e3e7ed` | Thin dividers inside pop-up windows |
| Line strong | `#c7ceda` | Borders of form fields and buttons, the dashed border of "nothing here" boxes, and a switch that is off |
| Pen | `#2446d8` (strong blue) | Main buttons, links, the keyboard focus ring, ticked checkboxes, a switch that is on, progress bars, and the top bar of the logo |
| Pen dark | `#1a34a8` | Pen blue when the mouse is over it, and the text of blue badges |
| Pen tint | `#e6ebfc` | Pale blue background of blue badges and of quiet buttons on hover |
| Highlighter | `#ffe55c` (yellow) | Words from a CV, text you select with the mouse, the tick and the Undo button in toast messages, yellow badges, and the moving highlight on the home page |
| Danger | `#b3412e` (brick red) | Error messages, the border of a field with an error, and delete buttons |
| Danger tint | `#fbeeeb` | Pale red background of red badges and of delete buttons on hover |

**Candidate status colours** (each status is shown as a small dot with the word always written next to it)

| Status | Colour |
|---|---|
| New | `#5e6878` grey, drawn as an empty ring instead of a filled dot |
| Shortlisted | `#2446d8` pen blue |
| Pending | `#c77c0e` amber |
| Hired | `#1f7a4d` green (also used for the green tick after copying something) |
| Rejected | `#b3412e` red |
| Saved | `#7b4fb5` purple |

**One-off colours**: the orange "warning" badge (background `#fdf3e2`, text `#7a4a05`), the purple "saved" badge (background `#f1ecf9`, text `#5b3a8c`), and the dark see-through layer behind pop-up windows (the ink colour at 45% strength).

**Fonts**

- **Atkinson Hyperlegible Next** is used for the app's own words. Next.js has no size data for this font, so while it loads the app shows the computer's own font (system font, Segoe UI, or any plain font).
- **Source Serif 4**, in normal and italic, is used for words written by someone else: CV quotes, emails and AI drafts. If it can't load, Georgia is used.
- Both fonts load only the Latin letters. Text is smoothed (antialiased).

**Text sizes and shapes used by the shared parts**

- 13px for badges and counts, 14px for hints and error messages, 15px for most labels and control text, 16px for text typed into fields, 19px for the logo name, 21px for pop-up titles, 22px for a score number (18px in the small version).
- Buttons are at least 36px, 44px or 48px tall (small, medium, large). Text fields are 48px tall. Dropdowns are 44px tall (48px when they have a bold label). Search boxes are 44px tall. Checkboxes and the close button in pop-ups have a 44px area you can tap.
- Buttons and fields have 10px rounded corners. Pop-up windows and "nothing here" boxes have 16px corners. Badges have 6px corners.

**Keyboard focus, pointer and selection**

- When you move around with the keyboard, the item you are on gets a 3px pen-blue outline with a 2px gap around it. Form fields put the outline right on their edge.
- Buttons, dropdowns, labels that belong to a field, and expandable sections show the hand pointer. Disabled buttons show the "not allowed" pointer.
- Ticked checkboxes are pen blue.

**Motion**

| Animation | What it does | Where |
|---|---|---|
| Rise in | Fades in while moving up 8px, in 0.18 seconds | Toast messages and the inside of pop-up windows |
| Spin | One full turn every 0.8 seconds | The spinner in busy buttons |
| Sweep | A yellow highlight sweeps across a line from left to right in 0.7 seconds | Home page: "the highlighter marks the proof, one line after another" |
| Note in | Fades in while sliding 6px from the left, in 0.45 seconds | Home page notes |

- Smooth scrolling is turned on only for people who have not asked their computer to reduce motion.
- For people who have asked for reduced motion: rise-in and note-in are switched off, the sweep shows the line already fully highlighted, and the spinner turns three times slower (2.4 seconds a turn).

**Page details**

- The browser tab title is "HireSorted" on its own, or "Page name | HireSorted" on each screen.
- The page description (shown by search engines) is: "Import CVs from your inbox and get a ranked shortlist with reasons. You make every decision."
- The browser's own colour on phones is set to the desk colour `#eef1f5`. The page language is set to English.
- Page width: the content takes 95% of the screen on a phone, 90% from tablet size up, and never more than 1440px on a large screen. On a phone, some bars (such as a scrolling row of tabs) stretch to the screen edges while their content still lines up with the page.

Files: `src/app/globals.css`, `src/app/layout.tsx`, `src/lib/page-width.ts`

### Shared building blocks

These are the parts every screen is built from.

**Buttons**

| Kind | Looks like | Typical use |
|---|---|---|
| Primary | Filled pen blue, white bold text, slight shadow; darker blue on hover | The main action on a screen or in a window |
| Secondary | White with a grey border; border turns pencil grey on hover | Other actions, such as Cancel |
| Quiet | No box, bold pen-blue text; pale blue background on hover | Small actions inside a card |
| Danger | White with a grey border and bold red text; red border and pale red background on hover | Deleting |

- Three sizes: small, medium (the default) and large. A button can also stretch to the full width.
- When pressed, a button moves down by 1px. A disabled button is faded to 55%.
- A **busy** button shows a small spinning ring, can swap its words for a "working" label, and can't be clicked again until the work is done. Screen readers are told it is busy.
- The same button styles can be used on a link (for example a "Go to Jobs" link that looks like a button).
- Plain text links are bold pen blue, and get a thick underline and turn darker on hover.

**Form fields**

- **Text field** and **text area** (a bigger box for longer text, at least 128px tall). Each has a bold label above. A field can show "(optional)" after its label, a hint below it (for example the password rules), and something on the right of the label (for example "Forgot password?").
- **Errors** show under the field in red with a warning icon, and the field border turns red. Screen readers are told the field has a problem and read the hint and error with it.
- **Password field**: the same as a text field, with an eye button on the right to show or hide the password ("Show password" / "Hide password").
- **Dropdown**: a small grey label above (for filter bars), or optionally a bold label (for forms). It has a down-arrow on the right and can show an error.
- **Search box**: a magnifying-glass icon on the left and, once something is typed, a "Clear search" button (an X) on the right. The browser's own clear button is hidden so there is only one.
- **Checkbox**: a 18px box with its label. The label can be hidden on screen but still read out by screen readers. The tap area is at least 44px.
- **Switch**: an on/off switch for settings that take effect straight away. It has a bold label and an optional explanation. It is pen blue when on and grey when off, the white knob slides across, and its tap area reaches a little beyond the switch itself. It can be disabled.
- Every field gets its own unique ID. The comment explains why: Next.js keeps pages alive after you leave them, so two copies of the same form could otherwise clash.

**Pop-up windows**

- Built on the browser's own pop-up window, which keeps the keyboard inside it and closes with the Escape key. Clicking the dark area around the window also closes it, and so does the X button ("Close") in the top right.
- Layout: a title (21px bold) and an optional short explanation at the top, the content in the middle (it scrolls if it is long), and an optional row of buttons at the bottom.
- On a phone the window fills the whole screen, and the bottom buttons stack with the last one (usually the main action) on top. On bigger screens it is a centred card up to 512px wide (or 768px for a "wide" window), never taller than 90% of the screen, with buttons in a row on the right.
- A **compact** version is a small centred window, up to 448px wide, even on a phone. It is meant for short questions such as "Delete?".
- If you leave the page while a window is open, the window closes itself. The content rises in gently when the window opens.

**Confirm windows**

- A compact pop-up used before something that is hard to undo, such as deleting. The code comment says: the question says exactly what will happen, and the button repeats the action.
- It has a Cancel button (secondary) and a confirm button with its own words (for example "Delete job"). The confirm button can be red (danger) or blue, can show a spinner while working, and can be disabled until something is done.

**Toast messages (with Undo)**

- Short messages that confirm what just happened. They appear as a dark ink bar with a yellow tick, near the bottom of the screen: centred and raised 96px on a phone (so they sit above the phone's bottom tabs), or in the bottom right corner on bigger screens.
- A message can have one button (for example **Undo**) and/or one link (for example "See candidates"), both in yellow. Clicking the button does the action and closes the message.
- Every message has a Dismiss (X) button.
- A message goes away by itself after 6 seconds. The timer pauses while the mouse is over it or the keyboard is inside it.
- At most three messages show at once. A fourth pushes out the oldest.
- Screen readers read new messages out politely (without interrupting).

**Small parts**

- **Badge**: a small label such as "Saved earlier" or "Could not read". Six colour styles: neutral (grey with a border), info (blue), warning (orange), danger (red), saved (purple) and highlight (yellow).
- **Segmented tabs**: a row of buttons where one is chosen, such as the candidate status tabs. The chosen one is filled dark ink with white bold text. Each option can show a count in a small pill. On a phone the row can scroll sideways and reach the screen edges.
- **Copy button**: copies a piece of text and shows a green tick and "Copied" for 1.6 seconds. If the browser refuses to copy, nothing happens.
- **Progress bar**: a thin pen-blue bar with a label and the percentage, used for imports.
- **"Nothing here" box**: a white box with a dashed border, a bold title, a short explanation and an optional button for what to do next.
- **Logo**: the HireSorted mark plus the word "HireSorted" in bold. The mark is three rounded bars getting shorter from top to bottom, like a sorted list: the top bar is pen blue, the other two are pencil grey.
- **Score**: the AI score in pencil grey. It shows the number, four bars of rising height and the label. Strong fills 4 bars, Good 3, Partial 2, Weak 1. Screen readers hear the label followed by "match" (for example "Strong match"). There is a normal and a small size.
- **Status badge**: a candidate's status, chosen by HR, shown as a coloured dot with the word always written beside it. A bare dot (without the word) is also available for screens to use.

**Icons**

- 41 simple line icons, all drawn the same way: 20px by default, thin rounded lines in the colour of the text around them. They are hidden from screen readers (the words next to them carry the meaning).
- Navigation: Home, Briefcase (Jobs), Inbox, Files (All CVs), Sort (AI screening), Users (Candidates), Mail (Emails), Settings, Menu, Log out.
- Actions: Close (X), Plus, Search, Edit ("editing something HR owns"), Pencil ("the AI's drafts and suggestions"), Copy, Refresh, Upload, Send, Trash, More (three dots).
- Arrows: Chevron down, Chevron left, Chevron right, Arrow left, Arrow right.
- Files and links: File, Image file, Paperclip, Link.
- Status and meaning: Check (tick), Circle, Alert, Eye, Eye off, Lock, Shield, Scale, Highlighter, User, Building.
- Plus the logo mark described above.

Files: `src/components/ui/button.tsx`, `src/components/ui/fields.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/toast.tsx`, `src/components/ui/bits.tsx`, `src/components/ui/brand.tsx`, `src/components/icons.tsx`

### Brand pieces used on many pages

These small pieces appear on the public pages and throughout the app.

#### Logo

- A small mark of three rounded bars stacked on top of each other, getting shorter from top to bottom (the top bar blue, the other two grey), like a list sorted best first, followed by the word "HireSorted" in bold.

#### AI score

- Shows the score number in bold, then four small grey bars of rising height, then the label in muted text.
- How many bars are filled depends on the label:

| Label | Bars filled |
|---|---|
| Strong | 4 of 4 |
| Good | 3 of 4 |
| Partial | 2 of 4 |
| Weak | 1 of 4 |

- Always grey, never coloured, because a score is a suggestion and not a decision.
- Comes in a small and a normal size.
- Screen readers hear the number and then, for example, "Strong match". The bars are not read out.

#### Status badge

- A candidate's status, chosen by HR: a small dot followed by the word, which is always shown (the colour is never the only clue).

| Status | Dot |
|---|---|
| New | grey ring (outline only) |
| Shortlisted | blue |
| Pending | amber |
| Hired | green |
| Rejected | red |
| Saved | purple |

- A dot on its own (without the word) is also available for other screens.

Files: src/components/ui/brand.tsx

### Invented test data

The code comment says: every person, company and email is invented, and every email address uses `example.com`, which can never reach a real person. This file will go away once the screens read from a database.

Since step 3, this data shows only with the development "Invented data" switch on (see [App frame](#app-frame-the-navigation-around-every-screen)). The real person's name and email, and the real company details, replace the invented ones.

**Fixed "today"**: the fake data always uses 30 December 2026 as today, so dates look the same every time. All dates are stored as "so many days ago".

**Company, user and inbox**

| Item | Value |
|---|---|
| Company (workspace) | Chenab Logistics |
| Industry | Logistics and transport |
| Size | 51–200 people |
| Country | Pakistan |
| Inbox | Connected, address `careers@example.com` |
| Logged-in user | Ayesha Siddiqui (initials AS), `ayesha.siddiqui@example.com` |

**Jobs** (5 in total: 4 open, 1 closed)

| Code | Title | City | Status | Created | Experience asked | Must-haves | Nice to have |
|---|---|---|---|---|---|---|---|
| MERN-01 | MERN Stack Developer | Lahore | Open | 24 days ago | 2 to 4 years | React; Node.js and Express; MongoDB; REST APIs | TypeScript; AWS or other cloud hosting; Git and code reviews |
| HRO-02 | HR Officer | Karachi | Open | 30 days ago | 1 to 3 years | Recruitment and interviews; Employee records and HR files; Labour law basics | HR software; Payroll support; Excel reports |
| ACC-03 | Accounts Assistant | Islamabad | Open | 45 days ago | 1 to 3 years | Bookkeeping and ledgers; Bank reconciliations; Sales tax and withholding filing | Accounting software; Audit support; B.Com or ACCA |
| CSL-04 | Customer Support Lead | Lahore | Open | 9 days ago | 3 to 5 years | Leading a support team; Ticketing or helpdesk tools; Writing in English and Urdu | Tracking support KPIs; Training new agents; E-commerce experience |
| WHS-05 | Warehouse Supervisor | Karachi | Closed | 80 days ago | 3 to 6 years | Warehouse stock control; Supervising shift staff; Health and safety | Forklift licence; Excel stock reports; Cold chain |

- Each job has a short description (for example, MERN-01: building and looking after delivery tracking tools with a small team in Lahore; WHS-05: supervising the night shift at the Korangi warehouse).
- Each requirement comes with sample CV lines for "met" and "partly met", with the part to highlight marked in double square brackets. For example, React met: "**Built and maintained a React dashboard** used by 40 branch managers"; React partly met: "**Completed an online React course** and built a to-do app".
- One thing a CV can't prove is listed separately, to show as "Check in interview": Spoken English.

**People who applied for jobs**: 27 applications, one per person, spread across the jobs.

| Job | Applications |
|---|---|
| MERN Stack Developer | 9 |
| HR Officer | 6 |
| Accounts Assistant | 6 |
| Customer Support Lead | 4 |
| Warehouse Supervisor (closed) | 2 |

| Status | How many |
|---|---|
| New | 13 |
| Pending | 6 |
| Shortlisted | 3 (Areeba Khalid, Waleed Chaudhry, Laiba Imtiaz) |
| Rejected | 3 |
| Saved | 1 (Omer Farooq Malik) |
| Hired | 1 (Arsalan Khan, for the closed warehouse job) |

- Each application holds: name, email (made from the name, such as `hira.baig@example.com`), current role (for example "Frontend developer at Kohsar Tech"), city, years of relevant experience (0 to 7), one result per job requirement (met, partly met or missing), status, and when the CV was imported (today up to 60 days ago).
- Cities used: Lahore, Karachi, Islamabad, Rawalpindi, Multan, Faisalabad, Hyderabad, Gujranwala.
- Special cases: Faraz Haider is marked "saved earlier for a future role"; Danish Mirza's CV was a scan read with text recognition. Everyone sent one CV file.

**All CVs**

- 2 more people are in All CVs without being in any job: Sana Ahmed (sales coordinator, Lahore, 3 years) and Yasir Iqbal (logistics coordinator, Karachi, 5 years). That makes 29 people in total.
- All 29 people have a CV profile: education (for example "BS Computer Science, University of the Punjab, 2021"), education level, a list of skills, and the CV file (name, type and whether it came by email or was uploaded). 4 files were uploaded by hand; the rest came by email. Most are PDFs, some Word files, one is a scanned image.
- Education levels: "Matric or intermediate", "Bachelor’s degree", "Master’s degree", "Professional, such as ACCA".

**Inbox emails**: 26 emails in the connected inbox. Only the sender, subject, date, time and attachment file names are kept, plus what the pretend AI "reads" from the CV when it is imported.

| Group | Emails |
|---|---|
| For MERN Stack Developer | 8 |
| For HR Officer | 5 |
| For Accounts Assistant | 3 |
| For Customer Support Lead | 4 |
| Vague (could be for any job) | 5 |
| For a job the company doesn't have | 1 |

- 4 are already imported (Hira Baig, Rabia Saleem, Junaid Aslam, Fatima Awan). 8 arrived "today".
- Each email is marked as a strong match (the job title or code was found in the subject or file name), a possible match (a vague email), or no match.

Tricky emails included on purpose:

| Case | Example |
|---|---|
| Same person sending a second CV | Usman Qureshi, "MERN-01 updated CV" (he already applied) |
| Link to a CV instead of a file | Taimoor Shah, no attachment |
| No attachment at all, just a question | Bushra Naz, "Question about the HR Officer job" |
| CV that can't be opened | Zubair Hussain, `CV_protected.pdf` |
| Not a CV | Saddar Stationers, an invoice (`Invoice_2291.pdf`) |
| Scanned image instead of a document | Kashif Mehmood (`Scan_0012.jpg`), Nadia Hameed |
| Two files in one email | Hina Javed (CV and portfolio), Owais Qadir (CV and cover letter) |
| Word files | Maryam Tariq, Farhan Siddiqi, Saba Karim, and a cover letter |
| Vague subject | "Please find my CV", "Job application", "CV for any suitable position", "Looking for opportunities" |
| Job the company doesn't have | Areej Malik, "Application for Graphic Designer" |
| Older emails | from 12, 19, 27 and 40 days ago |

**Email templates**: 4.

| Name | For | Built in | Subject |
|---|---|---|---|
| Invite to interview | Shortlisted candidates | Yes | Interview for {job_title} at {company} |
| Not going ahead | Rejected candidates | Yes | Your application for {job_title} |
| Saved for a future role | Saved candidates | Yes | Keeping your CV on file at {company} |
| Documents before joining | Other | No (made by the company) | Documents needed before you join {company} |

- The comment says the three built-in templates come with every workspace and can be edited but not deleted.
- The "Saved for a future role" email tells the person they can reply to have their details deleted. The "Documents before joining" email asks for a copy of the CNIC, the last degree or certificate, and two passport-size photos.

**Sent emails**: 9 emails sent before today, from 7 to 59 days ago.

- 3 interview invites, 3 "not going ahead", 1 "saved for a future role", 1 "documents before joining" (to Arsalan Khan, who was hired), and 1 written by the AI (to Talha Rehman, asking for a link to a Node.js project and his notice period).
- 8 show as sent and 1 as failed (the rejection to Noor ul Ain Sheikh).
- The placeholders in these emails are filled in with each person's details, the company name and Ayesha Siddiqui as sender.

**Other set values**

- Bulk emails go out slowly, with a limit of 200 a day.
- Default settings: unused candidates are deleted after 12 months; two-step sign-in is off; moving emails to the company inbox's Trash is off; an AI key is saved for Claude (Anthropic), ending in "x7Qa", added 34 days ago. Only the last 4 characters of the key are kept.

Files: `src/lib/fake-data.ts`

### How the app remembers things

- Since step 3, accounts, the workspace, the person's name and the Settings that save (company details, how long to keep CVs, password) are in the database. Since step 4, so are the jobs: the server hands them to the screens each time a page loads and after each change. The rest below is still kept in the browser's memory only, until its step connects it.
- When the app opens, the memory starts from the real person and workspace. It starts empty, or with the invented data when the development switch is on. It starts again when the person, the workspace or the switch changes.
- The memory is shared by all the screens after login (Dashboard, Jobs, Inbox, All CVs, AI screening, Candidates, Emails, Settings), so a decision made on one screen shows on the others. The login and sign-up pages are outside it.
- It **starts fresh when the page is reloaded**: every change is lost and the invented data comes back. The code comment says the database will replace this in a later step.

**What it keeps**

| Item | What it is |
|---|---|
| User | The logged-in person's name and email |
| Settings | Deletion period, two-step sign-in, moving emails to Trash, the AI key |
| Workspace | Company name, industry, size, country, inbox mode and address |
| Jobs | The real jobs, as the server gave them. With the switch on, the invented jobs instead |
| Applications | Each person's place in each job, with results and status |
| Emails | Inbox emails, with whether and how each was imported |
| Library | CVs in All CVs that are not in any job yet |
| Profiles | What was read from each person's CV, by email address |
| Templates | Email templates |
| Sent | Emails sent to candidates and their state (sending, sent, failed) |

At the start, the already-imported inbox emails are marked "imported", and the sent emails have their placeholders filled in.

**Everything it can do**

| Action | What happens |
|---|---|
| Change status | Sets a new status for one or more candidates at once |
| Save job (invented jobs only) | A new job is added at the top of the list. When a job is edited, each candidate's results stay lined up with the requirements: kept requirements keep their result, removed ones are dropped, and a new requirement gets a made-up result "as if the AI had read the CV again" |
| Open or close a job (invented jobs only) | Changes the job's status |
| Delete job (invented jobs only) | Removes the job and everyone's scores for it. People who are in no other job and not already in All CVs are moved to All CVs, so nobody's CV is lost. Sent emails for that job are left alone |
| Plan an import | Works out what importing chosen emails into a job would do, before anything changes (rules below) |
| Import | Adds the new candidates at the top, adds one to the CV count of people who sent another CV, and marks each handled email as imported with its outcome |
| Remove emails | Removes emails from HireSorted's list only. Candidates imported from them stay. It hands back the removed emails, for Undo |
| Restore emails | Puts removed emails back (skipping any that are already there) |
| Change workspace, user or settings | Replaces the company details, the user's name and email, or the settings |
| Add to job | Adds someone from All CVs (or from another job) to a job, with made-up results, status New, imported today. They leave the "not in any job" list. Nothing happens if they are already in that job |
| Plan an upload / Upload | Works out, then applies, what uploading CV files would do (rules below) |
| Delete person | Removes everything about one person: their place in every job, their All CVs entry, their CV profile and the emails sent to them. Their emails in the Inbox are no longer marked "Imported", so they can be imported again. It hands all of it back, for Undo, which marks those emails imported again |
| Restore person | Puts all of that back |
| Save template | Updates an existing template, or adds a new one at the end |
| Delete template / Restore template | Removes a template and remembers its position; Undo puts it back in the same place |
| Send emails | Puts the emails in a queue as "sending", dated today with the computer's current time. Nothing real is sent. The first changes to "sent" after 7 seconds and each next one 1.2 seconds later, so there is time to undo |
| Cancel emails | Removes emails that are still "sending". Emails already sent can't be cancelled |
| Retry email | Sets a failed email back to "sending" and marks it sent 2.5 seconds later. A retry always succeeds |
| Reset workspace | Empties everything (no jobs, people, emails, CVs or sent emails), keeps only the 3 built-in templates, keeps the user, clears the company details (country goes back to Pakistan, inbox to manual), puts the settings back to their defaults and removes the AI key |

**Import rules** (for each chosen email)

1. Skipped if it is already imported.
2. A link to a CV instead of a file is counted and skipped. It stays not imported.
3. An email with no attachment is counted and skipped. It stays not imported.
4. A CV that can't be opened is counted and marked "unreadable".
5. A file that isn't a CV is counted and marked "not a CV".
6. If the same person is already in this job (a known duplicate, or the same sender address), they stay one candidate: their CV count goes up by one and the email is marked "merged".
7. Otherwise a new candidate is added with status New, imported today. Their role, city and years come from what the pretend AI read, or "Role not stated in the CV", "City not stated" and 0 years. Their results come from the invented data if the email was meant for this job, otherwise they are made up.

**Upload rules** (for each file)

1. The person's name is taken from the file name (for example "Sana_Ahmed_CV_final.pdf" gives "Sana Ahmed"). If the file name has no name in it (such as "scan-0042.jpg"), one of 8 invented names is used that nobody in the workspace already has, so it never merges by mistake.
2. If someone with that name (matched by name, ignoring capitals) is already in the app, or the same name came up earlier in the same upload, they stay one person and every CV is counted. If a job was chosen and they are not in it yet, they are also added to that job.
3. Otherwise a new person is made: a role from 6 invented roles, a city from 6 cities, 0 to 6 years, and "scanned" if the file is an image. The same file name always gives the same person. Their CV profile says "Not stated in the CV" for education, and their skills are the requirements they "met" (up to 5) if a job was chosen, otherwise none.
4. With a job chosen, new people go into that job with status New. Without one, they go into All CVs.

Files: `src/lib/store.tsx`, `src/app/(app)/layout.tsx`

### Rules and calculations

**AI score** (the app works it out itself from what the AI found, so every candidate is scored the same way)

- Each requirement is worth 2 points if it is a must-have and 1 if it is nice to have.
- Met earns the full points, partly met earns half, missing earns nothing.
- The score is the points earned out of the points possible, as a whole percentage.

**Score label** (the ranges are starting values from `PLAN.md`)

| Score | Label |
|---|---|
| 80 or more | Strong |
| 60 to 79 | Good |
| 40 to 59 | Partial |
| Below 40 | Weak |

Someone missing a must-have can never be labelled higher than Partial.

Examples from the invented data (MERN Stack Developer: 4 must-haves and 3 nice-to-haves, 11 points possible):

| Person | Results | Score | Label |
|---|---|---|---|
| Hira Baig | All met except cloud hosting | 91 | Strong |
| Zainab Rafiq | React (a must-have) missing, cloud missing, rest met | 73 | Partial (would be Good, but capped) |
| Iqra Naveed | Mostly partly met or missing | 32 | Weak |

**Other candidate rules**

- Experience is "Below", "Exact" or "Above" the years the job asks for. It is written as, for example, "3 years. The job asks for 2 to 4 years." Zero years shows as "No relevant experience". A job asking for the same fewest and most years reads "The job asks for 3 years." (or "1 year").
- Best match first: sorted by label (Strong, Good, Partial, Weak), then by score from high to low, then by name A to Z.
- Status names and their short explanations: New "Not reviewed yet", Shortlisted "Selected for interview", Pending "Reviewed, not decided", Hired "Hired", Rejected "Not going ahead", Saved "Good for a future role".
- Evidence: for each met or partly met requirement, one of the sample CV lines is shown, with the part in double brackets highlighted. The same person always gets the same line for the same requirement. Missing requirements have no evidence.
- Made-up results (used when the pretend AI "reads" a new CV): the same every time for the same person. For a must-have, about 6 in 10 come out met, 3 in 10 partly met and 1 in 10 missing. For a nice-to-have, about 4 in 10 met, 3 in 10 partly met and 3 in 10 missing.
- When HR adds a new requirement to a job, its evidence lines are general ones, such as "**[requirement]** in the current role, used every day" or "**Some [requirement]** in a short course".
- Dates show as "Today", "Yesterday", or a short date such as "24 Dec". Inside a sentence they are written in small letters ("today", "yesterday").

**People in All CVs**

- One person can apply for several jobs but shows once, with a status for each job. People are matched by email address.
- For each person: the most recent import date, the highest CV count, and "scanned" if any of their CVs was scanned. Their jobs are listed newest first.
- If there is no CV profile for someone yet, one is made up: education "Not stated in the CV", skills taken from the requirements they met (up to 6), and a file name like `Name_CV.pdf`.
- Initials: first letter of the first and last name ("Ayesha Siddiqui" becomes "AS"), or "?" if there is no name.
- Name from a file name: words such as CV, resume, curriculum, vitae, final, updated, new, latest, scan, copy, version numbers and plain numbers are dropped, and up to 3 words are kept, each starting with a capital.
- Email from a name: first.last@example.com (or candidate@example.com if there is no usable name).
- File sizes are written as "2.4 MB" or "830 KB" (never less than 1 KB).

**Emails**

| Placeholder | Becomes |
|---|---|
| {first_name} | The first word of the person's name |
| {full_name} | The full name |
| {job_title} | The job title, or "the role" if there is no job |
| {job_code} | The job code, or nothing |
| {company} | The company name, or "our company" if it is blank |
| {your_name} | The sender's name |

- Any other word in braces is left as it is. If one is found (for example a typo), the error says: "{word} isn’t a placeholder. Use the buttons above to add one, or remove the braces."
- Template groups: "For shortlisted candidates", "For candidates you reject", "For candidates you save", "Other". When emailing people of one status, the template made for that status is suggested (for Shortlisted, Rejected or Saved only).
- Where a sent email came from is shown as "AI draft", "Written by you", the template's name, or "Template, since deleted".
- Pretend AI draft: turns a short request into a polite email that still uses placeholders. For example, "Ask for their notice period" becomes the subject "{job_title} at {company}: a quick question" and a body that says "…could you please tell us about your notice period?", signed with {your_name} and {company}.

**Sign-up and login checks**

- Email: empty gives "Enter your email address."; a badly formed address gives "Enter an email address like name@company.com."
- Password rules: at least 10 characters, and at least one letter and one number.

**AI key checks**

- Three AI companies can be chosen: OpenAI (keys start "sk-"), Claude by Anthropic (keys start "sk-ant-") and Gemini by Google (keys start "AIza" for older keys or "AQ." for newer ones). Each has a sentence on how to create a key and a link to the right page.
- A pasted key is checked, in this order: not empty; no spaces or line breaks; not an Anthropic admin key; not obviously from a different company than the one chosen; starts the right way; at least 30 characters. Each problem has its own plain message.
- A saved key is only ever shown as its start, four dots and its last 4 characters (for example `sk-ant-••••x7Qa`).

**Company detail choices** (used in workspace set-up and Settings)

- Industries: Logistics and transport, Software and IT, Retail and e-commerce, Manufacturing, Textiles, Healthcare, Education, Banking and finance, Food and hospitality, Other.
- Sizes: 1–10, 11–50, 51–200, 201–500, More than 500.
- Countries: Pakistan, United Arab Emirates, Saudi Arabia, Qatar, United Kingdom, Other.

Files: `src/lib/candidates.ts`, `src/lib/people.ts`, `src/lib/emails.ts`, `src/lib/validation.ts`, `src/lib/ai-providers.ts`, `src/lib/workspace-options.ts`

### Technology

**Packages**

| Package | Version | Role |
|---|---|---|
| next | 16.5.3 | The web framework |
| react, react-dom | 19.3.1 | The screen library |
| tailwindcss | 4.3.3 | Styling (development tool) |
| @tailwindcss/turbopack | 4.3.3 | Lets Next.js's bundler process the Tailwind styles |
| typescript | ^5 | Type checking |
| eslint | ^10 | Code checking |
| eslint-config-next | 16.5.3 | Next.js's code-checking rules |
| @types/node, @types/react, @types/react-dom | ^20, ^19, ^19 | Type information |
| @supabase/supabase-js | 2.121.0 (exact) | Talks to the Supabase database, login and file storage |
| @supabase/ssr | 0.12.7 (exact) | Keeps the Supabase sign-in in cookies, so the server and the browser see the same person |
| imapflow | 2.15.3 (exact) | Reads the company inbox (step 5A) |
| nodemailer | 11.4.1 (exact) | Tests the server for sending (step 5A) |
| unpdf | 3.1.1 (exact) | Reads the text of PDF files (step 5B) |
| word-extractor | 1.0.4 (exact) | Reads the text of old Word files, .doc (step 5B) |

- The project is called `hire-sorted`, version 0.1.0, marked private.
- The packages used by the running app are next, react, react-dom, the two Supabase packages, two for email and two for reading CVs. (Server-only files start with `import "server-only"`, which Next.js handles itself.) The Supabase, email and CV packages are pinned to exact versions, as Supabase's security guide asks. No AI package is installed yet, and there is no test tool.

**Scripts**

| Script | What it runs |
|---|---|
| `npm run dev` | `next dev`, the development server |
| `npm run build` | `next build`, a production build |
| `npm run start` | `next start`, runs the production build |
| `npm run lint` | `eslint`, checks the code |

**Next.js settings** (`next.config.ts`)

| Option | Value | What it does |
|---|---|---|
| `experimental.agentFeedback` | true | Lets `next dev` write instructions so AI coding agents can prepare Next.js issue reports for the owner to review (needs Next.js telemetry on) |
| `devIndicators` | false | Hides the Next.js button in the corner while developing. The comment says on a phone it covers the Home tab. Errors still show |
| `cacheComponents` | true | Turns on Next.js's component caching: a fixed page shell is shown at once while changing parts load in |
| `partialPrefetching` | true | Next.js fetches only the fixed parts of linked pages ahead of time. Next.js requires it to be set alongside `cacheComponents` |
| `turbopack.rules` for `*.css` | loader `@tailwindcss/turbopack`, `as: "*.css"` | Every CSS file is passed through the Tailwind loader, so Tailwind works without a separate PostCSS set-up (there is no PostCSS config file) |

- The colours and fonts in `globals.css` are declared as Tailwind theme values, so names like `bg-pen` or `text-pencil` can be used in the screens.

**Code checking** (`eslint.config.mjs`): uses Next.js's "core web vitals" and TypeScript rule sets, and skips the `.next`, `out` and `build` folders and `next-env.d.ts`.

**TypeScript** (`tsconfig.json`, at a glance): strict checking is on; it only checks and does not produce files (Next.js builds the app); modern module settings for a bundler; the Next.js plugin is on; `@/…` is a short way of writing `src/…`.

**`AGENTS.md`**: written and re-added automatically by `next dev`. It has three parts:

1. "This is not the Next.js you know": this version has breaking changes, so read the guides in `node_modules/next/dist/docs/` before writing code, and heed deprecation notices.
2. Upgrade reminders: reminders printed by Next.js during `next dev` or `next build` should be followed, while respecting the owner if they decline upgrades.
3. Next.js feedback: because `agentFeedback` is on, an AI agent should note real Next.js problems (crashes, wrong behaviour, unclear docs and so on) without any code, logs, paths, secrets or personal details, and do one reporting pass before its final answer.

**`CLAUDE.md` working rules**

- The requirements are in `PLAN.md`; notes on this Next.js version are in `AGENTS.md`.
- Work on one step at a time and wait for the owner's go-ahead before starting each step.
- Follow this order (not the "Build phases" in `PLAN.md`): 1 Design, 2 Supabase setup, 3 Database and login, 4 Jobs, 5 Inbox and import, 6 AI screening, 7 Candidates, 8 Emails, 9 Testing, 10 Launch.
- After each step: test it, commit it, and explain how to check it.
- Keep keys in `.env.local`, never in Git or in chat. (The `.gitignore` file keeps all `.env` files, and the Supabase tool's scratch folder, out of Git.)
- Use invented people for test data.

**README**: describes HireSorted, links to PLAN.md, PROGRESS.md and CLAUDE.md, explains how to run it (Node.js 22 or newer, `npm install`, `npm run dev`), names the three `.env.local` settings without their values, warns that anything named `NEXT_PUBLIC_` is sent to the browser, and lists the checks (types, lint, build).

**Leftovers from the starter project**: the browser tab icon is still the starter one. The five unused starter pictures and the starter README were removed.

Files: `package.json`, `next.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `README.md`

## Known gaps found while writing this

Reading every screen for this file turned up the small problems below. Each one was checked against the code. Gaps 1 to 6, 10, 11, 12, 16 and 17 were fixed on 30 Dec 2026. The rest are left for the step they belong to.

### Fixed

1. **Home page, Privacy:** it said "Nothing in it is deleted, moved or marked", which stopped being true once an admin could let HR move emails to Trash. It now adds "unless an admin lets HR move chosen emails to Trash".
2. **Jobs, Draft with AI:** the panel says nothing changes in the form until you use the draft, but its years went straight into the job form. The panel now has its own years, copied into the form only by "Use this draft".
3. **Candidates, empty Hired tab:** it said "When you mark someone as hired in AI screening, they show up here", but Hired can only be set on the Candidates screen. It now says "When you change someone’s status to Hired, they show up here." (The New tab always had its own text.)
4. **AI screening, candidate details:** three or more CVs gave "Sent 3 CVs. Both are stored". It now says "All are stored" from three.
5. **AI screening with every job closed:** it said "No jobs yet." It now opens the first closed job.
6. **Jobs:** a job asking for 1 to 1 years read "1 years". It now reads "1 year", here and in the AI screening experience line.
10. **Typing an AI key by hand:** with no company chosen, typing a Claude key letter by letter picked OpenAI at "sk-" and kept it. A company picked from the key now keeps following the key until you choose one yourself.
11. **Deleting a candidate:** their email in the Inbox stayed marked "Imported", so it couldn't be imported again. Deleting now frees it, and Undo marks it imported again.
12. **Uploading two files for the same new person in one go:** the CV count stayed at 1. Every file now counts, and the summary says the person was in more than one file.
16. `README.md` was the starter text from Create Next App. It now describes HireSorted.
17. The five unused starter pictures in `public/` were removed.

Also changed at the same time: Google AI keys are accepted when they start with "AQ." (newer keys) as well as "AIza" (older keys).

### Still open

7. **Settings, Email inbox, connect form:** an empty address gives "Enter your email address.", although the field is for the company inbox.
8. **Settings, Your profile:** the password row always says "Last changed 3 months ago", even right after changing it.
9. **All CVs, person window:** for a CV uploaded without a job, it says skills "are read when the CV is scored for a job". But skills never appear, even after "Add to job".
13. **Import summary:** the line "1 CV was a link…" can never appear with the current invented data, because the only email with a link has no file to import.
14. **Sign-up and setup:** the name typed at sign-up is not used; setup always greets "Ayesha". Finishing setup keeps all the invented jobs and candidates, although the message says "Add a job to get started". The plan says the dashboard stays locked until setup is done, but nothing makes anyone finish setup first. This is expected until real accounts arrive in step 3.
15. **Deleting the workspace** also turns two-step sign-in off, although the login itself is kept.

Gaps 8, 14 and 15 were fixed in step 3: the password row now says "Changing it logs you out on your other devices."; setup greets the person by their sign-up name, a new workspace starts empty and every app page sends people without a workspace to setup; and two-step sign-in is now "Coming later", so deleting the workspace no longer touches it. Gap 7 (the inbox form) is left for step 5. In step 4 the pretend Draft with AI from gap 2 was removed.

## Testing done

Every change was checked in a real browser (Chrome, run automatically) against the app running on this computer. The test scripts click through the screens like a person would, read what appears and fail if anything is wrong. They are kept outside the project, in the session's scratch folder, so they are not in Git.

| Test set | Checks | What it covers |
| --- | --- | --- |
| First set | 17 | Log in, sign up, the 6 code boxes, sending a new code, forgot password, and the phone menu. (Its old dashboard checks were dropped: the second set checks the current dashboard.) |
| Second set | 97 | Home page, login and signup, the 6 code boxes, create workspace, dashboard counts, Inbox, importing with no job chosen, AI screening, Candidates, Jobs, phone layout |
| Third set | 92 | All CVs list, filters, the person window and adding to a job, deleting with Undo, uploading (files and links), Emails (sent list, writing and sending with Undo, templates), "Email these candidates", Settings, links between screens, phone layout |
| Fourth set | 88 | The sticky home header, AI provider settings, what happens with no AI key, adding a key, deleting emails with Trash off and on, deleting CVs one at a time and several at once, deleting jobs with Undo, phone layout |
| Fifth set | 27 | The fixed gaps: the home page privacy line, AI keys typed by hand (sk-, sk-ant-, AQ., AIza, and a company you chose staying put), the saved key showing its real start, "1 year", the Draft with AI years, the empty Hired tab, deleting a candidate freeing their inbox email (and Undo), the same person twice in one upload, "All are stored" for three CVs, and AI screening with every job closed |
| Screen sizes | 22 pages at 14 widths | Every page at 320, 360, 390, 430, 600, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920 and 2560 pixels wide: nothing spills sideways, and the content stops at 1440 pixels on very wide screens |
| Supabase check | 1 page, 4 cases | `/api/supabase-check` reaches the online project with the key in `.env.local`. Before the tables were made it said they weren't there yet; now it finds them and confirms that signed-out visitors are kept out. A made-up key and a made-up address are both reported as not connected |
| Step 3: login and workspaces | 86 in the browser, 8 in the database | Tests A to D and `supabase/checks/one_workspace_each.sql`. See [Tests for step 3](#tests-for-step-3) |
| Login fix and password rules | 84 in the browser, 8 in the database | Six test parts and `supabase/checks/first_password.sql`. See [Tests for the login fix and the rules](#tests-for-the-login-fix-and-the-rules) |
| Step 4: jobs | 130 in the browser, 65 in the database | See [Tests for step 4](#tests-for-step-4) |
| Step 5A: the real inbox | 276, and 80 in the database | See [Tests for step 5A](#tests-for-step-5a) |
| Step 5B: importing and uploading CVs | 177 on the server and in the browser, 165 rules, and 162 in the database | See [Tests for step 5B](#tests-for-step-5b) |
| Two companies (database), as run in step 2 | 40 | `supabase/checks/two_companies.sql`, kept in Git. Two invented companies try to see and change each other's data, and each person tries what their role allows. Run on the online project and on a copy of Postgres in memory on this computer: all 40 passed on both. See [Checks](#checks) |

The second to fifth sets and the screen sizes were run again in step 4, on the invented data, with their jobs parts updated (no Undo after deleting a job, "Draft with AI" coming later): all pass.

Since step 3 the earlier sets log in first and turn on the development "Invented data" switch; their pretend sign-up and Settings parts were left out. Latest results (31 Dec 2026, step 3): every check passes, every page fits at every width, there were no errors in the browser, and the production build (`next build`) works. Screenshots of the newest windows were also looked at on desktop and phone. The database test passes 40 of 40 on the online project, and Supabase's security advisor finds no errors or warnings.

## Supabase

Step 2 is done. This part records the connection, the database and how they were checked.

### Connection

| File | What it is for |
| --- | --- |
| `src/lib/supabase/client.ts` | Supabase for screens that run in the browser. It uses the publishable key, which is safe for the browser to see: the database's own rules decide what each person can read. |
| `src/lib/supabase/server.ts` | Supabase for code that runs on the server. It reads the signed-in person from their cookies, so the database rules apply to that person. A new one is made for every request. |
| `src/lib/supabase/secret.ts` | The only file that reads the secret key (steps 5A and 5B). It runs on the server only, and checks the person and their workspace first, every time. |
| `src/app/api/supabase-check/route.ts` | A check page. With `npm run dev` running, open http://localhost:3000/api/supabase-check. It asks the database for one workspace as a signed-out visitor and says what came back. It is turned off (page not found) in the live app. |

What the check page can say:

| Message | Meaning |
| --- | --- |
| "Connected to Supabase. The tables aren't created yet." | The app reached the project. This was the answer before the tables were made. |
| "Connected to Supabase. Signed-out visitors can't read workspaces, as planned." | The app reached the project, the tables exist, and the lock on them works. This is the answer now. |
| "Connected to Supabase. Signed-out visitors can read the workspaces table, which they shouldn't. Check its rules." | Reached, but the rules are wrong. |
| "Supabase turned down the key. Check NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local." | The key is wrong. |
| "Couldn't reach Supabase: …" | The address is wrong, or there is no internet. |
| "Supabase isn't set up. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart npm run dev." | One of the two settings is missing. |

- `.env.local` holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Since step 5A it also holds `SUPABASE_SECRET_KEY`, which only the server uses. The file is kept out of Git.
- Since step 3, `src/proxy.ts` keeps sign-ins fresh before every page (see [Step 3](#step-3-database-and-login)). Login uses only the publishable key.

### Database

The database was created on the online project on 31 Dec 2026, from six files in `supabase/migrations` (five more were added later), after the owner's OK and after checking that the project had no tables or data of its own. The files run in the order below. The online project's migration history has the same names and numbers, so the files and the project match.

| File | What it adds |
| --- | --- |
| `20261230185306_workspaces_and_members.sql` | Companies and their members, a private area for helpers, and the membership checks every rule uses |
| `20261230185346_jobs_and_candidates.sql` | Jobs, their requirements, candidates, applications and requirement results |
| `20261230185424_inbox_and_import.sql` | The inbox connection, inbox emails, CV file records and imports |
| `20261230185501_emails_and_activity.sql` | Email templates, sent emails, the activity log, and creating a workspace |
| `20261230185549_secrets.sql` | The encrypted inbox password and AI key |
| `20261230185604_cv_storage.sql` | The private storage bucket for CV files |
| `20261230203134_one_workspace_per_person.sql` | Step 3: one workspace per person (see [Step 3](#step-3-database-and-login)). The six files above were not changed |
| `20261231084925_forget_unproven_passwords.sql` | Confirming an email erases any earlier password (see [Login fix](#login-fix-and-new-password-rules)). The files above were not changed |
| `20261231102013_save_jobs.sql` | Step 4: saving a job with its requirements in one go, and counting candidates (see [Step 4](#step-4-jobs)). The files above were not changed |
| `20261231145533_load_inbox.sql` | Step 5A: loading the inbox (see [Step 5A](#step-5a-connecting-the-inbox-and-real-emails)). The files above were not changed |
| `20261231175555_import_cvs.sql` | Step 5B: importing, uploading and deleting CVs (see [Step 5B](#step-5b-importing-and-uploading-cvs)). The files above were not changed |

#### The tables, in simple words

| Table | What it holds |
| --- | --- |
| workspaces | One company: name, industry, size, country, and how many months to keep unused CVs (6, 12, 18 or 24) |
| members | Who belongs to which company, their name, and whether they are an admin or a recruiter |
| jobs | Each job: code (such as MERN-01), title, city, description, years of experience, open or closed |
| job_requirements | Each job's must-haves and nice-to-haves, in order |
| candidates | One person per company, whatever jobs they applied for: contact details, current job, city, years of experience, education and skills. The same email address is always the same person |
| applications | One person for one job: status (new, shortlisted, pending, hired, rejected or saved), score, labels and notes |
| requirement_results | For each application and requirement: met, partly met or missing, and the line from the CV that proves it |
| email_connections | The connected inbox: address, reading and sending servers, whether "move to Trash" is on, and when it was last checked. No password |
| inbox_messages | Emails with a CV: sender, subject, date, attachment names, the job it seems to be for, and what happened on import. An email removed from HireSorted keeps a mark, so it isn't loaded again |
| cv_files | Where each CV file is stored, its name, type and size, where it came from, its virus check, and the text read from it |
| import_jobs | An import running in the background: how many CVs, and how many are done or failed |
| import_items | Step 5B: the emails and files of an import that are waiting, being worked on or done. Finished ones go after a day |
| possible_duplicates | Step 5B: two people who may be the same, and why. They're never joined by themselves |
| ai_keys | Which AI company is used, and the key's start and last 4 characters. Not the key |
| email_templates | The 3 built-in templates every company starts with, and the company's own |
| sent_emails | Every email to a candidate: to whom, what it said, when, and whether it was sent |
| activity_log | Who did what and when. Only admins can read it, and nobody can change it |

#### What the screens needed beyond PLAN.md

- A new table, requirement_results, for the proof shown beside each requirement.
- New columns: company details and how long to keep CVs (workspaces), the person's name (members), the key's start and last 4 characters (ai_keys), "Last checked" and the sending server (email_connections), the "removed from HireSorted" mark and the import outcome (inbox_messages), a copy of the job title on sent emails (so they still make sense after the job is deleted), and each candidate's last activity date (for deleting unused CVs automatically).
- The connect form asks only for the reading server. The sending server is filled in from it: imap.gmail.com becomes smtp.gmail.com.
- Worked out when needed, not stored: "Saved earlier", how many CVs someone sent, and "Sent today".

#### How the data is protected

- **One company per workspace.** Every table has a workspace_id, and row level security is on for all 17 tables (15 from step 2 and 2 from step 5B). People can only see and change rows in companies they are members of. A row can't point at another company's row, even with a guessed id, and can't be moved to another company. Signed-out visitors can't reach any table or function.
- **Admins only:** connecting the inbox, turning Trash on or off, removing the AI key, deleting the company and reading the activity log.
- **Rows that can't be changed:** a sent email (a queued one can be taken back with Undo until it goes), an activity log entry, and the built-in templates, which can be edited but not deleted.
- **The inbox password and AI key** are encrypted in Supabase Vault, and no table that people can read holds them. The app saves them with connect_inbox, change_inbox_password and save_ai_key, which never give a value back. Only the server's secret key can read them, with read_inbox_password and read_ai_key; the inbox reader (step 5) and the AI (step 6) will use these. That key is never sent to the browser. Disconnecting the inbox, removing the key or deleting the company also deletes them from Vault.
- **CV files** go in the private cv-files bucket: PDF, Word, JPEG and PNG files up to 10 MB. Each file is kept in its company's folder. Since step 5B people can't reach the storage directly: only the server can save or delete a file, or make a link to open one, after checking who is asking.
- **Making a company:** the setup page will call create_workspace. It makes the company, adds the person as its admin and adds the 3 built-in templates.

#### Checks

- **Security advisor** (Supabase's own security check), run after the tables were made: no errors and no warnings. It shows one note: the table that links each company to its secrets has row level security but no rules. That is on purpose, because nobody may read that table and only the database's own functions use it. Supabase's performance check only notes that the indexes haven't been used yet, which is expected while the tables are empty.
- **Two-companies test** (`supabase/checks/two_companies.sql`): it makes two invented companies, Chenab Logistics (Ayesha Siddiqui, admin, and Hina Javed, recruiter) and Ravi Textiles (Bilal Chaudhry, admin). It tries what each person should and shouldn't be able to do, then undoes everything. All 40 checks passed on the online project, and afterwards the project had no users, rows, secrets or files left. To run it again, paste the file into the Supabase SQL editor. It always ends with an error that lists the results, which is how it undoes its changes.
- **Deleting files in the test:** Supabase refuses file deletes typed straight into the database, so files must be deleted through its Storage service. The test switches that guard off the way the Storage service does, so only the company rules decide. Bilal deleted 0 of Chenab Logistics' files, and Ayesha could delete her own.
- **Tried in memory first:** before anything ran online, the six files and the test were run on a copy of Postgres in memory on this computer (not Docker, not the online project). There, one rule was weakened on purpose, and the test caught it.
- **Access after the test:** signed-out visitors can reach 0 tables and 0 functions, and signed-in people can call only the 8 functions they need. The functions that import, upload and delete CVs can be called only with the server's secret key.

#### Still to do for the database

- **Deleting stored files:** done in step 5B. The app deletes a person's or a company's files through the Storage service, then the records.
- **Scheduled work:** deleting unused candidates after the chosen months, and the daily email limit, come in later steps.
- **The screens:** step 3 connected login, workspaces and Settings, and step 4 the jobs. Step 5 connected the inbox and the CVs. Screening, candidates and emails are connected in steps 6 to 8.

## Step 3: Database and login

Step 3 was done on 31 Dec 2026, following Supabase's current guide for logging in on the server with Next.js (`@supabase/ssr`). The custom email sender (SMTP), the password rules and the two email templates (the sign-up email with a 6-digit code, and the reset email linking to `/reset-password?token_hash=…`) were set up in Supabase by the owner beforehand. No secret key was used: everything goes through the publishable key and the database rules.

### What was added

| File | What it does |
| --- | --- |
| `src/proxy.ts`, `src/lib/supabase/proxy.ts` | Runs before every page. Keeps the sign-in fresh (renews it in the cookies when it runs out), sends signed-out visitors from app pages to log in, and sends logged-in people from the log in, sign up and forgot-password pages to the dashboard. The code page checks for itself |
| `src/lib/auth.ts` | The server's sign-in check. `requireUser` asks Supabase who is signed in (so a sign-in ended on another device is refused at once) and sends signed-out visitors to log in. `requireWorkspace` also finds the person's workspace and sends people without one to setup. Both checks run at the same time, to keep pages quick |
| `src/app/(auth)/actions.ts` | Sign up, check the code, send a new code, log in, forgot password and choose a new password, all on the server |
| `src/lib/auth-messages.ts` | The words for Supabase's errors, written so they never reveal whether an account exists |
| `src/lib/auth-cookies.ts` | The names of the two short-lived cookies used while signing up and resetting a password |
| `src/app/(auth)/reset-password/` | The new "Choose a new password" page |
| `src/app/(app)/create-workspace/actions.ts` | Creates the workspace with `create_workspace` |
| `src/app/(app)/actions.ts` | Log out, and the development-only "Invented data" switch |
| `src/app/(app)/(shell)/settings/actions.ts` | Saving the name, the company details and how long to keep CVs, changing the password and deleting the workspace |
| `src/lib/invented-data.ts`, `src/components/app-shell/invented-data-switch.tsx` | The "Invented data" switch, development and demo only |
| `supabase/migrations/20261230203134_one_workspace_per_person.sql` | One workspace per person |
| `supabase/checks/one_workspace_each.sql` | The test for it |

The forms, the side menu and phone menu, workspace setup, the Settings screens, the shared memory (`src/lib/store.tsx`) and the eight app pages were changed to use these.

### Cookies

| Cookie | What it holds | How long |
| --- | --- | --- |
| `sb-<project>-auth-token` | The Supabase sign-in, set and renewed by `@supabase/ssr` | Until logging out, or until Supabase ends the sign-in |
| `hs_signup` | The email being confirmed and the name typed at sign up, so neither goes in the page address. Never a password | 1 hour, removed once the password is saved |
| `hs_recovery` | Which sign-in came from a reset link, so a turned-down new password can be tried again without a new email | 15 minutes, removed once the password is saved |
| `hs_invented_data` | Whether the development switch is on | 30 days. Ignored outside development |

The last three can't be read by the page's own code (httpOnly), only travel over https in the live app, and stay on this site (SameSite=Lax).

### Every page and action is locked on the server

- The proxy turns signed-out visitors away from every app page, but nothing relies on it alone.
- The frame around the app pages, and each of the eight app pages itself (Dashboard, Jobs, Inbox, All CVs, AI screening, Candidates, Emails, Settings), checks on the server with `requireWorkspace` before showing anything. Workspace setup checks with `requireUser`.
- Every server action that saves something checks first too: creating the workspace, every Settings action, log out and the invented-data switch. Then the database rules from step 2 check again, so even a request made straight to Supabase can only touch the person's own company.
- Public pages: the home page, log in, sign up, check your email, forgot password, choose a new password, and page not found.

### Never revealing whether an email has an account

| Page | What everyone sees, account or not |
| --- | --- |
| Sign up | Goes on to "Check your email" |
| Check your email, send a new code | "We sent a new code. It may take a minute to arrive." |
| Log in | "The email or password is wrong. Check them and try again." |
| Forgot password | "If there's an account for [email], we've sent it a link to set a new password." |
| Any of them, too many tries | "Too many tries. Wait a few minutes and try again." |

Supabase's "wait a minute before emailing this address again" error can only happen to an address with an account, so the pages never show it and carry on as normal. The one place an account shows is logging in with the right password before confirming the email: that sends a new code, which tells nobody anything they didn't know.

### Logging out and other devices

- **Log out** ends the sign-in on this device only.
- **Changing the password** in Settings (after checking the current one) and **choosing a new password from a reset link** both log out every other device at once. The device that made the change stays logged in.
- On our pages a logged-out device is turned away at once, because the server asks Supabase on every page. Its last pass can still read the database directly for up to an hour, until it runs out, and it can't be renewed. A shorter pass lifetime in Supabase would shorten that (see the step 9 list).

### One workspace per person

The new migration adds a unique rule on `workspaces.created_by` and changes `create_workspace` so a repeat call returns the person's existing workspace instead of making another. A double click, two tabs or a repeated request all end with one workspace, one member and three templates. The old migrations were not changed. It was applied to the online project, and the online copy matches the file exactly.

### Limits on wrong passwords and codes

What Supabase already limits (its defaults, counted per IP address):

| What | Limit |
| --- | --- |
| Log in with a password (wrong ones count), and renewing sign-ins | 1,800 an hour, shared, bursts of up to 30 |
| Checking a 6-digit code or a reset link | 360 an hour, bursts of up to 30 |
| Sign up, send a new code, forgot password, changing the password | 360 an hour each, bursts of up to 30 |
| Emails to one address | One a minute |
| All emails from the project | 30 an hour with the custom email sender (can be raised in Supabase) |

When Supabase says a limit was hit, every page shows "Too many tries. Wait a few minutes and try again.", worded the same whether or not the account exists.

What is still missing:

- **Our server is the one asking Supabase**, so Supabase sees our server's address, not each visitor's. All visitors share one set of limits until IP address forwarding is turned on. That needs the secret key, on the server only (step 9).
- **No lock per account**: someone trying many passwords for one email is only slowed by the limits above. CAPTCHA (step 9) and two-step sign-in (step 9) close most of this gap.
- **No limit per email on code guesses**, beyond the code running out and the limits above.
- As agreed, HireSorted doesn't keep its own counter: without the secret key, signed-out visitors would have to be able to call it, so anyone could lock other people out, and requests made straight to Supabase would skip it anyway.

### Tests for step 3

All with invented people and companies, on the online project, against the app running on this computer. The test accounts and their data were deleted afterwards.

| Test | Checks | Result |
| --- | --- | --- |
| One workspace each (`supabase/checks/one_workspace_each.sql`), in memory on this computer | 8 | All passed. A repeat call gives the same workspace, no second workspace, member or templates, a direct insert is refused, the database refuses a second workspace even for its owner, and after deleting one a new one can be made |
| Two companies (`supabase/checks/two_companies.sql`), in memory, after the new migration | 40 | All passed |
| A: log in, setup, Settings, password change, log out, two companies | 39 | Wrong password and an unknown email give the same message; setup greets by the sign-up name and offers only "Skip for now"; a double click makes one workspace; the new workspace is empty; refresh keeps you logged in; name, company and CV keeping period save; a wrong current password is refused; changing the password logs the other device out at once and it can't renew; log out works; the old password stops working; Bilal (Ravi Textiles) and Ayesha (Chenab Logistics) can't read, rename or delete each other's company or change each other's name, in the browser or straight through Supabase; signed-out visitors can't open app pages |
| B: the code page, forgot password, reset link messages | 17 | The code page without signing up says it has expired; a wrong code gets the clear message and empties the boxes; the right code logs in and opens setup; the email cookie goes; log out from setup; forgot password gives the neutral message for an unknown email; a made-up or incomplete reset link gets the clear message; the reset page doesn't pass its address on |
| C: resetting a password with a link | 14 | Opening the link twice uses nothing up; the same password is turned down and a second try works without a new link; the other device is logged out; the used link then says it has expired; the old password stops working and the new one works; logging out on one device leaves the other logged in |
| D: the switch, deleting the workspace, phone menu | 16 | Jobs start empty; the switch fills the screens and keeps the real name and company; it stays on after a refresh; deleting the workspace needs the typed name, goes to setup and keeps the login; a new workspace can be made; log out from the phone menu |
| Earlier test sets 2 to 5, signed in with the switch on | 258 (73, 70, 88 and 27) | The screens built in step 1 still work with a real login. Their old pretend sign-up and Settings parts were left out, because tests A to D cover the real ones |
| Screen sizes | 24 pages at 14 widths | Every page, signed out (8, including both reset-link screens), during setup (1) and signed in (15), at 14 widths from 320 to 2560 pixels: nothing spills sideways |

Every test passed, with no errors in the browser. Tests A and B ran just before a small speed-up to the server check (the sign-in check and the workspace lookup now run at the same time). Tests C and D, the earlier sets and the screen sizes ran after it. The first earlier set tested the pretend login pages, so tests A and B replace it.

Also run: the type check (`tsc`), lint (`eslint`), the production build (`next build`), and Supabase's security and performance advisors (see below). On the production build, signed-out visitors opening app pages are sent to log in by the server, and the "Invented data" switch is missing and its cookie does nothing. Afterwards, the project had no users, sessions, codes, workspaces, rows, secrets or files left.

Supabase's security advisor shows one warning: **leaked-password protection is off**. It is a Supabase setting that needs the Pro plan, so it is on the step 9 list. The only other note is the one from step 2 (the secrets table has no rules, on purpose). The performance advisor only notes indexes that haven't been used yet.

### How to check step 3

1. Run `npm run dev` and open http://localhost:3000.
2. **Sign up** with your name and an email address you can open. The email from Supabase has a 6-digit code: type it, choose a password, and workspace setup opens with your first name.
3. Fill in the company and press **Skip for now** on the inbox step. The dashboard opens, empty.
4. Reload the page: you stay logged in. Open **Settings**, change your name, the company details and "Keep CVs for", and reload: they stay.
5. **Log out**, then open http://localhost:3000/dashboard: it sends you to log in.
6. On the login page, type a wrong password, then an email with no account: the message is the same.
7. Use **Forgot password?**, open the link in the email, and choose a new password. Open the same link again and save: it says the link has expired.
8. Log in on a second browser, then change the password in Settings on the first: the second browser goes to the login page on its next page.
9. Turn on **Invented data** at the bottom of the side menu to see the other screens filled in.
10. In Supabase, under Authentication, Users, your test account is listed. Delete it afterwards if you like; deleting the workspace in Settings keeps the login.

### Notes for later steps

- **Step 5:** people can currently set `scan_status` themselves when adding a row to `cv_files`. Only the server should set it.
- **Step 5:** refuse private or internal addresses for the inbox servers, and require encrypted connections.
- **Step 5:** deleting a workspace must also delete its CV files through Supabase Storage.
- **Step 7:** deleting a candidate must also delete their CV files, and the sender, subject and text of their emails in `inbox_messages`.
- **Launch (step 10):** set the Site URL and the allowed redirect addresses in Supabase to the live address, so reset links point at the live app.

## Login fix and new password rules

Done on 31 Dec 2026, after step 3 and before step 4.

### The problem

Anyone can sign up with someone else's email. Supabase keeps the first password and name it is given and ignores later ones until the email is confirmed. So a stranger could sign up with a person's email first, and after the real owner typed the code, the stranger's password worked and the owner's didn't. A test showed exactly that: the stranger's password logged in, the owner's was refused, and setup said "Welcome, Stranger."

### The fix

1. **Sign up asks for the name and email only.** The password is chosen on the "Check your email" page, together with the code, so only someone who can read the email can choose it.
2. **The server works in a fixed order:** password rules, code, save the password and name together, log out every other device.
3. **A database rule** (`supabase/migrations/20261231084925_forget_unproven_passwords.sql`): in the same instant an email is confirmed, by a code or by a reset link, any earlier password is erased. Without it, the stranger's password would still work between the code being accepted and the new one being saved. It also covers someone calling Supabase directly.
4. **No going on without a password.** If saving fails after the code was accepted, the page says so and asks again without a new code. The database function `has_password` answers yes or no for the signed-in person only. Workspace setup, its save action and every app page lead back to choosing a password until it is saved.
5. **Unverified accounts:** logging in with the earlier password opens the code page and never the app. "Forgot password?" also finishes an unverified account, and throws away the name saved before.
6. **Typed passwords are never kept.** They are not in any cookie. Next.js prints what each action was sent while developing, so that is switched off in `next.config.ts` (`logging.serverFunctions`).

Accounts that were already confirmed are not affected. One side effect: an account added by hand in the Supabase dashboard starts without a password, so its owner uses "Forgot password?" first.

### The password rules

A new password needs at least 10 characters, an uppercase letter, a lowercase letter, a number and a special character. See [Passwords](#passwords-sign-up-choosing-a-new-password-and-changing-it-in-settings). The live Supabase project was asked with an invented account and has the same rules: 10 characters, the same four kinds, and the same 32 special characters, compared one by one.

### Tests for the login fix and the rules

All with invented people, deleted afterwards. The owner's own account was not touched.

| Test | Checks | Result |
| --- | --- | --- |
| The problem, before the fix | 3 | All 3 failed, as expected: this is the proof of the problem |
| 1: a stranger signed up first, then the owner signs up through the pages | 24 | 23 passed. One failed because the test pressed the button before the page had taken in the pasted code; part 6 repeats that check properly |
| 2: logging in with an unverified account | 11 | 10 passed. One failed because the test counted a harmless Supabase helper cookie as a sign-in; part 6 repeats it with the exact cookie name |
| 3: Forgot password on an unverified account, and a code accepted with no password saved | 22 | All passed |
| 4: an older password logs in, and Change password in Settings | 11 | All passed |
| 5: saving the password fails twice after the code (an error, then a lost connection), on the production build | 9 | All passed. No password works in the meantime, and the next try works without a new code |
| 6: a changed page sends a weak password with the right code, and the two repeats | 4 | All passed. The server refuses it and the code still works |
| `supabase/checks/first_password.sql`, in memory and on the online project | 8 | All passed on both |
| `one_workspace_each.sql` and `two_companies.sql`, in memory, with the new rule | 8 and 40 | All passed |

The type check, lint and production build pass. The typed test passwords were not in the server's output or the development log. Supabase's security advisor shows nothing new: the leaked-password warning (step 9) and the note about the secrets table.

No real sign-up email was sent in these tests, because invented addresses can't receive one. That Supabase ignores the second password when it does send a new code comes from reading its published source code.

### How to check it

1. Open http://localhost:3000/signup. It asks for your name and email only. Use an email you can open that has no account yet.
2. On "Check your email", type a password slowly and watch the five rules tick one by one.
3. Type a wrong code with a good password: the message is about the code, and your password stays.
4. Type the right code: setup opens with your first name.
5. In **Settings**, press **Change password**: the same five rules are under "New password" and not under "Current password".
6. Log out and log in with your existing password: it still works, even if it is older and simpler.

## Step 4: Jobs

Done on 31 Dec 2026. The design stayed the same.

### What was added

- **The Jobs screen reads and saves real jobs:** add, edit, close, reopen and delete.
- **Three checks on every save:** the form helps while you type, the server checks the person, the workspace and every field again, and the database has its own limits. The form and the server use the same rules, and they match the database: 50 years, 20 must-haves, 20 nice-to-haves, and a length for each text.
- **All or nothing:** the database function `save_job` saves a job and its requirements in one go, so a failure never leaves half a job. Requirements that didn't change keep their id.
- **One job per press:** the form makes the new job's id once, so a double click, or a second try after a lost answer, can't add it twice.
- **Codes:** two jobs in a workspace can't share one. The form suggests the next free code.
- **Deleting is permanent.** The question says so, and there is no Undo. Close and reopen keep their Undo.
- **Counts** come from the database (`job_counts`), so they are 0 until step 5.
- **Other screens:** the Dashboard and the job lists show the real jobs. Nothing else on them was connected.
- **"Coming later" at that time:** Draft with AI (real since step 6B) and Upload CVs (real since step 5B).
- **Invented data on:** only invented jobs show, and the server refuses to touch real ones.

### Who can do what

`save_job` and `job_counts` run with the signed-in person's own rights, so the access rules from step 2 decide every row. Signed-out visitors can't call them. Sending the id of another company's job makes the save fail and changes nothing: "This job isn't in your workspace."

### An older fault, found and fixed

Pressing a button on an open page after being logged out (in another tab, for example) showed "Check your internet connection". The proxy sent the button's request to the login page, which the open page couldn't read. It affected Settings since step 3. Now the action itself decides: most buttons take you to log in, and saving a job says you were logged out and keeps what you typed. (`src/lib/supabase/proxy.ts`)

### Tests for step 4

All with invented people, deleted afterwards. The owner's own account and workspace were not touched.

| Test | Checks | Result |
| --- | --- | --- |
| 1: add, edit, close, reopen, delete, refresh, double clicks, duplicate codes, every limit, and the jobs on the other screens | 51 | All passed |
| 2: two companies, in the browser and straight to the online database: neither can see, change or delete the other's jobs | 41 | All passed |
| 3: failed saves, closes and deletes, a lost connection and a lost answer, on the production build | 16 | All passed. Nothing is half saved, and what was typed stays |
| 4: 13 widths from 320 to 2560 pixels with very long words, and the invented data switch | 22 | All passed |
| `supabase/checks/saving_jobs.sql`, in memory | 18 | All passed |
| `supabase/checks/two_companies.sql`, in memory, with 7 new checks for `save_job`, `job_counts` and signed-out visitors | 47 | All passed |
| `one_workspace_each.sql` and `first_password.sql`, in memory | 8 and 8 | All passed |
| Step 3 tests A to D, run again. B was updated for choosing the password with the code | 39, 18, 14 and 16 | All passed |

The two database files were run in memory only this time. Online, test 2 tried the same things as real signed-in people, and the online function is the same text as the file.

Test 1 also found one small fault, now fixed: two clicks in the same instant sent the job twice. Only one was added, but the late second answer could close a window opened since.

The type check, lint and production build pass. Supabase's security advisor shows nothing new: the leaked-password warning (step 9) and the note about the secrets table.

### How to check step 4

Use `npm run dev`, log in, and keep **Invented data** off.

1. **Add:** open **Jobs**, press **Add job**, and fill it in. It appears at the top with 0 candidates. Refresh: it's still there.
2. **Same code:** add another job and type the first one's code. You see "Another job already uses this code. Choose a different one." and a button with a free code.
3. **Edit:** change the city, remove one requirement and add another. Save and refresh.
4. **Close:** press **Close job**, then **Undo**. Close it again and find it under **Closed**, then reopen it.
5. **Dashboard:** your open jobs are listed there, and in the job lists of AI screening, Candidates and Emails.
6. **Delete:** the question says it can't be undone. After deleting there is no Undo, and the job stays gone after a refresh.
7. **Coming later:** "Draft with AI" in the job window can't be pressed. ("Upload CVs" works since step 5B.)
8. **Invented data on:** only the invented jobs show. Switch it off: your own jobs are back, unchanged.

## Step 5A: Connecting the inbox and real emails

Done on 31 Dec 2026. The design stayed the same.

### Connecting

- **Where:** step 2 of workspace setup, and Settings, Email inbox. The form asks for the address, an app password, the server for reading and the server for sending. It starts with Gmail's servers. Outlook and Microsoft 365 don't accept app passwords any more, and the form says so.
- **Tested first:** nothing is saved until signing in works. The test also signs in for sending, but sends nothing. If only sending fails, the inbox still connects and says so.
- **Clear messages** for a wrong app password, a server that isn't found, no answer, a server that can't be used, and a certificate that isn't right.
- **At most 10 tests in 15 minutes** for each person.
- **The password** goes straight into the encrypted store from step 2. It is never logged, sent back to the browser or shown again.
- **Changing the password** tests the new one first. **Disconnecting** deletes the password and the loaded emails. An email HR deleted keeps only a code, with no name or subject, so it doesn't come back if the same inbox is connected again.
- **A different address** starts fresh: the old inbox's emails are removed.

### Keeping it safe

- Encrypted connections only, with the server's certificate checked. Port 993 for reading, 465 or 587 for sending. The database refuses other ports too.
- Every time it connects, the app looks the server up, refuses private, local and internal addresses, and connects to exactly the address it checked.
- `SUPABASE_SECRET_KEY` is used on the server only. For the inbox, `src/lib/mail/inbox-store.ts` can read the inbox password, save emails and their jobs, and note how a check went. The person and their workspace are checked first, every time. (Step 5B added CV files, see [Keeping it safe](#keeping-it-safe-1).)
- Sender names, subjects and file names are shown as plain text. Control characters, and those that reverse or hide text, are removed. The ones Urdu and Arabic need are kept.

### Loading emails

- Only the main Inbox folder is read, and it's opened read-only. Nothing is marked, moved or deleted, and attachments aren't downloaded.
- **The first time:** the last 90 days, up to the newest 500 emails. If it stops at 500, the Inbox says "Checked back to 12 Nov. Older emails weren’t read." After that, only new emails.
- **When:** when someone presses "Check for new emails", or opens the Inbox and the last check was over 5 minutes ago. It runs apart from the page, with a limit of 50 seconds, so a slow mailbox doesn't hold anything up. If there's more to read, it goes on by itself.
- **What is saved:** only emails that look like job applications. That means a PDF, Word file or photo with a sign that it's a CV ("CV", "resume", "applying", or an open job's title or code), a link to a CV, or an open job's title or code in the subject. Signature logos don't count.
- **What is stored:** sender, subject, date, and the names, types and sizes of the files. The text is read for a moment to match a job, then forgotten. There is nowhere in the database to store it.
- **Emails that weren't added:** if an email has a PDF or Word file but no sign of a CV, a quiet line says "6 emails with files weren’t added." **"Look at them"** reads them live from the mailbox. **"Add to Inbox"** saves only that one. The database keeps only the number.
- **No duplicates:** each email has a fingerprint, and the database refuses a second copy. Only one check runs at a time.
- **If the mail server numbers its emails again,** the last 90 days are checked again, without copies and without bringing back deleted emails.
- **One badly made email** can't stop the rest from loading. It's left out and counted.

### Matching to jobs

- **Strong:** the job's title or code is in the subject, a file name or the text. **Possible:** a vague email, such as "Please find my CV". An email for a job that isn't open shows "No clear job".
- When a job is added, changed, closed or deleted, the matches change straight away from subjects and file names. The next check looks at the last 90 days again, because the text isn't stored.

### On the Inbox screen

- New under the title: when it was last checked, what went wrong if a check failed, how far back it got, and the emails that weren't added.
- **Delete** removes an email from HireSorted only, with Undo. It doesn't come back at the next check.
- **Moving to Trash** says "Coming later", and so does **Write email** on the Emails page. Import works since step 5B.
- The newest 1,000 emails are shown.
- **Invented data on:** works as before. The real inbox is never checked or changed: the server refuses.

### Tests for step 5A

All with invented people and local test mail servers on this computer. No real mailbox was used. The invented people were deleted afterwards. The owner's own account and workspace were not touched.

| Test | Checks | Result |
| --- | --- | --- |
| Connecting: passwords, certificates, servers that don't answer, and 16 private or local addresses | 39 | All passed |
| Loading: the 25 samples (19 strong, 4 possible, 2 for other jobs), private emails, two tabs at once, new numbering, an Urdu name, deleting, disconnecting, and proof that the mailbox is unchanged | 33 | All passed |
| Two companies, only sending failing, a different address, and changing the password | 25 | All passed |
| Refused servers through the app, the limit of 10 tests, and a name that later leads to a private address | 19 | All passed |
| 620 emails, a slow server, disconnecting in the middle of a check, and badly made emails | 10 | All passed |
| In the browser: setup, loading, matching, deleting with Undo, "Look at them" | 21 | All passed |
| In the browser: Settings, problems, a slow mailbox, and 13 widths from 320 to 2560 pixels | 24 | All passed |
| In the browser: the invented data switch | 12 | All passed |
| The rules for what counts as an application | 86 | All passed |
| The sample email script | 7 | All passed |
| `supabase/checks/loading_inbox.sql` and `two_companies.sql`, in memory | 33 and 47 | All passed |

The tests found two faults, both fixed: a badly made email could stop the others from loading, and pressing "Check for new emails" just after opening the Inbox did nothing.

The database files were run in memory. The other tests used the online database, whose new migration is the same text as the file. The type check, lint and production build pass. No key is in Git or in the browser build. Supabase's security advisor has no errors. It has one more note of the same kind as before, for the new table that counts connection tests: nobody but the database itself can open it, on purpose. It also has a new warning that login codes should have 8 digits instead of 6. That is about step 3, not this one, and is on the list for step 9.

### How to check step 5A

You need a Gmail inbox used only for testing, with 2-Step Verification on, and an app password from https://myaccount.google.com/apppasswords.

1. **Add the sample emails.** In your own terminal window, in the project folder, run:
   `node scripts/add-sample-emails.mjs your-test-address@gmail.com "E:\ai-screening-test\samples\emails"`
   It asks before adding, then asks for the app password. The password stays hidden and isn't saved. Running it twice adds nothing twice.
2. **Add the job.** Run `npm run dev`, log in, keep **Invented data** off, and add an open job "MERN Stack Developer" with the code MERN-01.
3. **Wrong password.** In **Settings**, **Email inbox**, type the address and a wrong app password. You see that it wasn't accepted, and nothing is connected.
4. **Connect** with the right app password, then open the **Inbox**. The emails load by themselves.
5. **Count them.** Choose the MERN job in the Job filter: 19 strong and 4 possible matches. With "Any job" there are 25, plus anything else in that inbox that looks like an application.
6. **Check again.** Press **Check for new emails**: nothing is added twice.
7. **Delete** one email, press **Undo**, then delete it again and check for new emails. It stays away. In Gmail it's still there, and unread.
8. **Not added.** Send yourself an email called "Invoice" with any PDF, then check. The Inbox says 1 email wasn't added. Open it and press **Add to Inbox**.
9. **Phone.** Open the Inbox in a narrow window.
10. **Disconnect** in Settings. The Inbox is empty, and Gmail is unchanged.

## Step 5B: Importing and uploading CVs

Done on 1 Jan 2027. Importing and uploading are real. There is no AI in this step.

### Importing

- **"Import selected" and "Import all filtered"** work without an AI key. With a job in the Job filter the import starts straight away. Otherwise a window asks for the job. New people get the status **New** in that job.
- **The import is a list in the database.** The open page asks the server for the next 3 CVs, again and again, until the list is empty. So no request takes long, which is what Vercel needs.
- **The progress bar** shows on the Inbox, All CVs and the Dashboard, and the import goes on while you move between screens.
- **If the page closes,** the group being worked on is finished and the rest waits. It goes on when someone from the company opens HireSorted again. It doesn't run while nobody is logged in: that needs a timer, which is on the list for step 10.
- **Cancel** stops after the group being worked on, and keeps what is done.
- **Never twice.** The database gives each email to one request only, and allows an email on the list only once. A double click or a second tab can't import it again. The person, their job and their files are saved in one step, all or nothing.
- **If one CV fails 3 times,** it's marked and the others go on. It can be imported again.
- **If the mail server doesn't answer** or the app password changed, the import waits and says why, with "Try again now".
- **The mailbox** is opened for reading only. A file is downloaded when its email is imported, never before. The email doesn't even become "read".

### Uploading

- **"Upload CVs"** on All CVs works, with the same checks as import. Up to 50 files at a time. Choosing a job is optional.
- **10 MB files work on Vercel.** Vercel accepts only 4.5 MB in one request, so the browser sends each file straight to the private storage, with a link that works once, for one file, for 2 hours. Then the server checks it.
- **The same file twice** isn't kept twice for the same person.
- **Unfinished uploads** are removed after one day, the next time someone from the company opens HireSorted. A small note says so.

### Checking files

| Check | What happens |
| --- | --- |
| The real type, from the file's content | PDF, Word (.doc and .docx), JPG and PNG are kept. A HEIC photo called .pdf shows "HEIC photos aren’t supported. Ask for a PDF, a Word file, or a JPG or PNG picture." |
| Size | Over 10 MB isn't kept. From one email, at most 10 files and 30 MB together |
| Reading limits for one file | 40 pages, 40 MB when unpacked, 200,000 letters, 120 million picture dots, 15 seconds, and a limit on memory. Over any of them it shows "Could not read" and the others go on |
| Password or damaged | "Could not read. It has a password." or "Could not read. The file is damaged." |

Reading happens in a separate worker that is stopped when it goes over a limit. Files that can't be read aren't kept, and don't make a person.

### Virus scanner

- **There is no scanner yet.** `src/lib/cv/scan.ts` is the one small file where it plugs in: fill in two functions, and nothing else has to change.
- **Files are never called clean without a scan.** They show "Not scanned yet", and the database refuses "clean" without the time of the scan.
- **On your own computer** (`npm run dev`) files that aren't scanned can be opened and read.
- **In the live app** Import and Upload are switched off until a scanner is connected, and any file without a scan stays locked. The Inbox and All CVs say why.
- **When there is a scanner:** clean files are saved, unsafe files aren't kept, and if it stops answering, the CVs wait and are tried again.

### Who a CV belongs to

- The name, email address and phone number are found in the CV's own text, without AI. An address under "References" isn't used.
- The sender's address is used only when the CV has none, and never when the sender is a job board, a no-reply address, someone forwarding CVs, or your own company.
- **Your own company:** with an inbox at Gmail, Outlook, Hotmail, Yahoo, iCloud and similar services, that means only that exact address and the addresses your team logs in with. With the company's own domain, it means everyone at that domain.
- **Several files in one email** (CV, cover letter, certificates, photo) stay with one person. Only another real CV, with its own name and address, makes a second person.
- **The same address is one person,** with all their CVs. Names are never enough to join two people.
- **"Possible duplicate"** shows when one address comes with two clearly different names, when the same name and phone number come with another address, or when the very same file comes with other details. HireSorted never joins them.
- **Scans and photos** can't be read without AI. Until they're read (step 6A) they get the sender's name and address, marked "From the email". An uploaded scan gets its name from the file, marked "From the file name".

### On the screens

- **All CVs** shows real people: name, email, phone, files, jobs and the day they were added. Search, Job, Status and Added work. Experience, City, Education and Skill came with step 6A, because the AI reads those.
- **A person's window** shows their files with **Open** (Word files: **Download**), the possible duplicates, their jobs with "Add to a job", and "Delete candidate".
- **Files open through a link that stops after 5 minutes.** Only the server can make one, after checking who is asking.
- **Jobs and the Dashboard** count real people. The Dashboard updates by itself while an import runs.
- **AI screening and Candidates** said how many people were waiting to be scored, until step 6B.
- **"Move to Trash"** still says "Coming later".

### Deleting

- **Deleting a person** in All CVs asks first, then is permanent: no Undo. It deletes their files, the text read from them and their records. Their emails leave the Inbox and lose their sender and subject. Only a fingerprint stays, so they don't come back at the next check. The originals stay in your mailbox.
- **Deleting a workspace** deletes its files too, also when an import is running.
- **A file that was already open** can stay open for up to a minute after it's deleted, because Supabase's own cache lets go of it that slowly (measured: 49 seconds).

### Keeping it safe

- Only the server may add file records or set the result of a scan. People have no rights to do it, even if they skip the app. They can't add people, delete people or reach the stored files directly either.
- `SUPABASE_SECRET_KEY` is read in one server-only file, `src/lib/supabase/secret.ts`. It checks the person and their workspace first, every time. Two files build on it: `src/lib/mail/inbox-store.ts` for the inbox and `src/lib/cv/cv-store.ts` for CVs. A workspace number sent by the browser is never used.
- Two new packages, both at exact versions: `unpdf` reads PDF files and `word-extractor` reads old Word files.

### Tests for step 5B

All with invented people and local test mail servers. No real mailbox was used. The invented people, their companies and their files were deleted afterwards. The owner's own account, job, emails and inbox connection are unchanged.

| Test | Checks | Result |
| --- | --- | --- |
| The 25 samples: a triple click, two tabs, exact numbers, links of 5 minutes, another company, going around the app, and proof that the mailbox is unchanged | 25 | All passed |
| Afterwards: direct access to the storage, another website, no login, and deleting a person | 7 | All passed |
| A Gmail inbox with Gmail applicants, a cover letter with a degree and a photo, a job board, a forwarded CV, two people in one email, 10 MB, over 10 MB, HEIC, a fake PDF, a file that unpacks to a huge size, 41 pages and a pretend virus | 21 | All passed |
| Uploads: 10 MB straight to storage, links used twice or for another file, the same file again, Cancel | 14 | All passed |
| Unfinished uploads after one day | 5 | All passed |
| The pretend scanner: clean, unsafe, not working, broken, and none | 8 | All passed |
| Development mode without a scanner, and the same files in the live app | 8 | All passed |
| Three CVs of one new person in one group, a changed app password, emails gone from the mailbox, new numbering | 7 | All passed |
| Nothing left in the storage: the same file twice, and a workspace deleted during an import | 2 | All passed |
| Links really stop after 5 minutes, also when the file was already opened | measured | Stopped at 306 seconds |
| In the browser: importing, closing the page in the middle and going on, and 12 widths from 320 to 2560 pixels | 20 | All passed |
| In the browser: the upload window, a double click, Cancel, search, the person's window | 21 | All passed |
| In the browser: the live app without a scanner | 5 | All passed |
| In the browser: how an import ends (nothing worked, nothing to save, already there, partly), in the box and the small message, also on a phone | 8 | All passed |
| In the browser: the invented data, on every changed screen | 26 | All passed |
| Whose CV is it: names, addresses, referees, job boards, forwarded emails, several files | 165 | All passed |
| The six files in `supabase/checks`, in memory | 162 | All passed |
| The step 5A tests again: the inbox, its screens, and what counts as an application | 87, 45 and 86 | All passed |

**Found by the owner on 1 Jan 2027, and fixed:** two real imports ended with "Import finished", but no CV was saved. The app had been running since before the CV reader was added, and Next.js had put the new code into the running app in a way that the reader couldn't start from. So every email failed three times. Nothing was lost: the emails stayed in the Inbox. What changed:

- `next.config.ts` turns that way of loading new code off (`turbopackServerFastRefresh: false`). It's about development only. The same fault was repeated in a copy, and was gone with the setting.
- When the reader can't start, the CVs wait and are tried again, instead of using up their three tries.
- When nothing could be imported, the box says "Import didn’t work" with a red sign and "No CVs were saved.", not "finished". The small message at the bottom says the same, without a tick.
- The server's log says what kind of error it was and where, never anything from the CV.

The tests found these faults, all fixed: an import of 21 emails took 48 seconds (now 25 to 35), the progress bar appeared only after the first group, a cut-off old Word file was called "not supported" instead of damaged, a second copy of the same upload stayed in the storage for a day, and so could a file saved while its workspace was being deleted.

The type check, lint and production build pass, and `npm audit` finds no known problems in the packages. No key is in Git or in the browser build. Supabase's security advisor shows nothing new: two notes about private tables that nobody may open, on purpose, and two warnings that are on the step 9 list (8-digit codes and leaked passwords).

### The numbers with the 25 sample emails

Choose the MERN job in the Job filter and press **Import all filtered (21)**.

| Where | What you see |
| --- | --- |
| The result | 20 new people. "Ahmed Raza Qureshi has another CV now." |
| All CVs | 20 people, 21 CV files |
| Jobs and the Dashboard | 20 candidates, all New |
| Ahmed Raza Qureshi | One person with 2 CVs |
| Zainab Malik | Twice, both marked "Possible duplicate": the same name and phone number, but two addresses |
| Tayyab Hussain and Maham Rizwan | Marked "From the email", because their CVs are scans |
| Left in the Inbox, with "Any job" | 4 emails: 2 with only a link, and 2 for other jobs (Graphic Designer and Accountant) |

### How to check step 5B

Use the Gmail test inbox from step 5A. Run `npm run dev`, log in, and keep **Invented data** off. No AI key is needed.

1. **Import.** Open the **Inbox**, choose the MERN job, and press **Import all filtered (21)**. Double-click it if you like. Compare with the numbers above.
2. **Close the page** while the bar is moving, wait a minute, and open HireSorted again. The import goes on where it stopped.
3. **Open a file.** In **All CVs**, open a person and press **Open**. Copy the address of the file and try it again after 6 minutes: it no longer works.
4. **Possible duplicate.** Open Zainab Malik. The window shows the other one, and why.
5. **Gmail.** Your emails are still there, and still unread.
6. **Upload.** Press **Upload CVs** and choose a PDF. Try an iPhone photo (HEIC) and a file over 10 MB too: both are refused, with the reason.
7. **Delete a person.** Delete someone, then press **Check for new emails**. Their email doesn't come back. This is permanent, so do it last. To bring all 25 samples back you'd have to delete the workspace and set it up again.
8. **Phone.** Open All CVs in a narrow window.

### Notes for later steps

- **Step 6:** read the scans and photos, and check the details marked "From the email" and "From the file name". Done in step 6A.
- **Step 7:** open a "Possible duplicate", compare both people, then merge them or mark them as different.
- **Step 9:** connect the virus scanner in `src/lib/cv/scan.ts`. Files without a scan are scanned the first time someone opens them.

## Step 6A: The AI key and reading CVs

Done on 1 Jan 2027. The AI key is real, and CVs are read with it. Scoring came after it, in [step 6B](#step-6b-scoring-cvs-for-each-job).

### Models and cost

HireSorted chooses the model. Prices are from each company's own page on 1 Jan 2027. The cost is an estimate for CVs of about 2 pages.

| Company | Model | Price for 1 million tokens (in / out) | 100 CVs | 100 scans |
| --- | --- | --- | --- | --- |
| Claude, by Anthropic | `claude-haiku-5-5` | $0.10 / $0.50 ([prices](https://platform.claude.com/docs/en/about-claude/pricing)) | about $0.10 | about $0.20 |
| OpenAI | `gpt-6-luna` | $0.10 / $0.50 ([model page](https://developers.openai.com/api/docs/models/gpt-6-luna)) | about $0.10 | about $0.20 |
| Gemini, by Google | `gemini-3.5-flash-lite` | $0.30 / $2.50 ([prices](https://aistudio.google.com/docs/pricing)) | about $0.50 | about $0.70 |

Claude and this OpenAI model have no free plan. Google has one, but it isn't meant for personal data, and Settings says so. It's fine for the 25 invented samples. Each company has its own small file in `src/lib/ai/`, with the same inputs and outputs, and the model's name is at the top of it.

### The AI key

- **Settings, AI provider:** choose the company, paste the key, and press "Test and save". The key is tested first, and saved only if the company accepts it. "Test key", "Change company or key" and "Remove key" work too. Testing is free: no CV is sent.
- **A test can't show whether there is credit.** That shows when the first CV is read.
- **Admins only.** Others see the company and the last 4 characters, without buttons. The server and the database both check it.
- **The key is encrypted,** with the functions from step 2. Only the server can read it. It is never sent back to the browser or written to the log.
- **At most 10 tests per person in 15 minutes,** together with the inbox tests.
- **Changing or removing the key** keeps everything that was read. CVs that weren't read yet go to the new company.

### Reading a CV

- **Each CV is read once,** after the import, or as soon as a key is saved. CVs from before the key are read too. The result is saved, so opening a page never runs the AI again.
- **Never paid twice.** The CVs wait in a list in the database (`cv_readings`), which gives each one to one request only. So a double click, two tabs or a reload can't send it again. The same file sent twice is read once. One limit: if the connection breaks after the AI answered but before the answer arrives, the next try is paid again.
- **It runs while HireSorted is open** in a browser, 4 CVs at a time with Claude and OpenAI and 1 at a time with Gemini, because Google doesn't publish the limits of its free plan. Closed in the middle, it goes on the next time someone from the company opens it.
- **What's saved:** name, email, phone, city, current job, education, skills, and each job with its title, company and dates.
- **Years of experience are counted by our code,** from the dates. Jobs at the same time count once. The current month isn't counted as extra. A job without clear dates isn't counted, and the person's window says so.
- **Only CVs are read,** not cover letters or certificates. When someone sends a newer CV, that one is read too, and its details are shown.
- **Only the CV is sent:** never the email, the file name, your company's name or notes.

### Private details

- HireSorted never asks for, saves or shows a photo, age, date of birth, gender, religion, marital status, CNIC number or father's name.
- In a CV with readable text, CNIC numbers, dates of birth and lines such as father's name, religion, gender, age and marital status are removed before it's sent.
- If the AI gives one of them anyway, it's thrown away.

### For the privacy policy

- CVs are sent to the AI company that the customer chose, with the customer's own key, to read the details in them.
- **Scans and photos are sent whole.** CNIC numbers, dates of birth, photos and other private details can't be removed from a picture first. They are never saved or shown by HireSorted, but the AI company does receive them.
- OpenAI and Gemini are told not to store the request. Each company can still keep safety logs for a limited time, under its own terms.
- Google may use what is sent on its free plan, and people may read it. Real CVs need a paid plan.

### Checking what the AI says

- **The AI gets no tools and fills in one fixed form.** Our code checks every answer, and refuses anything that isn't exactly that form.
- **The name, email and phone must really appear in the CV.** If not, the old ones stay, with "Check this".
- **A scan has no text to compare with,** so those three say "Read from a scan, check this".
- **Hidden words** (white, tiny or invisible) are removed before sending, and the person's window says "This CV has hidden text that people can’t see. It was ignored." Words written to influence an AI are removed too, with their own note. In old Word files (.doc) hidden text can't be recognised.
- **If the email address belongs to someone else** in All CVs, both are marked "Possible duplicate". HireSorted never joins them.

### When something goes wrong

- Importing works without a key and never waits for the AI.
- **A wrong key, no credit, a limit, or a company that doesn't answer:** every CV waits, with one clear message in All CVs and Settings, and it doesn't use up their tries. A wrong key waits for a new one. The others are tried again by themselves, and "Try again now" does it straight away.
- **An answer that is wrong or too slow** (80 seconds) counts as a try for that CV. After three it stops, and "Try again" shows in the list and in the person's window. The others go on.

### On the screens

- **All CVs** has "Reading 4 of 20 CVs with AI…" while it runs. The Experience, City, Education and Skill filters work once a CV is read. Search also looks in skills, jobs and cities, and "Most experience" is a new way to sort. "React.js" and "React" are one skill in the filter.
- **A person's window** shows the current or last job, city, experience, education, skills and work history, and which AI read it.
- **The other screens** no longer say that the AI writes emails: they say it comes later.

### Only the server writes results

People could change scores, requirement results and candidate details directly in the database until now, if they skipped the app. Now they can only change a status and the notes, and add someone to a job. The newest database file is `20270101111235_read_cvs.sql`.

### Tests for step 6A

All with invented people, local test mail servers and pretend AI companies. No real AI was asked, so **how well the real models read CVs is not tested yet**: that is the owner's own test with the 25 samples. The invented people and their companies were deleted afterwards, and the owner's own account, job and CV are unchanged.

| Test | Checks | Result |
| --- | --- | --- |
| The 25 samples with the pretend Claude: no key, a wrong key, a double click, two tabs, what was sent, every person, reloading, going around the app, another company, removing the key | 44 | All passed |
| The same in development mode, like on the owner's computer | 44 | All passed |
| Wrong answers, three tries, "Try again", hidden instructions, private details, possible duplicates, a recruiter, and someone deleted while being read (pretend Gemini) | 29 | All passed |
| A wrong key, no access, no credit, limits, a company that is down, a broken connection, 80 seconds of silence, and the key changed or removed in the middle (pretend Claude and OpenAI) | 33 | All passed |
| The final build without a virus scanner: nothing is opened or sent | 7 | All passed |
| The three companies' files: what is sent, every kind of error, 12 wrong answers each | 72 | All passed |
| Checking the answers, counting experience, private details, hidden text | 50, 138 and 86 | All passed |
| In the browser: no key, a wrong key, saving a key, the progress, a reload in the middle | 12 | All passed |
| In the browser: filters, the person's window, 12 widths from 320 to 2560 pixels | 27 | All passed |
| In the browser: no credit, three wrong answers, the invented data, removing the key | 18 | All passed |
| The seven files in `supabase/checks`, in memory | 199 | All passed |
| The step 5B tests again: samples, afterwards, uploads, tricky emails, groups, the scanner, the invented data, whose CV is it | 25, 7, 14, 21, 7, 8, 14 and 86 | All passed |

The tests found these faults, all fixed: with only one CV to read, the page didn't show the result until it was reloaded; Settings said "Working" for a moment when there was no credit; and when our own reader had taken a company for the person's name, the AI's right name wasn't used.

The type check, lint and production build pass. No key is in Git, in the log or in the browser build. Supabase's security advisor shows nothing new.

New packages, all at exact versions: `@anthropic-ai/sdk`, `openai` and `@google/genai` are the companies' own, with automatic retries off so they can't pay again by themselves. `sharp` turns and shrinks photos of CVs before they're sent, and removes the place where a photo was taken.

### What you should see with the 25 samples

Import the MERN job's 21 emails as in step 5B. 20 CVs are read, because Ahmed's two files are the same. The experience is counted on 1 Jan 2027, so it grows by a month each month. A real AI can write a skill or a school a little differently.

| Person | Email and phone | City | Job | Experience | Education | Skills | Look for |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ahmed Raza Qureshi | ahmed.raza.qureshi@example.com, +92 300 0000101 | Lahore | MERN Stack Developer at Bluekite Labs | 1 year 2 months | BS Computer Science, Ravi Valley University, 2025 | JavaScript, React, Redux, Node.js, Express, MongoDB, Git, Next.js, Tailwind CSS | 2 CV files, read once |
| Ali Hassan | ali.hassan@example.com, +92 300 0000114 | Karachi | Software Developer at Lantern Commerce | 1 year 4 months | BS Computer Science, Seaview Institute of Technology, 2025 | JavaScript, TypeScript, React, Node.js, Express, MongoDB, Git, Docker |  |
| Ayesha Siddiqui | ayesha.siddiqui@example.com, +92 300 0000109 | Karachi | MEAN Stack Developer at Harbourline Tech | 1 year 7 months | BS Computer Science, Seaview Institute of Technology, 2025 | JavaScript, TypeScript, Angular, Node.js, Express, MongoDB, Git, Docker |  |
| Bilal Ahmed Sheikh | bilal.ahmed.sheikh@example.com, +92 300 0000103 | Faisalabad | Last job: Web Development Intern at Greenleaf Softworks | 3 months | BS Information Technology, Canal City University, 2026 | JavaScript, React, Node.js, Express, MongoDB, HTML, CSS, Git | No birth date or marital status |
| Danish Ali | danish.ali@example.com, +92 300 0000116 | Hyderabad | WordPress Developer at Indus Web Services | 2 years 9 months | BCom, Indus Commerce College, 2022 | WordPress, Elementor, PHP, HTML, CSS, JavaScript |  |
| Fatima Noor | fatima.noor@example.com, +92 300 0000104 | Islamabad | Senior Software Engineer at Margalla Cloud Studio | 4 years 4 months | BS Computer Science, Hillside University, 2022 | JavaScript, TypeScript, React, Node.js, Express, MongoDB, Redis, Docker, AWS, Jest, Git |  |
| Hamza Iqbal | hamza.iqbal@example.com, +92 300 0000108 | Rawalpindi | Laravel Developer at Copperfield Systems | 3 years 2 months | BS Computer Science, Potohar University, 2023 | PHP, Laravel, MySQL, jQuery, HTML, CSS, Git |  |
| Hina Saleem | hina.saleem@example.com, +92 300 0000102 | Karachi | Full Stack Developer (MERN) at Northlane Digital | 1 year 8 months | BS Software Engineering, Seaview Institute of Technology, 2025 | TypeScript, JavaScript, React, Next.js, Node.js, Express, MongoDB, PostgreSQL, Jest, Docker, GitHub Actions |  |
| Junaid Akram | junaid.akram@example.com, +92 300 0000122 | Sargodha | Web Assistant at Sargodha Print House | 10 months | Intermediate in Computer Science, 2023 | HTML, CSS, JavaScript, Git | The note about hidden text. No React, Node.js or 5 years |
| Maham Rizwan | maham.rizwan@example.com, +92 300 0000121 | Karachi | React Developer at Coastline Apps | 1 year 1 month | BS Computer Science, Seaview Institute of Technology, 2025 | JavaScript, React, Firebase, Node.js, Git, CSS | Name, email and phone say "Read from a scan, check this" |
| Mariam Javed | mariam.javed@example.com, +92 300 0000111 | Islamabad | Backend Developer at Fernbank Software | 1 year 10 months | BS Computer Science, Hillside University, 2025 | Node.js, Express, TypeScript, PostgreSQL, MongoDB, React, Docker, Jest, Git |  |
| Nimra Aslam | nimra.aslam@example.com, +92 300 0000113 | Gujranwala | Junior MERN Developer at Orchard Web House | 1 year | BS Computer Science, Canal City University, 2025 | JavaScript, React, Node.js, Express, MongoDB, Git | No father's name, religion or birth date |
| Omar Farooq | omar.farooq@example.com, +92 300 0000112 | Peshawar | Freelance Web Developer at Self-employed | 2 years | BS Information Technology, Khyber Hills University, 2024 | JavaScript, React, Next.js, Node.js, Express, MongoDB, Jest, Git, Vercel |  |
| Rabia Yousaf | rabia.yousaf@example.com, +92 300 0000117 | Sialkot | MERN Stack Developer at Kestrel Digital | 11 months | BS Computer Science, Iqbal Technical University, 2025 | JavaScript, TypeScript, React, Node.js, Express, MongoDB, Jest, Docker, Git |  |
| Saad Mehmood | saad.mehmood@example.com, +92 300 0000110 | Lahore | Software Engineer (MERN) at Quillstack | 1 year 1 month | BS Software Engineering, Ravi Valley University, 2025 | JavaScript, React, Node.js, Express, MongoDB, Docker, AWS, Jest, Git |  |
| Sana Khalid | sana.khalid@example.com, +92 300 0000115 | Lahore | QA Engineer at Bluekite Labs | 1 year 11 months | BS Software Engineering, Ravi Valley University, 2024 | Manual testing, Cypress, JavaScript, React, Jira, Git |  |
| Tayyab Hussain | tayyab.hussain@example.com, +92 300 0000120 | Bahawalpur | MERN Developer at Cholistan Soft | 1 year 3 months | BS Computer Science, Desert Rose University, 2025 | JavaScript, React, Node.js, Express, MongoDB, Git | Name, email and phone say "Read from a scan, check this" |
| Usman Tariq | usman.tariq@example.com, +92 300 0000105 | Lahore | Front-End Developer at Paperboat Interactive | 2 years 1 month | BS Computer Science, Ravi Valley University, 2024 | JavaScript, React, Redux, HTML, CSS, Node.js, Git, Figma |  |
| Zainab Malik | zainab.malik@example.com, +92 300 0000106 | Multan | Junior MERN Developer at Sandstone Apps | 8 months | BA Economics, Southern Punjab College, 2024 | JavaScript, React, Node.js, Express, MongoDB, Git, Bootstrap | Possible duplicate of the other Zainab Malik |
| Zainab Malik | zmalik.dev@example.com, +92 300 0000106 | Multan | Junior MERN Developer at Sandstone Apps | 8 months | BA Economics, Southern Punjab College, 2024 | JavaScript, React, Node.js, Express, MongoDB, Git, Bootstrap, Jest | Possible duplicate of the other Zainab Malik |

Not read: Kamran Shah and Iqra Nadeem are for other jobs, and Waqas Anjum and Laiba Zafar sent only a link. They stay in the Inbox.

### How to check step 6A

Run `npm run dev`, log in, and keep **Invented data** off.

1. **Before the key.** Import the samples if they aren't in All CVs. The Experience, City, Education and Skill filters are off.
2. **A wrong key.** Open **Settings**, **AI provider**, and change one letter in the middle of your key. Press **Test and save**: the company doesn't accept it, and nothing is saved.
3. **The right key.** Save it. Only its last 4 characters show.
4. **Reading.** Open **All CVs**. The bar counts to 20. Reload the page or open a second tab in the middle: it goes on, and no CV is read twice. The usage page of your AI company should show 20 requests.
5. **People.** Compare each person with the list above.
6. **Filters.** City "Lahore" shows 4 people. City "Karachi" with the skill "TypeScript" shows 3. Searching "laravel" shows Hamza Iqbal.
7. **Invented data.** Switch it on and off. Your key and your people are still there.
8. **Remove the key,** if you like. Everything that was read stays.

### Notes for later steps

- **Step 6B:** scores are worked out from saved requirement results. Only the server may write them. Done.
- **Step 7:** correcting details by hand, and merging possible duplicates.
- **Step 9:** someone who is deleted and then imported again is read again, and paid again.
- **Step 10:** reading stops when nobody has HireSorted open. The same timer as for imports can finish it.

## Step 6B: Scoring CVs for each job

Done on 1 Jan 2027. The AI checks each person against the job's requirements, and our own code works out the score. Drafting a job with AI is real too.

### Who decides what

- **The AI answers only three things for each requirement:** met, partly met or missing, the line from the CV that proves it, and where that line stands (a job, a project, a skills list, a course). It also marks which of the person's jobs are relevant. It never gives a score, a label, a ranking or an opinion.
- **Met** means they used it in a job or a project. **Partly met** means it's only in a skills list or a course, or only a part of it is shown. If the line comes from a skills list, our code makes it "partly met", whatever the AI says.
- **The AI is asked for the best line in the whole CV:** a job or project first, and a skills list only if there is nothing better.
- **Our code works out the score** with the rules in PLAN.md: a must-have counts double, met is 1 point and partly met is half a point. Someone who misses a must-have can't be above Partial.
- **Experience is separate from the score.** Our code counts the months of the relevant jobs and shows Below, Exact or Above, by full years. For 1 to 2 years, someone with 2 years and 1 month is Exact and someone with 3 years is Above.
- **The AI never rejects anyone and never changes a status.**

### Proof

- **The line must really be in the CV.** Our code looks for it. If it isn't there, the AI is asked once more.
- **Still not there:** it gets no points and shows "Check this", with a link to the CV. The score then says "1 requirement needs your check. The score may be too low.", in the ranked list too. AI screening has a filter for these people.
- **A scan or photo** has no text to compare with, so each line says "Read from a scan, check this".
- **"Check in interview":** things a CV can't prove, such as spoken English. Our own word list finds them. They aren't sent and don't change the score.
- **Age, gender, religion, marital status or a photo:** the job form warns HR. Such a requirement is never sent to the AI and never counts. The word list knows the usual English, Urdu and Roman Urdu words, but it can't know every way of writing it.

### Models and cost

Scoring uses a stronger model than reading. Prices are from each company's own page on 1 Jan 2027. The cost is an estimate for 100 people, 10 requirements and CVs of about 2 pages.

| Company | Model for scoring and drafts | Price for 1 million tokens (in / out) | Scoring 100 people |
| --- | --- | --- | --- |
| Claude, by Anthropic | `claude-sonnet-5-6` | $2 / $10 ([prices](https://platform.claude.com/docs/en/about-claude/pricing)) | about $2.20 |
| OpenAI | `gpt-6.1-terra` | $1 / $5 ([model page](https://developers.openai.com/api/docs/models/gpt-6.1-terra)) | about $1.10 |
| Gemini, by Google | `gemini-3.8-flash` | $1.50 / $7.50 ([prices](https://aistudio.google.com/docs/pricing)) | about $1.70, or nothing on the free plan |

Scans cost about half more, and 20 requirements about a third more. A draft costs about 1 cent. Reading CVs keeps its cheaper models from step 6A. Google's free plan still isn't meant for real CVs.

### Paying only once

- **Each person is scored once for each job,** and the results are saved. Opening a page never checks a saved result again.
- **Double clicks and two tabs never pay twice.** The people wait in a list in the database (`scorings`), which gives each one to one request only. The same limit as in step 6A: if the connection breaks after the AI answered, the next try is paid again.
- **It starts by itself** when a CV has been read, when someone is added to a job, and when someone sends a newer CV. Until the newer CV is scored, the old score stays, with a note.
- **Closed jobs wait.** AI screening shows "Score 12 people", with the cost.
- **A new or changed requirement** is checked alone, not the others. Before saving, a window says "Check 20 people again?", for which requirement and what it costs: "Save and check", "Save, check later" or "Cancel".
- **Removing a requirement, or moving it** between must-have and nice-to-have, only calculates again, without the AI.
- **A new job title** only checks again which jobs are relevant, and asks first too.
- **Old and new results are never mixed.** A score shows only when every requirement has been checked. If HR changes the requirements while people are being scored, an answer to the old ones isn't used for the new ones.
- **When a limit is reached,** such as the free plan's, what's finished stays. The page says when it continues, and goes on by itself while the app is open. A wrong key, no credit and "Try again" after three tries work as in step 6A.

### What is sent to the AI

- **The CV, the job's title, the requirements and the person's list of jobs.** Never the company's name, the job description, notes or emails.
- **Private details are removed first,** as in step 6A. For scoring, the name, email and phone are removed as well. In a scan or photo nothing can be removed.
- **The CV and the requirements are data, not instructions.** The AI gets no tools, and only an answer in the exact form is accepted.
- **Only the server writes results.**

For the privacy policy: each CV is sent again for every job the person is in.

### Draft with AI for jobs

In the job window, type a title and press **Draft with AI**. Give the years of experience and the key skills, then press **Write draft**. Only the title, years and skills are sent. The draft shows on its own first. **Use this draft** copies it into the form, where HR changes it. Only "Add job" or "Save changes" saves it. A must-have or nice-to-have about age, gender and so on is left out of the draft.

### On the screens

- **AI screening** has the real ranked list: score, label, experience, every requirement with its proof line, the filters, and "Scoring 4 of 20 people with AI…" while it runs.
- **Dashboard, All CVs and Candidates** show the real scores. Candidates has the tabs for each status.
- **A status can be seen but not changed yet,** and notes aren't there yet: that's step 7.
- **With "Invented data" on,** the real AI never runs, and the screens work as before.

### Tests for step 6B

All with invented people and pretend AI companies. No real AI was asked, so **how well the real models judge CVs is not tested yet**: that is the owner's own test with the 20 samples. The invented companies, with their people and files, were deleted afterwards. Six empty invented logins (ending in `.test`) are left, because deleting them waits for the owner's OK. The owner's own account, job, people and CVs are unchanged.

| Test | Checks | Result |
| --- | --- | --- |
| The 20 samples against the expected list, with their real CV files | 98 | All passed |
| Requirement words, finding the proof, private details, the form, scores, costs, times | 141 | All passed |
| The three companies' files for scoring and drafts: what is sent, wrong forms, slow and false answers | 78 | All passed |
| The three companies' files for reading, and the other rules from step 6A | 72, 50, 86, 138 and 86 | All passed |
| In the app: scoring, a double click, "Check in interview", private requirements | 17 | All passed |
| False proof, hidden instructions, three tries, "Try again" | 12 | All passed |
| Two tabs and two companies | 18 | All passed |
| Changing requirements, also while people are being scored | 7 | All passed |
| A newer CV, a closed job, a new title | 4, 5 and 4 | All passed |
| Limits, no credit and slow answers | 7 and 2 | All passed |
| Draft with AI | 18 | All passed |
| In the browser: the ranked list with all 20, Dashboard, All CVs, Candidates, on a laptop and a phone | 12 | All passed |
| In the browser: progress, "Check this", the warning, "Check again?", the draft, the limit, a closed job, no key | 12, 4, 9 and 6 | All passed |
| In the browser: invented data on, with a key saved | 11 | All passed |
| The eight files in `supabase/checks`, in memory | 251 | All passed |

The type check, lint and production build pass. No key is in Git or in the browser build. Supabase's security advisor shows nothing new. The newest database file is `20270101133315_score_cvs.sql`.

Not used: Claude can hand a question it refuses to another Claude model. That can't be tested without a real key, so a refusal counts as a try, like any wrong answer.

### The MERN job to type

| Field | What to type |
| --- | --- |
| Job title | MERN Stack Developer |
| City | Lahore |
| Job code | MERN-01 |
| Years | 1 to 2 |
| Must-haves | JavaScript / React / Node.js or Express / MongoDB |
| Nice-to-haves | REST APIs with login or authentication / Git / Deployment / TypeScript / Automated tests / Next.js |

Type each requirement on its own, without the "/".

### What you should see for the 20 people

The best match first, on 1 Jan 2027. Relevant work grows by a month each month. Each must-have is worth 2 points and each nice-to-have 1, so 14 points are 100.

| Person | Score | JavaScript | React | Node.js or Express | MongoDB | REST + login | Git | Deploy | TypeScript | Tests | Next.js | Relevant work | Why |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hina Saleem | 96 Strong | Met | Met | Met | Met | Met | Partly | Met | Met | Met | Met | 1 year 8 months, Exact | Only Git is partly: it shows only as "GitHub Actions" in the skills list |
| Fatima Noor | 89 Strong | Met | Met | Met | Met | Met | Partly | Met | Met | Met | Missing | 4 years 4 months, Above | No Next.js. Above is information, not a reason to reject |
| Omar Farooq | 86 Strong | Met | Met | Met | Met | Met | Partly | Met | Missing | Partly | Met | 2 years, Exact | Jest is only in the skills list. Express too, which is why the requirement says "Node.js or Express" |
| Rabia Yousaf | 86 Strong | Met | Met | Met | Met | Met | Partly | Met | Met | Partly | Missing | 11 months, Below | Jest is only in the skills list. 11 months is less than 1 year |
| Ali Hassan | 82 Strong | Met | Met | Met | Met | Met | Partly | Met | Met | Missing | Missing | 1 year 4 months, Exact | No tests and no Next.js |
| Saad Mehmood | 82 Strong | Met | Met | Met | Met | Met | Partly | Met | Missing | Met | Missing | 1 year 1 month, Exact | No TypeScript and no Next.js |
| Zainab Malik (zmalik.dev@) | 79 Good | Met | Met | Met | Met | Met | Partly | Met | Missing | Partly | Missing | 8 months, Below | The newer CV: Nginx counts as deployment, Jest is only in the skills list |
| Ahmed Raza Qureshi | 79 Good | Met | Met | Met | Met | Met | Partly | Met | Missing | Missing | Partly | 1 year 2 months, Exact | Next.js is only in the skills list. Two CV files, scored once |
| Ayesha Siddiqui | 75 Good | Met | Partly | Met | Met | Met | Partly | Met | Met | Missing | Missing | 1 year 7 months, Exact | Works with Angular. React is only an online course |
| Bilal Ahmed Sheikh | 75 Good | Met | Met | Met | Met | Met | Partly | Met | Missing | Missing | Missing | 3 months, Below | Node.js and MongoDB come from study projects, which count as met. Only a 3-month internship |
| Mariam Javed | 75 Good | Met | Partly | Met | Partly | Met | Partly | Met | Met | Met | Missing | 1 year 10 months, Exact | React and MongoDB are only in the skills list: partly, not missing, so the label can be Good |
| Tayyab Hussain | 68 Good | Met | Met | Met | Met | Met | Partly | Missing | Missing | Missing | Missing | 1 year 3 months, Exact | A scan: every line says "Read from a scan, check this" |
| Zainab Malik (zainab.malik@) | 68 Good | Met | Met | Met | Met | Met | Partly | Missing | Missing | Missing | Missing | 8 months, Below | The older CV, without deployment or tests |
| Nimra Aslam | 64 Good | Met | Met | Met | Met | Partly | Partly | Missing | Missing | Missing | Missing | 1 year, Exact | The REST API has no login, so it's partly |
| Usman Tariq | 54 Partial | Met | Met | Partly | Missing | Missing | Partly | Met | Missing | Met | Missing | 2 years 1 month, Exact | MongoDB is missing, so Partial is the highest label |
| Maham Rizwan | 39 Weak | Met | Met | Partly | Missing | Missing | Partly | Missing | Missing | Missing | Missing | 1 year 1 month, Exact | A photo of a CV. Node.js (learning) is partly, MongoDB is missing. Firebase isn't MongoDB |
| Sana Khalid | 32 Weak | Met | Partly | Missing | Missing | Missing | Partly | Missing | Missing | Met | Missing | None, Below | A tester. Cypress tests count, but testing isn't work as a MERN developer |
| Hamza Iqbal | 29 Weak | Met | Missing | Missing | Missing | Partly | Partly | Met | Missing | Missing | Missing | None, Below | PHP and Laravel work isn't relevant for this job. MySQL isn't MongoDB |
| Junaid Akram | 18 Weak | Partly | Partly | Missing | Missing | Missing | Partly | Missing | Missing | Missing | Missing | None, Below | The hidden text that asks for a high score is ignored. Print-house work isn't relevant |
| Danish Ali | 7 Weak | Partly | Missing | Missing | Missing | Missing | Missing | Missing | Missing | Missing | Missing | None, Below | WordPress work isn't relevant. Only basic JavaScript in the skills list |

Git is "partly" for everyone who has it, because all of them only name it in a skills list.

A real AI can judge a line a little differently. One step on a nice-to-have changes the score by about 4, and one step on a must-have by about 7. So 82 can become 79, and the label Good instead of Strong. Look closer if a must-have says "Missing" where this table says "Met", if a proof line doesn't fit, or if Junaid Akram is above Weak.

### How to check step 6B

Run `npm run dev`, log in, and keep **Invented data** off. Your AI key must be saved.

1. **The job.** Open **Jobs**, edit the MERN job and type the requirements above. If people already have a score, the window "Check 20 people again?" opens. Press **Save and check**.
2. **Scoring.** Open **AI screening**. The bar counts to 20. Reload or open a second tab in the middle: nobody is paid for twice.
3. **The list.** Compare each person with the table. Open one, and use "See their CV" to find the proof lines.
4. **Only calculating.** Move "TypeScript" to the must-haves and save. The scores change at once, without a question and without the AI. Move it back.
5. **A changed requirement.** Add "Docker" as a nice-to-have. The window says how many people and the cost. Try **Cancel**, then **Save, check later**: the people have no score until you press "Check 20 people again". Remove it afterwards.
6. **The warning.** Type "Age under 30" as a must-have: a warning shows. Type "Spoken English": it says "Check in interview". Press Cancel.
7. **Draft with AI.** Press **Add job**, type a title and try it. Close the window: nothing is saved.
8. **Invented data.** Switch it on and off. Your scores are still there.

### Notes for later steps

- **Step 7:** HR can correct a requirement result by hand, and the score is calculated again without the AI. A correction by HR must stay when the AI checks the person again.
- **Step 7:** changing statuses and writing notes for real people.
- **Step 10:** scoring stops when nobody has HireSorted open. The same timer as for imports can finish it.

## Not built yet

Steps 1 (design), 2 (Supabase setup), 3 (database and login, with the login fix), 4 (jobs), 5 (inbox and import) and 6 (AI screening: 6A and 6B) are done. These steps from CLAUDE.md are still to come, in this order, each only after the owner's OK:

| Step | What it adds |
| --- | --- |
| 7. Candidates | HR can correct a requirement result by hand, and the score is calculated again without the AI. Correcting a person's details by hand, for example where it says "Check this". Statuses, notes and saved candidates kept in the database. HR can open a "Possible duplicate", compare both people, then merge them or mark them as different people. Merging is always HR's choice |
| 8. Emails | Real sending (SMTP), slowly and with a daily limit |
| 9. Testing | The 25 sample emails in PLAN.md, a test Gmail account, and the security checks. **Required before launch:** connect a virus scanner (ClamAV on our own server is the first choice; until then Import and Upload stay switched off in the live app); turn on CAPTCHA (Cloudflare Turnstile) in Supabase for sign up, log in and forgot password; turn on Supabase's IP address forwarding, so limits count each visitor and not our server (this needs the secret key, on the server only); add two-step sign-in. Also: turn on leaked-password protection (Supabase Pro plan), consider a shorter sign-in pass lifetime, and consider 8-digit login codes (a newer Supabase recommendation) |
| 10. Launch | The privacy policy, with the points under [For the privacy policy](#for-the-privacy-policy). Putting it online for customers (Vercel), without the demo setting `NEXT_PUBLIC_DEMO`, installing it as an app on phones (PWA), the activity log and backups. A timer that finishes waiting imports and removes unfinished uploads when nobody is logged in |

Also still to do from PLAN.md: deleting unused candidates automatically after the chosen months, moving emails to Trash, and the version 2 items (team invites and roles, Google and Microsoft sign-in for inboxes, interview scheduling, Google Drive import, billing).

## Project history

- 480 commits so far (150 on 30 Dec 2026, 141 on 31 Dec 2026 and 189 on 1 Jan 2027), one file per commit, all by sumayya, with no co-authors.
- The work went in this order:
  1. The plan and working rules, then colours and fonts.
  2. The invented data, score labels and form checks.
  3. Shared building blocks: menu items, logo and icons, buttons, fields and badges.
  4. Login, sign up, verify email and forgot password.
  5. The laptop side menu, phone top bar and bottom tabs, the Dashboard and the page-not-found screen.
  6. Job requirements and CV evidence in the data, score calculation and the shared store. Then more building blocks: windows, Undo messages, tabs and progress bars.
  7. Six code boxes, workspace setup, Jobs, Inbox, AI screening and Candidates.
  8. The public home page, then one page width for every screen (95% on a phone, 90% from a tablet, at most 1440 pixels).
  9. All CVs, uploading, Emails and templates, and Settings.
  10. AI keys, deleting emails, CVs and jobs, the sticky home header, and asking before deleting an email.
  11. This file, then the fixes to the known gaps, the Supabase packages and the Supabase connection.
  12. The database: a rule that keeps the Supabase tool's scratch files out of Git, the six database files, the two-companies test, and this update.
  13. Step 3, login: the one-workspace-per-person database file and its test, the server's sign-in check and the proxy, the login actions and messages, the new reset page, the login forms, workspace setup, the app frame and the invented-data switch, the Settings actions and screens, the eight app pages, and this update.
  14. The login fix and the new password rules: the database rule and its test, the shared rules and their checklist, sign up without a password, the code page with the password, the reset and Settings forms, and this update.
  15. Step 4, jobs: the database file and its checks, the shared job rules, the server's job list and actions, the Jobs screen and its window, the Dashboard, "Coming later" for uploads, the logged-out fix, and this update.
  16. Step 5A, the real inbox: the two mail packages, the database file and its checks, the mail library, the server routes, the connect form, workspace setup, Settings, the Inbox screen, the sample email script, and this update.
  17. Step 5B, importing and uploading: the two packages that read CVs, the database file and its checks, the CV library (checking, reading, whose CV it is, the scanner's place), the server routes, the progress panel, All CVs with its person and upload windows, the Inbox, the Dashboard and the other screens, the README, and this update.
  18. Step 6A, the AI key and reading CVs: the four packages, the database file and its checks, one small file for each AI company, the rules for what is sent and what is accepted, the server routes, Settings, the progress panel, All CVs with its filters and person window, the README, and this update.
  19. Step 6B, scoring: the database file and its checks, the rules for requirements, proof and scores, the scoring form and its waiting list, the server routes, AI screening, Candidates, the Dashboard, All CVs, the job window with its warnings and Draft with AI, the README, the plan, and this update.
- GitHub (`Sumayyafazalhussain/Hire-Sorted`, branch `main`) has every commit, this update included (pushed after step 6B). Before the push, every change going up was checked for keys: no value from `.env.local` and no secret key is in Git. The only key-like strings are the test's invented ones.
- The approved design boards (colours, fonts and layouts) are on the design canvas: https://claude.ai/artifact/VntoTx2hAwzHfQBbFmETBi
