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
})();
