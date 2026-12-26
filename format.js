// Adapted from Paste Been at 674ef9f.

// {date} -> today's date in the browser's usual style.
// {date:FORMAT} -> today's date laid out with these codes:
//   YYYY 2026  YY 26  MMMM December  MMM Dec  MM 12  M 12
//   dddd Thursday  ddd Thu  DD 03  D 3  Do 3rd
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = n => String(n).padStart(2, '0');
const ordinal = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const formatDate = (d, f) => {
  if (!f) return d.toLocaleDateString();
  const day = d.getDate(), month = d.getMonth(), year = d.getFullYear();
  const parts = {
    YYYY: year, YY: pad(year % 100), MMMM: MONTHS[month], MMM: MONTHS[month].slice(0, 3),
    MM: pad(month + 1), M: month + 1, dddd: DAYS[d.getDay()], ddd: DAYS[d.getDay()].slice(0, 3),
    Do: ordinal(day), DD: pad(day), D: day
  };
  return f.replace(/YYYY|YY|MMMM|MMM|MM|M|dddd|ddd|Do|DD|D/g, k => parts[k]);
};
// {time} -> the current time (hours and minutes) in the browser's usual style.
// {time:FORMAT} -> laid out with these codes:
//   HH 14  H 14  hh 02  h 2  mm 05  ss 09  A PM  a pm
const formatTime = (d, f) => {
  if (!f) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const h = d.getHours(), h12 = h % 12 || 12;
  const parts = {
    HH: pad(h), H: h, hh: pad(h12), h: h12, mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
    A: h < 12 ? 'AM' : 'PM', a: h < 12 ? 'am' : 'pm'
  };
  return f.replace(/HH|H|hh|h|mm|ss|A|a/g, k => parts[k]);
};
const fill = text => {
  const now = new Date();
  return text.replace(/\{(date|time)(?::([^{}]*))?\}/gi, (_, kind, f) =>
    (kind.toLowerCase() === 'date' ? formatDate : formatTime)(now, f && f.trim()));
};
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Nothing on the first screen needs the Markdown parser or sanitiser, so they are
// fetched once the library is on screen. Without them, text is shown as typed.
let hasMd = false, markdown;
const loadMarkdown = () => markdown ??= Promise.all(['assets/marked.umd.js', 'assets/purify.min.js'].map(src =>
  new Promise(done => {
    const script = document.createElement('script');
    script.onload = script.onerror = done;
    script.src = src;
    document.head.append(script);
  }))).then(setUpMarkdown);
function setUpMarkdown() {
  // Let the next copy or preview try again if a download failed.
  if (!window.marked || !window.DOMPurify) return markdown = undefined;
  hasMd = true;
  // Single line breaks are kept, as templates were plain text. Raw HTML is shown as typed,
  // so a placeholder like <name> stays visible.
  marked.use({ gfm: true, breaks: true, tokenizer: { html() {}, tag() {} } });
  DOMPurify.addHook('afterSanitizeAttributes', n => {
    if (n.tagName === 'A' && n.hasAttribute('href')) { n.target = '_blank'; n.rel = 'noopener noreferrer'; }
    if (n.tagName === 'IMG') n.referrerPolicy = 'no-referrer';
    if (n.tagName === 'INPUT') n.disabled = true;
  });
}
const toHtml = src => hasMd ? DOMPurify.sanitize(marked.parse(src), { SANITIZE_NAMED_PROPS: true })
  : '<p>' + esc(src).replace(/\n/g, '<br>') + '</p>';
