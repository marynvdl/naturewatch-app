# Task 01 — Beta app

Parcel: [Sooty Earth Beta](../../parcels/sooty-earth-beta.md).

Repository: naturewatch-app. The parcel was defined in #575.

## Goal

A Fly app `sooty-earth` in London serves the app from `develop`, deployed only when the user starts it by hand. It asks search engines not to index it. PostHog counts its visits. After this task it answers on `sooty-earth.fly.dev`; the domain is task 02.

## Facts already stored

From the repo and Fly on 24 December 2026:

- **The service.** `app/main.py` mounts `/api` (only `/api/health`) and `SpaStaticFiles` for the built frontend. Nothing else runs on the server.
- **Fly config.** `fly.toml` names `naturewatch` and holds one `[[services]]` block: port 8080, HTTP on 80 with `force_https`, TLS on 443, a TCP check, 20/25 connections. It has no `primary_region` and no auto-stop settings. `supabase/hosted-import/fly.toml` is a second config for another app.
- **The workflow.** `.github/workflows/fly.yml` runs the Test suite on pushes to `develop` and `main`, on pull requests, and on `workflow_dispatch` from any branch. `deploy_test_app` runs when the ref is `develop`, so a manual run on `develop` deploys `naturewatch` today. `deploy_demo_app` runs when the ref is `main`. Both deploy jobs use the one `FLY_API_TOKEN` secret, which already deploys two apps.
- **Build values.** The develop deploy passes `VITE_APP_POSTHOG_TOKEN`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the secrets `POSTHOG_TOKEN`, `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The Places page needs the Supabase values.
- **PostHog.** `src/plugins/posthog.ts` captures only on `test.naturewatch.space` and `naturewatch.space`.
- **Fly apps.** `naturewatch` has one shared-cpu-1x 256 MB machine in `jnb`. `naturewatch-demo` has two in `lax`. `sooty-earth` does not exist.

## Do this

1. **`fly.sooty-earth.toml`** at the root: `app = "sooty-earth"`, `primary_region = "lhr"`, the service block of `fly.toml` with `auto_stop_machines = "off"`, `auto_start_machines = true` and `min_machines_running = 1`, and `[env] NOINDEX = "1"`. The VM size is left at Fly's default, shared-cpu-1x 256 MB, as the other apps use.
2. **`app/main.py`**: a small ASGI middleware that adds `X-Robots-Tag: noindex, nofollow` to every response. It is added only when `NOINDEX` is set when the app starts. Tests in `app/tests/api/test_main.py` check that a response through the middleware carries the header and a response without it does not.
3. **`.github/workflows/fly.yml`**:
   - `deploy_beta_app` needs `test_suite`. It runs only when `github.event_name == 'workflow_dispatch'` and the ref is `develop`. It runs `flyctl deploy --config fly.sooty-earth.toml --app sooty-earth --remote-only --ha=false` with the develop job's three build args, given by secret name. `--ha=false` keeps it at one machine.
   - `deploy_test_app` also requires `github.event_name == 'push'`, so a manual run deploys only the beta. Develop still deploys on every push to `develop`.
   - The header comment says how the beta deploys.
4. **`src/plugins/posthog.ts`**: add `sooty.earth` to `allowedHostnames`. `www.sooty.earth` is not added; task 02 decides whether www redirects or serves.
5. **Docs**:
   - `README.md`: the beta app, and how to deploy it: `gh workflow run fly.yml --ref develop`, or "Run workflow" on `develop` in the Actions tab.
   - `CLAUDE.md`, "Git and releases": the third app, and that a beta deploy is a deploy the user approves.
   - `docs/blueprint.md`: the deploy paragraph.
6. **Checks**: `docker compose up -d --build`, then the unit and integration suites and flake8 as the workflow runs them. Also `cd frontend/naturewatch && npx vitest run src/catalog`. Before the push, grep the diff for IP addresses, `eyJ`, `pk.`, `sk.`, `supabase.co` and `@`.
7. **Hosted, after merge and the user's go**, in this order:
   - `fly apps create sooty-earth`.
   - The first deploy: `gh workflow run fly.yml --ref develop`, so the Test suite runs and then `deploy_beta_app`.
   - `fly status -a sooty-earth` shows one machine in `lhr`. `curl -sI https://sooty-earth.fly.dev` returns 200 with `x-robots-tag`. `curl -sI https://test.naturewatch.space` has no such header.
   - Tile layers stay blank on `sooty-earth.fly.dev`, because that origin is not in the bucket's CORS and is not added. The map is checked on sooty.earth in task 02.
   - The run record below names the app, region, machine count and the workflow run. It holds no IP addresses or other values printed by Fly.

## Cost

One shared-cpu-1x 256 MB machine that stays running, about $2 a month. The app gets Fly's shared IPv4 and its own IPv6 at no charge. Each deploy is one remote build on Fly's builder and one run of the Test suite on Actions.

## Do not

- Do not add sooty.earth certificates, DNS records, CORS origins or Mapbox origins. Those are task 02.
- Do not change `naturewatch-demo`, `main` or naturewatch.space.
- Do not pass a Fly secret or set `fly secrets` for this app. The build values come from the existing GitHub secrets.
- Do not commit any value Fly, GitHub or PostHog prints.

## Run record

24 December 2026. Code merged in #576.

| | |
| --- | --- |
| App | `sooty-earth`, created in the personal organisation |
| Deploy | workflow run 51654025097, manual on `develop`: Test suite and Deploy Beta App succeeded; the test and demo deploys were skipped |
| Machines | one, shared-cpu-1x 256 MB, in `lhr`, started, check passing |
| Header | `sooty-earth.fly.dev` returns 200 with `x-robots-tag: noindex, nofollow`; test.naturewatch.space returns 200 without it |
| Side effect | the manual run shares the `tests-refs/heads/develop` concurrency group, so it cancelled the push run of #576. That run's changes did not affect `naturewatch`, which redeploys at the next push to `develop` |
| Cost | about $2 a month for the machine |
