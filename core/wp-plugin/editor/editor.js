// Kit Blocks: editor UI. Plain JavaScript on the wp.* globals (no build step), like the rest of the kit.
//
// Every block here is dynamic: it saves only its attributes (render.php prints the markup), so a block can
// never turn "invalid" when its markup changes. Editing happens in the canvas (a panel under the selected
// block), because inside content-locked patterns WordPress hides the sidebar settings of most blocks.
//
// Also adds to every block, as classes the kit themes already understand (see core/wp/wp.js):
//   Animate on scroll (+ delay)  → kit-reveal, kit-reveal-N
//   Count up (paragraph/heading) → kit-count
//   Icon picker                  → swaps kit-icon-NAME on blocks that draw a CSS icon
'use strict';

(() => {
  const { registerBlockType, hasBlockSupport } = wp.blocks;
  const { useBlockProps, RichText, InspectorControls, MediaUpload, MediaUploadCheck } = wp.blockEditor;
  const { PanelBody, TextControl, TextareaControl, ToggleControl, SelectControl, RangeControl, Button } = wp.components;
  const { createElement: el, Fragment, useState } = wp.element;
  const { __ } = wp.i18n;
  const { addFilter } = wp.hooks;
  const { createHigherOrderComponent } = wp.compose;
  const ServerSideRender = wp.serverSideRender;

  const ICONS = (window.kitBlocks && window.kitBlocks.icons) || [];
  const THEME_URIS = (window.kitBlocks && window.kitBlocks.themeUris) || [];
  const noMargin = { __nextHasNoMarginBottom: true };
  const sized = { __next40pxDefaultSize: true };
  const plain = { allowedFormats: [], withoutInteractiveFormatting: true };

  // A box of settings shown under the selected block, inside the canvas
  const panel = (title, ...children) => el('div', { className: 'kit-editor-panel', contentEditable: false }, el('p', { className: 'kit-editor-panel-title' }, title), ...children);

  function IconPicker({ value, onChange }) {
    const [query, setQuery] = useState('');
    const q = query.trim().toLowerCase();
    const names = ICONS.filter(name => !q || name.includes(q));
    return el('div', { className: 'kit-icon-picker' },
      el(TextControl, { ...noMargin, ...sized, label: __('Search icons', 'kit-blocks'), value: query, onChange: setQuery }),
      el('div', { className: 'kit-icon-picker-grid' }, names.map(name => el(Button, {
        key: name,
        className: `kit-icon-picker-item${name === value ? ' is-selected' : ''}`,
        label: name,
        showTooltip: true,
        isPressed: name === value,
        onClick: () => onChange(name),
      }, el('span', { className: `kit-icon-preview kit-icon-${name}`, 'aria-hidden': true })))),
    );
  }

  // --- Logo strip -------------------------------------------------------------------------------------
  // A logo from the Media Library (imageUrl), or one the theme ships (themeImage, a path inside the theme:
  // tried in the theme, then its parent). Without an image that loads, the name shows, as on the site.
  const hasLogo = item => Boolean(item.imageUrl || item.themeImage);
  function LogoPreview({ item }) {
    const sources = item.imageUrl ? [item.imageUrl] : item.themeImage ? THEME_URIS.map(base => base + item.themeImage) : [];
    const [failed, setFailed] = useState(0);
    if (failed >= sources.length) return item.name || __('(no name)', 'kit-blocks');
    return el('img', { src: sources[failed], alt: item.name || '', onError: () => setFailed(failed + 1) });
  }

  registerBlockType('kit/logo-strip', {
    edit({ attributes, setAttributes, isSelected }) {
      const items = attributes.items || [];
      const set = next => setAttributes({ items: next });
      const update = (i, patch) => set(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
      const move = (i, by) => { const next = items.slice(); const [item] = next.splice(i, 1); next.splice(i + by, 0, item); set(next); };
      return el('div', useBlockProps({ className: 'kit-logo-strip-editor' }),
        el('div', { className: 'marquee' }, el('div', { className: 'marquee-track' },
          items.length ? items.map((item, i) => el('span', { key: i, className: `marquee-item${hasLogo(item) ? ' marquee-logo' : ''}` },
            el(LogoPreview, { key: item.imageUrl || item.themeImage || 'name', item }),
          )) : el('span', { className: 'marquee-item' }, __('Add clients below', 'kit-blocks')),
        )),
        isSelected && panel(__('Logos (they scroll on the live site)', 'kit-blocks'),
          items.map((item, i) => el('div', { key: i, className: 'kit-editor-row' },
            el(TextControl, { ...noMargin, ...sized, label: __('Name (also the logo’s alt text)', 'kit-blocks'), value: item.name || '', onChange: name => update(i, { name }) }),
            el(MediaUploadCheck, null, el(MediaUpload, {
              allowedTypes: ['image'],
              value: item.imageId,
              onSelect: media => update(i, { imageId: media.id, imageUrl: media.url, themeImage: undefined }),
              render: ({ open }) => el(Button, { variant: 'secondary', size: 'compact', onClick: open }, hasLogo(item) ? __('Replace logo', 'kit-blocks') : __('Use a logo image', 'kit-blocks')),
            })),
            hasLogo(item) && el(Button, { variant: 'tertiary', size: 'compact', onClick: () => update(i, { imageId: undefined, imageUrl: undefined, themeImage: undefined }) }, __('Text only', 'kit-blocks')),
            el(Button, { icon: 'arrow-left-alt2', size: 'compact', label: __('Move left', 'kit-blocks'), disabled: i === 0, onClick: () => move(i, -1) }),
            el(Button, { icon: 'arrow-right-alt2', size: 'compact', label: __('Move right', 'kit-blocks'), disabled: i === items.length - 1, onClick: () => move(i, 1) }),
            el(Button, { icon: 'trash', size: 'compact', label: __('Remove', 'kit-blocks'), isDestructive: true, onClick: () => set(items.filter((_, j) => j !== i)) }),
          )),
          el(Button, { variant: 'primary', onClick: () => set([...items, { name: __('New client', 'kit-blocks') }]) }, __('Add a client', 'kit-blocks')),
        ),
      );
    },
    save: () => null,
  });

  // --- Pricing switch ---------------------------------------------------------------------------------
  registerBlockType('kit/billing-toggle', {
    edit({ attributes, setAttributes }) {
      const text = (key, props = {}) => el(RichText, { ...plain, tagName: 'span', value: attributes[key], onChange: value => setAttributes({ [key]: value }), ...props });
      return el('div', useBlockProps({ className: 'billing-toggle' }),
        el('span', { className: 'kit-billing-option is-selected' }, text('monthlyLabel', { placeholder: __('Monthly', 'kit-blocks') })),
        el('span', { className: 'kit-billing-option' }, text('annualLabel', { placeholder: __('Yearly', 'kit-blocks') }), text('saveLabel', { className: 'save', placeholder: __('−15%', 'kit-blocks') })),
      );
    },
    save: () => null,
  });

  // --- Price ------------------------------------------------------------------------------------------
  registerBlockType('kit/price', {
    edit({ attributes, setAttributes, isSelected }) {
      const text = (key, props = {}) => el(RichText, { ...plain, tagName: 'span', value: attributes[key], onChange: value => setAttributes({ [key]: value }), ...props });
      const field = (key, label, help) => el(TextControl, { ...noMargin, ...sized, label, help, value: attributes[key] || '', onChange: value => setAttributes({ [key]: value }) });
      return el('div', useBlockProps({ className: 'kit-price-editor' }),
        el('p', { className: 'price' },
          text('monthly', { className: 'price-amount', placeholder: '$49' }),
          text('monthlyPeriod', { className: 'price-period', placeholder: __('/ month', 'kit-blocks') }),
        ),
        isSelected && panel(__('Yearly billing (shown when the Pricing switch is on Yearly)', 'kit-blocks'),
          el('div', { className: 'kit-editor-row' },
            field('annual', __('Yearly price', 'kit-blocks'), __('Empty: same as monthly', 'kit-blocks')),
            field('annualPeriod', __('Yearly label', 'kit-blocks'), __('e.g. / month, billed yearly', 'kit-blocks')),
          ),
        ),
      );
    },
    save: () => null,
  });

  // --- Contact form -----------------------------------------------------------------------------------
  const lines = value => (value || []).join('\n');
  registerBlockType('kit/contact-form', {
    edit({ attributes, setAttributes, isSelected }) {
      const field = (key, label) => el(TextControl, { ...noMargin, ...sized, label, value: attributes[key] || '', onChange: value => setAttributes({ [key]: value }) });
      const toggle = (key, label) => el(ToggleControl, { ...noMargin, label, checked: Boolean(attributes[key]), onChange: value => setAttributes({ [key]: value }) });
      const list = (key, label, help) => el(TextareaControl, { ...noMargin, label, help, rows: 4, value: lines(attributes[key]), onChange: value => setAttributes({ [key]: value.split('\n') }) });
      return el('div', useBlockProps({ className: 'kit-contact-form-editor' }),
        el('div', { className: 'kit-ssr' },el(ServerSideRender, { block: 'kit/contact-form', attributes, skipBlockSupportAttributes: true })),
        isSelected && panel(__('Contact form', 'kit-blocks'),
          el('p', { className: 'kit-editor-help' }, __('Messages go to the address under Settings → General → Contact form email.', 'kit-blocks')),
          el('div', { className: 'kit-editor-row' }, toggle('showCompany', __('Ask for a company', 'kit-blocks')), toggle('showPhone', __('Ask for a phone number', 'kit-blocks'))),
          el('div', { className: 'kit-editor-row' },
            list('topics', __('Topics (one per line)', 'kit-blocks'), __('Empty: no topic field', 'kit-blocks')),
            list('budgets', __('Budgets (one per line)', 'kit-blocks'), __('Empty: no budget field', 'kit-blocks')),
          ),
          el('div', { className: 'kit-editor-row' }, field('topicLabel', __('Topic label', 'kit-blocks')), field('messageLabel', __('Message label', 'kit-blocks')), field('buttonLabel', __('Button text', 'kit-blocks'))),
          el(TextareaControl, { ...noMargin, rows: 2, label: __('Note under the button', 'kit-blocks'), help: __('Links allowed, e.g. <a href="/privacy">privacy policy</a>', 'kit-blocks'), value: attributes.note || '', onChange: note => setAttributes({ note }) }),
        ),
      );
    },
    save: () => null,
  });

  // --- Icon -------------------------------------------------------------------------------------------
  registerBlockType('kit/icon', {
    edit({ attributes, setAttributes, isSelected }) {
      return el('span', useBlockProps({ className: 'kit-icon-block' }),
        el('span', { className: `kit-icon-preview kit-icon-${attributes.icon}`, style: { '--kit-icon-size': `${attributes.size}px` }, 'aria-hidden': true }),
        isSelected && panel(__('Icon', 'kit-blocks'),
          el(RangeControl, { ...noMargin, ...sized, label: __('Size (px)', 'kit-blocks'), min: 12, max: 96, value: attributes.size, onChange: size => setAttributes({ size: size || 24 }) }),
          el(IconPicker, { value: attributes.icon, onChange: icon => setAttributes({ icon }) }),
        ),
      );
    },
    save: () => null,
  });

  // --- Options on every block: animate on scroll, count up, icon picker ---------------------------------
  const COUNTABLE = new Set(['core/paragraph', 'core/heading']);
  const isRevealDelay = c => /^kit-reveal-\d$/.test(c);
  const isIconName = c => /^kit-icon-/.test(c) && !/^kit-icon-(s\d+|before|after|list)$/.test(c);

  addFilter('editor.BlockEdit', 'kit-blocks/options', createHigherOrderComponent(BlockEdit => props => {
    if (!props.isSelected || !hasBlockSupport(props.name, 'customClassName', true)) return el(BlockEdit, props);
    const list = (props.attributes.className || '').split(/\s+/).filter(Boolean);
    const set = next => props.setAttributes({ className: next.length ? next.join(' ') : undefined });
    const reveal = list.includes('kit-reveal');
    const delay = (list.find(isRevealDelay) || 'kit-reveal-0').slice(-1);
    const count = list.includes('kit-count');
    const icon = list.find(isIconName);
    return el(Fragment, null,
      el(BlockEdit, props),
      el(InspectorControls, null,
        el(PanelBody, { title: __('Animation', 'kit-blocks'), initialOpen: reveal || count },
          el(ToggleControl, {
            ...noMargin,
            label: __('Animate on scroll', 'kit-blocks'),
            help: __('Fades up once as it scrolls into view (not for visitors who prefer reduced motion).', 'kit-blocks'),
            checked: reveal,
            onChange: on => set(on ? [...list, 'kit-reveal'] : list.filter(c => c !== 'kit-reveal' && !isRevealDelay(c))),
          }),
          reveal && el(SelectControl, {
            ...noMargin,
            ...sized,
            label: __('Delay', 'kit-blocks'),
            value: delay,
            options: [['0', __('None', 'kit-blocks')], ['1', '0.1 s'], ['2', '0.2 s'], ['3', '0.3 s']].map(([value, label]) => ({ value, label })),
            onChange: value => set([...list.filter(c => !isRevealDelay(c)), ...(value !== '0' ? [`kit-reveal-${value}`] : [])]),
          }),
          COUNTABLE.has(props.name) && el(ToggleControl, {
            ...noMargin,
            label: __('Count up', 'kit-blocks'),
            help: __('The number at the start of the text counts up from 0 when it scrolls into view, e.g. “120+”.', 'kit-blocks'),
            checked: count,
            onChange: on => set(on ? [...list, 'kit-count'] : list.filter(c => c !== 'kit-count')),
          }),
        ),
        icon && el(PanelBody, { title: __('Icon', 'kit-blocks') },
          el(IconPicker, { value: icon.slice('kit-icon-'.length), onChange: name => set(list.map(c => (c === icon ? `kit-icon-${name}` : c))) }),
        ),
      ),
    );
  }, 'withKitOptions'));
})();
