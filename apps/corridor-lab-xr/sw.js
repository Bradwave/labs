// Corridor Lab XR is Limit Lab XR now: this worker replaces the one a browser may still have from the old lab, deletes
// that lab's own cache (never the kit's, which the other labs share) and removes itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => /^corridor-lab-xr-[0-9a-f]{10}$/.test(k)).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  );
});
