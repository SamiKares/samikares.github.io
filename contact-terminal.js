window.SKPage.register('contact-terminal', scope => {
  'use strict';
  const terminal = document.querySelector('.contact-terminal');
  if (!terminal) return;
  const session = terminal.querySelector('.terminal-session');
  const form = terminal.querySelector('.terminal-command');
  const input = terminal.querySelector('#contact-command');
  const output = terminal.querySelector('.terminal-output');
  const feedback = terminal.querySelector('[data-contact-feedback]');
  const copyButton = terminal.querySelector('[data-copy]');
  const hideButton = terminal.querySelector('[data-hide-contacts]');
  const slots = new Map([...terminal.querySelectorAll('[data-contact-slot]')].map(slot => [slot.dataset.contactSlot, slot]));
  const filenames = { email: 'assets/contact/email.js', phone: 'assets/contact/phone.js' };
  const pending = new Map();
  const history = [];
  let historyIndex = 0;
  let generation = 0;
  const aliases = new Map([
    ['apua', 'help'], ['help', 'help'], ['?', 'help'],
    ['sähköposti', 'email'], ['sahkoposti', 'email'], ['email', 'email'], ['mail', 'email'],
    ['kopioi', 'copy'], ['copy', 'copy'], ['puhelin', 'phone'], ['phone', 'phone'], ['numero', 'phone'],
    ['github', 'github'], ['linkedin', 'linkedin'], ['cv', 'cv'], ['projektit', 'projects'],
    ['tyhjennä', 'clear'], ['tyhjenna', 'clear'], ['clear', 'clear']
  ]);
  function activated(event) {
    return event?.isTrusted && (event.type === 'click' || event.type === 'submit') &&
      (!navigator.userActivation || navigator.userActivation.isActive);
  }
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(text, href, external) {
    const anchor = element('a', text);
    anchor.href = href;
    if (external) { anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'; }
    return anchor;
  }
  function bytes(encoded) {
    return Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  }
  function readPacket(kind, signal) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const finish = value => {
        window.clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        script.onload = script.onerror = null;
        script.remove();
        if (value) resolve(value);
        else reject(new Error('Unavailable contact'));
      };
      const cancel = () => finish(null);
      const timeout = window.setTimeout(cancel, 5000);
      signal.addEventListener('abort', cancel, { once: true });
      script.onload = () => finish(script.dataset.packet);
      script.onerror = cancel;
      script.src = filenames[kind];
      document.head.append(script);
    });
  }
  async function openField(kind, signal) {
    if (!window.crypto?.subtle) throw new Error('Web Crypto unavailable');
    const packet = bytes(await readPacket(kind, signal));
    const key = await crypto.subtle.importKey('raw', bytes('hreMSNu8fxatZaa2NBorfefuhZMK6D4dXjg5jgj8R/A='), 'AES-GCM', false, ['decrypt']);
    const params = { name: 'AES-GCM', iv: packet.subarray(0, 12), additionalData: new TextEncoder().encode('sk:contact:' + kind) };
    const clear = await crypto.subtle.decrypt(params, key, packet.subarray(12));
    const value = new TextDecoder().decode(clear);
    if (!(kind === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/ : /^\+[\d ()-]{6,24}$/).test(value)) throw new Error('Invalid contact');
    return value;
  }
  function reveal(kind, event, focus) {
    const slot = slots.get(kind);
    if (!slot || !activated(event)) return Promise.resolve(null);
    const existing = slot.querySelector('[data-private-value]');
    if (existing) return Promise.resolve(existing);
    if (pending.has(kind)) return pending.get(kind).promise;
    const current = generation;
    const controller = new AbortController();
    const button = slot.querySelector('button');
    slot.setAttribute('aria-busy', 'true');
    const promise = openField(kind, controller.signal).then(value => {
      if (current !== generation || scope.signal.aborted || !terminal.isConnected) return null;
      const href = kind === 'email' ? 'mailto:' + value : 'tel:' + value.replace(/[^\d+]/g, '');
      const anchor = link(value, href);
      anchor.dataset.privateValue = kind;
      anchor.className = 'contact-value';
      slot.append(anchor);
      button.hidden = true;
      if (kind === 'email') copyButton.hidden = false;
      hideButton.hidden = false;
      feedback.textContent = '';
      if (focus) anchor.focus({ preventScroll: true });
      return anchor;
    }).catch(() => {
      if (current === generation) feedback.textContent = 'Tietoa ei voitu avata. Yritä uudelleen tai ota yhteyttä LinkedInissä.';
      return null;
    }).finally(() => {
      if (current === generation) { slot.removeAttribute('aria-busy'); pending.delete(kind); }
    });
    pending.set(kind, { promise, controller });
    return promise;
  }
  function hide() {
    generation++;
    for (const request of pending.values()) request.controller.abort();
    pending.clear();
    for (const slot of slots.values()) {
      slot.querySelector('[data-private-value]')?.remove();
      slot.querySelector('button').hidden = false;
      slot.removeAttribute('aria-busy');
    }
    copyButton.hidden = hideButton.hidden = true;
    feedback.textContent = '';
    input.value = '';
    history.length = historyIndex = 0;
    output.replaceChildren(element('p', 'Kirjoita komento tai valitse apua.', 'terminal-hint'));
  }
  async function copyEmail(event) {
    const current = generation;
    const anchor = await reveal('email', event, false);
    if (!anchor || current !== generation) return false;
    try {
      await navigator.clipboard.writeText(anchor.textContent);
    } catch {
      if (current !== generation) return false;
      const area = element('textarea');
      area.className = 'clipboard-helper';
      area.value = anchor.textContent;
      const focused = document.activeElement;
      terminal.append(area);
      area.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      area.remove();
      focused?.focus({ preventScroll: true });
      if (!copied) { feedback.textContent = 'Valitse näkyvä osoite ja kopioi se.'; return false; }
    }
    if (current !== generation) return false;
    feedback.textContent = 'Sähköpostiosoite kopioitu.';
    return true;
  }
  async function run(value, event) {
    const command = value.trim().toLocaleLowerCase('fi').slice(0, 80);
    if (!command || !activated(event)) return;
    const action = aliases.get(command);
    if (action === 'clear') { hide(); return; }
    history.push(command);
    if (history.length > 20) history.shift();
    historyIndex = history.length;
    input.value = '';
    output.querySelector('.terminal-hint')?.remove();
    const entry = element('div', '', 'terminal-entry');
    const result = element('div', '', 'terminal-result');
    entry.append(element('p', '$ ' + command, 'terminal-echo'), result);
    output.append(entry);
    while (output.childElementCount > 6) output.firstElementChild.remove();
    switch (action) {
      case 'help':
        result.textContent = 'sähköposti · kopioi · puhelin · github · linkedin · cv · projektit · tyhjennä';
        break;
      case 'email':
      case 'phone':
        if (await reveal(action, event, false)) result.textContent = 'Yhteystieto avattu yläpuolelle.';
        break;
      case 'copy':
        if (await copyEmail(event)) result.textContent = 'Osoite kopioitu.';
        break;
      case 'github':
      case 'linkedin': {
        const original = terminal.querySelector('[data-profile="' + action + '"]');
        result.append(link(original.textContent, original.href, true));
        break;
      }
      case 'cv': {
        const download = link('Lataa CV (PDF)', 'assets/documents/sami-karesniemi-cv-20261124.pdf');
        download.download = 'Sami_Karesniemi_CV.pdf';
        result.append(download);
        break;
      }
      case 'projects': result.append(link('Avaa projektit', 'ai.html')); break;
      default: result.textContent = 'Tuntematon komento. Kirjoita apua.';
    }
    output.scrollTop = output.scrollHeight;
  }
  for (const [kind, slot] of slots) slot.querySelector('button').addEventListener('click', event => reveal(kind, event, true));
  hideButton.addEventListener('click', () => { hide(); slots.get('email').querySelector('button').focus(); });
  copyButton.addEventListener('click', copyEmail);
  window.addEventListener('pagehide', hide);
  document.addEventListener('sk:navigation-start', hide);
  scope.cleanup(hide);
  form.addEventListener('submit', event => { event.preventDefault(); run(input.value, event); });
  terminal.querySelectorAll('[data-terminal-command]').forEach(button => {
    button.addEventListener('click', event => run(button.dataset.terminalCommand, event));
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') { input.value = ''; historyIndex = history.length; return; }
    if (!history.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    historyIndex = Math.max(0, Math.min(history.length, historyIndex + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = history[historyIndex] || '';
    input.setSelectionRange(input.value.length, input.value.length);
  });
  session.hidden = false;
});
