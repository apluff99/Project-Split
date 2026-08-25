// Minimal service worker: no offline caching yet, just enough presence for
// browsers to consider the app installable. Safe to expand later with a
// real caching strategy.
self.addEventListener("fetch", () => {});
