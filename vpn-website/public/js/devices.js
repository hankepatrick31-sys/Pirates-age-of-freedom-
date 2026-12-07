'use strict';
// Erzeugt ein WireGuard-Schlüsselpaar (X25519) im Browser. Der private Schlüssel verlässt das Gerät nie.
(function () {
  var form = document.getElementById('gen-form');
  if (!form) return;
  var servers = JSON.parse(document.getElementById('server-data').textContent);
  var b64 = function (bytes) { var s = ''; bytes.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); };

  function showError(msg) {
    var el = form.querySelector('.alert-error') || document.createElement('div');
    el.className = 'alert alert-error';
    el.textContent = msg;
    form.prepend(el);
  }

  async function generateKeyPair() {
    var kp = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
    var pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    var pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
    return { publicKey: b64(pub), privateKey: b64(pkcs8.slice(pkcs8.length - 32)) };
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      var keys;
      try { keys = await generateKeyPair(); }
      catch (err) { throw new Error('Ihr Browser unterstützt die Schlüsselerzeugung (X25519) nicht. Bitte nutzen Sie einen aktuellen Browser oder tragen Sie unten einen eigenen Schlüssel ein.'); }
      var name = form.elements.name.value.trim();
      var server = servers.find(function (s) { return s.h === form.elements.server.value; });
      var res = await fetch('/konto/geraete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': form.dataset.csrf },
        body: JSON.stringify({ name: name, pubkey: keys.publicKey }),
        credentials: 'same-origin'
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || 'Gerät konnte nicht angelegt werden.');
      var conf = [
        '# Nullspur VPN – ' + name + ' – ' + server.c + ', ' + server.city,
        '[Interface]',
        'PrivateKey = ' + keys.privateKey,
        'Address = ' + data.ipv4 + '/32',
        'DNS = 10.64.0.1',
        '',
        '[Peer]',
        'PublicKey = ' + server.k,
        'AllowedIPs = 0.0.0.0/0, ::/0',
        'Endpoint = ' + server.ip + ':' + server.p,
        ''
      ].join('\n');
      var blob = new Blob([conf], { type: 'text/plain' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nullspur-' + server.h + '.conf';
      document.body.appendChild(a); a.click(); a.remove();
      document.getElementById('gen-config').textContent = conf;
      document.getElementById('gen-result').hidden = false;
      form.hidden = true;
      keys = null;
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
    }
  });
})();
