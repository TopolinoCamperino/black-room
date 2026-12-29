import DOMPurify from 'dompurify';

/**
 * Legacy templates may contain markup, but values sourced from Supabase/TMDb
 * must never be able to introduce scripts, event handlers or unsafe URLs.
 */
export function setSanitizedHtml(element, markup) {
    if (!(element instanceof Element)) return;
    element.innerHTML = DOMPurify.sanitize(String(markup ?? ''), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed'],
        FORBID_ATTR: ['srcdoc']
    });
}
