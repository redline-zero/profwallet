// ProfWallet (iOS/Capacitor): ключи, сейф, балансы и отправка. Тот же API, что был у Python-версии.
import { Preferences } from '@capacitor/preferences';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { ripemd160 } from '@noble/hashes/ripemd160';
import { keccak_256 } from '@noble/hashes/sha3';
import { hmac } from '@noble/hashes/hmac';
import { bytesToHex as hex, hexToBytes, concatBytes, utf8ToBytes } from '@noble/hashes/utils';
import { secp256k1 } from '@noble/curves/secp256k1';
import { ed25519 } from '@noble/curves/ed25519';
import { HDKey } from '@scure/bip32';
import * as bip39 from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { base58, createBase58check } from '@scure/base';
import * as btc from '@scure/btc-signer';
import { JsonRpcProvider, Wallet, isAddress, computeAddress, parseEther, formatEther } from 'ethers';
import { WalletContractV4, Address, beginCell, internal, external, storeMessage, toNano, SendMode } from '@ton/ton';
import { keyPairFromSeed } from '@ton/crypto';
import qrcode from 'qrcode-generator';

window.qrcode = qrcode;
const T = new TextEncoder();
const b58c = createBase58check(sha256);
const hash160 = (b) => ripemd160(sha256(b));
const H = 0x80000000;
const SOL = 'https://api.mainnet-beta.solana.com';
const NOT_MASTER = 'EQAvlWFDxGF2lXm67y4yzC17wYKD9A0guwPkMs1gOsM__NOT';
const CG = { BTC: 'bitcoin', ETH: 'ethereum', BNB: 'binancecoin', TRX: 'tron', TON: 'the-open-network', NOT: 'notcoin', SOL: 'solana' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- сеть ----------
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + u.split('/')[2]); return r.json(); };
const post = async (u, b) => (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof b === 'string' ? b : JSON.stringify(b) })).json();
const rpc = async (u, m, p) => { const d = await post(u, { jsonrpc: '2.0', id: 1, method: m, params: p }); if (d.error) throw new Error(d.error.message || JSON.stringify(d.error)); return d.result; };
const jsonBig = (o) => JSON.stringify(o, (k, v) => (typeof v === 'bigint' ? `__BIG__${v}__` : v)).replace(/"__BIG__(\d+)__"/g, '$1');
const sortKeys = (o) => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o;
// как Python json.dumps(sort_keys=True, separators=(",",":")) с ensure_ascii
const pyJson = (o) => JSON.stringify(sortKeys(o)).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const toUnits = (s, d) => {
  const [i, f = ''] = String(s).trim().replace(',', '.').split('.');
  if (!/^\d+$/.test(i || '0') || !/^\d*$/.test(f) || f.length > d) throw new Error('Неверная сумма');
  return BigInt(i || '0') * 10n ** BigInt(d) + BigInt(f.padEnd(d, '0') || '0');
};
const pbvar = (n) => { const o = []; n = BigInt(n); do { let b = Number(n & 0x7fn); n >>= 7n; if (n) b |= 0x80; o.push(b); } while (n); return Uint8Array.from(o); };

// ---------- хранилище и сейф (PBKDF2-SHA256 100k + AES-256-GCM) ----------
const st = { get: async (k) => (await Preferences.get({ key: k })).value, set: (k, v) => Preferences.set({ key: k, value: v }) };
const kdf = async (pw, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
  await crypto.subtle.importKey('raw', T.encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
async function enc(obj, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kdf(pw, salt), T.encode(JSON.stringify(obj))));
  return JSON.stringify({ v: 1, s: hex(salt), i: hex(iv), c: hex(ct) });
}
async function dec(blob, pw) {
  const b = JSON.parse(blob);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(b.i) }, await kdf(pw, hexToBytes(b.s)), hexToBytes(b.c));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { throw new Error('Неверный пароль или данные повреждены'); }
}

