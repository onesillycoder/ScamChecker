/* Reads the text in a picture. Everything runs on this device: the reader is
 * loaded from the reader folder, only when a picture is first added. */
(function () {
  "use strict";
  const PARTS = ["controller", "worker", "core", "english"];
  const MAX_PIXELS = 12e6;
  let ready = null;      // Promise for the running reader
  let onProgress = null; // Whoever is waiting right now

  function loadScript(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `reader/${name}.js`;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error("missing-reader")); };
      document.head.append(script);
    });
  }

  function bytes(base64) {
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function start() {
    await Promise.all(PARTS.map(loadScript));
    const parts = window.ReaderParts;
    // The worker asks for its language file by download. Answer with the copy we
    // already have, which also means it has no way to reach the internet. The
    // core goes in front too, so the worker never looks for that online either.
    const offline = `self.fetch = async () => new Response(Uint8Array.from(atob("${parts.english}"), (c) => c.charCodeAt(0)));\n`;
    const source = new Blob([offline, bytes(parts.core), "\n;\n", bytes(parts.worker)], { type: "text/javascript" });
    window.ReaderParts = undefined; // free the memory
    const worker = await window.Tesseract.createWorker("eng", 1, {
      workerPath: URL.createObjectURL(source),
      workerBlobURL: false,
      langPath: "https://bundled.invalid",
      cacheMethod: "none",
      logger: (m) => { if (m.status === "recognizing text" && onProgress) onProgress(m.progress); },
      errorHandler: () => {}
    });
    await worker.setParameters({ preserve_interword_spaces: "0" });
    return worker;
  }

  // Grey, dark-on-light and large enough: that is what the reader is best at.
  async function prepare(file) {
    let image;
    try { image = await createImageBitmap(file); } catch (e) { throw new Error("bad-picture"); }
    let scale = image.width < 1000 ? 2 : 1;
    scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (image.width * image.height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    let total = 0;
    for (let i = 0; i < px.length; i += 4) {
      const grey = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
      px[i] = px[i + 1] = px[i + 2] = grey;
      total += grey;
    }
    if (total / (px.length / 4) < 110) {
      for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255 - px[i];
    }
    ctx.putImageData(data, 0, 0);
    return canvas;
  }

  /* A picture breaks sentences wherever the bubble ends. Join a line to the
   * next one when it looks like it only stopped because it ran out of room. */
  function joinLines(text) {
    // A capital I standing alone is often read as an upright bar.
    return text.replace(/\r/g, "").replace(/(^|\s)\|(?=[\s'’])/g, "$1I").split(/\n\s*\n/).map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const widest = Math.max(0, ...lines.map((l) => l.length));
      return lines.reduce((out, line, i) => {
        if (!i) return line;
        const before = lines[i - 1];
        const ranOut = before.length >= 12 && before.length >= widest * 0.6;
        if (!ranOut) return `${out}\n${line}`;
        // A web address or dashed word cut in two has no space at the break.
        const cut = /\w-$|(?:https?:\/\/|www\.|\w\.\w)\S*[/\-.=?&]$/i.test(before);
        return out + (cut ? "" : " ") + line;
      }, "");
    }).filter(Boolean).join("\n\n");
  }

  async function read(file, progress) {
    const canvas = await prepare(file);
    if (!ready) ready = start().catch((e) => { ready = null; throw e; });
    const worker = await ready;
    onProgress = progress;
    try {
      const { data } = await worker.recognize(canvas);
      return { text: joinLines(data.text), confidence: data.confidence };
    } finally { if (onProgress === progress) onProgress = null; }
  }

  window.PictureReader = { read, joinLines };
})();
