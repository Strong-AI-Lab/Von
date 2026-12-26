// A library tab can outlive the account that opened it. Storage changes are
// only a signal to check the signed session, never a source of identity.
(() => {
    const page = document.querySelector('main');
    const panel = document.getElementById('library-check');
    const status = panel.querySelector('[role="status"]');
    const retry = panel.querySelector('button');
    const csrf = page.querySelector('input[name="csrf"]').value;
    let pending;
    let expired = false;
    let showResults = window.location.hash === '#results';

    function conceal() {
        if (expired) return;
        pending?.abort();
        pending = undefined;
        page.hidden = true;
        panel.hidden = false;
        retry.hidden = true;
        status.textContent = 'Checking your session…';
    }

    async function verify() {
        if (expired) return;
        conceal();
        if (document.hidden) return;
        const check = new AbortController();
        pending = check;
        const timer = setTimeout(() => check.abort(), 8000);
        try {
            const response = await fetch('/von/papers/session', {
                method: 'POST',
                credentials: 'same-origin',
                redirect: 'error',
                cache: 'no-store',
                body: new URLSearchParams({ csrf }),
                signal: check.signal,
            });
            if (pending !== check || document.hidden) return;
            if (response.status === 204) {
                panel.hidden = true;
                page.hidden = false;
                // The browser could not jump to this fragment while it was hidden.
                if (showResults) {
                    showResults = false;
                    const results = document.getElementById('results');
                    results?.focus({ preventScroll: true });
                    results?.scrollIntoView();
                }
                return;
            }
            if (response.status === 401 || response.status === 403) {
                expired = true;
                page.replaceChildren();
                status.textContent = 'Your session changed. Reopen your library to continue.';
                return;
            }
        } catch {
            // Keep an unsaved draft hidden until the server confirms the session.
        } finally {
            clearTimeout(timer);
        }
        if (pending === check && !document.hidden) {
            status.textContent = 'Could not confirm your session. Retry to return to this page.';
            retry.hidden = false;
        }
    }

    window.addEventListener('pagehide', conceal);
    window.addEventListener('pageshow', event => { if (event.persisted) verify(); });
    window.addEventListener('focus', verify);
    document.addEventListener('visibilitychange', verify);
    window.addEventListener('storage', event => {
        if (event.key === 'von_current_user' || event.key === null) verify();
    });
    retry.addEventListener('click', verify);

    // A navigation started before logout may arrive after another account
    // signed in. The new document missed the storage event in that case.
    verify();
})();
