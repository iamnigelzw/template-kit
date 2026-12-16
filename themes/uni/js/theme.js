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
