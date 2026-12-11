# Plate

Plate is a food and macro tracker that runs in the browser and can be saved to an iPhone home screen. Log meals, scan barcodes, see which foods made up a nutrient, and keep a strength workout log next to the day. There is no account.

All logged data stays on the device, in IndexedDB. Search and barcode lookup are the only times Plate talks to the network. Those requests send a food name or a barcode, not the log.

## Features

- Daily log for calories, protein, carbohydrates, fat, saturated fat, fiber, sugar, added sugar, and sodium
- Per-food breakdown of a nutrient for the day
- Quick Add for a one-off calorie and macro line that is not saved as a food
- Meal combos: save the foods in a meal and log that combo again in one tap
- Barcode scanning for UPC-A, UPC-E, EAN-8, and EAN-13, with a manual code if the camera cannot read it
- Food search on this phone first, then [Open Food Facts](https://world.openfoodfacts.org/) and [USDA FoodData Central](https://fdc.nal.usda.gov/). A search hit is kept on the phone when you log it or favorite it. Changing the query cancels the lookup that is still in flight. The last portion you logged is filled in next time
- Example macro targets you can replace in Settings, plus an optional weekday sugar limit and a creatine check
- History for 7, 30, or 90 days, with carbs and fiber beside protein, saturated fat, and calories. Weekly averages start on Monday. A streak counts days that reach the protein floor without going over the saturated fat limit, and an unfinished today does not wipe it. A timeline lists weigh-ins and workouts on the same page
- Strength log with Push, Pull, and Legs templates, plus templates you add yourself. A session can copy the last one, time a rest of 60, 90, 120, or 180 seconds, and mark a personal record. Each lift has a progress chart. When the top set has not improved across the last three sessions, Plate suggests a deload. If every set hits the top of the rep range, it suggests the next barbell or dumbbell load
- Backup export and import. New backups are version 3 JSON and include workouts and meal combos. A version 1 or 2 backup still imports. An older file with no combos leaves the combos already on the phone in place. Before an import replaces the phone, Plate stores a safety copy and Settings can restore it in one tap. Today shows how long it has been since the last backup and nudges after about a week
- Apple Health import through an iOS Shortcut. Paste accepts the shortcut text with unicode line breaks, units, thousands separators, and placeholder zeros. Steps are in [docs/apple-health-shortcut.md](docs/apple-health-shortcut.md)
- If Plate is left open past midnight, Today follows the new date. A past day you opened on purpose stays on that date

Workouts stay on the phone and do not change calorie or macro totals. Activity calories still come from the Health shortcut.

## Tech stack

- [Vite](https://vite.dev/) 8, React 19, and TypeScript
- Tailwind CSS 4
- Hash routing with React Router, so a static host does not need a rewrite
- IndexedDB through `idb`
- Barcode decoding with the browser `BarcodeDetector` when it exists, and `zxing-wasm` otherwise
- A service worker built with Workbox after `vite build`
- Vitest and Oxlint

## Run it locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:4731. The dev server is the day-to-day way to work on Plate. It does not install the service worker. The production build does.

```bash
npm test
npm run build
npm run preview
```

`npm run build` typechecks, writes a static site to `dist/`, and generates a service worker that precaches the app shell. `npm run preview` serves that folder.

## Deploy

Upload `dist/` to any static host and open the site from the domain root. Routes use a hash (`/#/history`), so the host does not need a single-page rewrite.

`netlify.toml` is the hosting config for a Netlify site. It runs `npm test && npm run build`, publishes `dist`, and sets Node 22. Netlify's `COMMIT_REF` is stamped into the build (another host can set that variable, or `VERCEL_GIT_COMMIT_SHA`; otherwise the build uses the git commit). `public/_headers` is copied into `dist` and matches the headers in `netlify.toml`: `sw.js`, `index.html`, and the manifest are not cached for a long time, and the manifest is served as `application/manifest+json`. On another host, apply the same headers.

The installed iPhone app checks for a new version by requesting `/sw.js`, then the precached shell. Logged foods and entries live in IndexedDB, which the worker does not touch. Logging, editing, history, and export work offline. Search and barcode lookup need a connection.

### Add it to an iPhone home screen

1. Deploy Plate, or open the local preview, in Safari. Chrome on iOS will not offer Add to Home Screen the same way.
2. Tap the Share button.
3. Tap **Add to Home Screen**, then **Add**.
4. Open Plate from the icon. It runs full screen.

iOS can delete website data for a site that has not been opened in a while. Export a backup from Settings every so often, especially before a phone change. Import replaces the data on the phone you import into. The safety copy from the last import is the way back if that file was the wrong one.

### USDA API key

USDA requires an API key. A key typed in Settings is used first and stays on the phone. If that box is blank, Plate uses `VITE_USDA_API_KEY` from the build. If both are empty, it uses USDA's public demo key, `DEMO_KEY`. That key is shared and rate-limited. A free personal key from FoodData Central is more reliable.

The on-phone key is included in a backup. To bake a key into a build instead, copy `.env.example` to `.env` and set `VITE_USDA_API_KEY`. Do not commit `.env`.

### Targets

A fresh install uses example targets, not a personal plan. Change them in Settings.

- Protein 50–100 g. Today shows how many grams are left to reach 50.
- Saturated fat aim 15–20 g, limit 20 g. Today shows the room left under 20 g and flags a day that goes over.
- Calories have no target until you set one.
- Carbohydrate, fat, fiber, sugar, and sodium targets are optional. Fiber is a floor. The others are ceilings.
- Low-sugar weekdays, off by default, applies a separate sugar limit Monday through Friday. The number uses added sugar when a food has it, and total sugar otherwise.

## Data stays on the device

Foods, meals, combos, targets, workouts, and imported Health numbers are stored in IndexedDB in the browser. Plate has no server and no account. A backup file leaves the phone only when you export it.

## How it was built

Clint Buckingham built Plate by directing Grok Bot and Grok Build cloud agents. He is not a developer. The agents wrote the app from his instructions.

## License

[MIT](LICENSE)