// ---------- ключи и адреса ----------
function slip10(seed, path) {
  let I = hmac(sha512, utf8ToBytes('ed25519 seed'), seed), k = I.slice(0, 32), c = I.slice(32);
  for (const p of path) {
    const d = new Uint8Array(37); d.set(k, 1); new DataView(d.buffer).setUint32(33, (p | H) >>> 0);
    I = hmac(sha512, c, d); k = I.slice(0, 32); c = I.slice(32);
  }
  return k;
}
const KC = new Map();
function keys(w) {
  const id = w.kind + w.secret;
  if (KC.has(id)) return KC.get(id);
  let r;
  if (w.kind === 'seed') {
    const seed = bip39.mnemonicToSeedSync(w.secret), root = HDKey.fromMasterSeed(seed);
    const s = (c) => root.derive(`m/44'/${c}'/0'/0/0`).privateKey;
    r = { sec: { LBC: s(9999), BTC: s(0), ETH: s(60), TRX: s(195) }, ed: { TON: slip10(seed, [44, 607, 0]), SOL: slip10(seed, [44, 501, 0, 0]) } };
  } else {
    const k = hexToBytes(w.secret);
    r = { sec: { LBC: k, BTC: k, ETH: k, TRX: k }, ed: { TON: k, SOL: k } };
  }
  KC.set(id, r);
  return r;
}
const tonWallet = (seed) => WalletContractV4.create({ workchain: 0, publicKey: Buffer.from(ed25519.getPublicKey(seed)) });
function watchMap(a) {
  if (a.startsWith('LBC1')) return { LBC: a };
  if (a.startsWith('0x') && a.length === 42) return { ETH: a, BNB: a };
  if (a[0] === 'T' && a.length === 34) return { TRX: a };
  if (/^(UQ|EQ)/.test(a)) return { TON: a, NOT: a };
  if (/^(bc1|1|3)/.test(a)) return { BTC: a };
  return { SOL: a };
}
function addresses(w) {
  if (w.kind === 'watch') return watchMap(w.secret);
  const { sec, ed } = keys(w);
  const pc = (a) => secp256k1.getPublicKey(sec[a], true), pu = (a) => secp256k1.getPublicKey(sec[a], false);
  const o = { LBC: 'LBC1' + hex(hash160(pc('LBC'))).slice(0, 34), BTC: b58c.encode(concatBytes(Uint8Array.of(0), hash160(pc('BTC')))) };
  o.ETH = o.BNB = computeAddress('0x' + hex(sec.ETH));
  o.TRX = b58c.encode(concatBytes(Uint8Array.of(0x41), keccak_256(pu('TRX').slice(1)).slice(-20)));
  o.SOL = base58.encode(ed25519.getPublicKey(ed.SOL));
  try { o.TON = o.NOT = tonWallet(ed.TON).address.toString({ urlSafe: true, bounceable: false, testOnly: false }); } catch (e) { console.error('TON', e); }
  return o;
}
function classify(v) {
  v = v.trim().toLowerCase().split(/\s+/).join(' ');
  if (/^(0x)?[0-9a-f]{64}$/.test(v)) return ['key', v.replace(/^0x/, '')];
  if (bip39.validateMnemonic(v, wordlist)) return ['seed', v];
  throw new Error('Это не 12-словная сид-фраза и не 64-символьный HEX-ключ');
}