// Use the first readable line as the label for untitled templates.
const plainLine = s => s
  .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)*/, '')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/(\*\*|__|~~|\*|_|`)(\S(?:.*?\S)?)\1/g, '$2')
  .replace(/(\*\*|__|~~|\*|_)(\S(?:.*?\S)?)\1/g, '$2')
  .trim();

// Editing markdown. Changes go through execCommand('insertText') where the browser
// supports it, so Ctrl+Z undoes them like typing.
const replace = (ta, from, to, text, selFrom = text.length, selTo = selFrom) => {
  ta.focus();
  ta.setSelectionRange(from, to);
  if (text || from !== to) {
    const ok = document.execCommand(text ? 'insertText' : 'delete', false, text);
    if (!ok || ta.value.slice(from, from + text.length) !== text) {
      ta.setRangeText(text, from, to);
      ta.dispatchEvent(new Event('input'));
    }
  }
  ta.setSelectionRange(from + selFrom, from + selTo);
};
// The selection, less any spaces at either end
const selection = ta => {
  let s = ta.selectionStart, e = ta.selectionEnd;
  const v = ta.value;
  while (s < e && /\s/.test(v[s])) s++;
  while (e > s && /\s/.test(v[e - 1])) e--;
  return [s, e, v];
};
// Put `mark` either side of the selection, or take it off again
const wrap = (ta, mark, placeholder) => {
  const [s, e, v] = selection(ta), n = mark.length, sel = v.slice(s, e);
  if (v.slice(s - n, s) === mark && v.slice(e, e + n) === mark)
    return replace(ta, s - n, e + n, sel, 0, sel.length);
  if (sel.length > 2 * n && sel.startsWith(mark) && sel.endsWith(mark))
    return replace(ta, s, e, sel.slice(n, -n), 0, sel.length - 2 * n);
  const text = sel || placeholder;
  replace(ta, s, e, mark + text + mark, n, n + text.length);
};
const code = ta => {
  const [s, e, v] = selection(ta);
  if (!v.slice(s, e).includes('\n')) return wrap(ta, '`', 'code');
  const from = v.lastIndexOf('\n', s - 1) + 1;
  const body = v.slice(from, e);
  replace(ta, from, e, '```\n' + body + '\n```', 4, 4 + body.length);
};
const link = ta => {
  const [s, e, v] = selection(ta), sel = v.slice(s, e);
  if (/^(https?:\/\/|mailto:)\S+$/i.test(sel)) return replace(ta, s, e, `[link text](${sel})`, 1, 10);
  const text = sel || 'link text';
  replace(ta, s, e, `[${text}](https://)`, text.length + 3, text.length + 11);
};
// Start (or stop) every selected line with a heading, list or quote marker
const BLOCK = { heading: /^#{1,6}\s+/, bullet: /^\s*[-*+]\s+/, number: /^\s*\d+[.)]\s+/, quote: /^>\s?/ };
const MARK = { heading: '## ', bullet: '- ', quote: '> ' };
const prefix = (ta, kind) => {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const from = v.lastIndexOf('\n', s - 1) + 1;
  let to = v.indexOf('\n', e > s && v[e - 1] === '\n' ? e - 1 : e);
  if (to < 0) to = v.length;
  const lines = v.slice(from, to).split('\n'), re = BLOCK[kind];
  const off = lines.some(l => re.test(l)) && lines.every(l => re.test(l) || !l.trim());
  let i = 0;
  const out = lines.map(l => {
    if (off) return l.replace(re, '');
    if (!l.trim() && lines.length > 1) return l;
    // Headings and both kinds of list replace each other; a quote can hold any of them
    const bare = kind === 'quote' ? l : l.replace(/^(?:#{1,6}\s+|\s*[-*+]\s+|\s*\d+[.)]\s+)/, '');
    return (kind === 'number' ? ++i + '. ' : MARK[kind]) + bare;
  });
  const text = out.join('\n');
  if (s === e && lines.length === 1) {
    const at = Math.max(0, s - from + out[0].length - lines[0].length);
    replace(ta, from, to, text, at, at);
  } else replace(ta, from, to, text, 0, text.length);
};
// Enter in a list or quote starts the next item. Enter on an empty item ends the list,
// leaving a blank line so the next line isn't read as part of the last item.
const continueBlock = (ta, e) => {
  const { selectionStart: s, selectionEnd: end, value: v } = ta;
  if (s !== end) return;
  const from = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(from, s);
  const m = line.match(/^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?/) || line.match(/^(?:>\s?)+/);
  if (!m) return;
  e.preventDefault();
  const lineEnd = v.indexOf('\n', s);
  if (line === m[0] && !v.slice(s, lineEnd < 0 ? v.length : lineEnd).trim()) return replace(ta, from, s, '\n');
  const next = m.length === 1 ? m[0]
    : m[1] + (m[2] || +m[3] + 1 + m[4]) + m[5] + (m[6] ? '[ ] ' : '');
  replace(ta, s, s, '\n' + next);
};

const MOD = /Mac|iP(hone|ad|od)/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const svg = d => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TOOLS = [
  ['Bold', MOD + 'B', ta => wrap(ta, '**', 'bold text'), '<path stroke-width="1.9" d="M4.5 3h4.2a2.5 2.5 0 0 1 0 5H4.5zM4.5 8h4.8a2.5 2.5 0 0 1 0 5H4.5z"/>'],
  ['Italic', MOD + 'I', ta => wrap(ta, '_', 'italic text'), '<path d="M7 3h5M4 13h5M10 3L6 13"/>'],
  ['Heading', '', ta => prefix(ta, 'heading'), '<path d="M3.5 3v10M11.5 3v10M3.5 8h8"/>'],
  ['Link', MOD + 'K', link, '<path d="M6.8 9.2l2.4-2.4M7.2 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.8 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1"/>'],
  null,
  ['Bulleted list', '', ta => prefix(ta, 'bullet'), '<path d="M6.5 4h7M6.5 8h7M6.5 12h7"/><circle cx="3" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/>'],
  ['Numbered list', '', ta => prefix(ta, 'number'), '<path d="M7 4.5h6.5M7 11.5h6.5M2.7 3l1.1-.8v4.3M2.5 10a1 1 0 0 1 1.9.4c0 .9-1.9 1.6-1.9 2.6h2"/>'],
  ['Quote', '', ta => prefix(ta, 'quote'), '<path d="M3 3.5v9M6.5 4.5h7M6.5 8h7M6.5 11.5h5"/>'],
  ['Code', '', code, '<path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"/>']
];
// The formatting toolbar is one tab stop; ← / → move along it
const toolbar = document.querySelector('.tools');
TOOLS.forEach((t, i) => {
  if (!t) return toolbar.insertAdjacentHTML('beforeend', '<span class="sep"></span>');
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn icon-only';
  b.dataset.tool = i;
  b.tabIndex = i ? -1 : 0;
  b.title = t[0] + (t[1] ? ` (${t[1]})` : '');
  b.setAttribute('aria-label', t[0]);
  b.innerHTML = svg(t[3]);
  toolbar.append(b);
});
const SHORTCUT = { b: TOOLS[0][2], i: TOOLS[1][2], k: link };
const enableTools = (box, ta) => {
  const tools = box.querySelector('.tools');
  const buttons = [...tools.querySelectorAll('button')];
  // Keep the cursor in the text when a button is clicked
  tools.addEventListener('mousedown', e => e.preventDefault());
  tools.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) TOOLS[b.dataset.tool][2](ta);
  });
  tools.addEventListener('keydown', e => {
    const i = buttons.indexOf(document.activeElement);
    const j = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: buttons.length - 1 }[e.key];
    if (j == null || i < 0) return;
    e.preventDefault();
    const next = buttons[(j + buttons.length) % buttons.length];
    buttons.forEach(b => { b.tabIndex = b === next ? 0 : -1; });
    next.focus();
  });
  ta.addEventListener('keydown', e => {
    if (e.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && SHORTCUT[e.key.toLowerCase()]) {
      e.preventDefault();
      SHORTCUT[e.key.toLowerCase()](ta);
    } else if (e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) continueBlock(ta, e);
  });
};

const copyText = async text => {
  if (!hasMd) await loadMarkdown();
  const html = toHtml(text);
  const rich = /<(?!\/?p>|br>)/.test(html);
  try {
    if (rich && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })]);
    } else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without the async clipboard API
    const t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    const previous = document.activeElement;
    (document.querySelector('dialog[open]') || document.body).appendChild(t);
    t.select();
    const put = e => {
      e.clipboardData.setData('text/plain', text);
      if (rich) e.clipboardData.setData('text/html', html);
      e.preventDefault();
    };
    document.addEventListener('copy', put);
    try { return document.execCommand('copy'); }
    catch { return false; }
    finally {
      document.removeEventListener('copy', put);
      t.remove();
      previous?.focus({preventScroll:true});
    }
  }
};
