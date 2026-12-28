This folder reads text from screenshots, on this computer only.
Deleting it switches off screenshot reading. The rest of the app still works.

controller.js  tesseract.js 7.0.0, dist/tesseract.min.js, unchanged
worker.js      tesseract.js 7.0.0, dist/worker.min.js, base64
core.js        tesseract.js-core 7.0.0, tesseract-core-simd-lstm.wasm.js, base64
english.js     @tesseract.js-data/eng 1.0.0, 4.0.0_best_int/eng.traineddata.gz, base64

The base64 wrapping is needed because a page opened from a file can't fetch
other files. The contents are unchanged. Licenses are alongside.
