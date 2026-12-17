// In-app viewer for the printable pages (summary, door list, team sheet).
// They used to open in a new browser window, which on a phone with the app
// saved to the home screen has no back button: people got stuck. Now they
// open over the app with a Back bar, and the phone's back gesture closes them.
export const docView = $state({ open: false, title: "", html: "" });

export function openDoc(title, html) {
  docView.title = title;
  docView.html = html;
  docView.open = true;
  history.pushState({ wbDoc: true }, "");
}

// fromPop: the browser already went back (back gesture), don't go back again
export function closeDoc(fromPop = false) {
  if (!docView.open) return;
  docView.open = false;
  if (!fromPop && history.state && history.state.wbDoc) history.back();
}
