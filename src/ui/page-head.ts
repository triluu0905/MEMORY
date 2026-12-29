// Header of a list or tool screen: uppercase title on the left, note and controls on the right.
// Arguments are HTML written by the caller, so escape user text before passing it. Detail screens with an
// editable title (project, chart, analysis result) use their own header.
export function pageHead(title: string, note: string, actions = ''): string {
  return (
    '<div class="phead"><h1 class="vh1">' +
    title +
    '</h1><div class="phside"><div class="legendrow"><span>' +
    note +
    '</span></div>' +
    actions +
    '</div></div>'
  );
}
