# Task 02 — Hansen tree loss: source

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-analysis. naturewatch-app holds this file and the parcel.

## Goal

The Hansen Global Forest Change release the ledger reads is recorded: its version, layers, grid, licence, and the terms and cost of reading it from `europe-west1`. The user chooses between reading the publisher's tiles in place and copying them once as a seed, with both priced. The choice and the tree cover threshold are in a recipe. A copy runs only after approval.

## Facts already stored

- **Releases.** `gs://earthenginepartners-hansen/` holds one prefix per release. The latest is `GFC-2025-v1.13/`, written in March 2026, with 2,588 objects named `Hansen_GFC-2025-v1.13_<layer>_<lat>_<lon>.tif`. It was listed on 18 December 2026.
- **The bucket** is `US` multi-region, and requester-pays is off.
- **Sizes**, for tile `10N_010E`: `treecover2000` is 630,282,266 bytes, `lossyear` 89,162,876 and `datamask` 15,521,220.
- **The parcel** says Hansen is on the 0.00025° sprout grid, with one ledger band per loss year and the `treecover2000` threshold named in the method summary.
- **Our bucket.** The sprouts are in `nature-watch-bucket` (`EU` multi-region). It is read from `europe-west1` at $0.02 a GiB and charged again for replication on write (`tiles/README.md`, "Billing check"). The 32 CPU and 8 external address quotas limit any Batch job.
- **No recipe** names Hansen yet. Earth Engine is only a seed source for data that lives nowhere else, and Hansen does not need it.

## Do this

### naturewatch-analysis

1. **The release.** From the publisher's page and the bucket, record:
   - the version and loss years;
   - the layers: `treecover2000`, `lossyear`, `datamask`, and `gain`, `first` and `last` if useful;
   - the tile count and the bytes of each layer, summed from `gcloud storage ls -l`;
   - the licence and the citation;
   - any terms of use or notice about automated reads.
2. **The grid**, read from the headers of a few tiles without downloading them:
   - CRS, pixel size, the tile corners and naming, and the extent (latitudes covered);
   - data type, nodata, compression and internal tiling, and whether the tiles are cloud-optimized;
   - whether each pixel lands exactly on a sprout cell (origin 180° W, 90° N, 0.00025°).
3. **Two ways to read it, each priced:**
   - **In place.** The ledger reads the publisher's tiles from `europe-west1`. Find out who pays the transfer out of a `US` bucket without requester-pays, by checking Google's pricing pages. Measure the range-read speed and byte overhead from a Batch-sized read on the laptop, using one 10° tile's `lossyear` window. Also weigh the risk: the publisher can move, change or delete the release, or start charging the requester.
   - **A copy.** A seed at `gs://nature-watch-bucket/seeds/hansen/gfc/2025-v1.13/`, of only the layers the ledger needs. Work out whether to keep the publisher's files as they are or to rewrite them as COGs, perhaps with `treecover2000` thresholded into a smaller layer (but see "Do not"). Price the transfer (a server-side `gcloud storage cp` or a Batch job), the write and replication charges, and the storage a month.
4. **Ask the user**, with the prices and the facts:
   - read in place or copy;
   - the `treecover2000` threshold. The usual options are 30%, which Global Forest Watch uses by default, 25%, 10%, or keeping the cover value so a threshold can be chosen later. Say how each choice changes the bytes and the ledger's bands.
5. **The recipe** `cookbook/recipes/hansen-gfc-2025-v1.yaml`: the source, licence, citation, layers, grid and the chosen route and threshold, with the measurements in comments. Add it to the recipe test's file list. Record the comparison and the choice in a new step README, `hansen/README.md` or under `seed/README.md`, whichever matches the repo's pattern.
6. **If the user chooses a copy**, write its expected cost and stop for approval. After approval, run it, check the object count and bytes against the publisher's listing, and record the job, time and cost in the README.

### naturewatch-app

7. **The parcel**: the task 02 line points at this file. When the task is done, update the Design line on Hansen with the chosen route and threshold.

## Cost

Header reads and one test window of one tile, a few MB, cost under $0.01. Approving this file approves them. A copy is priced in step 6 and needs its own approval.

## Do not

- Do not read through Earth Engine.
- Do not threshold or resample the data in the copy unless the user chooses that in step 4. The ledger (task 03) counts the pixels.
- Do not register the source in the hosted database. Task 05 does that.
- Do not add a GitHub workflow.

## Done when

- The release, grid, licence, terms and both prices are in the step README.
- The user's choice of route and threshold is in the recipe and the parcel.
- The recipe test passes.
- If a copy was chosen, it is written and checked, and its cost is recorded.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `data/task-02-hansen-loss-source` from `main`, with one pull request into `main`. Here, branch `data/task-02-hansen-loss-source` from `develop`, with one pull request into `develop`. Each links the other. Run the pytest folders separately.
