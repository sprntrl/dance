/* The class chat: the panel beside the dancers, and the comment box on the phone.

   Comments travel as { t: 'say', id, text } through the class link, so everyone in the class gets them. Nothing is stored:
   someone who joins later sees only what is said from then on, and the comments are gone when the class page closes.
   With forty people the list has to look after itself: it keeps the last KEEP comments, each person can send one every
   GAP ms (checked here on arrival too, so a changed copy of the page can't flood the others), and a tap on a comment
   hides that person on this screen. */
export const MAX_TEXT = 140;
const KEEP = 60, GAP = 1500, BURST = 3, POP = 7000;
export const QUICK = ['👏 Well done!', 'Hello everyone!', 'I love this song!', 'Taking a rest'];

// one line of plain text: no control or text-direction characters
export const cleanText = s => [...String(s ?? '').slice(0, 1000).normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, MAX_TEXT).join('').trim();

// each person may send a few at once, then one every GAP ms
export function makeLimit() {
  const at = new Map();
  return (id, now = performance.now()) => {
    const free = Math.max(at.get(id) ?? -1e9, now - GAP * BURST); // when their allowance was last empty
    if (now - free < GAP) return false; at.set(id, free + GAP); return true;
  };
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// root: the panel. send(text): a comment written on this screen. changed(): the panel opened, closed or changed size
// mic(): turn spoken comments on or off, if this screen can listen. undo(): take back the one about to be sent
export function makeChat({ root, send, changed, small, remote, mic, undo }) {
  const box = el('div', 'chatbox'), head = el('div', 'chathead'), list = el('div', 'chatlist'), note = el('p', 'chatnote'), quick = el('div', 'chatquick');
  const form = el('form', 'chatform'), input = el('input'), go = el('button', '', 'Send'), hide = el('button', 'chathide', 'Hide'), tab = el('button', 'chattab'), pop = el('div', 'chatpop'), voice = el('div', 'chatvoice hidden'), micBtn = el('button', 'chatmic hidden', 'Speak comments: off'), micNote = el('p', 'chatnote');
  let on = false, open = false, unread = 0, popT = null, seen = new Set(), muted = new Set(), limit = makeLimit();
  list.setAttribute('role', 'log'); list.setAttribute('aria-label', 'Class chat'); list.tabIndex = -1;
  input.maxLength = MAX_TEXT; input.placeholder = 'Say something'; input.autocomplete = 'off'; input.enterKeyHint = 'send'; input.setAttribute('aria-label', 'Your comment'); go.type = 'submit'; hide.type = tab.type = 'button';
  voice.setAttribute('role', 'status'); pop.setAttribute('aria-hidden', 'true');
  head.append(el('h3', '', 'Class chat'), hide); form.append(input, go);
  for (const q of QUICK) { const b = el('button', '', q); b.type = 'button'; b.onclick = () => say(q); quick.append(b); }
  micBtn.type = 'button'; micBtn.onclick = () => mic?.(); micBtn.setAttribute('aria-pressed', false); micNote.setAttribute('role', 'status');
  box.append(head, list, voice, note, quick, form, micBtn, micNote); root.append(box, tab, pop);
  form.classList.toggle('hidden', !!remote); // nobody types with a TV remote: the phone has the box, and the remote reaches the ready-made ones

  const say = text => { text = cleanText(text); if (!text) return false; const ok = send(text); if (!ok) tip('One moment. That was a lot of comments at once.'); return ok; };
  let tipT; const tip = t => { note.textContent = t; clearTimeout(tipT); tipT = setTimeout(empty, 4000); };
  const empty = () => { note.textContent = list.childElementCount ? '' : remote ? 'Comments show here. Write one on your phone.' : 'Comments show here. Everyone in the class can read them.'; };
  voice.onclick = () => undo?.();
  form.onsubmit = e => { e.preventDefault(); if (say(input.value)) input.value = ''; };
  const bubble = (title, text) => { pop.textContent = ''; pop.append(el('b', '', title), text); pop.classList.add('on'); clearTimeout(popT); popT = setTimeout(() => pop.classList.remove('on'), POP); };
  function draw() {
    root.classList.toggle('hidden', !on); box.classList.toggle('hidden', !open); tab.classList.toggle('hidden', open);
    tab.textContent = unread ? `Chat · ${unread > 99 ? '99+' : unread} new` : 'Chat'; tab.setAttribute('aria-expanded', open); changed?.();
  }
  function setOpen(v) { open = v; if (v) { unread = 0; pop.classList.remove('on'); } draw(); if (v) list.scrollTop = list.scrollHeight; }
  hide.onclick = () => { setOpen(false); tab.focus(); }; tab.onclick = () => { setOpen(true); (remote ? hide : small() ? list : input).focus(); };
  list.onclick = e => {
    const row = e.target.closest('.chatrow'); if (!row) return;
    if (e.target.closest('button')) { const id = row.dataset.from; muted.add(id); [...list.children].forEach(r => { if (r.dataset.from === id) r.remove(); }); return tip(`${row.dataset.name}'s comments are hidden on this screen.`); }
    const had = row.querySelector('button'); list.querySelectorAll('.chatrow button').forEach(b => b.remove());
    if (!had && !row.classList.contains('mine')) { const b = el('button', '', `Hide comments from ${row.dataset.name}`); b.type = 'button'; row.append(b); }
  };
  return {
    mic: micBtn, micNote,
    showMic(v) { micBtn.classList.toggle('hidden', !(v && mic)); },
    get size() { return on && open && !small() ? box : null; }, // on small screens it lies over the dancers, so they keep their place
    start() { on = true; list.textContent = ''; unread = 0; seen.clear(); muted.clear(); limit = makeLimit(); this.voice(null); setOpen(!small()); empty(); },
    stop() { on = false; draw(); },
    // m: { id, text } as it arrived. who: { id, name, me, colour }. Says whether it was shown
    add(m, who) {
      const text = cleanText(m?.text), id = who.id + '/' + String(m?.id).slice(0, 20); if (!on || !text || !who.name || seen.has(id) || muted.has(who.id)) return false;
      if (!limit(who.id)) return false; seen.add(id); if (seen.size > 500) seen = new Set([...seen].slice(-200));
      const stay = list.scrollHeight - list.scrollTop - list.clientHeight < 60, row = el('div', 'chatrow' + (who.me ? ' mine' : '')), name = el('b'), dot = el('i');
      dot.style.background = who.colour; name.append(dot, who.me ? 'You' : who.name); row.append(name, el('span', '', text)); row.dataset.from = who.id; row.dataset.name = who.name;
      list.append(row); while (list.childElementCount > KEEP) list.firstChild.remove();
      if (stay || who.me) list.scrollTop = list.scrollHeight; if (note.textContent.startsWith('Comments show')) note.textContent = '';
      if (!open) { if (!who.me) unread++; bubble((who.me ? 'You' : who.name) + ' ', text); draw(); }
      return true;
    },
    // what the phone's microphone is doing: null, or { title, text }
    voice(v) { voice.classList.toggle('hidden', !v); voice.textContent = ''; if (v) { voice.append(el('b', '', v.title)); if (v.text) voice.append(el('span', '', v.text)); if (on && !open) bubble(v.title + ' ', v.text); } }, // with the chat closed, it shows as a bubble
    state: () => ({ on, open, unread, rows: [...list.children].map(r => r.dataset.name + ': ' + r.querySelector('span').textContent), note: note.textContent, voice: voice.textContent }),
  };
}
