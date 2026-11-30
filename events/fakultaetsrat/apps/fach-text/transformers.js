/**
 * Shared Transformers.js loader for the text demos (Geschichte, Politik).
 * Pinned to the v3 API (pipeline / env); models come from the Hugging Face Hub (CORS), ONNX Runtime
 * Web runs on WASM (WebGPU is not required). Browser cache keeps models between page loads.
 */
export const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6'

let lib = null
export async function transformers() {
  if (!lib) {
    lib = await import(/* @vite-ignore */ TRANSFORMERS_URL)
    lib.env.allowLocalModels = false
    lib.env.useBrowserCache = true
  }
  return lib
}

/** Creates a pipeline and reports download progress (0…1) over all model files. */
export async function loadPipeline(task, model, progress, options = {}) {
  const { pipeline } = await transformers()
  const files = new Map()
  return pipeline(task, model, {
    dtype: 'q8',
    device: 'wasm',
    ...options,
    progress_callback: (info) => {
      if (info.status === 'progress' && info.total) {
        files.set(info.file, { loaded: info.loaded, total: info.total })
        let loaded = 0
        let total = 0
        for (const f of files.values()) { loaded += f.loaded; total += f.total }
        progress?.(loaded / total, `${info.file}: ${Math.round(info.loaded / 1e6)} / ${Math.round(info.total / 1e6)} MB`)
      }
    }
  })
}
