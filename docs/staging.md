# Deploy the test site

Use this Worker to try event setup on two phones. Anyone with the URL can view the race list and create events. Use fictional names and dates. The staging database is separate from the local database.

## Prepare D1 once

1. Open [D1 SQL database](https://dash.cloudflare.com/?to=/:account/workers/d1) and select `krsni-timing-dev`. If you are setting up a fork, create your own database and replace the staging database ID in [wrangler.jsonc](../wrangler.jsonc).
2. In **Console**, run the contents of [0001_races.sql](../migrations/0001_races.sql) as one statement. It is safe to run again if the table already exists.
3. Check that `SELECT COUNT(*) FROM races;` returns a count. An empty database returns zero.

This is a manual setup step. Workers Builds deploys application code only. Apply future database migrations separately before deploying code that needs them.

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

## Verify the deployment

Open the Worker's `workers.dev` URL and select **Races**. An empty list is fine. If you see a connection error, check the D1 table and the `DB` binding first.

On one phone, choose **Two phones → Race → Single run → Start** and create a test event. On the other phone, open the same URL, choose **Join with code** and enter the station code. It should show **Finish**. Remove the test event from the creating browser.

After a push, wait for the deployment to succeed in Cloudflare and refresh both phones.
