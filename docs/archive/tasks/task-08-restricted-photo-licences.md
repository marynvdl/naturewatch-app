# Task 08 — Restricted photo licences

Parcel: [Backlog Bits](../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-08-restricted-photo-licences` from `develop`, and open one pull request into `develop`. Task 07 merged in #554.

## Goal

- An uploaded photograph, such as one saved from a website, can carry a licence that does not allow reuse: **Used with permission** or **All rights reserved**.
- The profile credits it with its source page.
- The database design says where such a photograph may be shown, and the database keeps it there.

## Facts already stored

From the code, on 21 December 2026:

- **Licences** are rows of `licences` (`id`, `title`, `url`, `requires_attribution`, `share_alike`, `allows_commercial`), in [design.md §4.3](../../database/design.md#43-sources-and-licences). Photographs may use CC0, public domain, CC BY and CC BY-SA (`IMAGE_LICENCES` in `src/places/commons.ts`). The Upload choice in the Photos tab lists them with `loadImageLicences()`.
- **An upload** is stored by `add_place_image(place_id, image)` (`20261124100000_place_images.sql`) with source `sooty-earth-contributors`, a creator and a licence, and no `source_url`. A Commons file is stored with source `wikimedia-commons` and its file page as `source_url`. `add_place_image` checks that the source and the licence exist.
- **Credits.** The profile's photograph and the full-screen gallery (`PlacePhotos.vue`, `PlacePhotoGallery.vue`) read "Photo: creator · source · licence", with the source and licence linked when they have a URL. The source of an upload reads "Sooty Earth contributors".
- **Borrowing.** A place's Photos tab offers the photographs of its recognitions (**From recognitions**), and a recognition those of its conservation areas (**From conservation areas**), through `loadBorrowedImages()`. **Use here** links one with `link_place_image()`.
- **The production deploy** is built without the Supabase values, so it shows no photographs.

## Decided

The user chose these on 21 December 2026:

- **Two restricted licences.** **Used with permission**: the rights holder allowed Nature Watch to show it. **All rights reserved**: shown with credit, with no permission beyond that.
- **Its own places only.** A restricted photograph shows only on the profiles of the places it was added to, in the Nature Watch app. It is never offered to another place, and never put in an export or an API meant for reuse.
- **A source link.** Upload has an optional **Source page** address, required for a restricted licence. The credit reads "Photo: creator · website (linked) · Used with permission", with the licence not linked.

## Do this

1. **Migration** `supabase/migrations/<timestamp>_restricted_photo_licences.sql`:
   - Add `licences.allows_reuse boolean not null default true`.
   - Add the licences `used-with-permission` and `all-rights-reserved`, with `allows_reuse` false, `requires_attribution` true, `allows_commercial` false, and no URL.
   - `add_place_image()` refuses a restricted licence without an `http` or `https` `source_url`, and a restricted licence on a source other than `sooty-earth-contributors`.
   - `link_place_image()` refuses to link a restricted photograph to a second place.
   - Update §4.3 and the images section of `docs/database/design.md`: the new column and licences, and where a restricted photograph may be shown.
2. **Upload.** Add the two licences to the Upload licence list, after the open ones. Add an optional **Source page** field, sent as `source_url`. Ask for it when a restricted licence is chosen.
3. **Credits.** An upload with a `source_url` names the source by the website's host, such as `example.org`, linked to the page. A restricted licence is named by its title and not linked.
4. **Borrowing.** `loadBorrowedImages()` leaves out restricted photographs, so **Use here** never offers one.
5. **Tests.**
   - `supabase/tests/` on the local stack: the two licences, the `source_url` and source checks, and the refused second link.
   - Vitest: the Upload field and the licence list, the credit with a host and an unlinked licence, and borrowing leaving restricted photographs out.
   - The catalog suite, `npm run type-check` and `npm run lint`.
6. **Local, then hosted.** Apply the migration locally and run the tests. Ask before applying it to the hosted project. After approval, apply it with `supabase db push`, and check the migration history.
7. **Docs.** In `docs/user/using-the-map.md`: the two licences and the Source page in Upload, and that a restricted photograph is not offered to other places.
8. **Browser check** on `localhost:5173` against the local stack, wide and narrow: upload a photograph with **Used with permission** and a source page. The header and the gallery credit it with the website and the licence. Report any console errors.

## Do not

- Do not change the licences of photographs already stored. The user does that after this task (parcel, Deferred).
- Do not let a Commons file carry a restricted licence.
- Do not deploy to production.

## Done when

- An upload can carry either restricted licence with its source page, and the profile credits it.
- A restricted photograph cannot be offered to, or linked to, another place.
- The migration is applied locally and, after approval, hosted.
- The tests pass, and the browser check shows what step 8 lists.
- The database design and the user docs describe it.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- The Supabase MCP is read-only. Apply the hosted migration with the CLI as the owner.
- The local admin `browser-check-admin@example.test` and the test places named "Zqx" are in the local database.
