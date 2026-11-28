/* Apply the saved reading theme and width before the page paints. */
(function () {
  "use strict";
  var root = document.documentElement;
  var theme = "dark";
  var width = "normal";
  try {
    if (window.localStorage.getItem("blackout.theme") === "light") {
      theme = "light";
    }
    if (window.localStorage.getItem("blackout.width") === "wide") {
      width = "wide";
    }
  } catch (error) {
    /* localStorage can be disabled; keep the defaults. */
  }
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-width", width);

  /*
   * The deploy script versions theme.js, styles.css, and the page scripts.
   * If a browser is holding an older HTML document, compare its asset
   * version with version.json and force one fresh navigation.
   */
  var script = document.currentScript;
  if (!script || !script.src || !window.fetch || !window.URL) return;
  var currentVersion = "";
  try {
    currentVersion = new URL(script.src).searchParams.get("v") || "";
  } catch (error) {
    return;
  }
  if (!currentVersion) return;
  var versionUrl;
  try {
    versionUrl = new URL("version.json", script.src);
  } catch (error) {
    return;
  }
  versionUrl.searchParams.set("t", String(Date.now()));
  fetch(versionUrl.toString(), { cache: "no-store" })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (data) {
      if (!data || !data.version || data.version === currentVersion) return;
      var reloadKey = "blackout.version." + data.version;
      try {
        if (window.sessionStorage.getItem(reloadKey)) return;
        window.sessionStorage.setItem(reloadKey, "1");
      } catch (error) {
        /* Private browsing can block sessionStorage; the query is still changed. */
      }
      var next = new URL(window.location.href);
      next.searchParams.set("v", data.version);
      window.location.replace(next.toString());
    })
    .catch(function () {
      /* Offline or a transient CDN error should not block reading. */
    });
})();
