// The footer already provides WhatsApp alongside its other contact links.
const uniChat = document.querySelector('.whatsapp-fab');
if (uniChat && 'IntersectionObserver' in window) {
  const footer = uniChat.closest('.site-footer');
  if (footer) {
    new IntersectionObserver(([entry]) => {
      uniChat.hidden = entry.isIntersecting;
    }, { rootMargin: '0px 0px -12px' }).observe(footer);
  }
}

// The static form and the WordPress contact block share the same phone field.
document.querySelectorAll('form[data-contact-form] input[name="phone"]').forEach(phone => {
  const prefix = '+27';
  phone.placeholder = prefix;
  const number = () => {
    const value = phone.value.trim();
    // A pasted international number may follow the automatically inserted prefix.
    const raw = value.replace(/^\+27\s*(?=\+|00)/, '').replace(/^00/, '+');
    if (raw.startsWith('+') && !raw.startsWith(prefix)) return raw;
    const local = raw.replace(/^\+27/, '').replace(/\D/g, '').replace(/^27(?=\d{9}$)/, '');
    return local ? prefix + ' ' + local.replace(/^0(?=\d)/, '') : '';
  };
  const updateFlag = () => {
    phone.classList.toggle('international', /^\+(?!27)\d/.test(phone.value.trim()));
  };
  phone.addEventListener('focus', () => {
    if (!phone.value) phone.value = prefix + ' ';
  });
  phone.addEventListener('input', updateFlag);
  phone.addEventListener('blur', () => {
    phone.value = number();
    updateFlag();
  });
  phone.form.addEventListener('formdata', event => event.formData.set('phone', number()));
  phone.form.addEventListener('reset', () => phone.classList.remove('international'));
  updateFlag();
});

// Close the static site's disclosure when keyboard focus moves to another control.
// WordPress handles focus in its own Navigation block.
document.querySelectorAll('#main-nav .nav-dropdown').forEach(menu => {
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
});

// The trigger follows the panel in the desktop header. Keep Tab inside the
// mobile overlay and let the shared handler manage Escape and scroll locking.
const uniToggle = document.querySelector('[data-menu-toggle]');
const uniNav = document.getElementById('main-nav');
if (uniToggle && uniNav) {
  uniToggle.addEventListener('click', () => {
    if (uniNav.classList.contains('is-open')) uniNav.scrollTop = 0;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !uniNav.classList.contains('is-open')) return;
    const first = uniNav.querySelector('a');
    const last = uniNav.querySelector('.mobile-email');
    const current = document.activeElement;
    if (current === uniToggle || !uniNav.contains(current)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (current === (event.shiftKey ? first : last)) {
      event.preventDefault();
      uniToggle.focus();
    }
  });
}

// WordPress menu: custom links don't get aria-current, so mark the current page as the HTML build does.
document.querySelectorAll('.main-nav a.wp-block-navigation-item__content[href]').forEach(link => {
  const url = new URL(link.href, location.href);
  if (url.origin === location.origin && !url.hash && url.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) {
    link.setAttribute('aria-current', 'page');
  }
});

// WordPress's overlay keeps every submenu open and ignores their toggles. Fold them like the HTML build's
// menu instead: one group open at a time, the whole row toggles. Desktop dropdowns keep WordPress's behaviour.
document.addEventListener('click', event => {
  const toggle = event.target.closest?.('.main-nav .is-menu-open .wp-block-navigation__submenu-icon');
  if (!toggle) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const item = toggle.closest('.has-child');
  const open = !item.classList.contains('uni-open');
  item.parentElement.querySelectorAll(':scope > .uni-open').forEach(other => {
    other.classList.remove('uni-open');
    other.querySelector(':scope > .wp-block-navigation__submenu-icon')?.setAttribute('aria-expanded', 'false');
  });
  item.classList.toggle('uni-open', open);
  toggle.setAttribute('aria-expanded', String(open));
}, true);
// Each time the overlay opens: groups folded, focus on Close
document.querySelectorAll('.main-nav .wp-block-navigation__responsive-container-open').forEach(button => {
  button.addEventListener('click', () => requestAnimationFrame(() => {
    document.querySelectorAll('.main-nav .is-menu-open .has-child').forEach(item => {
      item.classList.remove('uni-open');
      item.querySelector(':scope > .wp-block-navigation__submenu-icon')?.setAttribute('aria-expanded', 'false');
    });
    // Focus stays on the menu button, as in the HTML build (WordPress focuses the first link): here that is Close
    setTimeout(() => button.closest('.main-nav')?.querySelector('.is-menu-open .wp-block-navigation__responsive-container-close')?.focus(), 60);
  }));
});
