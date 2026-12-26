// A tab-local unsent-text recovery copy, never an API/history cache or send queue.
// Read only after canonical authentication and organisation bootstrap have succeeded.
export function preserveOutageDraft(getNamespace) {
  const namespace = getNamespace();
  if (typeof namespace !== 'string' || !namespace) return;
  const input = document.getElementById('promptInput');
  if (!input) return;
  const key = `von:unsentReloadDraft:v1:${namespace}`;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* optional storage */ }
  if (typeof saved?.text === 'string' && saved.text) {
    const recovery = document.createElement('details');
    recovery.id = 'vonRecoveredDraft';
    const title = document.createElement('summary');
    title.textContent = 'Unsent draft recovered — review before sending';
    const message = document.createElement('p');
    message.textContent = 'This text was saved in this tab before reloading or switching workspaces. Check the conversation and any interrupted send before reusing it. Attachments are not stored here.';
    const text = document.createElement('textarea');
    text.readOnly = true;
    text.value = saved.text;
    text.setAttribute('aria-label', 'Recovered unsent draft');
    text.style.cssText = 'box-sizing:border-box;width:100%;min-height:6rem';
    const discard = document.createElement('button');
    discard.type = 'button';
    discard.textContent = 'Discard recovered draft';
    discard.addEventListener('click', () => {
      try { sessionStorage.removeItem(key); } catch { /* optional */ }
      recovery.remove();
    });
    recovery.append(title, message, text, discard);
    const composer = input.closest('.chat-composer');
    if (composer) {
      recovery.style.cssText = 'grid-column:1 / -1;min-width:0;width:100%;box-sizing:border-box';
      composer.append(recovery);
    } else {
      input.parentElement.before(recovery);
    }
  }
  const hideRecovery = () => {
    document.getElementById('vonRecoveredDraft')?.remove();
  };
  let switching = false;
  const saveDraft = () => {
    // Programmatic clearing after send is observed here too. Never restore it as
    // an unsent prompt or automatically replay an uncertain effect.
    if (switching || getNamespace() !== namespace) return;
    const text = input.value;
    try {
      if (text) sessionStorage.setItem(key, JSON.stringify({ text }));
      else if (!document.getElementById('vonRecoveredDraft')) sessionStorage.removeItem(key);
    } catch { /* The open page still keeps its draft if storage is unavailable. */ }
  };
  // Capture before chat clears the composer. A second switch or page exit
  // during the request must not overwrite that copy with an empty prompt.
  const beforeSwitch = () => {
    saveDraft();
    switching = true;
    hideRecovery();
  };
  document.addEventListener('orgSwitchStarted', beforeSwitch, true);
  window.addEventListener('pagehide', saveDraft);
  return () => {
    window.removeEventListener('pagehide', saveDraft);
    document.removeEventListener('orgSwitchStarted', beforeSwitch, true);
    hideRecovery();
  };
}
