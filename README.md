# <img src="icon.svg" alt="" width="28" align="top"> Paste Been

A light, local template library for searching, editing and copying formatted text. Open [index.html](index.html) with its scripts, styles and assets in place. There is no build step or account.

## Install and use offline

Open [Paste Been](https://dclnc.github.io/paste-been/) in your usual browser profile and choose **Install app** in the sidebar. If your browser handles installation through its own menus, the app shows instructions. On iPhone or iPad, open the site in Safari and use **Share → Add to Home Screen**.

Open the site online once so the service worker can cache the app files. After that you can open, edit and copy templates offline. External images and links may still need a connection. Templates stay in local browser storage. Keep a backup when switching devices, browsers or profiles, or before clearing site data. Opening a local HTML file still works, but installation requires HTTPS or localhost.

## Upgrading and backing up

1. In the previous app, choose **Export**. Keep the downloaded JSON file somewhere safe.
2. Close any old tabs and open the updated app at the same site in the same browser profile. **All templates** shows your saved order, including dividers. Home shows up to four shortcuts. Search on Home covers the whole library.
3. If the library is already present, skip importing. **Local library → Import backup** appends every entry, including duplicates. Use it when moving to a different browser, device or site. A local file and a hosted site have separate storage.

**Local library → Export backup** downloads the current templates, dividers, colours, collections, stars and copy history in a version 6 JSON file. It includes empty collections and their appearance. Importing merges collections by name and keeps the local appearance of existing collections. Older exports and plain template arrays can also be imported.

The app still reads the original `paste-been:v1` array. Opening it does not rewrite the array. Before changing an existing library for the first time, Paste Been saves the original value at `paste-been:before-sunrise`. This includes the first copy that updates usage history. **Download original snapshot** saves that exact value as a file when available. Clearing browser data can remove both copies, so keep an external backup.

Unreadable data is left in place and can be downloaded from Local library. If only the collection settings are damaged, templates stay usable and collections are rebuilt from template names. Download the collection data from Local library, then choose **Rebuild collections** to edit collections again. If a save fails, the editor keeps your draft. Changes saved in another tab or app window appear automatically. If another tab changed the template you are editing, keep any unsaved text and reopen it before continuing.

## Using the library

- Choose **+** beside **Collections** to add one. Choose a pencil to rename a collection, change its icon or landscape, or delete it. Renaming updates its templates. Deleting leaves them unfiled in **All templates**, with their content and order intact.
- To file several templates at once, choose **Select** above any list. Click templates to tick them, Shift-click to tick a range, or use **Select all**. Selections are kept while you search or switch views. In the bar at the bottom, pick a collection (or **New collection…**) and choose **Add to collection**. **Remove from collection** unfiles them. Escape or ✕ leaves selection mode.
- **New template** opens an editor. Titles are optional. Choose a collection or leave the template unfiled. Select a colour to override the collection colour. Use **Save template** or Ctrl/⌘+Enter to save.
- Click a title to preview, star or edit a template. Click the copy icon on a row to copy immediately. Rich destinations receive formatted content and plain-text destinations receive the Markdown text.
- Press **Ctrl/⌘+K** or **/** to search. Use ↑ and ↓ to choose a result and Enter to copy. Escape clears the search.
- **All templates** lets you add dividers and drag the handles to move templates and dividers. Use Alt+↑ or Alt+↓ on a row to move it with the keyboard.
- Drag the sidebar edge or focus it and use ← or → to resize. Double-click or press Home on the edge to reset it. The width is remembered.
- The landscape changes with the selected collection. Animations follow the system reduced-motion preference.

## Formatting

The Markdown toolbar supports bold, italic, headings, links, lists, quotes and code. Use Ctrl/⌘+B, I or K while editing. Enter continues a list, and Enter on an empty item ends it. Single line breaks are kept. HTML placeholders such as `<name>` are displayed literally.

Dates and times are filled in at preview and copy time. The saved source keeps the placeholders.

| Placeholder | Example |
| --- | --- |
| `{date}` | Browser date format |
| `{date:DD/MM/YYYY}` | 03/12/2026 |
| `{date:dddd Do MMMM}` | Thursday 3rd December |
| `{time}` | Local hours and minutes |
| `{time:HH:mm}` | 14:05 |
| `{time:h:mm a}` | 2:05 pm |

Date codes include `YYYY YY MMMM MMM MM M dddd ddd DD D Do`. Time codes include `HH H hh h mm ss A a`.

## Development

Serve the repository root as static files, including the JS and CSS files, `manifest.webmanifest` and `assets/`. Fonts, Lucide icons, marked and DOMPurify are bundled with their licences. Template storage is browser-local. The design prototypes remain separate from the application.

When changing bundled files, increment the shell version in `sw.js` and keep its file list up to date. New versions activate after all previous Paste Been tabs and app windows close.

Lists reuse their rows, so code that changes a template must replace its object, as `library.js` does, rather than edit it in place. The Markdown parser loads after the first screen. The bundled fonts keep every character but only the weights the stylesheets use: DM Sans 400–700, Newsreader 480–660 and JetBrains Mono 550. Extend the font files before using others.

Run `npm ci` and `npm test` with Node 20 or newer and Chrome installed. Set `CHROME_CHANNEL=msedge` to use Edge. The upgrade test reads the old HTML from Git commit `674ef9f` and serves both releases at the same intercepted test URL in a fresh browser context. It uses a test clipboard and synthetic templates.
