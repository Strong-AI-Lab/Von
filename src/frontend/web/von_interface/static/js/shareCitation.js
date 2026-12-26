// The review page has its own selection. Never change the chat tab's workspace.
(() => {
    const form = document.querySelector('form[data-target]');
    const button = form.querySelector('button');
    const result = document.getElementById('result');
    const target = form.dataset.target;
    const headers = { 'X-Von-Window-Session': crypto.randomUUID() };
    const options = { method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store' };
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        result.textContent = 'Checking your group…';
        try {
            const scope = await fetch('/von/api/session/set_organisation', {
                ...options, headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify({ organisation_concept_id: target }),
            });
            if (!scope.ok || (await scope.json()).organisation_id !== target) {
                result.textContent = 'Could not confirm group access. Nothing was shared.';
                return;
            }
            const response = await fetch(location.pathname, {
                ...options, headers, body: new URLSearchParams({ action: 'publish', csrf: form.elements.csrf.value }),
            });
            if ([403, 404].includes(response.status)) {
                result.textContent = 'This preview is no longer valid. Request a new preview in your private chat.';
                return;
            }
            if (!response.ok) throw new Error();
            const receipt = await response.json();
            if (receipt.target !== target || receipt.status !== 'shared' || !receipt.assertion_id) throw new Error();
            result.textContent = (receipt.changed ? 'Shared' : 'Already shared') +
                ' with ' + target + '. Reference ' + receipt.assertion_id + '. Delivery to other servers is unconfirmed.';
        } catch {
            result.textContent = 'Could not verify sharing. You can safely retry the same citation.';
            button.disabled = false;
        }
    });
})();
