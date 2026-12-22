'use strict';
/* Paperclip attachments (v0.7.1): ANY file, routed by type.
   image->vision, video->frames+audio, audio->Whisper, doc->extract,
   archive->list contents, code/text->read, unknown->metadata +
   text-extract attempt. Pure logic, Node-testable. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoAttachments = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const DOC_EXT = ['pdf','docx','xlsx','csv','tsv','txt','md','rtf','odt','ods','odp','pptx','epub'];
  const CODE_EXT = ['js','ts','jsx','tsx','py','java','c','cpp','h','cs','go','rs','rb','php','html','css','json','xml','yml','yaml','toml','ini','sh','bat','sql','log','env','gitignore','dockerfile'];
  const ARCHIVE_EXT = ['zip','rar','7z','tar','gz','bz2','xz'];
  const IMAGE_EXT = ['png','jpg','jpeg','gif','webp','bmp','svg','avif','heic','heif','tiff','ico'];
  const VIDEO_EXT = ['mp4','webm','mov','mkv','avi','m4v','3gp','wmv','flv'];
  const AUDIO_EXT = ['mp3','wav','ogg','m4a','aac','flac','opus','wma','aiff'];
  function extOf(name) {
    const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function classify(file) {
    const name = String((file && file.name) || '');
    const type = String((file && file.type) || '').toLowerCase();
    const ext = extOf(name);
    if (type.startsWith('image/') || IMAGE_EXT.includes(ext)) return 'image';
    if (type.startsWith('video/') || VIDEO_EXT.includes(ext)) return 'video';
    if (type.startsWith('audio/') || AUDIO_EXT.includes(ext)) return 'audio';
    if (ARCHIVE_EXT.includes(ext) || /zip|rar|7z|tar|gzip/.test(type)) return 'archive';
    if (DOC_EXT.includes(ext)) return 'document';
    if (CODE_EXT.includes(ext) || type.startsWith('text/') || ext === '') return ext === '' && !type.startsWith('text/') ? 'unknown' : 'code';
    return 'unknown';
  }
  function iconFor(kind) {
    return { image: '🖼️', video: '🎬', audio: '🎵', document: '📄',
      archive: '🗜️', code: '💻', unknown: '📎' }[kind] || '📎';
  }
  function formatSize(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1024 / 1024).toFixed(1) + ' MB';
  }
  /* ZIP central-directory listing (names+sizes, no extraction). */
  function listZipEntries(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    const count = view.getUint16(eocd + 10, true);
    let off = view.getUint32(eocd + 16, true);
    const entries = [];
    const dec = new TextDecoder();
    for (let i = 0; i < count && off + 46 <= bytes.length; i += 1) {
      if (view.getUint32(off, true) !== 0x02014b50) break;
      const size = view.getUint32(off + 24, true);
      const nameLen = view.getUint16(off + 28, true);
      const extraLen = view.getUint16(off + 30, true);
      const commentLen = view.getUint16(off + 32, true);
      const name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
      entries.push({ name, size });
      off += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }
  function looksTextual(bytes) {
    const n = Math.min(bytes.length, 4096);
    if (!n) return false;
    let bad = 0;
    for (let i = 0; i < n; i += 1) {
      const b = bytes[i];
      if (b === 0) return false;
      if (b < 9 || (b > 13 && b < 32)) bad += 1;
    }
    return bad / n < 0.05;
  }
  return { classify, iconFor, formatSize, listZipEntries, looksTextual, extOf,
    DOC_EXT, CODE_EXT, ARCHIVE_EXT };
});
