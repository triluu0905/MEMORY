// Sets the theme before the first paint, so the page does not flash the wrong colours.
// A file, not an inline script: the server's security policy (script-src 'self') blocks inline ones.
try {
  var t = localStorage.getItem('memory.theme');
  if (t !== 'dark' && t !== 'light')
    t = matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
} catch (e) {}
