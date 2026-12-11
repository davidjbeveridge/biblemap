# BibleMap

A 3D workspace for exploring the complete available Greek scripture graph, reading its source text, following words through their contexts, and recording interpretive questions.

The application uses an Open LXX transcription of Swete's Greek Old Testament and Macula's SBL Greek New Testament. It keeps source text, contextual glosses, lexical definitions and attributed cross-references distinct. See [PLAN.md](PLAN.md) for decisions, implementation scope and current verification, and [ATTRIBUTION.md](ATTRIBUTION.md) for dataset sources and notices.

## Run locally

Requires Node.js 22+ and Python 3. The project has no application server, account system or external inference service.

```sh
npm ci
python3 scripts/fetch_data.py
npm run data
npm run dev
```

Vite prints the local URL. The query worker reads static JSON under `public/data/`. Source snapshots are retained in `data/raw/`, outside Git, and verified against `data/source-lock.json` by the acquisition/build tooling. Existing cached files are verified without downloading them again. Open LXX and OpenBible publish moving download URLs; if their bytes change, the fetcher fails rather than silently changing the corpus. Retain the current cache to reproduce this exact snapshot.

```sh
npm test
npm run build
python3 scripts/check_build.py
npm run preview
```

The `dist/` output can be served by a static host. No public deployment is performed by these commands. Browser verification uses the existing Google Chrome installation. With the preview running, execute `BIBLEMAP_URL=http://127.0.0.1:4173 npm run test:ui`. Screenshots and measured results go to `test-results/`. The script defaults to the development server on port 5173.

## Data and interpretation

- Entire graph renders all 45,056 passage/lemma nodes and 800,715 relationships. Drag to orbit, scroll to zoom, click a point to read. Search flies to a passage or word. The List provides paginated keyboard access to every visible node.
- Connections is an optional focused neighborhood, capped at 80 nodes. This cap never applies to Entire graph.
- The Read panel preserves the exact source verse and opens its complete chapter. Verse boundaries are not assumed to be sentence boundaries. All direct connections remain paginated independently of rendering limits.
- WebGL 2 renders the 3D view. The complete list, search and reading tools remain available if WebGL is unavailable.
- Cross-references are attributed suggestions from OpenBible, not automatically classified quotations or allusions. Popularity votes are not interpretive confidence.
- A lemma spelling query is not a claim that every occurrence has the same meaning. Contextual glosses and sense groups retain their source.
- Open LXX's English is a draft literal analysis. Some additional books and annotations are absent. Coverage and source notices are visible in the application.
- Lenses store questions, assumptions and filters. They do not modify the source text. Export important work: local browser storage is not a backup.

The complete graph occupies four static files totaling 11.49 MB, loaded once. Three.js uses shared typed buffers rather than a separate object per node. Actual graphics performance depends on the device; this release was tested in installed Google Chrome, not on physical phones.

Original application code is MIT licensed. Dataset components retain their own public-domain or attribution terms; the code license does not relicense third-party data.
