# Nemo AI v1.1.4

- Fixed document attachments: PDF, DOCX, XLSX, PPTX, legacy PPT/DOC/XLS, TXT, CSV, ODT/ODS/ODP, RTF, EPUB, HTML, JSON/XML and code files are extracted locally before the brain answers. PPTX includes slide text, tables and speaker notes.
- Fixed all attachment routing by extension and file signature, including PNG/JPG/WebP images, audio, video, ZIP archives and unknown files with honest metadata.
- Images are sent only to vision-capable models; text models never receive image input. Image descriptions are verified against the image before sending.
- Raw English provider errors are hidden behind friendly Arabic/English explanations.
- Markdown bold, headings and lists render correctly in Arabic replies instead of showing ** markers.
- Regenerate now enforces the same meaning with different wording through similarity checks and stronger retries.
- Avatar drag: position-only movement during drag, fixing the orb slowly sinking while dragging up under Windows display scaling (cumulative with v1.1.3 click-no-move fix).

## ⚠️ Windows SmartScreen warning — expected / تحذير SmartScreen على Windows — متوقع

The Windows installer (`Nemo-AI-Setup-1.1.4-x64.exe`) is unsigned, so SmartScreen may warn. Only if downloaded from the official Releases page: **More info → Run anyway**.

ملف التثبيت غير موقّع، فممكن SmartScreen يحذّر. بس لو نزّلته من صفحة Releases الرسمية: **More info → Run anyway**.

- Multi-image reference editing (any language): outfit + person (dress them), change background, pose, smile/expression, combine references. Each reference is described by the vision chain, the edit prompt preserves identity/outfit, and the result is verified before sending. Honest limit: free generation is prompt-based, not true identity-preserving img2img — results can differ from the original face/outfit; a paid image-edit provider key improves fidelity.
- Strict image verification: every subject, action (e.g. jumping = airborne over the barrier), object and count must match, with no extra person; otherwise it regenerates and never claims verified.
