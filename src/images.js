'use strict';
/* Nemo AI image helpers (v0.4.8): upload validation + download
   naming. Pure logic, shared by the renderer (window.NemoImages)
   and Node tests (module.exports). Scope is deliberately single
   image: attach one image (picker / drag-and-drop / paste), preview
   it, send it to a vision-capable cloud brain, and download any
   image shown in the chat back to the device. Nemo does not
   generate images yet — download covers images present in chat. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoImages = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
  const IMAGE_EXTENSIONS = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
    'image/avif': 'avif',
    'image/heic': 'heic',
    'image/heif': 'heif',
  };

  function normalizeMime(mime) {
    return String(mime || '').trim().toLowerCase().split(';')[0].trim();
  }
  function isImageMime(mime) {
    return normalizeMime(mime).startsWith('image/');
  }
  function extensionForImageMime(mime) {
    return IMAGE_EXTENSIONS[normalizeMime(mime)] || 'png';
  }
  /* Validate a picked/dropped/pasted file BEFORE reading it, so a
     wrong type or a huge file gets a clear Arabic message instead
     of a silent failure or a frozen UI. */
  function validateImageFile(file) {
    if (!file) return { ok: false, code: 'no-file', message: 'ما اخترتش صورة.' };
    const type = normalizeMime(file.type);
    if (!isImageMime(type)) {
      return {
        ok: false, code: 'not-image',
        message: 'الملف ده مش صورة. اختار صورة (PNG أو JPG أو WebP مثلًا) وحاول تاني.',
      };
    }
    const size = Number(file.size) || 0;
    if (size > MAX_IMAGE_BYTES) {
      return {
        ok: false, code: 'too-large',
        message: `الصورة كبيرة قوي (${(size / 1048576).toFixed(1)}MB) — الحد الأقصى 10MB. صغّرها وحاول تاني.`,
      };
    }
    if (!size) {
      return { ok: false, code: 'empty', message: 'الصورة دي فاضية أو مش قادر أقراها. جرّب صورة تانية.' };
    }
    return { ok: true, code: null, message: '' };
  }
  /* Mime from a data URL ('data:image/jpeg;base64,…'), else null. */
  function dataUrlMime(dataUrl) {
    const match = /^data:([^;,]+)[;,]/.exec(String(dataUrl || ''));
    return match ? normalizeMime(match[1]) : null;
  }
  function isImageDataUrl(dataUrl) {
    return isImageMime(dataUrlMime(dataUrl));
  }
  /* nemo-image-20261222-042900.png — sortable, collision-safe enough,
     extension always matches the real mime. */
  function downloadFilename(mime, date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
      + `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    return `nemo-image-${stamp}.${extensionForImageMime(mime)}`;
  }

  return {
    MAX_IMAGE_BYTES, IMAGE_EXTENSIONS,
    normalizeMime, isImageMime, extensionForImageMime,
    validateImageFile, dataUrlMime, isImageDataUrl, downloadFilename,
  };
});
