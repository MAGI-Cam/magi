---
description: Sync the skyoverflower Codex into Chromatic's "Codex" color library
---

Sync the private skyoverflower Codex into Magi's Chromatic "Codex" library.

The Codex is a private Claude artifact titled Codex. Find it with the artifact listing tool, or ask the user for its link; never write the link into this repo, which is public.
Its colors live in that artifact's database, collection `colors`. Magi can't read it directly, so:

1. Read every document in the `colors` collection with the artifact database tools, all pages, and save each as a JSON file in a fresh scratchpad folder, not inside this repo.
2. Run `node tools/codex-library.mjs <that folder>/colors`. Add `--canon-only` if the user asks for Canon colors only. The default keeps Named + Canon.
3. Show the user the diff of `js/effects/codex-colors.js`: colors added, removed or renamed, and the total count.
4. Release it like any change (see CLAUDE.md): bump N in the `magi-version` meta, every `?v=N` and `version.json`; commit; push only if the user says so, then check the Pages deploy with `gh run list -R MAGI-Cam/magi -L 3`.

Only colors that are synced become public on Magi. The rest of the Codex (notes, worlds, eras, palettes, reserved names) stays private, so never copy other fields into the library file.
