// three.js for the store app. In an installed app the files have file:// addresses, and WebGL may refuse pictures from there,
// so pictures are read as data first
export * from 'three';
import * as T from 'three';
export class TextureLoader extends T.TextureLoader {
  load(url, onLoad, onProgress, onError) {
    if (/^(blob|data|https?):/.test(url)) return super.load(url, onLoad, onProgress, onError);
    const tex = new T.Texture();
    fetch(url).then(r => r.blob()).then(b => {
      const at = URL.createObjectURL(b);
      new T.ImageLoader().load(at, img => { tex.image = img; tex.needsUpdate = true; URL.revokeObjectURL(at); onLoad?.(tex); }, undefined, onError);
    }).catch(e => { if (onError) onError(e); else console.error(e); });
    return tex;
  }
}
