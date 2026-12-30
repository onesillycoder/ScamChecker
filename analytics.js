/* Vercel Web Analytics: counts visits to the published site.
 * Does nothing when the page is opened from a file. It is never given the
 * messages, pictures or answers people check. */
(function () {
  "use strict";
  // If the Analytics tab in Vercel shows a different script address, put it here.
  const SCRIPT = "/_vercel/insights/script.js";
  if (location.protocol !== "https:") return;

  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  // Report only the plain page address, without anything after ? or #.
  window.va("beforeSend", (event) => ({ ...event, url: location.origin + location.pathname }));

  const script = document.createElement("script");
  script.defer = true;
  script.src = SCRIPT;
  script.onload = () => {
    const note = document.createElement("p");
    note.textContent = "This site counts visits. It never sends the messages, pictures or answers you check.";
    document.querySelector("footer").append(note);
  };
  document.head.append(script);
})();
