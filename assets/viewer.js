(function () {
  'use strict';
  var FILES = ['data.bin'];
  var $ = function (id) { return document.getElementById(id); };
  var statusEl = $('status'), gallery = $('gallery'), overlay = $('overlay'), reopen = $('reopen'), closeBtn = $('close');

  function show(state, msg) {
    document.body.dataset.state = state;
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  }
  function open() { overlay.hidden = false; reopen.hidden = true; }
  function close() { overlay.hidden = true; reopen.hidden = false; }

  closeBtn.addEventListener('click', close);
  reopen.addEventListener('click', open);
  overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !overlay.hidden) close(); });

  function decodeKey(s) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(s)) return null;
    var bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '=');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.length === 32 ? out : null;
  }

  function mimeOf(b) {
    if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
    if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
    if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
    if (b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
    return 'application/octet-stream';
  }

  async function run() {
    gallery.replaceChildren();
    overlay.hidden = true;
    reopen.hidden = true;
    var frag = location.hash.slice(1);
    if (!frag) return show('nokey', 'This link is missing its key.');
    var raw = decodeKey(frag);
    if (!raw) return show('badkey', 'This link’s key is malformed.');
    if (!window.isSecureContext || !crypto.subtle) return show('unsupported', 'This browser cannot decrypt the photo.');
    show('loading', '');
    try {
      var key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
      raw.fill(0);
      var urls = [];
      for (var i = 0; i < FILES.length; i++) {
        var res = await fetch(FILES[i], { credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw new Error('fetch');
        var buf = new Uint8Array(await res.arrayBuffer());
        var pt = new Uint8Array(await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12)));
        urls.push(URL.createObjectURL(new Blob([pt], { type: mimeOf(pt) })));
      }
      urls.forEach(function (u) {
        var img = document.createElement('img');
        img.src = u; img.alt = ''; img.decoding = 'async';
        gallery.appendChild(img);
      });
      show('ok', '');
      open();
    } catch (e) {
      gallery.replaceChildren();
      show('error', 'Unable to decrypt. Check that the link is complete.');
    }
  }

  window.addEventListener('hashchange', run);
  run();
})();
