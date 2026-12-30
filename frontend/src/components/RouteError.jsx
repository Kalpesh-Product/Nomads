import { useEffect } from "react";
import { useRouteError } from "react-router-dom";

const RELOAD_KEY = "wono-chunk-reload-at";
const RELOAD_COOLDOWN_MS = 60 * 1000;
const CHUNK_ERROR =
  /dynamically imported module|importing a module script failed|unable to preload css/i;

// One automatic retry, e.g. when a deploy replaced the files this page asked for.
const claimReload = () => {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY)) || 0;
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
};

// Imported eagerly by the router: it has to render when lazy chunks cannot.
const RouteError = () => {
  const error = useRouteError();

  useEffect(() => {
    if (CHUNK_ERROR.test(error?.message || "") && claimReload()) {
      window.location.reload();
    }
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-4 text-center text-black">
      <h1 className="text-2xl font-semibold">This page didn’t load properly</h1>
      <p>Please check your connection and try again.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-black px-6 py-2 text-white"
        >
          Reload page
        </button>
        <a href="/" className="rounded-full border border-black px-6 py-2">
          Go to homepage
        </a>
      </div>
    </main>
  );
};

export default RouteError;
