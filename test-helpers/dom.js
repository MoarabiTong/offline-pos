'use strict';

function setValue(win, el, value) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  desc.set.call(el, value);
  el.dispatchEvent(new win.Event('input', { bubbles: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true }));
}

function click(win, el) {
  el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
}

function pressEnter(win, el) {
  el.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
}

/** Lets pending promise chains (Dexie/fake-indexeddb macrotasks, async click handlers) settle. */
function flush(ms = 30) {
  return new Promise((r) => setTimeout(r, ms));
}

async function mount(win, mod) {
  win.document.getElementById('app-view').innerHTML = await mod.render();
  await mod.mount();
}

module.exports = { setValue, click, pressEnter, mount, flush };
