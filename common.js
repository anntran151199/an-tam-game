/* an tâm · game đoán tên bài — phần dùng chung cho màn hình An và điện thoại khách */
const AT = (() => {
  const BROKERS = [
    { id: 'emqx', name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
    { id: 'hive', name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  ];
  const te = new TextEncoder(), td = new TextDecoder();
  const hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
  const rand = n => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(''); };

  function brokerUrl(i) {
    const q = new URLSearchParams(location.search).get('broker');
    return q || (BROKERS[i] || BROKERS[0]).url;
  }

  async function room(secret) {
    const topic = 'antam1/' + hex((await sha('topic:' + secret)).slice(0, 10));
    const raw = await sha('key:' + secret);
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { topic, key };
  }
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
  }
  async function unseal(key, buf) {
    const u = new Uint8Array(buf);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
    return JSON.parse(td.decode(pt));
  }
  // giải mã dữ liệu bài hát (chỉ màn hình An cần)
  async function unlockSongs(pass, pkg) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(pkg.s), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(pkg.i) }, key, unb64(pkg.c));
    return JSON.parse(td.decode(pt));
  }

  function connect(url, onStatus) {
    const c = mqtt.connect(url, { clientId: 'at_' + rand(10), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 8000, clean: true, protocolVersion: 4 });
    c.on('connect', () => onStatus('on'));
    c.on('reconnect', () => onStatus('re'));
    c.on('offline', () => onStatus('off'));
    c.on('close', () => onStatus('off'));
    c.on('error', () => onStatus('off'));
    return c;
  }

  // chấm gần đúng: bỏ dấu, bỏ hoa thường, bỏ dấu câu, cho sai vài chữ cái
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const q = [i];
      for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = q;
    }
    return p[n];
  }
  function isRight(ans, title) {
    const a = norm(ans).replace(/ /g, ''), t = norm(title).replace(/ /g, '');
    if (!a) return false;
    if (a === t) return true;
    const tol = t.length >= 14 ? 3 : t.length >= 8 ? 2 : t.length >= 5 ? 1 : 0;
    return lev(a, t) <= tol;
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // nhiều từ: mỗi cụm chữ bị che là một gạch (không lộ số chữ cái); một từ: mỗi chữ cái một gạch
  function maskHTML(mask) {
    const words = String(mask || '').split(/\s+/).filter(Boolean), one = words.length === 1;
    return words.map(w => {
      const parts = one ? [...w] : (w.match(/_+|[^_]+/g) || []);
      return '<span class="w">' + parts.map(x => x[0] === '_' ? '<span class="b' + (one ? ' one' : '') + '"></span>' : '<span class="k">' + esc(x) + '</span>').join('') + '</span>';
    }).join('');
  }
  function maskHint(mask) { const n = String(mask || '').split(/\s+/).filter(Boolean).length; return n === 1 ? 'tên bài chỉ có 1 từ, ' + [...mask.trim()].length + ' chữ cái' : 'tên bài có ' + n + ' từ'; }
  function lyricsHTML(txt) {
    if (!txt) return '<p><em>bài này chưa có lời, nghe An hát nha</em></p>';
    return txt.split(/\n\s*\n/).map(st => {
      const ch = st.startsWith('*');
      return '<p' + (ch ? ' class="ch"' : '') + '>' + st.replace(/^\*/, '').split('\n').map(esc).join('<br>') + '</p>';
    }).join('');
  }
  const CHAMBERS = [null, 'ngăn 1 · tâm tư', 'ngăn 2 · tâm tình', 'ngăn 3 · tâm sự', 'ngăn 4 · tâm an'];
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  return { BROKERS, brokerUrl, room, seal, unseal, unlockSongs, connect, norm, isRight, esc, maskHTML, maskHint, lyricsHTML, CHAMBERS, rand, store, b64, unb64 };
})();
