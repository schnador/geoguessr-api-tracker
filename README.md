# GeoGuessr API Tracker

A Tampermonkey/Greasemonkey userscript that intercepts `fetch` and `XMLHttpRequest` calls on geoguessr.com to log every request hitting `https://www.geoguessr.com/api/`. It records each endpoint's method, query params, and request bodies — normalizing dynamic path segments (IDs, UUIDs, tokens) to `:id` so distinct calls collapse into one entry. Results are persisted to `localStorage["__geoguessr_api_log"]`, making it easy to discover and document new endpoints.
