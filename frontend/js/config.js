/*
 * Frontend config.
 * API_BASE = ""  -> uses same-origin /api (Netlify proxies /api/* to Render, see netlify.toml).
 * Or set the full Render URL, e.g. "https://icoc-daet-api.onrender.com"
 * (then set CORS_ORIGIN on Render to your Netlify URL).
 */
window.ICOC_CONFIG = {
    API_BASE: "http://localhost:3000"
};
