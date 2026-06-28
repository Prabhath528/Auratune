/* Registers the service worker and wires up the "Install App" button using
   Chrome's beforeinstallprompt event. Chrome (desktop + Android) is the
   primary supported install path, as requested. */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {
      /* offline support is a nice-to-have, fail silently */
    });
  });
}

let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  document.querySelectorAll("[data-install-banner]").forEach((el) => el.classList.add("visible"));
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  document.querySelectorAll("[data-install-banner]").forEach((el) => el.classList.remove("visible"));
  showToast("Auratune installed. Find it on your home screen / app list!");
});

function wireInstallButtons() {
  document.querySelectorAll("[data-install-trigger]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) {
        showToast("Open this page in Chrome to install the app.", true);
        return;
      }
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome !== "accepted") {
        showToast("Install dismissed -- you can try again anytime.");
      }
      deferredInstallPrompt = null;
    });
  });
}

document.addEventListener("DOMContentLoaded", wireInstallButtons);