// ---------- балансы ----------
let PF = null;
const prefs = async () => (PF ??= JSON.parse((await st.get('prefs')) || '{}'));
const nodeUrl = async () => ((await prefs()).node || 'http://127.0.0.1:8545').replace(/\/$/, '');
const FETCH = {
  LBC: async (a) => (await get(`${await nodeUrl()}/balance?address=${a}`)).balance,
  BTC: async (a) => { let r; try { r = await get(`https://mempool.space/api/address/${a}`); } catch { r = await get(`https://blockstream.info/api/address/${a}`); } const s = r.chain_stats, m = r.mempool_stats; return (s.funded_txo_sum - s.spent_txo_sum + m.funded_txo_sum - m.spent_txo_sum) / 1e8; },
  ETH: async (a) => Number(BigInt(await rpc('https://ethereum-rpc.publicnode.com', 'eth_getBalance', [a, 'latest']))) / 1e18,
  BNB: async (a) => Number(BigInt(await rpc('https://bsc-dataseed.binance.org', 'eth_getBalance', [a, 'latest']))) / 1e18,
  TRX: async (a) => { const d = (await get(`https://api.trongrid.io/v1/accounts/${a}`)).data; return d && d[0] ? (d[0].balance || 0) / 1e6 : 0; },
  TON: async (a) => Number((await get(`https://toncenter.com/api/v2/getAddressBalance?address=${a}`)).result) / 1e9,
  NOT: async (a) => { const j = (await get(`https://toncenter.com/api/v3/jetton/wallets?owner_address=${a}&jetton_address=${NOT_MASTER}&limit=1`)).jetton_wallets || []; return j.length ? Number(j[0].balance) / 1e9 : 0; },
  SOL: async (a) => (await rpc(SOL, 'getBalance', [a])).value / 1e9,
};
const safe = async (f, ...a) => { try { return await f(...a); } catch { return null; } };

