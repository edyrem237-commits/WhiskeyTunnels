// Generate placeholder PCM away from the main thread, using the same recipe implementation as the editor.
{
  const worker = /** @type {any} */ (globalThis);
  worker.importScripts('sound.js' + worker.location.search);
  worker.onmessage = e => {
    const { job, recipe, rate, n, loop } = e.data;
    try {
      const samples = Array.from({ length: n }, (_, v) => WT_synth(recipe, rate, v + 1, loop));
      worker.postMessage(
        { job, samples },
        samples.map(a => a.buffer)
      );
    } catch (err) {
      worker.postMessage({ job, error: String(err) });
    }
  };
}
