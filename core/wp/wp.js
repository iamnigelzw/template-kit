// WordPress only, runs before core.js. Core blocks can't store data-* attributes, so patterns carry the kit's
// behaviour as classes (see core/scripts/wp-blocks.mjs); this turns them back into what core.js expects.
'use strict';

// Pricing switch scope: a section's Pricing switch changes only the prices in that section
document.querySelectorAll('.kit-billing-scope').forEach(el => { el.dataset.billingScope = ''; });

document.querySelectorAll('.kit-reveal').forEach(el => {
  el.dataset.reveal = '';
  const delay = el.className.match(/\bkit-reveal-(\d)\b/);
  if (delay) el.dataset.revealDelay = delay[1];
});

// Counters: the number comes from the text the editor typed, e.g. "120+" counts to 120 then adds "+"
document.querySelectorAll('.kit-count').forEach(el => {
  const match = el.textContent.trim().match(/^(\d+)(.*)$/s);
  if (!match) return;
  el.dataset.count = match[1];
  el.dataset.suffix = match[2];
});