// ---------- отправка ----------
async function nodeTx(w, typ, to, units, data = {}) {
  if (w.kind === 'watch') throw new Error('Режим просмотра: отправка недоступна');
  const priv = keys(w).sec.LBC, pub = secp256k1.getPublicKey(priv, true), frm = 'LBC1' + hex(hash160(pub)).slice(0, 34);
  const base = await nodeUrl(), r = await get(`${base}/nonce?address=${frm}`), n = r.nonce + 1;
  const msg = `${typ}:${frm}:${to}:${units}:${n}:${r.chain_id}:${hex(sha256(T.encode(pyJson(data))))}`;
  const sig = secp256k1.sign(sha256(T.encode(msg)), priv).toCompactRawBytes();
  const res = await (await fetch(`${base}/tx`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: jsonBig({ type: typ, from: frm, to, amount: units, nonce: n, data, pub_key: hex(pub), sig: hex(sig) }) })).json();
  if (!res.ok) throw new Error(res.error || 'Узел отклонил транзакцию');
  return res;
}
const EVM = { ETH: ['https://ethereum-rpc.publicnode.com', 1], BNB: ['https://bsc-dataseed.binance.org', 56] };
async function prepEvm(sym, key, frm, to, amt) {
  if (!isAddress(to)) throw new Error('Неверный адрес (нужен 0x… с верной контрольной суммой)');
  const [url, cid] = EVM[sym], prov = new JsonRpcProvider(url, cid, { staticNetwork: true }), w = new Wallet('0x' + hex(key), prov);
  const value = parseEther(String(amt)), fd = await prov.getFeeData();
  const gas = await prov.estimateGas({ from: frm, to, value }).catch(() => 21000n);
  const fee = gas * (fd.maxFeePerGas ?? fd.gasPrice ?? 0n);
  if ((await prov.getBalance(frm)) < value + fee) throw new Error(`Недостаточно средств: нужно ${formatEther(value + fee)} ${sym} с комиссией`);
  return [`≈ ${Number(formatEther(fee)).toFixed(6)} ${sym}`, async () => (await w.sendTransaction({ to, value, gasLimit: gas })).hash];
}
async function prepBtc(key, frm, to, amt) {
  const sats = toUnits(amt, 8);
  btc.Address(btc.NETWORK).decode(to); // бросит ошибку для неверного адреса
  let rate = 10; try { rate = (await get('https://mempool.space/api/v1/fees/recommended')).halfHourFee; } catch { /* ставка по умолчанию */ }
  const utxos = (await get(`https://mempool.space/api/address/${frm}/utxo`)).sort((a, b) => b.value - a.value);
  const sel = []; let tot = 0n, fee = 0n, ok = false;
  for (const u of utxos) { sel.push(u); tot += BigInt(u.value); fee = BigInt(rate * (10 + 148 * sel.length + 68)); if (tot >= sats + fee) { ok = true; break; } }
  if (!ok) throw new Error('Недостаточно средств с учётом комиссии');
  let change = tot - sats - fee; if (change < 546n) { fee += change; change = 0n; }
  return [`≈ ${(Number(fee) / 1e8).toFixed(8)} BTC (${rate} сат/vB)`, async () => {
    const tx = new btc.Transaction();
    for (const u of sel) {
      const raw = await (await fetch(`https://mempool.space/api/tx/${u.txid}/hex`)).text();
      tx.addInput({ txid: u.txid, index: u.vout, nonWitnessUtxo: hexToBytes(raw.trim()) });
    }
    tx.addOutputAddress(to, sats, btc.NETWORK);
    if (change > 0n) tx.addOutputAddress(frm, change, btc.NETWORK);
    tx.sign(key); tx.finalize();
    const r = await fetch('https://mempool.space/api/tx', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: tx.hex });
    const t = await r.text(); if (!r.ok) throw new Error(t); return t.trim();
  }];
}
async function prepTrx(key, frm, to, amt) {
  const d = b58c.decode(to); if (d.length !== 21 || d[0] !== 0x41) throw new Error('Неверный TRON-адрес');
  const sun = toUnits(amt, 6);
  const tx = await post('https://api.trongrid.io/wallet/createtransaction', { owner_address: frm, to_address: to, amount: Number(sun), visible: true });
  if (!tx.txID) throw new Error(tx.Error || JSON.stringify(tx));
  const raw = hexToBytes(tx.raw_data_hex), rh = hex(raw);
  if (hex(sha256(raw)) !== tx.txID || !rh.includes(hex(d)) || !rh.includes('18' + hex(pbvar(sun)))) throw new Error('Ответ сервера не прошёл проверку, отправка отменена');
  return ['до 1 TRX (bandwidth / активация адреса)', async () => {
    const sg = secp256k1.sign(hexToBytes(tx.txID), key);
    tx.signature = [hex(concatBytes(sg.toCompactRawBytes(), Uint8Array.of(sg.recovery)))];
    const res = await post('https://api.trongrid.io/wallet/broadcasttransaction', tx);
    if (!res.result) throw new Error(res.message || JSON.stringify(res)); return tx.txID;
  }];
}
async function prepSol(seed, frm, to, amt) {
  const dst = base58.decode(to); if (dst.length !== 32) throw new Error('Неверный Solana-адрес');
  const lam = toUnits(amt, 9), src = ed25519.getPublicKey(seed);
  const bh = base58.decode((await rpc(SOL, 'getLatestBlockhash', [{ commitment: 'finalized' }])).value.blockhash);
  const data = new Uint8Array(12), dv = new DataView(data.buffer); dv.setUint32(0, 2, true); dv.setBigUint64(4, lam, true);
  const msg = concatBytes(Uint8Array.of(1, 0, 1, 3), src, dst, new Uint8Array(32), bh, Uint8Array.of(1, 2, 2, 0, 1, 12), data);
  return ['≈ 0.000005 SOL', async () => rpc(SOL, 'sendTransaction', [Buffer.from(concatBytes(Uint8Array.of(1), ed25519.sign(msg, seed), msg)).toString('base64'), { encoding: 'base64' }])];
}
async function prepTon(seed, frm, to, amt, jetton) {
  const dest = Address.parse(to); let bounce = false; try { bounce = Address.parseFriendly(to).isBounceable; } catch { /* raw */ }
  const kp = keyPairFromSeed(Buffer.from(seed)), w = tonWallet(seed);
  const seqno = ((await get(`https://toncenter.com/api/v2/getWalletInformation?address=${frm}`)).result || {}).seqno || 0;
  const tonBal = (await safe(FETCH.TON, frm)) || 0;
  let messages, fee;
  if (jetton) {
    if (tonBal < 0.06) throw new Error('Для комиссии нужно хотя бы 0.06 TON');
    const jw = (await get(`https://toncenter.com/api/v3/jetton/wallets?owner_address=${frm}&jetton_address=${NOT_MASTER}&limit=1`)).jetton_wallets || [];
    if (!jw.length) throw new Error('На адресе нет NOT');
    const body = beginCell().storeUint(0xf8a7ea5, 32).storeUint(0, 64).storeCoins(toUnits(amt, 9)).storeAddress(dest).storeAddress(Address.parse(frm)).storeBit(0).storeCoins(1n).storeBit(0).endCell();
    messages = [internal({ to: Address.parse(jw[0].address), value: toNano('0.05'), bounce: true, body })]; fee = '≈ 0.05 TON (излишек вернётся)';
  } else {
    if (tonBal < Number(amt) + 0.01) throw new Error('Недостаточно TON с учётом комиссии');
    messages = [internal({ to: dest, value: toNano(String(amt)), bounce })]; fee = '≈ 0.005–0.01 TON';
  }
  return [fee, async () => {
    const body = w.createTransfer({ seqno, secretKey: Buffer.from(kp.secretKey), sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS, messages });
    const boc = beginCell().store(storeMessage(external({ to: w.address, init: seqno === 0 ? w.init : undefined, body }))).endCell().toBoc().toString('base64');
    const r = await post('https://toncenter.com/api/v2/sendBoc', { boc });
    if (!r.ok) throw new Error(r.error || JSON.stringify(r)); return 'отправлено в сеть (подтверждение ~10–30 с)';
  }];
}

