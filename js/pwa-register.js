
if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        "./service-worker.js"
      );

      console.log("Grow Up Skill PWA registered!");

      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;

        worker?.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            console.log("New version available. Refresh to update.");
          }
        });
      });

    } catch (error) {
      console.error("PWA registration failed:", error);
    }
  });
}
