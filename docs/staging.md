# Deploy the test site

Anyone with the URL can create events and view start lists and results. Use fictional riders when testing. Names, clubs and categories added to events stay searchable by other organizers even after event deletion. Staging and local development use separate databases.

## Prepare D1 once

1. Open [D1 SQL database](https://dash.cloudflare.com/?to=/:account/workers/d1) and select `krsni-timing-dev`. If you are setting up a fork, create your own database and replace the staging database ID in [wrangler.jsonc](../wrangler.jsonc).
2. In **Console**, run the contents of [0001_races.sql](../migrations/0001_races.sql) as one statement. It is safe to run again if the table already exists.
3. Check that `SELECT COUNT(*) FROM races;` returns a count. An empty database returns zero.

Workers Builds deploys application code. The Worker creates the three tables in [0002_race_day.sql](../migrations/0002_race_day.sql) on the first request for a board, timing action or rider directory. The statements are safe to repeat and leave existing events intact. This is specific to this migration. Check future migrations for manual steps.

## Connect GitHub

In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create a Worker from GitHub. Give Cloudflare access to this repository only.

| Setting                                | Value                   |
| -------------------------------------- | ----------------------- |
| Worker name                            | `krsni-timing-dev`      |
| Production branch for this test Worker | `feature/event-setup`   |
| Root directory                         | Repository root         |
| Build command                          | `npm run build:staging` |
| Deploy command                         | `npx wrangler deploy`   |
| Builds for other branches              | Off                     |

Cloudflare calls the branch that updates a Worker's live URL its **production branch**. For this test Worker, open **Settings → Build → Branch control**, select `feature/event-setup`, turn off preview builds and save. Update this setting when moving on from the setup branch.

If the first build fails with `ENOENT` for `/opt/buildhome/repo/package.json`, check the branch and commit in the build details. Cloudflare may have selected the repository's default branch during import. Keep the root directory at `/` and push a new commit to the selected branch. Check that the new build shows the same commit as GitHub.

The build runs the project checks and selects the staging environment before Vite generates the deployment configuration. Wrangler reads that configuration when it deploys. Keep the Git connection and build token in Cloudflare.

## Optional Worker secrets

In **Workers & Pages → krsni-timing-dev → Settings → Variables and Secrets**, add each value as a **Secret** and deploy the change. Keep secrets out of Git, build logs and client code.

- `KRSNA_API_KEY` enables the approved Kršna Liga rider lookup. Open **Riders → Add riders** as the organizer to check the list. Saved riders, manual entry and CSV import work without this key.
- `ADMIN_TOKEN` lets the site administrator delete any event using a bearer token on `DELETE /api/races/:id`. Without it, only the creating browser has the deletion token.

## Test with two phones

After a push, wait for the Cloudflare deployment to succeed, then refresh both phones. Open **Races** on the Worker's `workers.dev` URL. If the list fails to load, check the `races` table and the `DB` binding.

1. Choose **Two phones → Race → Single run → Start** and create a test event. Save the private eight-character organizer code. It unlocks editing on another device.
2. On the second phone, scan the QR code, open the invite link or select **Join with PIN** and enter the six-digit station PIN. Check that the station is **Finish**. The invite grants timing access only.
3. On the first phone, add two fictional riders. Open **Timing**, tap **Start race** and wait for both phones to show **Synced**.
4. Take Start offline and tap **Start** for each rider. On Finish, tap **Finish now** twice. Reconnect Start. Once the starts arrive, assign the first crossing to the second rider and the other to the first.
5. Check **Results** on both phones. Try [correcting a finish](timing-rules.md#correct-a-finish) and verify that the start time stays intact. Delete the test event from the creating browser.

If a station invite was shared by mistake, sync both phones before selecting **Generate new PIN**. The old invite and station session stop working. Rejoin using the new invite.
