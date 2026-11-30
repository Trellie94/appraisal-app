# Appraisal App: project context

Owner: Chris Ellis, property developer (Nutbrook Property). He is hands-on and technically capable but is not a full-time developer: give exact commands and say what each one does.

## What this is

A web app for property development appraisals: sales, build costs, fees, funding, land acquisition, a live financial summary and a printable report. It replaces a spreadsheet template and was modelled on a reference appraisal tool (the 1 Deburgh Road report is the worked example the engine is checked against).

- Repo: `Trellie94/appraisal-app` on GitHub
- Hosting: Vercel (project `appraisal-app`), Postgres via Neon, one shared password (`APP_PASSWORD`)
- Used almost entirely for developments in and around Cape Town, in ZAR

## Where it is going

1. **Now:** appraisals, saved to the database, viewable as a card board or on a map with one pin per site. Clicking a pin opens the editable appraisal.
2. **Next:** the app becomes the back end for more than appraisals. No scope agreed yet: ask before designing anything.
3. **Later:** sales data and price per m² overlays by suburb on the map. Metrics Chris has named: suburb size, population, average R/m², and a value-versus-population or density measure such as R/person.

## How Chris wants to work

- **Plan first.** Show the plan and ask questions before building. One short question beats a wrong guess.
- **Be direct.** No filler, no recap of steps. Lead with the result.
- **Small, testable pieces.** Each change should be something he can check in the browser.
- **Never invent data.** If a figure cannot be sourced or matched properly, leave it out and say so.
- **Say what was and wasn't tested.** If something could only be checked with stand-in data, say that.

## Release flow (do not skip steps)

| Stage | Where | Rule |
|---|---|---|
| Local | `npm run dev` on Chris's Mac | Every change is tested here first |
| Test branch | `map-view` on GitHub | Push only when Chris says so. Vercel builds a preview |
| Live | `main` on GitHub | Push only on an explicit "go live". Vercel deploys production |

- Never push to `main` without Chris saying so in that conversation.
- Never push to any branch before he has tested locally, unless he asks.
- Commit locally as you go, with clear messages.

## Commands

```
npm install      # once, and after pulling changes that touch package.json
npm run dev      # builds, then serves http://localhost:3000 (password: test)
npm test         # engine checks; must print "engine tests passed"
npm run build    # writes public/index.html (dev does this for you)
```

- The local copy uses an in-memory database seeded with the 1 Deburgh Road sample. It forgets everything on restart and never touches the live database.
- There is no hot reload: stop the server (Ctrl+C) and run `npm run dev` again after code changes, then hard-refresh the browser (Cmd+Shift+R).
- Chris runs Node 24; the project asks for 22. The engine warning on install is harmless.

## Layout

- `src/engine.js`: all calculations. Pure functions, no browser code. Anything numeric belongs here and gets a test.
- `src/app.js`: the interface. One `render()` rebuilds the page; fields are bound with small helpers (`I`, `Sel`, `F`, `O`); clicks go through the `actions` object via `data-act`.
- `src/map.js`: map view, pin placement, address lookup, suburb outlines.
- `src/samples.js`: the blank appraisal template (defaults for new appraisals).
- `src/style.css`: all styling.
- `api/`: Vercel functions for login, logout, and reading/saving developments.
- `server/deburgh.js`: the 1 Deburgh Road sample.
- `data/suburbs.json`: simplified Cape Town suburb outlines. Made by `tools/suburbs.py` from the City of Cape Town "Official Planning Suburbs" open data.
- `test/engine.test.js`: engine checks against the Deburgh reference figures and the transfer duty scale.
- `build.sh`: concatenates `src/` into one page at `public/index.html` and copies Leaflet and the data file. `public/` is build output: never edit it by hand.

Plain JavaScript, no framework, no bundler. Keep it that way unless Chris agrees to change it.

## Data model

- A **development** (a site) has a name, address, description, optional `lat`/`lng` map pin, and a list of **appraisals**.
- Everything is stored as JSON per development; there is no version history (latest save wins).
- Headline figures on cards and map pins come from a development's last-added appraisal.
- New fields must have a safe default for appraisals saved before the field existed.

## Calculation rules Chris has set

- **Currency:** ZAR by default.
- **Loans:** senior and mezzanine/private. Each can be sized by % of GDV, % of cost, a fixed amount, or a split of % of land cost plus % of development cost (for example 70% of land and 100% of development cost).
- **Interest:** follows an S-curve of drawdowns. Land is drawn on day one, build costs are drawn monthly, and the peak draw is just after halfway through the programme.
- **Equity required:** total development cost less the loans, excluding sales fees (they come off the sale proceeds, so equity never funds them).
- **Equity never includes loan interest** unless interest is explicitly set to be paid monthly. Rolled-up interest is the norm.
- **ROE** is shown in the profit section.
- **Transfer duty on the land purchase** has three methods: the SARS sliding scale (table `TRANSFER_DUTY_ZA` in `src/engine.js`, rates from 1 April 2025), nil where the seller is a VAT vendor, or a manual % of price. New appraisals default to the SARS scale. Appraisals saved earlier stay on their manual %.
- **VAT is not modelled** anywhere.
- **Do not change engine results** for 1 Deburgh Road: the tests pin them to the reference report.

## Map rules

- OpenStreetMap tiles through Leaflet (bundled from `node_modules`, not a CDN).
- The map always opens on the Cape Town overview. The "Cape Town" button snaps back to it. "Show all sites" fits every pin.
- Address lookup (OpenStreetMap Nominatim) tries the Cape Town area first, then the rest of South Africa, then anywhere, and says when a match is outside Cape Town. The service allows one request per second.
- "Suburbs" is a toggle in the map's layer control, off by default. Hover shows the suburb name and area.
- The layer control is where future overlays (price per m², population) should be added.

## Current state (30 November 2026)

| Change | Local | `map-view` | Live |
|---|---|---|---|
| Map view, pins, Cape Town default, Suburbs toggle | Yes | Yes | Yes |
| Address lookup prefers Cape Town | Yes | Yes | No |
| Transfer duty on land purchase | Yes | Yes | No |

Next action: check both on the Vercel preview for `map-view`, then go live on Chris's say-so.

## Open items

- **Suburb population and density:** paused. The population estimates Chris has cover 190 areas with no boundaries, while the outline file has 778 suburbs. Names only partly match and matching names often cover different areas, so densities came out wrong. Chris said the suburbs involved are not the ones he cares about. Ask which suburbs matter before resuming.
- **Value data for R/m²:** no source chosen yet. Options discussed: the City's General Valuation roll, or a paid sales feed. R/m² needs a decision between floor area and erf area.
- **Conveyancing and Deeds Office fees:** not included in transfer duty. Chris chose duty only for now.
- **Untested against real services:** the live map tiles and the real address lookup were only tested with stand-in responses during development. Confirm both work when testing locally.
- **Existing developments have no map pin** until one is set in the development window.
