/** @jest-environment jsdom */

test('an open library requires the latest session check before displaying a draft', async () => {
    document.body.innerHTML = `
        <section id="library-check">
            <p role="status"></p><button hidden>Retry</button>
        </section>
        <main hidden><h2 tabindex="-1" id="results">Search results</h2><input name="csrf" value="test-only"><textarea>Private draft</textarea></main>
    `;
    const page = document.querySelector('main');
    const panel = document.querySelector('#library-check');
    const retry = panel.querySelector('button');
    const originalFetch = window.fetch;
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '#results');
    const results = document.getElementById('results');
    results.scrollIntoView = jest.fn();
    window.fetch = jest.fn();
    try {
        let initial;
        window.fetch.mockImplementationOnce(() => new Promise(resolve => { initial = resolve; }));
        require('../../src/frontend/web/von_interface/static/js/privatePapers.js');
        expect(window.fetch).toHaveBeenCalledTimes(1);
        expect(page.hidden).toBe(true);
        initial({ status: 204 });
        await Promise.resolve();
        expect(page.hidden).toBe(false);
        expect(document.activeElement).toBe(results);
        expect(results.scrollIntoView).toHaveBeenCalledTimes(1);
        window.fetch.mockClear();
        const changed = () => window.dispatchEvent(new StorageEvent('storage', {
            key: 'von_current_user', newValue: 'untrusted',
        }));

        window.dispatchEvent(new Event('pagehide'));
        expect(page.hidden).toBe(true);
        let lateSuccess;
        window.fetch.mockImplementationOnce(() => new Promise(resolve => { lateSuccess = resolve; }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        const [url, options] = window.fetch.mock.calls[0];
        expect(url).toBe('/von/papers/session');
        expect(options.method).toBe('POST');
        expect(options.body.toString()).toBe('csrf=test-only');

        window.fetch.mockRejectedValueOnce(new Error('offline'));
        changed();
        await Promise.resolve();
        expect(page.hidden).toBe(true);
        expect(retry.hidden).toBe(false);
        lateSuccess({ status: 204 });
        await Promise.resolve();
        expect(page.hidden).toBe(true);

        window.fetch.mockResolvedValueOnce({ status: 204 });
        retry.click();
        await Promise.resolve();
        expect(panel.hidden).toBe(true);
        expect(page.hidden).toBe(false);
        expect(results.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(page.querySelector('textarea').value).toBe('Private draft');

        window.fetch.mockResolvedValueOnce({ status: 403 });
        changed();
        expect(page.hidden).toBe(true);
        await Promise.resolve();
        expect(page.childElementCount).toBe(0);
        expect(panel.hidden).toBe(false);
        expect(retry.hidden).toBe(true);
        window.dispatchEvent(new Event('focus'));
        expect(window.fetch).toHaveBeenCalledTimes(4);
    } finally {
        window.history.replaceState(null, '', originalUrl);
        window.fetch = originalFetch;
    }
});
