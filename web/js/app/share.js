// PNG export helper for camera/map snapshot downloads.

export function exportMapPng(renderer, filename = "青绿九州-中国文明舆图.png") {
  const url = renderer.exportPngDataUrl();
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
