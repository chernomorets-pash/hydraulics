# Hydraulic hub

Tools for a hydraulic mechanic, phone first, reached from a side panel (`src/components/Panel.tsx`).

**Work orders** is the first tool. Each open job is a block with its work order number, client and clock. Start one and any other running clock pauses. Press Completed and the job moves to a searchable log with the hours worked. Diagnosis notes, readings and photos are there when a job needs them.

**Test Bench Simulator** is the second: a 200 HP hydraulic test bench in 3D with a live schematic, for rehearsing pump, motor and PVG valve tests. Readings are simulated, never measured. The 3D view loads three.js from a CDN, so it needs a connection.

**Statistics** holds bench test sheets for pumps and motors. Search them, choose one type, and see its usual flow, case flow and charge pressure with one test picked out in red. Only tests of the same unit at the same speed are drawn together. The rules are in `src/domain/report.ts`; sheets are saved to `testReports` (`tests` in the browser version), never in the code.

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev      # opens a local copy that updates as you edit
npm run check    # lint, tests and build; run before every commit
```

## Where data is kept

The code never contains your jobs. Where they are saved depends on where the app runs:

| Where | Storage | Build |
|---|---|---|
| Your own website | That one browser (IndexedDB) | `npm run build` creates `dist/` |
| A Claude page | The page's own database | `npm run build:claude` creates one HTML file in `dist-claude/` |

On your own website the log does not sync between devices. That needs a login and a server, which this version does not have. The backup file holds every job and test but not the photos.

## How the code is organised

- `src/domain/` holds the rules: the work clock (`time.ts`), units, validation, search, export. No screens in here, so it can be reused and tested alone.
- `src/storage/` holds one file per place data can live. Both follow the interface in `store.ts`, so adding a server later means adding one file.
- `src/components/` and `src/App.tsx` hold the screens.
- `src/bench/` holds the simulator. `simulator/engine.js` is the physics, with no screens in it; `units.js` holds the pump and motor data; the rest draws. `logo.js` is the PavDraulic badge. Circuit symbols follow ISO 1219-1 here and in `src/components/Symbol.tsx`. It is plain JavaScript in a shadow root, so its styles stay apart from the hub's. It saves to `benchUnits` and `benchTests`, never to `jobs`.

## Put it online

Every push to `main` is tested, built and published to GitHub Pages. In the repository's Settings > Pages, Source must be **GitHub Actions**. "Deploy from a branch" serves the unbuilt source, which stays on "Opening your log…".

Cloudflare Pages or Netlify work too: build command `npm run build`, output folder `dist`.
