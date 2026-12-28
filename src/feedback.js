/* The suggestion box. Sends only what is typed here and the planner's version number, and only when Send is pressed. */
const KINDS = ['I have an idea', 'Something is not working', 'Something I love'];
function feedbackSettings() {
  const msg = h('p', { role: 'status', className: 'soft' });
  let about = KINDS[0];
  const kind = select(about, KINDS.map(k => [k, k]), v => { about = v; });
  const text = h('textarea', { className: 'about', maxLength: 3000, 'aria-label': 'My suggestion', placeholder: 'What would make the planner better for you?' });
  const email = h('input', { type: 'email', maxLength: 120, 'aria-label': 'My email', placeholder: 'My email, only if I would like a reply', autocomplete: 'off' });
  const send = h('button', { className: 'btn', onclick: async () => {
    const message = text.value.trim();
    if (!message) { msg.textContent = 'Write your suggestion first.'; return text.focus(); }
    if (email.value.trim() && !email.checkValidity()) { msg.textContent = 'That email address does not look right.'; return email.focus(); }
    send.disabled = true; msg.textContent = 'Sending';
    const ok = await desk.suggest({ kind: about, message, email: email.value.trim() }).catch(() => false);
    send.disabled = false;
    if (ok) { text.value = ''; msg.textContent = 'Thank you. Your suggestion has been sent.'; }
    else msg.textContent = 'That did not send. Check your internet and try again. Your words are still here.';
  } }, 'Send suggestion');
  return [h('h1', { className: 'sub' }, 'Suggestion box'), h('label', {}, 'What is it about?', kind), text, h('div', { className: 'field' }, email),
    h('div', { className: 'row' }, send), msg, h('p', { className: 'soft' }, 'Sends only what you write here and your planner version.')];
}
