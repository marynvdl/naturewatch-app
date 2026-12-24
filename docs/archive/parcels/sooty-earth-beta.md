# Parcel: Sooty Earth Beta

Shows the app as it stands on `develop` to a few beta users at sooty.earth, as a snapshot that changes only when the user redeploys it.

*Defined on 24 December 2026, from the user's request. naturewatch.space stays on the current release from `main`. Closed on 24 December 2026: sooty.earth serves the beta.*

## Goal

https://sooty.earth serves the app from its own Fly app. Every map layer and the places list load there, search engines are asked not to index it, and a deploy happens only when the user asks for one.

## Design

- **A third Fly app.** `sooty-earth`, beside `naturewatch` (develop) and `naturewatch-demo` (main). It is deployed by hand from `develop` through the workflow's manual run, never on a push. The beta keeps one snapshot while `develop` moves on.
- **London.** One shared-cpu-1x machine in `lhr` that stays running, so a tester never waits for a cold start. The FastAPI service serves only the built frontend. The browser reads the map data from Supabase in London, the tile bucket in `europe-west4` and Mapbox, so the machine affects only the first page load.
- **Open, not indexed.** Anyone with the link can view it. The beta app sends `X-Robots-Tag: noindex, nofollow`; the other two apps do not.
- **Origins.** sooty.earth and www.sooty.earth are added where the app origins are listed: the tile bucket's CORS, the Mapbox token's URL restrictions, and PostHog's allowed hostnames. Supabase Auth is unchanged: admins sign in on test.naturewatch.space.
- **Nothing sensitive in the repo.** Commits, docs, task files and pull requests name apps, regions, public hostnames and secret names only. They do not hold IP addresses, certificate or DNS validation values, tokens, keys, project refs, account names or the bucket's CORS configuration. Commands that print those values are written down, not their output.

## Deferred

- Admin sign-in on sooty.earth (Supabase Site URL and redirect URLs).
- A CDN or static host for the frontend, if the number of users grows.
- Renaming the Fly apps, the bucket or the repositories.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop`. Task files are written when a task starts.

- [x] [Task 01 — Beta app](../tasks/task-01-beta-app.md) — naturewatch-app
  - *Goal:* The Fly config for `sooty-earth`, the noindex header, a manual deploy job in the workflow that does not also redeploy develop, and PostHog's hostname. After merge, the app is created and deployed once, and answers on its `.fly.dev` address.
- [x] [Task 02 — Domain](../tasks/task-02-sooty-earth-domain.md) — naturewatch-app
  - *Goal:* A certificate for sooty.earth, the DNS records and the www forward at the registrar (done by the user), the origin in the tile bucket's CORS and the Mapbox token's restrictions, and a browser check of the map and the places list on sooty.earth.
