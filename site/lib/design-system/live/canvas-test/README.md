# Canvas test board

`Main.dc.html` is a Design canvas artboard that uses only live Frontile components through
`x-import`: a Table with row selection, Buttons, a Switch, two Modals with their parts, an
Input and a Select with validation, and toasts. Use it to check a built bundle on the canvas
runtime with real clicks.

To run it locally:

1. Build the folder (`pnpm --filter site design-system`).
2. Make a folder holding `Main.dc.html`, the canvas runtime as `support.js` (the Design
   type's `dc-runtime.js`, which this repository does not ship), and the system's files
   under `ds/frontile/`: `tokens.css`, `tokens.json`, `components/bundle.css`,
   `components/bundle.js`, `components/index.d.ts` and `fonts/`.
3. Serve it over HTTP (any static server on `127.0.0.1`) and open `Main.dc.html`.

Real pointer events are needed: Frontile's `@onPress` listens for them, so a script's
`element.click()` does nothing.

| Check                                                                                  |
| -------------------------------------------------------------------------------------- |
| The board renders: Buttons, Table, Switch                                              |
| Invite member opens the Modal: centred, backdrop, header, body and footer parts placed |
| Send with empty fields shows both field errors                                         |
| Typing in Email updates it live and clears its error                                   |
| The Select opens its listbox; choosing Member sets it                                  |
| Send adds the member, updates the count, closes the Modal and shows a success toast    |
| Selecting a row enables Remove selected (`disabled` passed as an attribute)            |
| Remove asks for confirmation; Escape closes it                                         |
| Confirming removes the member and shows a success toast                                |
| The Switch toggles, controlled from the board's state                                  |
