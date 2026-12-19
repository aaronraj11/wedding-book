<script>
  // camera QR reader for the check-in kiosk. Uses the browser's own
  // BarcodeDetector where it exists, else jsQR (loaded only when opened).
  import { C } from "../stores/theme.svelte.js";

  let { onresult, onclose } = $props();

  let video = $state();
  let err = $state("");
  let starting = $state(true);

  $effect(() => {
    let stream = null, raf = 0, stopped = false, detector = null, jsQR = null;
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d", { willReadFrequently: true });

    async function tick() {
      if (stopped) return;
      if (video && video.readyState >= 2) {
        try {
          let text = null;
          if (detector) {
            const found = await detector.detect(video);
            text = found[0] && found[0].rawValue;
          } else if (jsQR) {
            const s = Math.min(1, 640 / video.videoWidth);
            cv.width = Math.round(video.videoWidth * s);
            cv.height = Math.round(video.videoHeight * s);
            ctx.drawImage(video, 0, 0, cv.width, cv.height);
            const img = ctx.getImageData(0, 0, cv.width, cv.height);
            const r = jsQR(img.data, cv.width, cv.height, { inversionAttempts: "dontInvert" });
            text = r && r.data;
          }
          if (text && !stopped) {
            stopped = true;
            onresult(text);
            return;
          }
        } catch (e) {
          /* a bad frame: keep going */
        }
      }
      raf = requestAnimationFrame(tick);
    }

    (async () => {
      try {
        if ("BarcodeDetector" in window && (await window.BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
          detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        } else {
          jsQR = (await import("jsqr")).default;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.srcObject = stream;
        await video.play();
        starting = false;
        tick();
      } catch (e) {
        starting = false;
        err =
          e && e.name === "NotAllowedError"
            ? "The camera is blocked. Allow camera access for this site in the browser settings, or type your name instead."
            : "Couldn't open the camera on this device. Type your name instead.";
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  });
</script>

<div class="wb-scan" role="dialog" aria-modal="true" aria-label="Scan your check-in QR code">
  <div class="wb-scan-box" style="background:{C.card};border:1px solid {C.line};color:{C.ink}">
    <div class="flex items-center justify-between mb-3">
      <div class="wb-serif" style="font-size:20px;font-weight:600">Scan your QR code</div>
      <button type="button" onclick={onclose} aria-label="Close scanner" style="width:36px;height:36px;border-radius:999px;border:1px solid {C.line};background:{C.card};color:{C.muted};cursor:pointer;font-size:16px">✕</button>
    </div>
    {#if err}
      <p class="text-sm" style="color:{C.red}">{err}</p>
    {:else}
      <div class="wb-scan-view">
        <!-- svelte-ignore a11y_media_has_caption -->
        <video bind:this={video} playsinline muted></video>
        <span class="wb-scan-frame" aria-hidden="true"></span>
      </div>
      <p class="text-sm text-center mt-3" style="color:{C.muted}">{starting ? "Opening the camera…" : "Hold the code from your RSVP inside the square."}</p>
    {/if}
  </div>
</div>
