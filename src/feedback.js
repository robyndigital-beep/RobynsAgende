/* Feedback from anyone who uses the planner. It opens as an email they can read before sending; nothing goes by itself. */
const FEEDBACK_TO = ''; // the address feedback goes to. The form stays hidden until this is filled in. This file is public.
const KINDS = ['I have an idea', 'Something is not working', 'Something I love'];
function feedbackSettings() {
  if (!FEEDBACK_TO) return [];
  const msg = h('p', { role: 'status', className: 'soft' });
  const kind = select(KINDS[0], KINDS.map(k => [k, k]), () => {});
  const text = h('textarea', { className: 'about', maxLength: 1500, 'aria-label': 'My feedback', placeholder: 'What would make the planner better for you?' });
  return [h('h1', { className: 'sub' }, 'Send feedback'), h('label', {}, 'What is it about?', kind), text,
    h('div', { className: 'row' }, h('button', { className: 'btn', onclick: async () => {
      const said = text.value.trim(); if (!said) { msg.textContent = 'Write your feedback first.'; return text.focus(); }
      const v = await desk.version();
      const fits = await desk.openEmail({ to: FEEDBACK_TO, subject: `Desk Planner: ${kind.value}`, body: `${said}\n\n${S.name}\n(Planner version ${v})` });
      msg.textContent = fits ? 'Your email is open with the feedback in it. Press send to finish.' : 'Your email is open and the feedback is copied. Paste it in and press send.';
    } }, 'Open as an email')), msg];
}
