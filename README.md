# Bijli 201

A home electricity planner for Karachi, built for the Bijli Buddy theme at CodeStorm Karachi Hack Day 2026.

## Problem

Homes on the protected tariff pay a low rate up to 200 units a month. At unit 201 the whole bill moves to a much higher rate, and the home can lose protected status for six months. Most families find out when the bill arrives, which is too late to act.

## Solution

Three steps: enter the meter reading, tap the appliances in the home, get the answer. Bijli 201 shows the date the home will cross 200 units and the few changes that keep it under.

## Features

- Green, yellow or red answer that is clear at a glance
- Roman Urdu and Urdu script, with a listen button for people who cannot read (uses the phone's own Urdu voice)
- Forecast of the month's units, and the date the limit is crossed
- Bill chart that shows the jump at unit 201
- Automatic plan with exact minutes per appliance; tap "Ye nahi ho sakta" and it finds another way
- Load-shedding hours set by the user, with chores fitted into the hours that have power
- Plan written as a message to copy or send on WhatsApp
- Email warning (shown only when Gmail is set up on the server) with the plan and a calendar reminder when a new reading shows the limit will be crossed
- Older reading: if the last reading is over 30 days old, the app shows the monthly average and a plan for the next month
- Gemini reads the meter from a camera or gallery photo, and answers questions in either script using the home's own readings

## How the plan works

1. Daily use = units so far / days since the last bill reading.
2. Forecast = units so far + daily use x days left in a 30-day cycle.
3. If the forecast is over the limit, the app ranks appliances by saving and ease, and takes just enough of them to reach the limit.
4. A greedy algorithm then cuts those appliances five minutes at a time and stops at each one's minimum.

All of this is plain JavaScript. Gemini does not calculate bills.

## Tech stack

HTML, CSS, JavaScript, Vercel Functions, Nodemailer with Gmail, Google Gemini API

## Run it

    npm install
    npm i -g vercel
    vercel dev

First make a file called `.env.local` with these lines and your own values. The Gemini key comes from https://aistudio.google.com/apikey.

    GEMINI_API_KEY=
    GMAIL_USER=
    GMAIL_APP_PASSWORD=

Opening `index.html` directly also works, without the Gemini and email features.

## Deploy

1. Push this folder to a public GitHub repo.
2. Import the repo in Vercel (framework preset: Other).
3. Under Environment Variables add `GEMINI_API_KEY`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`, then deploy.

`GMAIL_APP_PASSWORD` is a 16-letter app password from https://myaccount.google.com/apppasswords (needs 2-Step Verification). It is not the normal Gmail password.

Never commit `.env.local`.

## Limits

- Bills are estimates. GST, income tax and TV fee are not included.
- Rates are in one place, at the top of the script in `index.html`. Check them against a current KE bill.
- Appliance watts are typical values. Lifeline and Time of Use meters are not covered.
- The app is not connected to the meter. The email goes out when the user enters a reading, not by itself.
- Load-shedding hours come from the user, not from K-Electric.

## AI tools used

- Google Gemini API: meter photo reading and question answering inside the app
- Claude: helped with the idea and the starting code

## Team

| Name | Contribution |
| --- | --- |
|  |  |
