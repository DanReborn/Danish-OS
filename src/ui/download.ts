/** Lädt Inhalte als Datei herunter – rein lokal, ohne Netzwerk. */
export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([mime.includes('csv') ? '\ufeff' + content : content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
