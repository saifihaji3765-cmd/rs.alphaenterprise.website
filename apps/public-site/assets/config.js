// Source fallback for same-origin deployments (the API serves this file).
// The Netlify build overwrites dist/config.js and dist/assets/config.js with
// the configured public API origin.
window.ACOS_CONFIG = Object.freeze({
  apiUrl: "",
  ceoApiUrl: ""
});
