# Kršni Timing

**Downhill mountain bike timing for volunteer crews · by Gaserska Škola**

Run a downhill race or training session from a phone. Time a loop on your own or invite a second volunteer to cover the other end of the course. Riders can overtake, finish out of order and take multiple training runs. The interface supports English and Croatian.

[Open the test site](https://krsni-timing-dev.dukicroko.workers.dev/) · [Timing guide](docs/timing-rules.md) · [Cloudflare setup](docs/staging.md)

<p align="center">
  <img src="docs/images/start.png" width="31%" alt="Manual start and countdown for the next rider" />
  <img src="docs/images/finish.png" width="31%" alt="Finish station with three riders on course" />
  <img src="docs/images/standings.png" width="31%" alt="Overall results with times and gaps" />
</p>

## Try a race

1. Choose **Two phones → Race → Single run → Start**. Name the event, choose an interval and tap **Create event**.
2. The event opens on **Riders**. Tap **Add riders** to search the directory, enter a guest or paste a list. Drag riders into order without changing their race numbers.
3. Open **Settings** using the gear icon. Save your private organizer code. Share the QR code, link or six-digit station PIN with the finish volunteer. Both phones should show **Synced** before you head out.
4. On the Start phone, open **Timing → Start countdown**. The large name is the current rider. **Up next** shows the following rider’s number and name. Tap **Start** when the rider actually leaves. The beeps are only a cue.
5. At Finish, tap a rider or use **Finish now**. With exactly one rider shown on track, the app assigns the crossing automatically. Otherwise, assign it later. **Reassign finish** moves a crossing time and preserves both starts.
6. Once all runs are resolved and both phones have synced, choose **Results → Finalize results**. Review the standings overall or by category. Share the public link or download a CSV.

On **One phone**, the same large panel switches from **Start** to **Finish** and keeps **Up next** visible while the rider is on course. Choose **Stop timing** on the Timing screen after the last lap.

For a **Qualification + Final** race, prepare finals from Results. Riders without a qualifying time start first, followed by the slowest qualifier through to the fastest across all categories. For **Timed training**, each rider rejoins the queue after finishing. Results show every run and rank riders by their best time.

## On the mountain

Open the event on each phone while connected. The app checks phone clocks against the server and saves taps locally before sending them. During an outage, the stations can keep recording independently. The finish volunteer can capture crossings while waiting for starts to arrive. Leave the tabs open and verify both phones have synced before finalizing results.

Clearing browser data can erase unsent taps and access codes. If the browser blocks storage, unsent taps survive only in the open tab. Hand timing is subject to reaction time and clock error. Test the actual phones before a race.

## Access and privacy

No account is required. Anyone can create an event. Visitors opening a race see **Results** and **Settings**. Use **Settings → Edit event** to unlock the organizer tools on another device. Results include rider names, clubs and categories. These details remain searchable by other organizers even after the event is deleted. Use fictional names when testing.

| Access                         | Permissions                                                       |
| ------------------------------ | ----------------------------------------------------------------- |
| Station PIN                    | Time the invited station for one event                            |
| Eight-character organizer code | Manage riders, event settings, both stations, invites and results |
| Creator's browser              | Also delete the event after confirmation                          |

The Worker can use an optional `KRSNA_API_KEY` to include Kršna Liga riders and an optional `ADMIN_TOKEN` for administrator deletion. Configure these as [Worker secrets](docs/staging.md#optional-worker-secrets). Local development and manual rider entry work without either key.

## Run locally

Use Node.js 24 and npm. The Cloudflare Worker and D1 database run locally without a Cloudflare account.

```sh
npm ci
npm run db:setup
npm run dev
```

Open the URL Vite prints. The database lives under `.wrangler/` and survives restarts. Run `npm run db:setup` after pulling new migrations. The offline app cache runs only in a built app. For a two-phone trial over HTTPS, see the [staging guide](docs/staging.md).

## How it works

The React client and Cloudflare Worker apply the same TypeScript rules. Each tap has an ID, a timestamp and a race phase. The phone immediately shows its local result. The Worker validates the role and commits the action with the updated race state in one D1 transaction. A repeated request with the same ID cannot count a crossing twice.

| Area                                     | Start here                                        |
| ---------------------------------------- | ------------------------------------------------- |
| Event setup, invitations and access      | [src/setup](src/setup) and [src/races](src/races) |
| Run state, corrections and start order   | [src/board](src/board)                            |
| Directory search, CSV import and editing | [src/riders](src/riders)                          |
| Station controls and countdown           | [src/timing](src/timing)                          |
| Rankings and CSV export                  | [src/results](src/results)                        |
| Clock checks, local queue and retries    | [src/sync](src/sync)                              |
| HTTP routes, permissions and storage     | [worker](worker) and [migrations](migrations)     |

## Verify a change

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The checks cover formatting, lint, unit tests, Worker tests against isolated D1, TypeScript and the production build. Playwright runs the app locally and exercises independent browser sessions, signal loss, finish corrections and the qualification-to-final workflow.

This is an independent implementation inspired by [Kukidiz's Kršni Timing prototype](https://github.com/Kukidiz/Krsni-Timing) and the visual identity of [Kršna Liga](https://krsna-liga.com/). Built with assistance from OpenAI Codex.
