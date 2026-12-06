# CollegeConnect

Live at [collegeconnect.shyammakwana.com](https://collegeconnect.shyammakwana.com)

CollegeConnect is an alumni network for Alder Bay College, a made up school whose first class finished in 1998. Students find graduates in their field, ask for mentoring, join events and apply to jobs posted by alumni. Alumni keep a profile with their whole career path. Admins check new alumni against the class records and export the directory.

It started as my college project, an alumni records app.

## Try it

Open the site and pick a role under "Try it as". No sign up needed, and the demo data resets every night.

* Nia Okafor, a student: a mentoring request waiting for an answer, events to join, jobs to look at
* Marcus Bell, an alumnus from the class of 2014: mentoring requests to accept or decline, a job he posted, messages to answer
* Helen Park, from the alumni office: new sign ups to review, the full record list, CSV export and the activity log

Demo accounts do not get email, so codes are shown on screen.

## Features

* A directory of everyone, searchable by name and filtered by class year, degree, company, city and skills
* Profiles with a career path: every job, with years and what the person did there
* Events with RSVP, a waitlist when an event is full, and automatic moves off the waitlist when someone drops out
* A jobs board where alumni post roles and close them when they are filled
* Mentoring: a student asks an alumnus for help, and the alumnus accepts or declines
* Messages between members, with unread counts and notifications
* New alumni wait for an admin to approve them before they show up in the directory
* Admins add, edit and suspend records, and download the directory as a CSV file

## Keeping accounts safe

* New accounts confirm their email with a 6 digit code
* Sign in pauses for 15 minutes after 5 wrong passwords
* Sign in, sign up and code requests are rate limited
* Every admin action is written to an activity log

## Stack

* React, Vite and TypeScript for the app
* Cloudflare Workers with Hono and zod for the API
* Cloudflare D1 for the database
* Brevo for emails

## Run it locally

You need Node 24.

```
npm install
npm run db:migrate
npm run dev
```

The app opens on http://localhost:5189. Put `DEV_SHOW_CODES=1` in a `.dev.vars` file to see email codes on screen. With the dev server running, `npm run test:api` checks the main flows for every role.

## Deploy

```
npx wrangler d1 create collegeconnect
```

Put the new database id into `wrangler.jsonc`, then:

```
npm run db:migrate:remote
npm run deploy
```

The demo data loads on the first demo sign in. To send real emails, set the Brevo key once with `npx wrangler secret put BREVO_API_KEY`.

To make yourself an admin, sign up, then run:

```
npx wrangler d1 execute collegeconnect --remote --command "UPDATE users SET role = 'admin', status = 'active' WHERE email = 'you@example.com'"
```
