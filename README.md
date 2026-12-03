# <img src="icon.svg" alt="" width="28" align="top"> Paste Been

A minimal page for storing plain-text templates and copying them with one click.

- **+** adds a box
- **Edit / Done** unlocks or locks a box, including its title
- Give a box a **title**; the title bar at the top lists every box, so click a title to jump straight to it (untitled boxes show their first line in grey)
- Drag the **⠿** handle to reorder boxes (or focus it and press ↑ / ↓)
- **Copy** puts the box's text on the clipboard as plain text
- Type **`{date}`** in a template and it's filled in with today's date when the box is locked and when you copy it. For a fixed layout, add a format: `{date:DD/MM/YYYY}` → 03/12/2026, `{date:D MMMM YYYY}` → 3 December 2026, `{date:dddd Do MMMM}` → Thursday 3rd December. Codes: `YYYY` `YY` `MMMM` `MMM` `MM` `M` `dddd` `ddd` `DD` `D` `Do`
- **`{time}`** works the same way with the current time (hours and minutes). Formats: `{time:HH:mm}` → 14:05, `{time:h:mm a}` → 2:05 pm, `{time:hh:mm A}` → 02:05 PM. Codes: `HH` `H` (24-hour), `hh` `h` (12-hour), `mm` minutes, `ss` seconds, `A` AM/PM, `a` am/pm
- **Export** downloads all templates as a file; **Import** adds templates from that file below your existing ones (nothing is replaced)

Templates are saved in your browser's local storage, so they stay on the device and browser you used to make them. Export now and then to keep a backup.
