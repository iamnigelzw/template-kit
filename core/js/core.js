// Shared site behaviour. Plain JavaScript, no dependencies, loaded with `defer`.
// Every feature is progressive enhancement: the page content works without it.
// Never inject user input with innerHTML; this file only ever sets textContent.
'use strict';

(() => {
  const root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------------
  // Header: solid bar once scrolled, mobile menu toggle, nav dropdowns (<details>)
  // ---------------------------------------------------------------------------
  const header = document.querySelector('[data-site-header]') ?? document.querySelector('.site-header');
  const toggle = document.querySelector('[data-menu-toggle]');
  const nav = document.getElementById('main-nav');

  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (toggle && nav) {
    const setMenu = open => {
      nav.classList.toggle('is-open', open);
      header?.classList.toggle('menu-open', open);
      root.classList.toggle('menu-locked', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    };
    const closeDropdowns = except => {
      nav.querySelectorAll('details[open]').forEach(item => { if (item !== except) item.removeAttribute('open'); });
    };

    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
    window.matchMedia('(min-width: 1024px)').addEventListener('change', event => { if (event.matches) setMenu(false); });

    document.addEventListener('click', event => {
      const target = event.target;
      const keep = nav.contains(target) && !target.closest('a') ? target.closest('details') : null;
      closeDropdowns(keep);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const open = nav.querySelector('details[open]');
      closeDropdowns();
      if (toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
      else if (open) open.querySelector('summary')?.focus();
    });
  }

  // ---------------------------------------------------------------------------
  // Reveal on scroll: elements with [data-reveal] fade up once as they enter.
  // Hidden only once JS has run (html.js), so content is never lost without it.
  // ---------------------------------------------------------------------------
  const revealables = document.querySelectorAll('[data-reveal]');
  if (revealables.length) {
    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealables.forEach(el => el.classList.add('is-visible'));
    } else {
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      revealables.forEach(el => observer.observe(el));
    }
  }

  // ---------------------------------------------------------------------------
  // Counters: [data-count="120"] counts up from 0 when it scrolls into view.
  // The final number is already in the HTML, so without JS nothing changes.
  // ---------------------------------------------------------------------------
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length && !reducedMotion && 'IntersectionObserver' in window) {
    const run = el => {
      const target = Number(el.dataset.count);
      const suffix = el.dataset.suffix ?? '';
      const start = performance.now();
      const step = now => {
        const t = Math.min(1, (now - start) / 1200);
        el.textContent = `${Math.round(target * (1 - Math.pow(1 - t, 3)))}${suffix}`;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { run(entry.target); observer.unobserve(entry.target); } });
    }, { threshold: 0.6 });
    counters.forEach(el => observer.observe(el));
  }

  // ---------------------------------------------------------------------------
  // Pricing: monthly / annual toggle. Prices carry data-monthly and data-annual.
  // ---------------------------------------------------------------------------
  document.querySelectorAll('[data-billing-toggle]').forEach(group => {
    const buttons = group.querySelectorAll('button[data-billing]');
    const scope = group.closest('[data-billing-scope]') ?? document;
    const apply = period => {
      const annual = period === 'annual';
      buttons.forEach(button => {
        const on = button.dataset.billing === period;
        button.classList.toggle('is-selected', on);
        button.setAttribute('aria-pressed', String(on));
      });
      scope.querySelectorAll('[data-price]').forEach(price => {
        const amount = price.querySelector('[data-amount]');
        const unit = price.querySelector('[data-period]');
        if (amount) amount.textContent = annual ? price.dataset.annual : price.dataset.monthly;
        if (unit) unit.textContent = annual ? (price.dataset.annualLabel ?? '/ month, billed yearly') : (price.dataset.monthlyLabel ?? '/ month');
      });
    };
    buttons.forEach(button => button.addEventListener('click', () => apply(button.dataset.billing)));
    group.hidden = false;
  });

  // ---------------------------------------------------------------------------
  // Contact form: validates, then POSTs to /contact.php (the form's action) and
  // shows the server's answer. Without JS the form posts normally and the server
  // redirects to /message-sent or /message-failed. If the handler can't be
  // reached at all (no PHP, network error), fall back to a pre-filled email.
  // ---------------------------------------------------------------------------
  document.querySelectorAll('form[data-contact-form]').forEach(form => {
    const email = form.dataset.mailto;
    const subjectPrefix = form.dataset.subject ?? 'Website enquiry';
    const submit = form.querySelector('button[type="submit"]');
    const error = form.querySelector('[data-form-error]');
    const status = form.querySelector('[data-form-status]');
    const show = (el, text) => { if (el) { el.textContent = text; el.hidden = !text; } };
    // Messages: the WordPress form passes translated ones as data-msg-* attributes
    const msg = {
      sending: form.dataset.msgSending ?? 'Sending your message…',
      invalid: form.dataset.msgInvalid ?? 'Please fill in your name, a valid email address and a short message.',
      offline: form.dataset.msgOffline ?? "We couldn't reach our server, so your email app should open with your message ready to send. If it doesn't, email us at {email}.",
    };
    let sending = false;

    form.noValidate = true;

    const openEmailApp = data => {
      const get = key => String(data.get(key) ?? '').trim();
      const line = key => get(key).replace(/[\r\n]+/g, ' ');
      const optional = (label, key) => (line(key) ? [`${label}: ${line(key)}`] : []);
      const body = [
        `Name: ${line('name')}`,
        `Email: ${line('email')}`,
        ...optional('Phone', 'phone'),
        ...optional('Company', 'company'),
        ...optional('Budget', 'budget'),
        '',
        get('message'),
      ].join('\n');
      const subject = `${subjectPrefix}: ${line('topic') || 'General'}`;
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      show(status, msg.offline.replace('{email}', email));
    };

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending) return;
      show(status, '');
      show(error, '');
      if (!form.checkValidity()) {
        form.reportValidity();
        show(error, msg.invalid);
        return;
      }

      const data = new FormData(form);
      sending = true;
      form.setAttribute('aria-busy', 'true');
      if (submit) submit.disabled = true;
      show(status, msg.sending);

      let result = null;
      try {
        // Not form.action: the WordPress form has an <input name="action">, which shadows that property
        const response = await fetch(form.getAttribute('action'), { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if ((response.headers.get('Content-Type') ?? '').includes('application/json')) result = await response.json();
      } catch {
        result = null;
      }

      sending = false;
      form.removeAttribute('aria-busy');
      if (submit) submit.disabled = false;

      if (!result || typeof result.message !== 'string') { openEmailApp(data); return; }
      if (result.ok) {
        form.reset();
        show(status, result.message);
      } else {
        show(status, '');
        show(error, result.message);
      }
    });
  });
})();