// ---------- API для интерфейса ----------
let V = null, PW = null, PEND = null;
const W = () => V.wallets[V.active];
const save = async () => st.set('vault', await enc(V, PW));
const ok = async (f) => { try { return (await f()) ?? { ok: true }; } catch (e) { return { ok: false, error: e.message || String(e) }; } };

window.API = {
  prefs: async () => ({ ...(await prefs()) }),
  set_pref: async (k, v) => { if (['theme', 'fiat', 'node'].includes(k)) { (await prefs())[k] = v; await st.set('prefs', JSON.stringify(PF)); } return { ok: true }; },
  state: async () => ({ exists: !!(await st.get('vault')), unlocked: !!V }),
  new_mnemonic: async () => bip39.generateMnemonic(wordlist, 128),
  create_vault: (pw, secret, name) => ok(async () => {
    if (pw.length < 8) throw new Error('Пароль: минимум 8 символов');
    const [kind, sec] = classify(secret); V = { wallets: [{ name: name || 'Кошелёк 1', kind, secret: sec }], active: 0 }; PW = pw; await save();
  }),
  unlock: (pw) => ok(async () => { V = await dec(await st.get('vault'), pw); PW = pw; }),
  lock: async () => { V = PW = PEND = null; KC.clear(); return { ok: true }; },
  wallets: async () => V.wallets.map((w, i) => ({ name: w.name, kind: w.kind, active: i === V.active })),
  add_wallet: (mode, value, name) => ok(async () => {
    const [kind, sec] = mode === 'watch' ? ['watch', value.trim()] : classify(value);
    if (mode === 'watch' && sec.length < 20) throw new Error('Введите корректный адрес');
    V.wallets.push({ name: name || `Кошелёк ${V.wallets.length + 1}`, kind, secret: sec }); V.active = V.wallets.length - 1; await save();
  }),
  switch: async (i) => { V.active = +i; await save(); return { ok: true }; },
  remove_wallet: (pw) => ok(async () => {
    if (pw !== PW) throw new Error('Неверный пароль');
    if (V.wallets.length < 2) throw new Error('Нельзя удалить последний кошелёк');
    V.wallets.splice(V.active, 1); V.active = 0; await save();
  }),
  reveal: async (pw) => (pw !== PW ? { ok: false, error: 'Неверный пароль' } : { ok: true, kind: W().kind, secret: W().secret }),
  assets: async () => addresses(W()),
  refresh: async () => {
    const a = addresses(W()), bal = {};
    const ton = (async () => { for (const s of ['TON', 'NOT']) if (a[s]) { bal[s] = await safe(FETCH[s], a[s]); await sleep(1100); } })();
    await Promise.all([ton, ...Object.keys(a).filter((s) => s !== 'TON' && s !== 'NOT').map(async (s) => { bal[s] = await safe(FETCH[s], a[s]); }),
      (async () => { })()]);
    let px = {}; try { const r = await get('https://api.coingecko.com/api/v3/simple/price?ids=' + Object.values(CG).join(',') + '&vs_currencies=usd,eur,rub'); for (const [s, i] of Object.entries(CG)) px[s] = r[i] || {}; } catch { /* без цен */ }
    return { balances: bal, prices: px };
  },
  history: () => ok(async () => { const a = addresses(W()).LBC; return { ok: true, items: a ? (await get(`${await nodeUrl()}/history?address=${a}`)).history : [] }; }),
  node_info: () => ok(async () => { const b = await nodeUrl(); return { ok: true, info: await get(`${b}/info`), contracts: await get(`${b}/contracts`) }; }),
  prepare: (asset, to, amount) => { PEND = null; return ok(async () => {
    const w = W(); if (w.kind === 'watch') throw new Error('Режим просмотра: отправка недоступна');
    const amt = String(amount).trim().replace(',', '.'), t = to.trim();
    if (!(Number(amt) > 0)) throw new Error('Введите сумму больше нуля');
    const addr = addresses(w)[asset]; if (!addr) throw new Error('Адрес этого актива недоступен');
    if (t === addr) throw new Error('Нельзя отправить на собственный адрес');
    const { sec, ed } = keys(w), bal = await FETCH[asset](addr);
    if (Number(amt) > bal) throw new Error(`Недостаточно средств: доступно ${bal} ${asset}`);
    let r;
    if (asset === 'LBC') { if (!/^LBC1[0-9a-f]{34}$/.test(t)) throw new Error('Неверный адрес LBC1…'); const u = toUnits(amt, 8); r = ['0 LBC', async () => (await nodeTx(w, 'TRANSFER', t, u)).hash]; }
    else if (asset === 'ETH' || asset === 'BNB') r = await prepEvm(asset, sec.ETH, addr, t, amt);
    else if (asset === 'BTC') r = await prepBtc(sec.BTC, addr, t, amt);
    else if (asset === 'TRX') r = await prepTrx(sec.TRX, addr, t, amt);
    else if (asset === 'SOL') r = await prepSol(ed.SOL, addr, t, amt);
    else r = await prepTon(ed.TON, addr, t, amt, asset === 'NOT');
    PEND = r[1]; return { ok: true, fee: r[0] };
  }); },
  confirm_send: (pw) => ok(async () => {
    if (pw !== PW) throw new Error('Неверный пароль');
    if (!PEND) throw new Error('Нет подготовленной транзакции, начните заново');
    const f = PEND; PEND = null; return { ok: true, hash: await f() };
  }),
  dev_mint: (amount) => ok(async () => ({ ok: true, hash: (await nodeTx(W(), 'MINT', '0xLBC_CORE_MINTER', toUnits(amount, 8))).hash })),
  dev_deploy: (name, code) => ok(async () => { const r = await nodeTx(W(), 'DEPLOY_CONTRACT', '', 0n, { name: name || 'Contract', code }); return { ok: true, hash: r.hash, to: r.to }; }),
};
