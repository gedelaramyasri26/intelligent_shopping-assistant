// Browser-only inference; images are never uploaded to a vision provider.
const categories = ["eyeglasses", "spectacles", "glasses frame", "sunglasses", "wristwatch", "smartwatch", "shirt", "t-shirt", "jacket", "sweater", "dress", "trousers", "jeans", "shoe", "sneaker", "sandal", "handbag", "backpack", "wallet", "hat", "belt", "necklace", "bracelet", "earring", "ring", "smartphone", "laptop", "tablet computer", "headphones", "earbuds", "computer mouse", "keyboard", "monitor", "camera", "speaker", "television", "remote control", "water bottle", "mug", "cup", "plate", "bowl", "book", "notebook", "pen", "chair", "table", "sofa", "lamp", "clock", "pillow", "blanket", "vase", "umbrella", "toy car", "teddy bear", "ball", "shampoo bottle", "soap", "toothbrush", "cosmetic bottle", "suitcase", "cooking pot", "frying pan", "rice cooker", "blender", "fan", "refrigerator", "washing machine", "bicycle", "calculator", "printer", "power bank", "phone case", "gloves", "scarf"];
let detectorPromise;
export async function detectProducts(url, width, height, status) {
  try {
    if (!detectorPromise) {
      status('Downloading browser AI model on first use. Keep this tab open.');
      detectorPromise = (async () => {
        const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
        env.allowLocalModels = false;
        env.backends.onnx.wasm.numThreads = 1;
        return pipeline('zero-shot-object-detection', 'Xenova/owlvit-base-patch32', {
          quantized: true,
          progress_callback: p => { if (p.status === 'progress' && Number.isFinite(p.progress)) status(`Downloading AI model: ${Math.round(p.progress)}% (${p.file || ''})`); }
        });
      })();
    }
    const detector = await detectorPromise;
    status('Detecting products in your browser…');
    const prompts = categories.map(c => `a photo of a ${c}`);
    const scan = async (image, threshold, region) => {
      const results = await detector(image, prompts, {threshold, top_k: 35});
      return results.map(hit => ({...hit, label: hit.label.replace(/^a photo of a /, ''), box: {
        xmin: hit.box.xmin + region.x, xmax: hit.box.xmax + region.x,
        ymin: hit.box.ymin + region.y, ymax: hit.box.ymax + region.y
      }}));
    };
    let hits = await scan(url, 0.10, {x:0,y:0});
    if (!hits.length) {
      status('Looking for smaller products in zoomed image regions…');
      const img = new Image(); img.src = url; await img.decode();
      const w = Math.max(1, Math.round(width * 0.72)), h = Math.max(1, Math.round(height * 0.72));
      const regions = [{x:Math.round((width-w)/2),y:0},{x:Math.round((width-w)/2),y:Math.round((height-h)/2)}];
      for (const region of regions) {
        const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h;
        canvas.getContext('2d').drawImage(img,region.x,region.y,w,h,0,0,w,h);
        hits.push(...await scan(canvas.toDataURL('image/jpeg',0.95),0.07,region));
      }
      if (!hits.length) hits = await scan(url,0.05,{x:0,y:0});
    }
    const products = [];
    const norm = (n, size) => Math.max(0, Math.min(1000, Math.round(n / size * 1000)));
    const iou = (a,b) => { const inter = Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])); return inter / Math.max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-inter); };
    for (const hit of hits.sort((a,b)=>b.score-a.score)) {
      const b = hit.box;
      const box = [norm(b.ymin,height),norm(b.xmin,width),norm(b.ymax,height),norm(b.xmax,width)];
      if (box[2]-box[0]<5 || box[3]-box[1]<5 || products.some(p=>iou(p.box,box)>.6)) continue;
      products.push({name:hit.label,attributes:hit.score < 0.10 ? 'Possible match — verify' : '',query:hit.label,box,confidence:hit.score});
      if (products.length>=12) break;
    }
    return products;
  } catch (err) {
    detectorPromise = undefined;
    console.error('Browser AI failed',err);
    throw new Error('Browser AI failed: '+(err.message || String(err))+'. Check internet, browser memory or try a smaller image. Text search remains available.');
  }
}
