const entrySelector = 'script[type="module"][src^="/assets/index-"]';

export function isAppChunkError(error: Error | null): boolean {
  return !!error && /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(error.message);
}

/** Check with the server before refreshing so a network drop cannot trigger a reload loop. */
export async function recoverAppChunk(): Promise<boolean> {
  const currentEntry = document.querySelector(entrySelector)?.getAttribute("src");
  if (!currentEntry || !navigator.onLine) return false;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5_000);
  try {
    const reloadKey = "pdfnest:reloaded-stale-entry";
    if (sessionStorage.getItem(reloadKey) === currentEntry) return false;

    // The distinct query bypasses the service worker's precached homepage.
    const response = await fetch("/?pdfnest-check-build=1", {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return false;
    const html = new DOMParser().parseFromString(await response.text(), "text/html");
    const latestEntry = html.querySelector(entrySelector)?.getAttribute("src");
    if (!latestEntry || latestEntry === currentEntry) return false;

    sessionStorage.setItem(reloadKey, currentEntry);
    window.location.reload();
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}
