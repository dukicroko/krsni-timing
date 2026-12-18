# Kršni Timing

**Downhill mountain bike timing for volunteer crews · by Gaserska Škola**

Set up a downhill race or training session from the trailhead. Use one phone for a loop, or invite a second volunteer to cover the other end of the course. No accounts required.

**v0.1 · Event setup preview** — You can create, join, find, edit and delete events. Rider lists, timing, results and offline recording are still in development. This build requires a connection to the server.

<p align="center">
  <img src="docs/images/phones.png" width="31%" alt="Choose one phone or two phones" />
  <img src="docs/images/activity.png" width="31%" alt="Choose a race or timed training" />
  <img src="docs/images/format.png" width="31%" alt="Choose a single run or qualification and final" />
</p>

## Run locally

Use Node.js 24 and npm. The Cloudflare Worker and D1 database run locally without a Cloudflare account.

```sh
npm ci
npm run db:setup
npm run dev
```

Open the URL Vite prints. The database lives under `.wrangler/` and survives restarts. Run `npm run db:setup` again after pulling new migrations.

The default configuration uses local storage for D1. See [Deploy the test site](docs/staging.md) to connect two phones over the internet using a separate Cloudflare Worker and D1 database.

## Try it with two volunteers

1. Choose **Two phones → Race → Qualification + Final → Start**. Pick a name and a start interval. The default is 60 seconds. You can also choose 30 or enter a custom value. The event keeps the creating phone's local date, even after later edits.
2. Tap **Share link** to send the invite to the second phone, or tap the QR code to enlarge it for scanning. The second phone should join **Finish**. To test in a private browser window, select **Join with code** and enter the station code.
3. Find the event under **Races**. Try editing with the station code, then with the organizer code. Only the organizer code unlocks editing.

The interface starts in English. Select **HR** to switch to Croatian. The browser remembers the choice.

### Who can change an event?

Event names, dates and setup details are public. Keep personal information out of event names.

| Access            | What it allows                                           |
| ----------------- | -------------------------------------------------------- |
| Visitor           | Browse races and create a new event                      |
| Station code      | Join the other station for one event                     |
| Organizer code    | Edit the name and interval, and retrieve the invite      |
| Creator's browser | Edit and permanently delete the event after confirmation |

The station and organizer codes are separate eight-character combinations of uppercase letters and digits. Save the organizer code privately. Only the creating browser receives the deletion token. Clearing site data removes it.

For site administration, the Worker also accepts a server-side `ADMIN_TOKEN` as a bearer token on `DELETE /api/races/:id`. This is optional and disabled by default. Keep it in local `.dev.vars` or a Worker secret. Never put it in client code.

## Find your way around

The React client and the Worker share TypeScript validation. The Worker is the only layer that talks to D1.

| To change…                      | Start here                                                          |
| ------------------------------- | ------------------------------------------------------------------- |
| Routes and screen order         | [src/main.tsx](src/main.tsx) and [Setup.tsx](src/setup/Setup.tsx)   |
| The interval presets or default | [DetailsForm.tsx](src/setup/DetailsForm.tsx)                        |
| Event fields and validation     | [src/race.ts](src/race.ts)                                          |
| Labels and translations         | [src/i18n](src/i18n)                                                |
| Colors, typography and layouts  | [src/style.css](src/style.css) and [setup.css](src/setup/setup.css) |
| Invitations, search and editing | [src/races](src/races)                                              |
| HTTP requests and permissions   | [src/api.ts](src/api.ts) and [worker/index.ts](worker/index.ts)     |
| Database queries and schema     | [worker/races.ts](worker/races.ts) and [migrations](migrations)     |

## Verify a change

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The first command checks formatting, lint, validation, the API against an isolated D1 database, TypeScript and the production build. Playwright starts its own server and exercises the mobile setup screens and two independent browser sessions. Apply the local migrations first.

## What comes next

[Downhill timing rules](docs/timing-rules.md) describes the planned behavior for manual starts, overtakes, corrections, offline recovery and rankings. The central rule is simple. **Undoing a finish must preserve the start.**

This is an independent implementation inspired by [Kukidiz's Kršni Timing prototype](https://github.com/Kukidiz/Krsni-Timing) and the visual identity of [Kršna Liga](https://krsna-liga.com/). Built with assistance from OpenAI Codex.
