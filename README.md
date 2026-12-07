# <img src="icon.svg" alt="" width="28" align="top"> Paste Been

A minimal page for storing Markdown templates and copying them with one click.

- **+** adds a box
- **Edit / Done** unlocks or locks a box, including its title
- Boxes are written in **Markdown**. While editing, the toolbar adds bold, italic, headings, links, lists, quotes and code (or use **Ctrl/⌘+B**, **I** and **K**); pressing Enter in a list starts the next item, and Enter on an empty item ends the list. A locked box shows the formatted result. Single line breaks are kept, and HTML is shown as typed, so placeholders like `<name>` stay visible
- Give a box a **title**; the **Shortcuts** sidebar on the left lists every box as a pill, so click one to jump straight to it. The page scrolls to the bottom of the box, so its Copy buttons are right there (untitled boxes show their first line in grey). On narrow screens, open it with the **Shortcuts** button at the top right
- Drag the sidebar's right edge to make it wider or narrower (or focus the edge and use ← / →). Double-click the edge to reset it. The width is remembered
- **+ Divider** (under the shortcuts) adds a line to separate groups of shortcuts. It's added at the end; drag it into place like a pill. Dividers only show in the sidebar, and stay put when you reorder boxes on the page. Click × (or focus it and press Delete) to remove it
- Drag a pill up or down to reorder your boxes (on touch screens, press and hold first). With the keyboard: ↑ / ↓ move between pills, **Alt+↑ / Alt+↓** move the selected one
- **Colour-code** a box by clicking the dot on its pill (or **Colour** while editing it). The pill is tinted and the box gets a matching outline
- Drag the **⠿** handle to reorder boxes (or focus it and press ↑ / ↓)
- **Copy** puts the box's text on the clipboard. Formatted text pastes with its formatting into email and documents, and as Markdown where only plain text is accepted; text with no formatting is copied as plain text
- **Export .md** downloads the box as a Markdown file named after its title, with `{date}` and `{time}` filled in
- **Copy code** copies the Markdown exactly as typed (e.g. `**bold**`), as plain text
- Type **`{date}`** in a template and it's filled in with today's date when the box is locked and when you copy it. For a fixed layout, add a format: `{date:DD/MM/YYYY}` → 03/12/2026, `{date:D MMMM YYYY}` → 3 December 2026, `{date:dddd Do MMMM}` → Thursday 3rd December. Codes: `YYYY` `YY` `MMMM` `MMM` `MM` `M` `dddd` `ddd` `DD` `D` `Do`
- **`{time}`** works the same way with the current time (hours and minutes). Formats: `{time:HH:mm}` → 14:05, `{time:h:mm a}` → 2:05 pm, `{time:hh:mm A}` → 02:05 PM. Codes: `HH` `H` (24-hour), `hh` `h` (12-hour), `mm` minutes, `ss` seconds, `A` AM/PM, `a` am/pm
- **Export** downloads all templates as a file; **Import** adds templates from that file below your existing ones (nothing is replaced)

Templates are saved in your browser's local storage, so they stay on the device and browser you used to make them. Export now and then to keep a backup.
