// Save data as a file from the browser. Imports nothing, so pages outside the workspace can use it.
export function dl(name: string, data: BlobPart, type = 'application/octet-stream') {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
