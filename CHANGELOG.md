# Changelog

All notable changes to Polly are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Polly uses
[Semantic Versioning](https://semver.org/) as described in
[docs/RELEASING.md](docs/RELEASING.md).

Every pull request adds its user-visible changes to **Unreleased**. A release
turns that section into a version heading.

## [Unreleased]

### Changed
- Hedges on the site plan look like plants: a green band with a soft,
  scalloped outline and a leafy texture instead of a thin green line, so they
  stand apart from walls and fences at a glance. New hedges start 0.8 m wide
  (was 1 m); existing hedges keep their width.
- The privacy policy (`privacy.html`) now describes Polly and names its
  maintainer as contact. It lists what the app sends where: weather and place
  search to Open-Meteo or OpenWeatherMap, records and site plan images to the
  backend once sync is set up, and the access token only to that backend.

### Removed
- The "Support Gardener" donation section in Settings and the repository's
  funding link to the upstream author.

## [0.3.0] - 2026-11-26

Ready for a public instance: the app sends the backend's access token, and
the rate limit works behind reverse proxies.

### Added
- Access token in Settings → Synchronisierung: the app sends it to the
  backend as `Authorization: Bearer …` with every sync and image request, so
  the backend can run with `GARDENER_TOKEN` when it is reachable from the
  internet. The token stays on the device. A rejected token shows as "access
  denied" in the top bar and under the field instead of "offline".
- `TRUST_PROXY` for the backend: behind reverse proxies the rate limit now
  counts per client instead of per proxy (the container's nginx forwards the
  client address).

### Deprecated
- `/api/sync` is still included; its removal moves from 0.3.0 to 0.4.0 to
  keep this release small.

## [0.2.0] - 2026-11-25

The site plan: the property to scale, drawn on top of a map or cadastral
image, with properties, planned and current state, and shadows.

### Added
- Site plan page (Garden → Site): import a background image such as a map
  screenshot or cadastral plan, set its scale by tracing a known distance,
  move, rotate, fade and lock it, set the north direction, and toggle layers.
  Pan and zoom with mouse or pinch; phones show the plan read-only.
- The background image is stored per device in IndexedDB, uploaded to the
  backend for other devices, and included in the JSON backup.
- Drawing on the site plan: buildings, surfaces and beds as rectangles or
  polygons, trees and shrubs as circles, paths, hedges and fences as lines.
  Live size and area while drawing, a measuring tool, and a toolbar with undo
  and redo (Ctrl+Z, Ctrl+Shift+Z).
- Editing: select, move, resize and rotate rectangles, resize circles, drag
  corners of polygons and lines, add corners from edge midpoints, remove a
  corner with a double click, delete with confirmation. A selected element
  shows its area and perimeter or length; on phones tapping shows the same.
- The site plan can be started without a background image.
- Sub-kinds in the drawing toolbar: greenhouse and compost under buildings,
  wall under fences, each with its own look and default height; ponds as a
  kind of their own (polygon or circle).
- Properties panel for the selected element (desktop side bar): name,
  sub-kind, status (existing, planned with year, to be removed), height and
  notes for every element; species, variety, use, year planted, crown
  diameter and mature size for trees and shrubs; material for surfaces and
  paths, which also sets their colour; width for lines; depth for ponds.
  Typing into one field is a single undo step.
- Status on the plan: planned elements are faded and dashed, elements to be
  removed are red and crossed out. A view switch shows everything, today's
  state or the target state. Names appear on the plan (layer "Labels").
- On phones a tapped element shows its status, species, use and year planted.
- Shadows on the site plan: the sun button shows where every element with a
  height casts its shadow, for any date and time at the garden's location.
  Season shortcuts, a time slider over the daylight hours, playback of the
  whole day, and a "fully grown" option that uses mature heights and crowns.
  Tree shadows start at the crown and are tied to the tree by the trunk's
  shadow; fences and greenhouses shade lighter. Overlapping shadows keep one
  even shade.
  Shadows fall on ground-level elements (surfaces, beds) and stay under
  buildings and plants. The panel collapses to a single time row.

### Fixed
- After an update, new texts could show as raw keys until the next reload:
  translations are now requested per build, and reloaded when a new version
  of the app takes over.

### Deprecated
- The whole-state sync endpoint `/api/sync` (replaced by `/api/changes` in
  0.1.0). It stays in this release for apps that have not updated yet and
  will be removed in a later release (see 0.3.0).

## [0.1.0] - 2026-11-24

First Polly release. Polly is a hard fork of
[Gardener](https://github.com/mniedermaier/gardener); everything Gardener
offered up to its state of 2026-10-10 is included.

### Added
- Sync per record: the backend stores one row per record with a revision and
  tombstones (`/api/changes`), so devices exchange only what changed, pull
  changes from others every 30 s and on focus, and deletions reach every
  device. Fields the app does not know yet survive the round trip.
- After a server restart or a database restore, devices join afresh and push
  back what the server lost (sync epoch).
- Image storage in the backend (`/api/blobs/:id`) for the upcoming site plan.
- Release process: version script, changelog, container images on GHCR,
  GitHub releases (see `docs/RELEASING.md`).
- Documentation: roadmap, site plan plan, architecture overview, deployment
  and release guides.

### Changed
- Rebranded as Polly; internal identifiers keep the Gardener names so data,
  backups and upstream merges stay compatible.
- The backend imports an existing whole-state snapshot into records once on
  startup. The old `/api/sync` endpoint stays for one more release.
- nginx accepts request bodies up to 25 MB (was 1 MB).

[Unreleased]: https://github.com/flo-eberle/polly/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/flo-eberle/polly/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/flo-eberle/polly/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/flo-eberle/polly/releases/tag/v0.1.0
