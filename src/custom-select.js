'use strict';
/* Nemo custom dropdowns (v1.1.1, Ahmed screenshot): native <select>
   popups on Windows Electron render white with our white option text
   — invisible until hover. Every select is enhanced into a dark
   button + listbox popup whose colors we fully control: option text
   clearly visible normally, hover changes bg/color, selected stays
   blue. The native select stays in the DOM (hidden) as the value
   holder so all existing code/events keep working unchanged. */
(function () {
  if (typeof document === 'undefined') return;
  let openState = null;

  function closeOpen() {
    if (!openState) return;
    openState.popup.remove();
    openState.button.setAttribute('aria-expanded', 'false');
    openState = null;
  }

  function syncButton(select, button) {
    const opt = select.options[select.selectedIndex];
    const label = button.querySelector('.nemo-select-label');
    if (label) label.textContent = opt ? opt.textContent : '';
    button.disabled = select.disabled;
    button.title = select.title || '';
    const aria = select.getAttribute('aria-label');
    if (aria) button.setAttribute('aria-label', aria);
  }

  function choose(select, button, index) {
    if (index < 0 || index >= select.options.length) return;
    if (select.options[index].disabled) return;
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    syncButton(select, button);
    closeOpen();
    button.focus();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function openPopup(select, button) {
    syncButton(select, button); // programmatic .value= fires no event
    if (openState && openState.select === select) { closeOpen(); return; }
    closeOpen();
    const popup = document.createElement('div');
    popup.className = 'nemo-select-popup';
    popup.setAttribute('role', 'listbox');
    popup.dir = document.documentElement.dir || 'ltr';
    let active = Math.max(0, select.selectedIndex);
    const items = [];
    Array.from(select.options).forEach((opt, i) => {
      const item = document.createElement('div');
      item.className = 'nemo-select-option'
        + (i === select.selectedIndex ? ' selected' : '')
        + (opt.disabled ? ' disabled' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === select.selectedIndex));
      item.textContent = opt.textContent;
      item.addEventListener('mouseenter', () => setActive(i));
      item.addEventListener('click', () => choose(select, button, i));
      popup.appendChild(item);
      items.push(item);
    });
    function setActive(i) {
      active = i;
      items.forEach((el, j) => el.classList.toggle('active', j === i));
      if (items[i]) items[i].scrollIntoView({ block: 'nearest' });
    }
    document.body.appendChild(popup);
    /* Position under the button, flipping above when space is tight;
       width at least the button's, capped to the window. */
    const r = button.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 180), window.innerWidth - 16);
    popup.style.width = width + 'px';
    let left = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
    left = Math.min(Math.max(8, left), window.innerWidth - width - 8);
    popup.style.left = left + 'px';
    const below = window.innerHeight - r.bottom - 10;
    const above = r.top - 10;
    if (below >= 140 || below >= above) {
      popup.style.top = (r.bottom + 6) + 'px';
      popup.style.maxHeight = Math.max(120, below) + 'px';
    } else {
      popup.style.maxHeight = Math.max(120, above) + 'px';
      popup.style.top = Math.max(8, r.top - 6 - Math.min(popup.scrollHeight, above)) + 'px';
    }
    button.setAttribute('aria-expanded', 'true');
    openState = { select, button, popup, setActive, getActive: () => active, items };
    setActive(active);
  }

  function enhance(select) {
    if (select.dataset.nemoEnhanced) return;
    select.dataset.nemoEnhanced = '1';
    const wrap = document.createElement('span');
    wrap.className = 'nemo-select-wrap';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nemo-select-btn';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    if (select.id) button.dataset.forSelect = select.id;
    button.innerHTML = '<span class="nemo-select-label"></span>'
      + '<svg class="nemo-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    wrap.appendChild(button);
    select.classList.add('nemo-select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    syncButton(select, button);
    button.addEventListener('click', () => openPopup(select, button));
    button.addEventListener('keydown', (e) => {
      const open = openState && openState.select === select;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) { openPopup(select, button); return; }
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        let i = openState.getActive() + dir;
        while (i >= 0 && i < select.options.length && select.options[i].disabled) i += dir;
        if (i >= 0 && i < select.options.length) openState.setActive(i);
      } else if (open && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        choose(select, button, openState.getActive());
      } else if (open && e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        closeOpen(); button.focus();
      } else if (open && e.key === 'Home') {
        e.preventDefault(); openState.setActive(0);
      } else if (open && e.key === 'End') {
        e.preventDefault(); openState.setActive(select.options.length - 1);
      }
    });
    select.addEventListener('change', () => syncButton(select, button));
    /* Options/labels are rebuilt dynamically (languages, curricula,
       voices): keep the button label in sync. */
    new MutationObserver(() => syncButton(select, button))
      .observe(select, { childList: true, subtree: true, characterData: true, attributes: true });
    select._nemoSyncButton = () => syncButton(select, button);
  }

  function enhanceAll(root) {
    (root || document).querySelectorAll('select:not([data-nemo-enhanced])')
      .forEach(enhance);
  }
  document.addEventListener('click', (e) => {
    if (openState && !openState.popup.contains(e.target)
      && !openState.button.contains(e.target)) closeOpen();
  }, true);
  window.addEventListener('resize', closeOpen);
  document.addEventListener('scroll', (e) => {
    if (openState && !openState.popup.contains(e.target)) closeOpen();
  }, true);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => enhanceAll());
  } else enhanceAll();
  new MutationObserver(() => enhanceAll())
    .observe(document.documentElement, { childList: true, subtree: true });
  /* Programmatic value changes (settings reopen/import) fire no
     event/mutation: cheap periodic label sync for ~15 selects. */
  setInterval(() => {
    document.querySelectorAll('select[data-nemo-enhanced]').forEach((sel) => {
      if (sel._nemoSyncButton) sel._nemoSyncButton();
    });
  }, 600);
  window.NemoCustomSelect = { enhanceAll, closeOpen };
})();
