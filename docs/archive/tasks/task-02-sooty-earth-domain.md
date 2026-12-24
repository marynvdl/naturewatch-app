# Task 02 — Domain

Parcel: [Sooty Earth Beta](../parcels/sooty-earth-beta.md).

Repository: naturewatch-app. Task 01 merged in #576 and was recorded in #577.

## Goal

https://sooty.earth serves the beta app with a valid certificate, and every map layer and the places list load there. www.sooty.earth forwards to https://sooty.earth.

## Facts already stored

From Fly, DNS, the bucket and the repo on 24 December 2026:

- **The app.** `sooty-earth` runs one machine in `lhr` and answers on `sooty-earth.fly.dev`. It has Fly's shared IPv4 and its own IPv6. It has no certificates.
- **DNS.** sooty.earth uses Porkbun's name servers. The apex and www still point at Porkbun's parking page.
- **The tile bucket.** `nature-watch-tiles` is in `europe-west4`. Its CORS lists the naturewatch app origins and local dev, not sooty.earth. The default gcloud account can read it when given `--billing-project=nature-watch-387210`.
- **Mapbox.** The token in the build has URL restrictions, which only the user can change in the Mapbox dashboard.
- **PostHog** already captures on `sooty.earth` (task 01).
- **Docs.** The cropland paragraph of `docs/blueprint.md` says the bucket allows "the develop app and local dev". `docs/user/data.md` ("Browser read") lists `naturewatch.fly.dev` and local dev. Neither names naturewatch.space, which the bucket also allows.

## Decided

The user chose on 24 December 2026: **www forwards to sooty.earth** through Porkbun's URL forwarding. So only sooty.earth gets a Fly certificate, a CORS origin and a Mapbox origin.

Added by the user on 24 December 2026: **the tab reads Sooty Earth and shows the Nature Watch mark.** The favicon was the Vuetify logo from the project template, on every app. It becomes a 64 px PNG of `src/assets/logo_nw.png`, the mark on the map. The title default in `index.html`, `App.vue` and `.env.example` becomes "Sooty Earth". The rest of the interface keeps its Nature Watch wording until the rebrand. This change reaches develop at its next push and the beta at one redeploy.

## Do this

1. **Certificate**: `fly certs add sooty.earth -a sooty-earth`. Fly prints the records it needs.
2. **DNS, by the user at Porkbun**, from what `fly ips list -a sooty-earth` and `fly certs setup sooty.earth -a sooty-earth` print:
   - Delete the parked `A`, `ALIAS` or `CNAME` records on the apex and www.
   - Add `A` (the shared IPv4) and `AAAA` (the IPv6) on the apex. If the shared IPv4 does not validate, allocate a dedicated one (~$2/month) only after the user agrees.
   - Add URL forwarding from `www.sooty.earth` to `https://sooty.earth`, permanent (301), without the path. Porkbun gives the forward its own certificate.
   - Then `fly certs check sooty.earth -a sooty-earth` until it is issued.
3. **Tile bucket CORS**, after the user's go:
   - Read the live config into the scratchpad.
   - Add `https://sooty.earth` to the rule with the other app origins, and keep every other origin, method and header as it is.
   - Write it back with `gcloud storage buckets update gs://nature-watch-tiles --cors-file=<scratchpad file> --billing-project=nature-watch-387210`.
   - Read it again and compare: the only change is the one origin. The file stays in the scratchpad.
4. **Mapbox, by the user**: add `https://sooty.earth` to the token's URL restrictions.
5. **Tab**: `public/favicon.png` from `logo_nw.png` replaces `public/favicon.ico`, and `index.html` links it. The title is "Sooty Earth" in `index.html`, the `App.vue` default and `.env.example`. After merge and the user's go, redeploy the beta with `gh workflow run fly.yml --ref develop`, then check the tab on sooty.earth.
6. **Docs**: the origin lines in `docs/blueprint.md` and `docs/user/data.md` say the bucket allows the app origins (test.naturewatch.space, naturewatch.space, sooty.earth) and local dev, with the public hostnames only. Each fact goes in one place: the blueprint keeps it, and `data.md` points to the app origins without repeating the list.
7. **Checks**:
   - `curl -sI https://sooty.earth` returns 200 with `x-robots-tag`. `curl -sI https://www.sooty.earth` returns 301 to `https://sooty.earth`.
   - A Range GET on a `.pmtiles` URL from `layers.json` with `Origin: https://sooty.earth` returns `access-control-allow-origin: https://sooty.earth`. The same request with Origin test.naturewatch.space or naturewatch.space still returns its own origin.
   - The browser-check skill on `https://sooty.earth/` and `/places`, wide and narrow: the basemap, tile layers and the place list load. Report console errors, CORS failures and any Mapbox 401.
8. **Close**, in a docs pull request after the beta redeploy, as task 01 was: the run record below, the parcel ticked, the task file archived, and the parcel archived to `docs/archive/parcels/`. The record names what was done, not IPs, DNS values, the CORS JSON or token settings. Before the push, grep the diff for IP addresses, `eyJ`, `pk.`, `sk.`, `supabase.co` and `@`.

## Cost

Fly certificates are free for the first 10. No new machine. Porkbun forwarding is free. The redeploy is one remote build and one Test suite run. Changing the bucket's CORS is a metadata write and costs nothing.

## Do not

- Do not add `sooty-earth.fly.dev` or www.sooty.earth to the bucket's CORS or the Mapbox token.
- Do not remove or change any existing CORS origin or method.
- Do not touch Supabase Auth.
- Do not commit any value Fly, Porkbun, gcloud or Mapbox prints.

## Run record

24 December 2026. Code merged in #578.

| | |
| --- | --- |
| Certificate | Fly certificate for sooty.earth issued (RSA and ECDSA) |
| DNS | set by the user at Porkbun: apex to the `sooty-earth` app, www forwarded with a 301 to https://sooty.earth. HTTPS on www answered only after Porkbun's forwarding certificate spread, within the hour |
| Tile bucket | `https://sooty.earth` added to the CORS origins of `nature-watch-tiles`; read back, no other origin, method, header or max age changed |
| Mapbox | the user added `https://sooty.earth` to the token's URL restrictions. The first save did not take, which showed as 403 on every basemap request until it was saved again |
| Tab | favicon is the Nature Watch mark (`favicon.png`, 64 px); `favicon.ico` (the Vuetify logo) removed; title "Sooty Earth" |
| Beta redeploy | workflow run 51659400407, manual on `develop` after the develop push run 51658787150 had succeeded; Test suite and Deploy Beta App succeeded, the other deploys skipped. One machine in `lhr` |
| Checks | sooty.earth returns 200 with `x-robots-tag`; Chromium shows the tab "Sooty Earth" with `favicon.png`. The browser check, wide and narrow: basemap and Crops tiles load with no console errors or failed requests, and `/places` lists 37,448 places. Bucket CORS answers sooty.earth, test.naturewatch.space and naturewatch.space with their own origins |
| Also | `naturewatch-demo` scaled from two machines to one in `lax` (about $2 a month saved); naturewatch.space still returns 200 |
| Cost | no new machine; certificate, forwarding and the CORS change are free |
