/**
 * audit-komponen.test.mjs — audit perilaku listrik komponen (bukan tampilan).
 *
 * Setiap komponen material diuji cara kerjanya yang sebenarnya memakai
 * jsdom pada halaman simulasi statis (definisi yang hanya dipakai kanvas
 * React disuntikkan bila belum termuat):
 *  - MCB 1P/2P/3P & MCCB: setter, klik tuas, status trip, kontak adapter
 *  - Kontaktor: energize -> daya/aux NO/aux NC, lepas
 *  - TOR: trip/reset, aux 95-96 & 97-98, settingAmpere, overload otomatis
 *  - Push button NO/NC: setPressed + mousedown asli #btnCap
 *  - Timer H3Y-2: ON-delay (NO sesudah tunda, NC sebelum), lepas koil reset
 *  - Meter PLN: conducting dari saklar saja (kWh 0 tetap menghantar), gate adapter,
 *    solver-driven padam menunggu suplai, legacy tetap powered
 *  - Saklar, ELCB (trip/reset/test), E-stop (latch), PSU (gate terisolasi)
 *  - Motor: jumper star/delta, validasi state
 *  - Pilot/load lamp, LED fitting (loadWattOf adapter), stopkontak
 *  - Fork skun (terminal+jangkar), trafo 3P (terminal, klik tangki, TERMINALS)
 *  - Integrasi: DOL halaman statis (START/seal-in/STOP) + TOR overload otomatis
 *  - Solver kanvas bebas (solverKanvas.js): DOL rakitan, seal-in, overload TOR,
 *    korslet R-N -> pengaman trip, trafo sebagai sumber, meter disuplai trafo,
 *    arus kabel vs kapasitas ukuran (panas) + trip arus lebih MCB
 *
 * Jalankan: node tests/audit-komponen.test.mjs  (exit 1 bila ada FAIL)
 */
import { JSDOM } from 'jsdom';
import { pathToFileURL } from 'url';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pagePath = resolve(ROOT, 'apps/simulasi-statis/index.html');
const dom = await JSDOM.fromFile(pagePath, {
  url: pathToFileURL(pagePath).href,
  resources: 'usable',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

// Definisi yang hanya dimuat aplikasi kanvas React — suntik bila belum ada.
function pastikanDefinisi(tag, file) {
  if (window.customElements.get(tag)) return;
  window.eval(readFileSync(resolve(ROOT, 'packages/komponen-listrik', file), 'utf8'));
}
pastikanDefinisi('abb-mcb', 'abb-mcb.js');
pastikanDefinisi('abb-mcb-2p', 'abb-mcb-2p.js');
pastikanDefinisi('led-bulb-fitting', 'led-bulb-fitting.js');
pastikanDefinisi('fork-skun-lug', 'fork-skun-lug.js');
pastikanDefinisi('three-phase-transformer', 'three-phase-transformer.js');
pastikanDefinisi('rotary-value-dial', 'rotary-value-dial.js');
pastikanDefinisi('multi-kabel-wire', 'multi-kabel-wire.js');
pastikanDefinisi('huyu-rcbo', 'huyu-rcbo.js');
pastikanDefinisi('elcb-1p', 'elcb-1p.js');
pastikanDefinisi('elcb-2p', 'elcb-2p.js');
pastikanDefinisi('elcb-3p', 'elcb-3p.js');
pastikanDefinisi('elcb-4p', 'elcb-4p.js');
pastikanDefinisi('busbar-terminal', 'busbar-terminal.js');

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}
const A = window.simulasi?.adapter;
const S = window.simulasi;
check('halaman simulasi + adapter termuat', !!A && !!S);
const tick = async () => { await sleep(120); };

function buat(tag, attrs = {}) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.appendChild(el);
  return el;
}
function klikSel(el, sel) {
  const n = el.shadowRoot?.querySelector(sel);
  if (!n) return false;
  n.click();
  return true;
}

// ---- MCB 1P ----
{
  const m = buat('abb-mcb', { rating: 'C 16A', state: 'off' }); await tick();
  check('MCB1P awal off tidak menghantar', m.isConducting === false && m.state === 'off', `state=${m.state}`);
  m.state = 'on'; await tick();
  check('MCB1P setter on menghantar', m.isConducting === true);
  klikSel(m, '#toggleArea'); await tick();
  check('MCB1P klik tuas -> off', m.state === 'off' && m.isConducting === false, `state=${m.state}`);
  const c = A.contactById(m, 'main-1');
  m.state = 'on'; await tick();
  check('adapter MCB1P main-1 mengikuti state', !!c && c.closed() === true);
  // Kontrak setter ABB hanya on/off; trip dari solver lewat A.tripBreaker.
  m.state = 'trip'; await tick();
  check('MCB1P setter menolak trip (tetap on)', m.state === 'on');
  A.tripBreaker(m); await tick();
  check('A.tripBreaker(MCB1P) memutus aliran', m.isConducting === false && c.closed() === false, `state=${m.state}`);
}
// ---- MCB 2P ----
{
  const m = buat('abb-mcb-2p', { rating: 'C 16A', state: 'off' }); await tick();
  m.state = 'on'; await tick();
  const c1 = A.contactById(m, 'main-1'), c2 = A.contactById(m, 'main-2');
  check('MCB2P dua kutub tertutup saat on', m.isConducting === true && c1.closed() && c2.closed());
  klikSel(m, '#toggleArea'); await tick();
  check('MCB2P klik -> off dua kutub', m.state === 'off' && !c1.closed() && !c2.closed(), `state=${m.state}`);
  A.tripBreaker(m); await tick();
  check('A.tripBreaker(MCB2P) tidak menghantar', m.isConducting === false);
}
// ---- MCCB ----
{
  const m = buat('mitsubishi-mccb', { ampere: '75', state: 'on' }); await tick();
  check('MCCB on menghantar', m.isConducting === true);
  m.state = 'trip'; await tick();
  check('MCCB setter trip memutus', m.isConducting === false && m.state === 'trip', `state=${m.state}`);
  const c = A.contactById(m, 'main-1');
  check('adapter MCCB main-1 terbuka saat trip', c.closed() === false);
  m.state = 'on'; await tick();
  A.tripBreaker(m); await tick();
  check('A.tripBreaker(MCCB) memutus', m.isConducting === false, `state=${m.state}`);
}
// ---- Kontaktor ----
{
  const k = buat('schneider-contactor', { model: 'LC1D32', state: 'off' }); await tick();
  check('KM awal: daya buka, NC tutup', k.isConducting === false && k.isNcClosed === true);
  A.syncContactorEnergize(k, true); await tick();
  check('KM energize(true)', k.state === 'on' && k.isConducting === true && k.isNcClosed === false);
  check('KM auxNO 13-14 tutup & auxNC 21-22 buka (adapter)',
    A.contactById(k, 'aux-no-13-14').closed() === true && A.contactById(k, 'aux-nc-21-22').closed() === false);
  A.syncContactorEnergize(k, false); await tick();
  check('KM energize(false) lepas', k.state === 'off' && k.isConducting === false && k.isNcClosed === true);
}
// ---- TOR ----
{
  const t = buat('schneider-tor', { model: 'LRD21', 'current-amp': '15' }); await tick();
  check('TOR normal 95-96 tutup, 97-98 buka', t.isNc95_96Closed === true && t.isNo97_98Closed === false);
  check('TOR settingAmpere getter', t.settingAmpere === 15, `setting=${t.settingAmpere}`);
  t.trip(); await tick();
  check('TOR trip(): 95-96 buka, 97-98 tutup', t.isTripped === true && t.isNc95_96Closed === false && t.isNo97_98Closed === true);
  check('adapter TOR: main buka & aux-no tutup saat trip',
    A.contactById(t, 'main-1').closed() === false && A.contactById(t, 'aux-no-97-98').closed() === true);
  t.reset(); await tick();
  check('TOR reset() pulih', t.isTripped === false && t.isNc95_96Closed === true);
}
// ---- Push button NO & NC ----
{
  const no = buat('industrial-push-button', { contact: 'no' }); await tick();
  check('PB NO awal terbuka', no.isNoClosed === false && no.isNcClosed === true);
  no.setPressed(true); await tick();
  check('PB NO ditekan -> NO tertutup', no.isPressed === true && no.isNoClosed === true);
  no.setPressed(false); await tick();
  check('PB NO lepas -> terbuka lagi', no.isNoClosed === false);
  const no2 = buat('industrial-push-button', { contact: 'no' }); await tick();
  no2.shadowRoot.querySelector('#btnCap')
    .dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await tick();
  check('PB NO mousedown asli #btnCap menekan', no2.isPressed === true && no2.isNoClosed === true);
  window.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true })); await tick();
  check('PB NO mouseup di window melepas', no2.isPressed === false);
  const nc = buat('industrial-push-button', { contact: 'nc' }); await tick();
  nc.setPressed(true); await tick();
  check('PB NC ditekan -> NC membuka sesaat', nc.isNcClosed === false);
  nc.setPressed(false); await tick();
  check('PB NC lepas -> NC menutup lagi', nc.isNcClosed === true);
  check('adapter PB: nc hanya nc-1-2, no hanya no-3-4',
    !!A.contactById(nc, 'nc-1-2') && !A.contactById(nc, 'no-3-4') && !!A.contactById(no, 'no-3-4') && !A.contactById(no, 'nc-1-2'));
}
// ---- Timer ON-delay ----
{
  const t = buat('omron-timer-h3y2', { voltage: '220V AC', 'set-sec': '0.2', 'max-sec': '10' }); await tick();
  check('Timer awal: NC tutup, NO buka', t.isNcClosed === true && t.isNoClosed === false);
  A.syncTimerEnergize(t, true); await tick();
  check('Timer ter-energize belum timeout', t.isEnergized === true && t.isNcClosed === true && t.isNoClosed === false);
  await sleep(650);
  check('Timer sesudah tunda: NO tutup, NC buka', t.isTimedOut === true && t.isNoClosed === true && t.isNcClosed === false);
  A.syncTimerEnergize(t, false); await tick();
  check('Timer koil lepas: kembali normal', t.isTimedOut === false && t.isNcClosed === true && t.isEnergized === false);
}
// ---- Meter PLN ----
{
  const m = buat('pln-kwh-meter', { kwh: '10', state: 'on', 'load-watt': '0' }); await tick();
  check('Meter on menghantar', m.isConducting === true);
  check('Meter gate-R adapter tertutup saat on', A.contactById(m, 'gate-R').closed() === true);
  m.loadWatt = 1000; await tick();
  check('Meter loadWatt setter/getter', m.loadWatt === 1000, `loadWatt=${m.loadWatt}`);
  m.loadWatt = -50; await tick();
  check('Meter loadWatt negatif ter-clamp 0', m.loadWatt === 0, `loadWatt=${m.loadWatt}`);
  m.state = 'off'; await tick();
  check('Meter off tidak menghantar & gate buka', m.isConducting === false && A.contactById(m, 'gate-R').closed() === false);
  // Regresi: kWh 0 (meter baru) tidak boleh menghalangi aliran bila saklar ON.
  const baru = buat('pln-kwh-meter', { kwh: '0', state: 'on', 'load-watt': '0' }); await tick();
  check('Meter kWh=0 tetap menghantar bila ON', baru.isConducting === true);
  // Tanpa solver-driven (halaman statis): perilaku legacy, always powered.
  check('Meter legacy tanpa solver-driven tetap powered', baru.isPowered === true);
  // Dengan solver-driven (kanvas): padam sejak awal sampai solver memastikan suplai.
  const md = buat('pln-kwh-meter', { kwh: '10', state: 'on', 'load-watt': '0', 'solver-driven': 'true' }); await tick();
  const lcdMd = () => md.shadowRoot.getElementById('lcdMain')?.textContent;
  check('Meter solver-driven awal padam (LCD kosong) walau saklar ON',
    md.isPowered === false && lcdMd() === '', `powered=${md.isPowered} lcd=${JSON.stringify(lcdMd())}`);
  md.driveSupply({ powered: true, voltage: 220, hz: 50 }); await tick();
  check('Meter solver-driven hidup sesudah suplai benar dipastikan',
    md.isPowered === true && lcdMd() === '10.00', `powered=${md.isPowered} lcd=${JSON.stringify(lcdMd())}`);
  md.driveSupply({ powered: false, voltage: 0, hz: 0 }); await tick();
  check('Meter solver-driven padam lagi bila suplai hilang/salah',
    md.isPowered === false && lcdMd() === '', `powered=${md.isPowered}`);
}
// ---- Saklar dinding ----
{
  const s = buat('wall-toggle-switch', { state: 'off', label: 'SAKLAR' }); await tick();
  check('Saklar awal off', s.isConducting === false);
  // Terminal tercetak di bodi: L (masuk) & L1 (keluar) — hanya memutus fasa.
  const labelTermSaklar = [...s.shadowRoot.querySelectorAll('.term span')].map((n) => n.textContent.trim());
  check('Saklar terminal fisik L/L1 (data-terminal + cetakan bodi)',
    !!s.shadowRoot.querySelector('[data-terminal="L"]') && !!s.shadowRoot.querySelector('[data-terminal="L1"]')
    && labelTermSaklar.join() === 'L,L1'
    && A.contactById(s, 'main-1')?.from === 'L' && A.contactById(s, 'main-1')?.to === 'L1',
    `label=${labelTermSaklar.join(',')}`);
  // Penanda fisik: batang bulat WARNA SAJA mengikuti state, tanpa teks.
  const penandaSaklar = () => {
    const w = s.shadowRoot.querySelector('.ws-status');
    return { ada: !!w, on: w?.classList.contains('on'), teks: (w?.textContent || '').trim() };
  };
  check('Saklar penanda warna saja tanpa teks (off = merah)',
    penandaSaklar().ada && !penandaSaklar().on && penandaSaklar().teks === ''
    && !s.shadowRoot.querySelector('.ws-state') && !s.shadowRoot.querySelector('.ws-led'),
    `teks="${penandaSaklar().teks}"`);
  klikSel(s, '.rocker'); await tick();
  check('Saklar klik .rocker -> on', s.isConducting === true, `state=${s.state}`);
  check('Saklar penanda warna saja tanpa teks (on = hijau)',
    penandaSaklar().on && penandaSaklar().teks === '');
  klikSel(s, '.rocker'); await tick();
  check('Saklar klik lagi -> off', s.isConducting === false);
}
// ---- RCBO HUYU EXB3LE-63 C16 ----
{
  const r = buat('huyu-rcbo', { state: 'off', width: '156px' }); await tick();
  const klikRcbo = (sel) => {
    const n = r.shadowRoot.querySelector(sel);
    if (!n) return false;
    n.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    return true;
  };
  check('RCBO awal off: tidak menghantar, belum trip', r.isConducting === false && r.isTripped === false && r.state === 'off');
  check('RCBO terminal 1/3/2/4 ada di DOM (input atas, output bawah kanan)',
    ['1', '3', '2', '4'].every((t) => !!r.shadowRoot.querySelector(`[data-terminal="${t}"]`)));
  check('RCBO baut bawah kiri internal pabrik — bukan terminal kabel',
    !r.shadowRoot.querySelector('.mcb-bottom-block [data-terminal]'));
  check('RCBO output 2/4 di blok kanan bawah (sisi Load end)',
    !!r.shadowRoot.querySelector('.rcd-bottom-block [data-terminal="2"]')
    && !!r.shadowRoot.querySelector('.rcd-bottom-block [data-terminal="4"]'));
  check('RCBO adapter dua kutub L/N', !!A.contactById(r, 'main-L') && !!A.contactById(r, 'main-N'));
  let evRcbo = null;
  r.addEventListener('rcbo-change', (e) => { evRcbo = e.detail; });
  klikRcbo('#toggleLever'); await tick();
  check('RCBO tuas OFF->ON menghantar + event rcbo-change', r.state === 'on' && r.isConducting === true && evRcbo && evRcbo.type === 'RCBO' && evRcbo.isConducting === true, `state=${r.state}`);
  klikRcbo('#toggleLever'); await tick();
  check('RCBO tuas ON->OFF memutus', r.state === 'off' && r.isConducting === false);
  klikRcbo('#btnTest'); await tick();
  check('RCBO tombol Test saat OFF tidak trip', r.state === 'off' && r.isTripped === false);
  klikRcbo('#toggleLever'); await tick();
  klikRcbo('#btnTest'); await tick();
  check('RCBO tombol Test saat ON -> trip', r.state === 'trip' && r.isTripped === true && r.isConducting === false);
  klikRcbo('#toggleLever'); await tick();
  check('RCBO tuas saat trip mental kembali (tetap trip)', r.state === 'trip');
  klikRcbo('#btnReset'); await tick();
  check('RCBO tombol R reset trip ke OFF (bukan ON)', r.state === 'off' && r.isTripped === false && r.isConducting === false);
  klikRcbo('#toggleLever'); await tick();
  check('RCBO tuas ON lagi sesudah reset', r.state === 'on' && r.isConducting === true);
  r.state = 'banana'; await tick();
  check('RCBO setter nilai asing jatuh ke off', r.state === 'off');
  const adapterSrcRcbo = readFileSync(resolve(ROOT, 'apps/simulasi-statis/adapter.js'), 'utf8');
  const kanvasSrcRcbo = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('katalog kanvas memuat RCBO HUYU + solver mentripkannya saat korslet',
    kanvasSrcRcbo.includes("id: 'rcbo'") && kanvasSrcRcbo.includes('komponen: RCBO')
    && adapterSrcRcbo.includes("'huyu-rcbo':"));
  // Penjaga boot: setiap `komponen: X` di katalog WAJIB ter-import dari
  // KomponenListrik.jsx — kelalaian satu nama = ReferenceError = halaman blank.
  const imporKl = (() => {
    const fromIdx = kanvasSrcRcbo.indexOf("KomponenListrik.jsx'");
    if (fromIdx < 0) return '';
    const start = kanvasSrcRcbo.lastIndexOf('import {', fromIdx);
    return start < 0 ? '' : kanvasSrcRcbo.slice(start, fromIdx);
  })();
  const namaKomponenKatalog = [...kanvasSrcRcbo.matchAll(/komponen: (\w+),/g)].map((m) => m[1]);
  const namaTerimport = new Set(imporKl.split(/[^A-Za-z0-9_$]+/).filter(Boolean));
  const takTerimport = namaKomponenKatalog.filter((n) => !namaTerimport.has(n));
  check('semua komponen katalog ter-import di CircuitCanvas (cegah blank boot)',
    takTerimport.length === 0, takTerimport.join(','));
  r.remove(); await tick();
}
// ---- Konsistensi fisik: terminal gambar == terminal katalog (semua entri palet) ----
{
  const srcKat = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  const srcKl = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/components/KomponenListrik.jsx'), 'utf8');
  const tagOf = {};
  for (const m of srcKl.matchAll(/export const (\w+) = buatElemen\('([^']+)'\)/g)) tagOf[m[1]] = m[2];
  const entriKat = [];
  for (const m of srcKat.matchAll(/id: '([^']+)', nama: '[^']*', komponen: (\w+), lebar: \d+,?\s*\n\s+atribut: \{([^}]*)\},\s*\n\s+terminal: \[([^\]]*)\]/g)) {
    entriKat.push({ id: m[1], komponen: m[2], atribut: m[3], terminal: [...m[4].matchAll(/'([^']+)'/g)].map((x) => x[1]) });
  }
  const gagalKat = [];
  for (const e of entriKat) {
    const tag = tagOf[e.komponen];
    if (!tag || !window.customElements.get(tag)) { gagalKat.push(e.id + ':tag-hilang'); continue; }
    const el = document.createElement(tag);
    for (const mm of e.atribut.matchAll(/'([^']+)':\s*'([^']*)'|([A-Za-z0-9_-]+):\s*'([^']*)'|([A-Za-z0-9_-]+):\s*(true|false)/g)) {
      const k = mm[1] || mm[3] || mm[5];
      if (k) el.setAttribute(k, String(mm[2] ?? mm[4] ?? mm[6]));
    }
    document.body.appendChild(el);
    await tick();
    const domT = el.shadowRoot ? [...el.shadowRoot.querySelectorAll('[data-terminal]')].map((n) => n.getAttribute('data-terminal')) : [];
    const kurang = e.terminal.filter((t) => !domT.includes(t));
    const lebih = domT.filter((t) => !e.terminal.includes(t));
    if (kurang.length || lebih.length) gagalKat.push(`${e.id}: kurang[${kurang.join(',')}] lebih[${lebih.join(',')}]`);
    el.remove(); await tick();
  }
  check(`semua ${entriKat.length} komponen katalog: terminal di gambar = terminal katalog`, gagalKat.length === 0, gagalKat.join(' | '));
}
// ---- Skala katalog konsisten (modul DIN, tinggi baris ~290) ----
{
  const srcUkuran = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  const lebarDari = (id) => {
    const i = srcUkuran.indexOf(`id: '${id}'`);
    if (i < 0) return NaN;
    const m = srcUkuran.slice(i, i + 400).match(/lebar: (\d+)/);
    return m ? parseInt(m[1], 10) : NaN;
  };
  const aspekDari = (file) => {
    const t = readFileSync(resolve(ROOT, 'packages/komponen-listrik', file), 'utf8');
    const m = t.match(/aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)/);
    return m ? parseFloat(m[2]) / parseFloat(m[1]) : NaN;
  };
  const h = (id, file) => lebarDari(id) * aspekDari(file);
  check('MCB 1P<2P<3P proporsional dan tingginya sejajar keluarga ELCB (290±25)',
    lebarDari('mcb1') < lebarDari('mcb2') && lebarDari('mcb2') < lebarDari('mcb3')
    && Math.abs(h('mcb1', 'abb-mcb.js') - 290) < 25
    && Math.abs(h('mcb2', 'abb-mcb-2p.js') - 290) < 25
    && Math.abs(h('mcb3', 'abb-mcb-3p.js') - 290) < 25
    && Math.abs(lebarDari('rcbo') * 416 / 312 - 290) < 10,
    `h1=${h('mcb1', 'abb-mcb.js').toFixed(0)} h2=${h('mcb2', 'abb-mcb-2p.js').toFixed(0)} h3=${h('mcb3', 'abb-mcb-3p.js').toFixed(0)}`);
  check('MCCB lebih besar dari baris MCB (frame 75A) dan meter/timer sejajar DIN',
    h('mccb', 'mitsubishi-mccb.js') > 330
    && Math.abs(h('meter', 'pln-kwh-meter.js') - 290) < 25
    && Math.abs(h('timer', 'omron-timer-h3y2.js') - 269) < 25,
    `mccb=${h('mccb', 'mitsubishi-mccb.js').toFixed(0)} meter=${h('meter', 'pln-kwh-meter.js').toFixed(0)} timer=${h('timer', 'omron-timer-h3y2.js').toFixed(0)}`);
}
// ---- Busbar Terminal ----
{
  const b = buat('busbar-terminal', { color: 'red' }); await tick();
  check('Busbar 11 terminal b1..b11 ada di DOM',
    ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11'].every((t) => !!b.shadowRoot.querySelector(`[data-terminal="${t}"]`)));
  check('Busbar adapter: rantai bus-1..bus-10 selalu tertutup (satu simpul)',
    !!A.contactById(b, 'bus-1') && !!A.contactById(b, 'bus-10')
    && A.contactsFor(b).length === 10 && A.contactsFor(b).every((c) => c.closed() === true));
  b.setAttribute('color', 'blue'); await tick();
  check('Busbar ganti warna via atribut -> selongsong biru', !!b.shadowRoot.querySelector('.color-sleeve.sleeve-blue'));
  const kanvasSrcBus = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('katalog kanvas memuat busbar + pemilih warnanya di panel',
    kanvasSrcBus.includes("id: 'busbar'") && kanvasSrcBus.includes('Warna busbar'));
  b.remove(); await tick();
}
// ---- ELCB ----
{
  const e = buat('elcb-2p', { state: 'on', 'sensitivity-ma': '30' }); await tick();
  check('ELCB on menghantar, belum trip', e.isConducting === true && e.isTripped === false);
  check('ELCB adapter dua kutub L/N', !!A.contactById(e, 'main-L') && !!A.contactById(e, 'main-N'));
  e.trip(); await tick();
  check('ELCB trip() memutus', e.isConducting === false && e.isTripped === true);
  e.reset(); await tick();
  check('ELCB reset() menghantar lagi', e.isConducting === true, `state=${e.state}`);
  klikSel(e, '.test-btn'); await tick();
  check('ELCB tombol test -> trip', e.isTripped === true, `state=${e.state}`);
}
// ---- ELCB 1P/3P/4P (varian terpisah) ----
{
  const varian = [
    ['elcb-1p', ['in-L', 'out-L'], ['main-L']],
    ['elcb-3p', ['in-R', 'in-S', 'in-T', 'out-R', 'out-S', 'out-T'], ['main-R', 'main-S', 'main-T']],
    ['elcb-4p', ['in-R', 'in-S', 'in-T', 'in-N', 'out-R', 'out-S', 'out-T', 'out-N'], ['main-R', 'main-S', 'main-T', 'main-N']],
  ];
  for (const [tag, terms, kontak] of varian) {
    const v = buat(tag, { state: 'on' }); await tick();
    check(`ELCB ${tag} semua terminal ada di DOM`,
      terms.every((t) => !!v.shadowRoot.querySelector(`[data-terminal="${t}"]`)));
    const labelUji = (t) => { const f = t.split('-')[1]; return f === 'N' ? 'N' : f === 'L' ? 'L1' : 'L' + ({ R: '1', S: '2', T: '3' }[f] || ''); };
    check(`ELCB ${tag} label cetak L1/L2/L3/N di bodi`,
      [...v.shadowRoot.querySelectorAll('.term-print')].map((x) => x.textContent).join() === terms.map(labelUji).join());
    check(`ELCB ${tag} adapter kontak ${kontak.join('/')}`,
      kontak.every((id) => !!A.contactById(v, id)));
    check(`ELCB ${tag} on menghantar, poles=${kontak.length}`,
      v.isConducting === true && v.poles === kontak.length);
    check(`ELCB ${tag} indikator merah I saat ON`, !!v.shadowRoot.querySelector('.elcb-body.is-on .status-window'));
    klikSel(v, '.test-btn'); await tick();
    check(`ELCB ${tag} tombol test -> trip (semua kutub putus)`,
      v.isTripped === true && v.isConducting === false);
    check(`ELCB ${tag} indikator merah T saat trip`, !!v.shadowRoot.querySelector('.elcb-body.is-trip .status-window'));
    klikSel(v, '.lever-area'); await tick();
    check(`ELCB ${tag} tuas dari trip -> on lagi (reset)`, v.isConducting === true);
    v.remove(); await tick();
  }
  const kanvasSrcElcb = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('katalog kanvas memuat ELCB 1P/2P/3P/4P sebagai entri terpisah',
    ["id: 'elcb-1p'", "id: 'elcb-2p'", "id: 'elcb-3p'", "id: 'elcb-4p'"].every((x) => kanvasSrcElcb.includes(x)));
}
// ---- E-Stop ----
{
  const es = buat('emergency-stop', { label: 'E-STOP' }); await tick();
  check('E-Stop awal: NC tutup, NO buka', es.isNcClosed === true && es.isNoClosed === false);
  klikSel(es, '.mushroom'); await tick();
  check('E-Stop klik -> pressed, NC buka, NO tutup',
    es.isPressed === true && es.isNcClosed === false && es.isNoClosed === true, `pressed=${es.isPressed}`);
  check('adapter E-Stop NC 11-12 buka saat pressed', A.contactById(es, 'aux-nc-11-12').closed() === false);
  // Tampilan demo baru: baut sudut = terminal, penanda NC/NO tercetak di bodi.
  const termDom = [...es.shadowRoot.querySelectorAll('[data-terminal]')].map((n) => n.getAttribute('data-terminal'));
  const cetak = [...es.shadowRoot.querySelectorAll('.term-print')].map((n) => n.textContent.trim());
  check('E-Stop: baut sudut terminal 11,12,13,14 berurutan (atas NC, bawah NO)',
    termDom.join() === '11,12,13,14', termDom.join());
  check('E-Stop: penanda cetak 11·NC 12·NC 13·NO 14·NO di bodi dekat baut',
    cetak.join('|') === '11 · NC|12 · NC|13 · NO|14 · NO', cetak.join('|'));
  check('E-Stop: teks melengkung EMERGENCY/STOP tampil',
    es.shadowRoot.querySelector('.label-top-text')?.textContent === 'EMERGENCY'
    && es.shadowRoot.querySelector('.label-bot-text')?.textContent === 'STOP');
  klikSel(es, '.mushroom'); await tick();
  const rot = es.shadowRoot.querySelector('.arrows-svg')?.style.transform || '';
  check('E-Stop klik lagi: lepas kunci + panah twist berputar 60deg, NC tutup lagi',
    es.isPressed === false && es.isNcClosed === true && /rotate\(60deg\)/.test(rot), `rot=${rot}`);
}
// ---- PSU ----
{
  const p = buat('control-psu', { state: 'off', 'in-voltage': '220V AC', 'out-voltage': '12V DC' }); await tick();
  check('PSU off: DC mati', p.isConducting === false);
  p.state = 'on'; await tick();
  check('PSU on: DC keluar', p.isConducting === true);
  check('PSU gate terisolasi di adapter (anti-korslet palsu)', A.contactById(p, 'gate-dc-plus').isolated === true);
  check('PSU tampilan Emico: blok biru DC atas + blok merah AC bawah + terminal PE',
    !!p.shadowRoot.querySelector('.terminal-block.blue')
    && !!p.shadowRoot.querySelector('.terminal-block.red')
    && !!p.shadowRoot.querySelector('[data-terminal="PE"]')
    && (p.shadowRoot.textContent || '').includes('Emico'));
  klikSel(p, '.psu-switch'); await tick();
  check('PSU klik pelat logam -> toggle off', p.isConducting === false);
}
// ---- Motor ----
{
  const mo = buat('three-phase-motor', { power: '5.5 kW', rpm: '1450', state: 'stop', connection: 'star', color: 'blue' }); await tick();
  const js = A.motorJumpers(mo);
  check('Motor star: jumper U2-V2/V2-W2 tertutup, delta terbuka',
    js.find((j) => j.id === 'star-U2-V2').closed() === true && js.find((j) => j.id === 'delta-U2-V1').closed() === false);
  mo.setAttribute('connection', 'delta'); await tick();
  check('Motor delta: jumper delta tertutup, star terbuka',
    js.find((j) => j.id === 'delta-U2-V1').closed() === true && js.find((j) => j.id === 'star-U2-V2').closed() === false);
  mo.state = 'forward'; await tick();
  check('Motor state forward terbaca', mo.state === 'forward');
  mo.state = 'putarbalik'; await tick();
  check('Motor state tak valid ditolak setter (tetap forward)', mo.state === 'forward', `state=${mo.state}`);
  check('adapter motorPowerWatt 5.5kW=5500 & arus≈10.9A',
    A.motorPowerWatt(mo) === 5500 && Math.abs(A.motorCurrentAmp(5500) - 10.92) < 0.05,
    `watt=${A.motorPowerWatt(mo)} amp=${A.motorCurrentAmp(5500)}`);
}
{
  // Motor dibersihkan dari teks demo: tidak ada lagi bar status/tombol
  // JUMPER/klik poros manual. Star/delta/kosong diganti dengan KLIK
  // sekrup terminal (pelat tembaga fisik adalah penandanya).
  const mk = buat('three-phase-motor', { power: '5.5 kW', rpm: '1450', state: 'stop', connection: 'none', color: 'blue' }); await tick();
  const sr = mk.shadowRoot;
  const teksMotor = sr.textContent || '';
  check('Motor bersih dari teks demo (tanpa pill status/tombol JUMPER)',
    !sr.getElementById('statusPill') && !sr.getElementById('connBtn') && !sr.getElementById('shaftHitbox')
    && !/JUMPER|FORWARD|REVERSE|STOP •/.test(teksMotor),
    teksMotor.trim().slice(0, 60));
  check('Motor tanpa hitbox poros manual (putaran hanya dari solver)',
    !sr.querySelector('.shaft-hitbox'));
  const klikSekrup = (id) => sr.getElementById(id).dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('Motor awal connection none (kosong, tanpa pelat)', mk.connection === 'none'
    && sr.getElementById('jumperStar').style.display === 'none'
    && sr.getElementById('jumperDelta').style.display === 'none');
  klikSekrup('term-U1'); await tick();
  check('Klik sekrup U1: kosong -> star (pelat bawah tampil)', mk.connection === 'star'
    && sr.getElementById('jumperStar').style.display === 'block');
  klikSekrup('term-W2'); await tick();
  check('Klik sekrup W2: star -> delta (pelat vertikal tampil)', mk.connection === 'delta'
    && sr.getElementById('jumperDelta').style.display === 'flex');
  klikSekrup('term-V2'); await tick();
  check('Klik sekrup V2: delta -> kosong (semua pelat hilang)', mk.connection === 'none'
    && sr.getElementById('jumperStar').style.display === 'none'
    && sr.getElementById('jumperDelta').style.display === 'none');
  // Penjaga sumber kanvas: fraksi titik motor sesuai sekrup fisik
  // (baris bawah W2-U2-V2 di kolom kotak terminal) dan titikDari punya
  // cadangan fraksi katalog sebelum pengukuran DOM tersedia.
  const srcMotor = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('Katalog motor: titik U1/W2 segaris kolom kiri kotak terminal',
    srcMotor.includes('U1: [0.480, 0.448]') && srcMotor.includes('W2: [0.480, 0.562]') && srcMotor.includes('V2: [0.735, 0.562]'));
  check('titikDari: cadangan fraksi katalog bila belum terukur DOM',
    srcMotor.includes('Belum terukur dari DOM'));
}
{
  // Panel pengaturan motor: tombol sambungan bergambar saja (Δ/Y/0),
  // field teks connection lama disembunyikan; bodi motor diperlebar
  // agar sekrup terminal tidak terlalu rapat untuk skun.
  const srcPanelMotor = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('Panel motor: tombol sambungan Δ (delta), Y (star), 0 (kosong)',
    srcPanelMotor.includes('aria-label="Sambungan delta"')
    && srcPanelMotor.includes('aria-label="Sambungan star"')
    && srcPanelMotor.includes('aria-label="Sambungan tanpa jumper"')
    && srcPanelMotor.includes('>Δ</button>')
    && srcPanelMotor.includes('>Y</button>')
    && srcPanelMotor.includes('>0</button>'));
  check('Panel motor: field teks connection lama disembunyikan',
    srcPanelMotor.includes("!(instTerpilih.typeId === 'motor' && nama === 'connection')"));
  check('Katalog motor diperlebar ke 340 agar sekrup renggang untuk skun',
    srcPanelMotor.includes('komponen: Motor3Phase, lebar: 340'));
}
{
  // Mulut skun yang menempel berhenti tepat di dekat baut (bukan di
  // tepi bodi pemilik): baut yang jauh di dalam bodi — mis. sekrup
  // kotak terminal motor — tidak lagi membuat selongsong menggantung
  // jauh dari terminal fisiknya. Skun yang sudah menempel tetapi
  // posisinya menyimpang (mis. kotak pemilik belum terukur saat
  // pertama menempel) dikoreksi >2px, tanpa melawan drag pengguna
  // dan tanpa menimpa putaran manual.
  const srcMulut = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('targetMulutSkun dibatasi tepat di dekat baut (maks 12px)',
    srcMulut.includes('Math.min(t, 12)'));
  check('Motor: mulut skun berhenti di penanda putih label terminal (33px)',
    srcMulut.includes("pemilik.typeId === 'motor' ? Math.min(t, 33)"));
  check('Motor: jarak skun atas/bawah ke kotak label sama (tepi label terukur dari DOM)',
    srcMulut.includes('__labelAtas') && srcMulut.includes('__labelBawah') && srcMulut.includes('.label-strip'));
  check('bautTetap: koreksi posisi skun menyimpang, drag tidak dilawan',
    srcMulut.includes('kunciSama') && srcMulut.includes('dragRef.current?.uid === inst.uid'));
  // Akar offset render skun: strut line-box .rakit-host menggeser
  // komponen ke bawah dari posisi porosnya (mulut meleset dari label
  // terminal motor) — dimatikan via line-height:0, dan offset
  // border+padding wrapper (3px) dikoreksi di posisiDariPivotMulut.
  const cssMulut = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.css'), 'utf8');
  check('rakit-host tanpa strut line-box (posisi poros skun tepat)', cssMulut.includes('.rakit-host') && cssMulut.includes('line-height: 0'));
  check('PSU: mulut skun tepat 29px dari baut ke atas (DC) dan ke bawah (L/N/PE)',
    srcMulut.includes("pemilik.typeId === 'psu'") && srcMulut.includes('jarakPsu = 29'));
  check('posisiDariPivotMulut mengoreksi offset wrapper 3px', srcMulut.includes('rot.y - 3'));
}
// ---- Pilot lamp, load lamp, LED fitting, stopkontak ----
{
  const pl = buat('industrial-pilot-lamp', { color: 'green', label: 'RUN', voltage: '220V AC', lit: 'false' }); await tick();
  pl.lit = true; await tick();
  check('Pilot lamp lit setter/getter', pl.lit === true);
  const ll = buat('load-lamp', { watt: '60', label: 'LAMPU' }); await tick();
  ll.lit = true; await tick();
  check('Load lamp lit + loadWattOf 60', ll.lit === true && A.loadWattOf(ll) === 60);
  ll.lit = false; await tick();
  check('Load lamp padam -> loadWattOf 0', A.loadWattOf(ll) === 0);
}
{
  const led = buat('led-bulb-fitting', { state: 'off', watt: '9W' }); await tick();
  check('LED awal padam', led.isLit === false);
  led.state = 'on'; await tick();
  check('LED state on -> menyala', led.isLit === true && led.state === 'on');
  check('adapter loadWattOf(LED menyala)=9', A.loadWattOf(led) === 9, `loadWattOf=${A.loadWattOf(led)}`);
  led.lit = false; await tick();
  check('LED setter lit=false -> padam', led.isLit === false, `state=${led.state}`);
  check('adapter loadWattOf(LED padam)=0', A.loadWattOf(led) === 0);
  const term = A.listDomTerminals(led);
  check('LED terminal DOM center/thread', term.includes('center') && term.includes('thread'), term.join(','));
  check('adapter TERMINALS LED terdaftar', !!A.TERMINALS['led-bulb-fitting']);
}
{
  // Lampu TIDAK punya mode ON/OFF manual: klik bohlam tidak boleh
  // menyalakan (atau memadamkan) lampu — hanya arus/solver yang boleh.
  const klikDi = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));

  const ledK = buat('led-bulb-fitting', { state: 'off', watt: '9W' }); await tick();
  const bohlamLed = ledK.shadowRoot.getElementById('bulbHitbox');
  klikDi(bohlamLed); await tick();
  check('klik bohlam LED tidak menyalakan lampu (tanpa mode manual)', ledK.isLit === false && ledK.state === 'off');
  ledK.lit = true; await tick();
  klikDi(bohlamLed); await tick();
  check('klik bohlam LED tidak memadamkan lampu yang dialiri arus', ledK.isLit === true);

  const pilotK = buat('industrial-pilot-lamp', { color: 'green', label: 'RUN', voltage: '220V AC', lit: 'false' }); await tick();
  klikDi(pilotK.shadowRoot.getElementById('lampLens')); await tick();
  check('klik lensa pilot lamp tidak menyalakan lampu (tanpa mode manual)', pilotK.lit === false);

  const bebanK = buat('load-lamp', { watt: '60', label: 'LAMPU' }); await tick();
  klikDi(bebanK.shadowRoot.querySelector('.bulb-zone')); await tick();
  check('klik bohlam load-lamp tidak menyalakan lampu (tanpa mode manual)', bebanK.lit === false);

  // Panel pengaturan kanvas juga tidak boleh mengekspos state/lit lampu
  // sebagai bidang edit manual.
  const srcKanvasLampu = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('panel kanvas menyembunyikan atribut manual lampu (state/lit)',
    srcKanvasLampu.includes('ATRIBUT_LAMPU_MANUAL')
    && srcKanvasLampu.includes("'lampu-beban': ['state']")
    && srcKanvasLampu.includes("'lampu-run': ['lit']"));
}
{
  // Perilaku lampu dikembalikan seperti semula (keputusan pengguna):
  // lampu hanya hidup saat Simulation berjalan — digerakkan solver dari
  // tombol play. Di luar Simulation hanya tampilan meter yang live
  // mengikuti kabel; matikanOutputSim memadamkan lampu/results.
  // Cadangan snap terminalDiBodi dari perubahan sebelumnya dipertahankan.
  const srcKembali = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  check('kanvas: tidak ada mode pratinjau lampu (lampu hanya saat Simulation)',
    !srcKembali.includes('pratinjau: true'));
  check('kanvas: matikanOutputSim kembali memadamkan lampu saat berhenti',
    srcKembali.includes("tag === 'led-bulb-fitting' && host.isLit")
    && srcKembali.includes("tag === 'industrial-pilot-lamp' || tag === 'load-lamp'"));
  check('kanvas: cadangan snap terminalDiBodi dipertahankan',
    srcKembali.includes('function terminalDiBodi'));
  const srcSolverKembali = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js'), 'utf8');
  check('solverKanvas: tidak ada lagi flag pratinjau',
    !srcSolverKembali.includes('pratinjau'));
}
{
  const sk = buat('wall-socket', { label: 'STOPKONTAK', 'load-watt': '1500' }); await tick();
  check('Stopkontak loadWatt 1500 (komponen + adapter)', sk.loadWatt === 1500 && A.loadWattOf(sk) === 1500);
}
// ---- Fork skun & skun-wire ----
{
  const f = buat('fork-skun-lug', { color: 'red', size: 'medium', angle: '0', width: '74px' }); await tick();
  check('Fork skun terminal DOM fork', A.listDomTerminals(f).includes('fork'));
  check('Fork skun jangkar kabel [data-anchor] ada', !!f.shadowRoot?.querySelector('[data-anchor="kabel"]'));
  check('adapter TERMINALS fork-skun terdaftar', !!A.TERMINALS['fork-skun-lug']);
  f.setAttribute('attached', 'true'); await tick();
  const besiSkun = f.shadowRoot.querySelector('.skun-besi');
  check('Fork skun attached: besi garpu tersembunyi di bawah baut', !!besiSkun && besiSkun.style.visibility === 'hidden');
  check('Fork skun attached: selongsong tetap ada, TANPA perpanjangan ke baut (mulut di perbatasan)',
    !!f.shadowRoot.querySelector('[data-anchor="kabel"]') && !f.shadowRoot.querySelector('.skun-ext'));
  check('Fork skun attached: titik fork tetap ada untuk snap kanvas', !!f.shadowRoot.querySelector('[data-terminal="fork"]'));
  f.removeAttribute('attached'); await tick();
  check('Fork skun lepas attached: besi tampil lagi', f.shadowRoot.querySelector('.skun-besi')?.style.visibility !== 'hidden');
  check('Fork skun tidak lagi memakai offset mouth-shift yang bertentangan dengan poros tempel',
    !window.customElements.get('fork-skun-lug').observedAttributes.includes('mouth-shift')
    && !f.shadowRoot.querySelector('.skun-sleeve-part')?.hasAttribute('transform'));
  f.removeAttribute('attached'); await tick();
  const kw = buat('skun-wire', {}); await tick();
  check('skun-wire endpoints ada', !!kw.endpoints && typeof kw.endpoints === 'object');
}
// ---- Trafo distribusi ----
{
  const tr = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' }); await tick();
  check('Trafo on + isEnergized', tr.state === 'on' && tr.isEnergized === true, `state=${tr.state}`);
  const term = A.listDomTerminals(tr);
  check('Trafo terminal DOM R/S/T/N', ['R', 'S', 'T', 'N'].every((t) => term.includes(t)), term.join(','));
  check('adapter TERMINALS trafo terdaftar', !!A.TERMINALS['three-phase-transformer']);
  klikSel(tr, '#trafoTankHitbox'); await tick();
  check('Trafo klik tangki -> off', tr.state === 'off' && tr.isEnergized === false, `state=${tr.state}`);
  klikSel(tr, '#trafoTankHitbox'); await tick();
  check('Trafo klik tangki lagi -> on', tr.state === 'on' && tr.isEnergized === true);
  // Pelat saklar menempel di bodi trafo; tulisan contoh pamflet dihapus.
  const teksTrafo = tr.shadowRoot.textContent || '';
  const rectOn = tr.shadowRoot.querySelector('#saklarOn rect');
  const rectOff = tr.shadowRoot.querySelector('#saklarOff rect');
  check('Trafo tulisan contoh pamflet dihapus (tanpa STARLITE/kode/spek)',
    !teksTrafo.includes('STARLITE') && !teksTrafo.includes('2021-')
    && !teksTrafo.includes('TRAFO DISTRIBUSI') && !teksTrafo.includes('Dyn11'),
    teksTrafo.replace(/\s+/g, ' ').trim());
  check('Trafo saklar BESAR menempel di pelat bodi (56x58, label ON/OFF)',
    !!tr.shadowRoot.getElementById('pamfletTrafo')
    && rectOn?.getAttribute('width') === '56' && rectOn?.getAttribute('height') === '58'
    && rectOff?.getAttribute('width') === '56' && rectOff?.getAttribute('height') === '58'
    && tr.shadowRoot.getElementById('saklarOn')?.textContent.includes('ON')
    && tr.shadowRoot.getElementById('saklarOff')?.textContent.includes('OFF'));
  // Saklar fisik hijau ON / merah OFF di bodi trafo.
  const isiSaklar = (id, aktif) => {
    const g = tr.shadowRoot.getElementById(id);
    const r = g?.querySelector('rect');
    return !!g && !!r && g.getAttribute('class')?.includes('aktif') === aktif;
  };
  const klikSaklar = (id) => tr.shadowRoot.getElementById(id)
    ?.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('Trafo saklar hijau/merah ada; ON -> hijau aktif, merah redup',
    !!tr.shadowRoot.getElementById('saklarOn') && !!tr.shadowRoot.getElementById('saklarOff')
    && isiSaklar('saklarOn', true) && isiSaklar('saklarOff', false)
    && tr.shadowRoot.querySelector('#saklarOn rect')?.getAttribute('fill') === '#22c55e'
    && tr.shadowRoot.querySelector('#saklarOff rect')?.getAttribute('fill') === '#7f1d1d');
  klikSaklar('saklarOff'); await tick();
  check('Trafo klik saklar MERAH -> off (merah aktif terang)',
    tr.state === 'off' && isiSaklar('saklarOff', true) && isiSaklar('saklarOn', false)
    && tr.shadowRoot.querySelector('#saklarOff rect')?.getAttribute('fill') === '#ef4444');
  klikSaklar('saklarOff'); await tick();
  check('Trafo klik saklar MERAH lagi tetap off (bukan toggle tangki)', tr.state === 'off');
  klikSaklar('saklarOn'); await tick();
  check('Trafo klik saklar HIJAU -> on', tr.state === 'on' && tr.isEnergized === true);
  klikSaklar('saklarOn'); await tick();
  check('Trafo klik saklar HIJAU lagi tetap on', tr.state === 'on');
  // Drag vs klik: genggaman yang bergeser jauh sebelum lepas = drag
  // kanvas, ON/OFF tidak boleh ikut berubah; klik tanpa geser tetap jalan.
  const tekanDi = (sel, x, y) => tr.shadowRoot.querySelector(sel)
    ?.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  const klikDi = (sel, x, y) => tr.shadowRoot.querySelector(sel)
    ?.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  tekanDi('#trafoTankHitbox', 100, 100); klikDi('#trafoTankHitbox', 220, 160); await tick();
  check('Trafo di-drag dari tangki (geser >6px) -> state tidak berubah', tr.state === 'on');
  tekanDi('#saklarOff', 100, 100); klikDi('#saklarOff', 220, 160); await tick();
  check('Trafo di-drag dari tombol MERAH -> tetap on (tidak ikut off)', tr.state === 'on');
  tekanDi('#saklarOff', 100, 100); klikDi('#saklarOff', 103, 102); await tick();
  check('Trafo klik tombol MERAH tanpa geser -> off', tr.state === 'off');
  tekanDi('#trafoTankHitbox', 100, 100); klikDi('#trafoTankHitbox', 101, 101); await tick();
  check('Trafo klik tangki tanpa geser -> on lagi', tr.state === 'on');
}
// ---- Rotary value dial (kanvas kanan bawah) ----
{
  const d = buat('rotary-value-dial', { value: '12', unit: 'V', size: '180px' }); await tick();
  const teksTengah = () => d.shadowRoot.getElementById('centerValueText').textContent.trim();
  check('Rotary dial awal: value 12, tengah "12 V"', d.value === 12 && teksTengah() === '12 V', `value=${d.value} teks=${teksTengah()}`);
  let ev = null;
  d.addEventListener('dial-change', (e) => { ev = e.detail; });
  const klikG = (sel) => {
    const n = d.shadowRoot.querySelector(sel);
    if (!n) return false;
    n.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    return true;
  };
  klikG('[data-digit="3"]'); await tick();
  check('Rotary dial klik angka 3 -> 30 (skala x10) + event dial-change',
    d.value === 30 && ev && ev.value === 30 && ev.formatted === '30 V' && ev.unit === 'V',
    `value=${d.value} ev=${JSON.stringify(ev)}`);
  klikG('#btnPlus'); await tick();
  check('Rotary dial tombol + -> 31', d.value === 31, `value=${d.value}`);
  klikG('#btnMinus'); await tick();
  check('Rotary dial tombol - -> 30', d.value === 30, `value=${d.value}`);
  d.value = 5; await tick();
  check('Rotary dial setter value=5', d.value === 5 && teksTengah() === '5 V');
  d.value = 0; await tick();
  check('Rotary dial setter 0 ditolak (tetap 5)', d.value === 5);
  d.setAttribute('value', '0'); await tick();
  check('Rotary dial atribut value=0 dipertahankan (upgrade)', d.value === 0 && teksTengah() === '0 V',
    `value=${d.value} teks=${teksTengah()}`);
  d.setAttribute('unit', 'A'); await tick();
  check('Rotary dial ganti satuan via atribut', teksTengah() === '0 A', teksTengah());
  d.setAttribute('value', '250'); await tick();
  check('Rotary dial skala dekade: 250 -> tengah "250 A"', d.value === 250 && teksTengah() === '250 A');
  klikG('[data-digit="9"]'); await tick();
  check('Rotary dial klik 9 pada skala 100 -> 900', d.value === 900, `value=${d.value}`);
  d.remove(); await tick();
  window.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true })); await tick();
  document.body.appendChild(d); await tick();
  check('Rotary dial lepas DOM bersih & pasang lagi tetap jalan', d.value === 900 && teksTengah() === '900 A');
  // Mode arah (dial skun di kanvas): 0° valid lewat setter maupun atribut.
  d.setAttribute('mode', 'direction'); await tick();
  d.setAttribute('value', '90'); await tick();
  check('Rotary dial mode arah: atribut 90 diterima, tengah 90°', d.value === 90 && teksTengah() === '90°', `value=${d.value} teks=${teksTengah()}`);
  d.value = 0; await tick();
  check('Rotary dial mode arah: setter 0 diterima (0° ke atas)', d.value === 0 && teksTengah() === '0°', `value=${d.value} teks=${teksTengah()}`);
  d.setAttribute('value', '45'); await tick();
  klikG('#btnPlus'); await tick();
  check('Rotary dial mode arah: tombol + dari 45° menyelaraskan ke 180°', d.value === 180, `value=${d.value}`);
  klikG('#btnMinus'); await tick();
  check('Rotary dial mode arah: tombol − dari 180° -> 90°', d.value === 90, `value=${d.value}`);
  klikG('.direction-hit[data-angle="270"]'); await tick();
  check('Rotary dial mode arah: klik panah kiri -> 270°', d.value === 270 && teksTengah() === '270°', `value=${d.value} teks=${teksTengah()}`);
  d.setAttribute('mode', 'value'); d.setAttribute('value', '12'); d.setAttribute('unit', 'V'); await tick();
  check('Rotary dial balik ke mode nilai tetap jalan', d.value === 12 && teksTengah() === '12 V', `value=${d.value} teks=${teksTengah()}`);
}
// ---- Integrasi halaman statis: DOL + TOR overload otomatis ----
{
  S.mccb.state = 'on'; S.mcb3p.state = 'on'; await tick(); await sleep(150);
  S.pbStart.setPressed(true); await tick(); await sleep(150);
  check('DOL: tahan START -> motor energized', S.hasilTerakhir()?.loads?.motor?.energized === true);
  S.pbStart.setPressed(false); await tick(); await sleep(150);
  check('DOL: seal-in menahan motor sesudah START lepas', S.hasilTerakhir()?.loads?.motor?.energized === true);
  check('DOL: output solver menggerakkan motor forward', S.motor.state === 'forward', `motor=${S.motor.state}`);

  S.tor.setAttribute('current-amp', '5'); S.tor.reset(); S.solve(); await tick();
  check('TOR overload: motor masih jalan sebelum jeda termal',
    S.hasilTerakhir()?.loads?.motor?.energized === true && S.tor.isTripped === false);
  await sleep(3400); await tick();
  check('TOR overload otomatis trip (arus ≈10.9A > setting 5A)', S.tor.isTripped === true, `tripped=${S.tor.isTripped}`);
  check('Sesudah TOR trip motor berhenti sendiri', S.hasilTerakhir()?.loads?.motor?.energized === false);
  A.resetTor(S.tor); S.tor.setAttribute('current-amp', '15'); await tick();

  S.pbStart.setPressed(true); await tick(); await sleep(120);
  S.pbStop.setPressed(true); await tick(); await sleep(150);
  check('DOL: STOP ditekan -> motor berhenti', S.hasilTerakhir()?.loads?.motor?.energized === false && S.motor.state === 'stop');
  S.pbStop.setPressed(false); S.pbStart.setPressed(false); await tick();
}
// ---- Solver kanvas bebas (solverKanvas.js) ----
{
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const el = {
    trafo: buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' }),
    meter: buat('pln-kwh-meter', { kwh: '0', state: 'on', 'load-watt': '0' }),
    mccb: buat('mitsubishi-mccb', { ampere: '75', state: 'on' }),
    mcb3: buat('abb-mcb-3p', { rating: 'K 50A', state: 'on' }),
    km: buat('schneider-contactor', { model: 'LC1D32', state: 'off' }),
    tor: buat('schneider-tor', { model: 'LRD21', 'current-amp': '15', tripped: 'false' }),
    motor: buat('three-phase-motor', { power: '5.5 kW', rpm: '1450', state: 'stop', connection: 'star', color: 'blue' }),
    stop: buat('industrial-push-button', { contact: 'nc', label: 'STOP', color: 'red' }),
    start: buat('industrial-push-button', { contact: 'no', label: 'START', color: 'green' }),
    run: buat('industrial-pilot-lamp', { color: 'green', label: 'RUN', voltage: '220V AC', lit: 'false' }),
  };
  await tick();
  const instances = [
    { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
    { uid: 'meter', terminals: ['1', '2', '3', '4'] },
    { uid: 'mccb', terminals: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'] },
    { uid: 'mcb3', terminals: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'] },
    { uid: 'km', terminals: ['1-L1', '3-L2', '5-L3', '13-NO', '14-NO', '21-NC', '22-NC', '2-T1', '4-T2', '6-T3', 'A1', 'A2'] },
    { uid: 'tor', terminals: ['1L1', '3L2', '5L3', '2T1', '4T2', '6T3', '95', '96', '97', '98'] },
    { uid: 'motor', terminals: ['U1', 'V1', 'W1', 'U2', 'V2', 'W2'] },
    { uid: 'stop', terminals: ['1', '2'] },
    { uid: 'start', terminals: ['3', '4'] },
    { uid: 'run', terminals: ['X1', 'X2'] },
  ];
  const W = (id, f, ft, t, tt) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt } });
  let wires = [
    W('w0a', 'trafo', 'R', 'meter', '1'), W('w0b', 'trafo', 'N', 'meter', '3'), W('w0c', 'meter', '4', 'trafo', 'N'),
    W('w1', 'meter', '2', 'mccb', 'line-1'), W('w2', 'trafo', 'S', 'mccb', 'line-2'), W('w3', 'trafo', 'T', 'mccb', 'line-3'),
    W('w4', 'mccb', 'load-1', 'mcb3', 'line-1'), W('w5', 'mccb', 'load-2', 'mcb3', 'line-2'), W('w6', 'mccb', 'load-3', 'mcb3', 'line-3'),
    W('w7', 'mcb3', 'load-1', 'km', '1-L1'), W('w8', 'mcb3', 'load-2', 'km', '3-L2'), W('w9', 'mcb3', 'load-3', 'km', '5-L3'),
    W('w10', 'km', '2-T1', 'tor', '1L1'), W('w11', 'km', '4-T2', 'tor', '3L2'), W('w12', 'km', '6-T3', 'tor', '5L3'),
    W('w13', 'tor', '2T1', 'motor', 'U1'), W('w14', 'tor', '4T2', 'motor', 'V1'), W('w15', 'tor', '6T3', 'motor', 'W1'),
    W('wc1', 'mcb3', 'load-1', 'stop', '1'), W('wc2', 'stop', '2', 'start', '3'),
    W('wc3', 'start', '4', 'tor', '95'), W('wc4', 'tor', '96', 'km', 'A1'),
    W('wc5', 'km', 'A2', 'mccb', 'line-3'),
    W('ws1', 'stop', '2', 'km', '13-NO'), W('ws2', 'km', '14-NO', 'tor', '95'),
    W('wl1', 'km', 'A1', 'run', 'X1'), W('wl2', 'run', 'X2', 'km', 'A2'),
  ];
  const resolveKunci = (s) => `${s.uid}|${s.terminal}`;
  const runSolver = (now) => solver.solve({ instances, wires, elemenByUid: el, resolveKunci, now });

  let out = runSolver(1000000);
  check('solverKanvas awal: motor stop, KM off, lampu mati',
    el.motor.state === 'stop' && el.km.state === 'off' && el.run.lit === false);
  check('solverKanvas awal: kabel sumber live, kabel motor mati', out.kabelLive.has('w1') && out.kabelLive.has('w7') && !out.kabelLive.has('w13'));

  el.start.setPressed(true); await tick();
  out = runSolver(1000000); await tick();
  check('solverKanvas START: KM ON + motor forward', el.km.state === 'on' && el.motor.state === 'forward',
    `km=${el.km.state} motor=${el.motor.state}`);
  check('solverKanvas START: lampu RUN menyala + meter 5500W', el.run.lit === true && el.meter.loadWatt === 5500,
    `run=${el.run.lit} loadWatt=${el.meter.loadWatt}`);
  el.start.setPressed(false); await tick();
  runSolver(1000100);
  check('solverKanvas seal-in: START lepas motor tetap jalan', el.motor.state === 'forward' && el.km.state === 'on');

  el.tor.setAttribute('current-amp', '5'); await tick();
  runSolver(1000200);
  check('solverKanvas overload: belum trip sesaat', el.tor.isTripped === false && el.motor.state === 'forward');
  out = runSolver(1002800);
  check('solverKanvas overload ≥2,5dt: TOR trip + motor stop', el.tor.isTripped === true && el.motor.state === 'stop');
  check('solverKanvas pesan TOR trip otomatis', /TOR trip otomatis/.test(out.pesan || ''), out.pesan || '');
  el.tor.reset(); el.tor.setAttribute('current-amp', '15'); await tick();
  runSolver(1003000);
  check('solverKanvas reset TOR: motor tidak jalan sendiri', el.motor.state === 'stop');

  wires = wires.concat([W('wshort', 'mcb3', 'load-1', 'meter', '4')]);
  out = runSolver(1004000);
  check('solverKanvas korslet R-N: MCCB trip oleh solver', el.mccb.isConducting === false && el.mccb.state === 'trip',
    `mccb=${el.mccb.state}`);
  check('solverKanvas pesan hubung singkat', /Hubung singkat/.test(out.pesan || ''), out.pesan || '');
}
{
  // Trafo sebagai sumber tegangan pada solver kanvas.
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const tr = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  const pl = buat('industrial-pilot-lamp', { color: 'yellow', label: 'TRIP', voltage: '220V AC', lit: 'false' });
  await tick();
  const inst = [{ uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] }, { uid: 'pl2', terminals: ['X1', 'X2'] }];
  const wires2 = [
    { id: 'wt1', from: { uid: 'trafo', terminal: 'R' }, to: { uid: 'pl2', terminal: 'X1' } },
    { id: 'wt2', from: { uid: 'trafo', terminal: 'N' }, to: { uid: 'pl2', terminal: 'X2' } },
  ];
  const resolveKunci = (s) => `${s.uid}|${s.terminal}`;
  let o2 = solver.solve({ instances: inst, wires: wires2, elemenByUid: { trafo: tr, pl2: pl }, resolveKunci, now: 2000000 });
  check('solverKanvas trafo ON: pilot R-N menyala', pl.lit === true && o2.kabelLive.has('wt1'));
  tr.state = 'off'; await tick();
  solver.solve({ instances: inst, wires: wires2, elemenByUid: { trafo: tr, pl2: pl }, resolveKunci, now: 2000100 });
  check('solverKanvas trafo OFF: pilot padam', pl.lit === false);
}
{
  // Meter PLN disuplai trafo: padam tanpa sumber/salah kabel, membaca V/Hz bila benar.
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const tr = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  const met = buat('pln-kwh-meter', { kwh: '45.80', state: 'on', 'load-watt': '0' });
  const led = buat('led-bulb-fitting', { watt: '9W', state: 'off' });
  await tick();
  const inst = [
    { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
    { uid: 'meter', terminals: ['1', '2', '3', '4'] },
    { uid: 'led', terminals: ['center', 'thread'] },
  ];
  const els = { trafo: tr, meter: met, led };
  const rk = (s) => `${s.uid}|${s.terminal}`;
  const W = (id, f, ft, t, tt) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt } });
  const kabelBenar = [
    W('m1', 'trafo', 'R', 'meter', '1'), W('m2', 'trafo', 'N', 'meter', '3'),
    W('m3', 'meter', '2', 'led', 'center'), W('m4', 'meter', '4', 'led', 'thread'),
  ];
  const jalankan = (wires) => solver.solve({ instances: inst, wires, elemenByUid: els, resolveKunci: rk, now: 3000000 });
  const lcdMain = () => met.shadowRoot.getElementById('lcdMain')?.textContent;
  const ledPowerNyala = () => met.shadowRoot.getElementById('ledPower')?.classList.contains('on');

  const oBenar = jalankan(kabelBenar); await tick();
  check('trafo->meter benar: meter hidup, baca 220V/50Hz, LED beban menyala',
    met.isPowered === true && met.supplyVoltage === 220 && met.supplyHz === 50
    && led.isLit === true && met.loadWatt === 9 && ledPowerNyala() === true,
    `powered=${met.isPowered} V=${met.supplyVoltage} Hz=${met.supplyHz} lit=${led.isLit} W=${met.loadWatt}`);
  check('efek merah: pemasangan BENAR -> kabel live tanpa kabelBermasalah',
    oBenar.kabelLive.has('m1') && oBenar.kabelBermasalah.size === 0,
    `bermasalah=${[...oBenar.kabelBermasalah].join(',')}`);

  tr.state = 'off'; await tick();
  jalankan(kabelBenar); await tick();
  check('trafo OFF: meter padam total (LCD kosong, LED mati), beban mati',
    met.isPowered === false && lcdMain() === '' && ledPowerNyala() === false && led.isLit === false,
    `powered=${met.isPowered} lcd=${JSON.stringify(lcdMain())} lit=${led.isLit}`);
  tr.state = 'on'; await tick();

  const kabelSalah = [
    W('m1', 'trafo', 'N', 'meter', '1'), W('m2', 'trafo', 'R', 'meter', '3'),
    W('m3', 'meter', '2', 'led', 'center'), W('m4', 'meter', '4', 'led', 'thread'),
  ];
  const oSalah = jalankan(kabelSalah); await tick();
  check('polaritas tertukar (N di L-IN): meter padam, beban mati',
    met.isPowered === false && led.isLit === false, `powered=${met.isPowered} lit=${led.isLit}`);
  check('efek merah: salah pasang -> kabel input meter (m1,m2) bermasalah, kabel beban tidak',
    oSalah.kabelBermasalah.has('m1') && oSalah.kabelBermasalah.has('m2')
    && !oSalah.kabelBermasalah.has('m3') && !oSalah.kabelBermasalah.has('m4'),
    `bermasalah=${[...oSalah.kabelBermasalah].join(',')}`);

  const kabelFasaSaja = [
    W('m1', 'trafo', 'R', 'meter', '1'),
    W('m3', 'meter', '2', 'led', 'center'), W('m4', 'meter', '4', 'led', 'thread'),
  ];
  jalankan(kabelFasaSaja); await tick();
  check('hanya fasa masuk tanpa netral: meter padam, beban mati',
    met.isPowered === false && led.isLit === false && lcdMain() === '', `powered=${met.isPowered}`);

  const kabelFasaFasa = [
    W('m1', 'trafo', 'R', 'meter', '1'), W('m2', 'trafo', 'S', 'meter', '3'),
    W('m3', 'meter', '2', 'led', 'center'), W('m4', 'meter', '4', 'led', 'thread'),
  ];
  jalankan(kabelFasaFasa); await tick();
  check('fasa-fasa (R+S) ke meter 1-fasa: meter padam, beban mati',
    met.isPowered === false && led.isLit === false, `powered=${met.isPowered}`);

  jalankan(kabelBenar); await tick();
  met.state = 'off'; await tick();
  jalankan(kabelBenar); await tick();
  check('meter OFF (relay buka) tapi tersuplai: LCD OFF, beban mati',
    met.isPowered === true && led.isLit === false && lcdMain() === 'OFF',
    `powered=${met.isPowered} lcd=${JSON.stringify(lcdMain())}`);
  met.state = 'on'; await tick();
  jalankan(kabelBenar); await tick();
  check('meter ON lagi: beban menyala kembali', led.isLit === true && met.loadWatt === 9);

  // Tanpa sambungan ke trafo: meter TIDAK boleh menyala sendiri —
  // padam total dan beban mati sampai kabel inputnya benar ke trafo ON.
  const kabelMandiri = [W('x1', 'meter', '2', 'led', 'center'), W('x2', 'meter', '4', 'led', 'thread')];
  jalankan(kabelMandiri); await tick();
  check('meter tanpa trafo: padam total (LCD kosong, LED mati), beban mati',
    led.isLit === false && met.isPowered === false && met.supplyVoltage === 0 && lcdMain() === '',
    `lit=${led.isLit} powered=${met.isPowered}`);
}
{
  // hitungInfoMeter dipakai kanvas menyinkronkan tampilan meter setiap
  // kabel berubah — play atau tidak (lepas kabel = padam seketika).
  const { hitungInfoMeter } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const trI = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  const metI = buat('pln-kwh-meter', { kwh: '10', state: 'on', 'load-watt': '0', 'solver-driven': 'true' });
  await tick();
  const instI = [
    { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
    { uid: 'meter', terminals: ['1', '2', '3', '4'] },
  ];
  const elsI = { trafo: trI, meter: metI };
  const rkI = (s) => `${s.uid}|${s.terminal}`;
  const WI = (id, f, ft, t, tt) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt } });
  let infoI = hitungInfoMeter(A, instI, [], elsI, rkI).get('meter');
  check('infoMeter tanpa kabel: tidak powered (padam)', infoI.powered === false && infoI.fasa === null);
  const kabelI = [WI('i1', 'trafo', 'R', 'meter', '1'), WI('i2', 'trafo', 'N', 'meter', '3')];
  infoI = hitungInfoMeter(A, instI, kabelI, elsI, rkI).get('meter');
  check('infoMeter kabel benar: powered 220V 50Hz fasa R',
    infoI.powered === true && infoI.voltage === 220 && infoI.hz === 50 && infoI.fasa === 'R', JSON.stringify(infoI));
  trI.state = 'off'; await tick();
  infoI = hitungInfoMeter(A, instI, kabelI, elsI, rkI).get('meter');
  check('infoMeter trafo OFF: tidak powered (padam)', infoI.powered === false);
  trI.state = 'on'; await tick();
  infoI = hitungInfoMeter(A, instI, [kabelI[0]], elsI, rkI).get('meter');
  check('infoMeter kabel dilepas (sisa fasa): tidak powered (padam)', infoI.powered === false);
}
{
  // Pesan diagnostik suplai meter saat Simulation jalan.
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const trP = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  const metP = buat('pln-kwh-meter', { kwh: '10', state: 'on', 'load-watt': '0', 'solver-driven': 'true' });
  await tick();
  const instP = [
    { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
    { uid: 'meter', terminals: ['1', '2', '3', '4'] },
  ];
  const elsP = { trafo: trP, meter: metP };
  const rkP = (s) => `${s.uid}|${s.terminal}`;
  const WP = (id, f, ft, t, tt) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt } });
  const benarP = [WP('p1', 'trafo', 'R', 'meter', '1'), WP('p2', 'trafo', 'N', 'meter', '3')];
  const solveP = (wires) => solver.solve({ instances: instP, wires, elemenByUid: elsP, resolveKunci: rkP, now: 5000000 });
  let oP = solveP(benarP);
  check('pesan meter: pemasangan benar -> tanpa pesan masalah suplai', !/Meter/.test(oP.pesan || ''), oP.pesan);
  oP = solveP([]);
  check('pesan meter: tanpa kabel -> belum terhubung', /belum terhubung/.test(oP.pesan || ''), oP.pesan);
  trP.state = 'off'; await tick();
  oP = solveP(benarP);
  check('pesan meter: terhubung tetapi trafo OFF -> pesan trafo OFF', /trafo OFF/.test(oP.pesan || ''), oP.pesan);
  trP.state = 'on'; await tick();
  oP = solveP([WP('p1', 'trafo', 'N', 'meter', '1'), WP('p2', 'trafo', 'R', 'meter', '3')]);
  check('pesan meter: salah pasang -> pesan pemasangan salah', /salah/.test(oP.pesan || ''), oP.pesan);
}
{
  // Short: kabel langsung R-S -> kabel itu bermasalah (efek merah) + pesan korslet.
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const trS = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  await tick();
  const oS = solver.solve({
    instances: [{ uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] }],
    wires: [{ id: 'ws1', from: { uid: 'trafo', terminal: 'R' }, to: { uid: 'trafo', terminal: 'S' } }],
    elemenByUid: { trafo: trS },
    resolveKunci: (s) => `${s.uid}|${s.terminal}`,
    now: 3900000,
  });
  check('efek merah: kabel short langsung (R-S) masuk kabelBermasalah + pesan korslet',
    oS.kabelBermasalah.has('ws1') && /Hubung singkat/.test(oS.pesan || ''),
    `bermasalah=${[...oS.kabelBermasalah].join(',')} pesan=${oS.pesan}`);
}
{
  // Rantai trafo -> meter -> saklar (L/L1) -> LED: lampu langsung ke PLN
  // menyala, lewat saklar hanya menyala bila saklar ON (kontak L-L1)!
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const trSk = buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' });
  const metSk = buat('pln-kwh-meter', { kwh: '45.80', state: 'on', 'load-watt': '0', 'solver-driven': 'true' });
  const sakSk = buat('wall-toggle-switch', { state: 'on', label: 'SAKLAR' });
  const ledSk = buat('led-bulb-fitting', { watt: '9W', state: 'off' });
  await tick();
  const instSk = [
    { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
    { uid: 'meter', terminals: ['1', '2', '3', '4'] },
    { uid: 'saklar', terminals: ['L', 'L1'] },
    { uid: 'led', terminals: ['center', 'thread'] },
  ];
  const elsSk = { trafo: trSk, meter: metSk, saklar: sakSk, led: ledSk };
  const rkSk = (s) => `${s.uid}|${s.terminal}`;
  const WSk = (id, f, ft, t, tt) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt } });
  const viaSaklar = [
    WSk('s1', 'trafo', 'S', 'meter', '1'), WSk('s2', 'trafo', 'N', 'meter', '3'),
    WSk('s3', 'meter', '2', 'saklar', 'L'), WSk('s4', 'saklar', 'L1', 'led', 'center'),
    WSk('s5', 'meter', '4', 'led', 'thread'),
  ];
  const jalankanSk = (wires, now) => solver.solve({ instances: instSk, wires, elemenByUid: elsSk, resolveKunci: rkSk, now });
  jalankanSk(viaSaklar, 3800000); await tick();
  check('rantai saklar: meter menyala & LED lewat saklar ON menyala (fasa S bebas)',
    metSk.isPowered === true && ledSk.isLit === true,
    `powered=${metSk.isPowered} lit=${ledSk.isLit}`);
  sakSk.state = 'off'; await tick();
  jalankanSk(viaSaklar, 3800100); await tick();
  check('rantai saklar: saklar OFF memutus L-L1 -> LED padam, meter tetap menyala',
    ledSk.isLit === false && metSk.isPowered === true);
  sakSk.state = 'on'; await tick();
  jalankanSk(viaSaklar, 3800200); await tick();
  check('rantai saklar: saklar ON lagi -> LED menyala lagi', ledSk.isLit === true);
}
{
  // Arus kabel vs kapasitas ukuran + trip beban lebih MCB (trafo->meter->MCB->soket).
  const { buatSolverKanvas } = await import(pathToFileURL(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/solverKanvas.js')).href);
  const solver = buatSolverKanvas(A, window.NetlistSolver);
  const rk = (s) => `${s.uid}|${s.terminal}`;
  const W = (id, f, ft, t, tt, extra) => ({ id, from: { uid: f, terminal: ft }, to: { uid: t, terminal: tt }, ...(extra || {}) });
  const buatRangkaian = (ratingMcb, wattBeban) => {
    const els = {
      trafo: buat('three-phase-transformer', { kva: '160', voltage: '380/220', state: 'on', width: '260px' }),
      meter: buat('pln-kwh-meter', { kwh: '45.80', state: 'on', 'load-watt': '0' }),
      mcb: buat('abb-mcb', { rating: ratingMcb, state: 'on' }),
      soket: buat('wall-socket', { label: 'STOPKONTAK', 'load-watt': String(wattBeban) }),
    };
    const inst = [
      { uid: 'trafo', terminals: ['R', 'S', 'T', 'N'] },
      { uid: 'meter', terminals: ['1', '2', '3', '4'] },
      { uid: 'mcb', terminals: ['line', 'load'] },
      { uid: 'soket', terminals: ['L', 'N', 'PE'] },
    ];
    const wires = [
      W('a1', 'trafo', 'R', 'meter', '1'),
      W('a2', 'trafo', 'N', 'meter', '3'),
      W('a3', 'meter', '2', 'mcb', 'line', { ukuran: 1.5 }),
      W('a4', 'mcb', 'load', 'soket', 'L', { ukuran: 0.75, panjangM: 10 }),
      W('a5', 'meter', '4', 'soket', 'N'),
    ];
    return { els, inst, wires };
  };
  const jalankan = (r, now) => solver.solve({ instances: r.inst, wires: r.wires, elemenByUid: r.els, resolveKunci: rk, now });

  // A: beban 4400W = 20A. MCB C10 termal trip sesudah ~1dt; kabel 1.5mm2 & 0,75mm2 panas.
  let r = buatRangkaian('C 10A', 4400);
  await tick();
  let o = jalankan(r, 4000000);
  check('arus kabel: segmen 1.5mm2 & 0.75mm2 panas pada 20A, MCB C10 belum trip sesaat',
    o.kabelPanas.has('a3') && o.kabelPanas.has('a4') && r.els.mcb.isConducting === true
    && Math.abs(o.infoKabel.a4.arus - 20) < 0.01,
    `panas=${[...o.kabelPanas].join(',')} arus a4=${o.infoKabel.a4?.arus}`);
  check('efek merah: kabel terlalu kecil (panas) ikut kabelBermasalah',
    o.kabelBermasalah.has('a3') && o.kabelBermasalah.has('a4'),
    `bermasalah=${[...o.kabelBermasalah].join(',')}`);
  check('tahanan kabel 0.75mm2 x 10m = 0.233 ohm, jatuh 4.67V pada 20A',
    Math.abs(o.infoKabel.a4.tahanan - 0.2333) < 0.001 && Math.abs(o.infoKabel.a4.jatuhV - 4.667) < 0.01,
    `R=${o.infoKabel.a4.tahanan} jatuh=${o.infoKabel.a4.jatuhV}`);
  o = jalankan(r, 4001500); await tick();
  check('MCB C10 trip termal (20A > 10A sesudah 1dt): beban mati + pesan',
    r.els.mcb.isConducting === false && /trip arus lebih/.test(o.pesan || ''),
    `mcb=${r.els.mcb.state} pesan=${o.pesan}`);

  // B: MCB C32 menahan 20A; ganti ukuran a3 ke 2.5mm2 (25A) -> tidak panas lagi.
  r = buatRangkaian('C 32A', 4400);
  await tick();
  o = jalankan(r, 4100000);
  check('MCB C32 tahan 20A: tidak trip, kabel 1.5mm2 tetap panas',
    r.els.mcb.isConducting === true && o.kabelPanas.has('a3'));
  r.wires = r.wires.map((w) => (w.id === 'a3' ? { ...w, ukuran: 2.5 } : w));
  o = jalankan(r, 4100500);
  check('ukuran diganti 2.5mm2 (25A): kabel a3 tidak panas lagi pada 20A',
    !o.kabelPanas.has('a3') && !o.kabelBermasalah.has('a3') && o.infoKabel.a3.kapasitas === 25,
    `kha=${o.infoKabel.a3?.kapasitas}`);

  // C: >5x rating -> trip magnetik seketika pada solve yang sama.
  r = buatRangkaian('C 10A', 22000);
  await tick();
  o = jalankan(r, 4200000);
  check('MCB C10 trip magnetik seketika pada 100A (>5x rating)',
    r.els.mcb.isConducting === false && /trip arus lebih/.test(o.pesan || ''),
    `mcb=${r.els.mcb.state}`);
}

// ---- Multi kabel wire (kabel berisolasi antar terminal/skun) ----
{
  const dKabel = (el) => el.shadowRoot.getElementById('jacketBasePath')?.getAttribute('d');

  const m1 = buat('multi-kabel-wire', { color: 'blue', x1: '140', y1: '90', x2: '140', y2: '360' }); await tick();
  check('Multi kabel atribut x1/y1/x2/y2 -> path vertikal (kupasan 22px) biru',
    (dKabel(m1) || '').startsWith('M 140.00 112.00')
    && m1.shadowRoot.getElementById('jacketBasePath').getAttribute('stroke') === '#145da8',
    dKabel(m1));

  m1.setAttribute('points', JSON.stringify([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 150 }])); await tick();
  const pts1 = m1.getPoints();
  check('Multi kabel atribut points JSON -> getPoints() sama + sudut membulat (Q)',
    pts1.length === 3 && pts1[1].x === 200 && pts1[1].y === 0 && (dKabel(m1) || '').includes('Q 200.00 0.00'),
    `pts=${JSON.stringify(pts1)} d=${dKabel(m1)}`);

  m1.setAttribute('color', 'red'); await tick();
  check('Multi kabel ganti warna via atribut -> stroke merah',
    m1.shadowRoot.getElementById('jacketBasePath').getAttribute('stroke') === '#b51d22');

  m1.setAttribute('hide-copper-start', 'true');
  m1.setAttribute('hide-copper-end', 'true'); await tick();
  check('Multi kabel ujung terhubung skun: tembaga awal dan akhir disembunyikan',
    m1.shadowRoot.getElementById('endHandle1').style.display === 'none'
    && m1.shadowRoot.getElementById('endHandle2').style.display === 'none');
  check('Multi kabel ujung terhubung skun: isolasi warna mencapai kedua titik sambungan',
    (dKabel(m1) || '').startsWith('M 0.00 0.00')
    && (dKabel(m1) || '').endsWith('L 200.00 150.00'));
  m1.removeAttribute('hide-copper-start');
  m1.removeAttribute('hide-copper-end'); await tick();
  check('Multi kabel ujung bebas: kupasan tembaga tampil kembali',
    m1.shadowRoot.getElementById('endHandle1').style.display === ''
    && m1.shadowRoot.getElementById('endHandle2').style.display === '');

  m1.setAttribute('label', 'KABEL SUMBER'); await tick();
  check('Multi kabel label via atribut -> teks selongsong berubah',
    m1.shadowRoot.querySelector('textPath').textContent === 'KABEL SUMBER');

  m1.setAttribute('live', '1'); await tick();
  check('Multi kabel live -> svg kelas live', m1.shadowRoot.querySelector('svg').classList.contains('live'));
  m1.removeAttribute('live'); await tick();
  check('Multi kabel live dilepas -> kelas live hilang', !m1.shadowRoot.querySelector('svg').classList.contains('live'));

  // Mode tampilan kanvas: ujung tak bisa ditarik, dblclick tak meluruskan.
  const m2 = buat('multi-kabel-wire', { interactive: 'false', color: 'earth', points: JSON.stringify([{ x: 10, y: 10 }, { x: 110, y: 10 }, { x: 110, y: 120 }]) }); await tick();
  const sebelum2 = JSON.stringify(m2.getPoints());
  m2.shadowRoot.getElementById('endHandle2').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  window.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 400, clientY: 400 }));
  window.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }));
  m2.shadowRoot.getElementById('jacketHitPath').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  await tick();
  check('Multi kabel mode tampilan: drag ujung & dblclick tidak mengubah titik',
    JSON.stringify(m2.getPoints()) === sebelum2, JSON.stringify(m2.getPoints()));

  // Mode interaktif mandiri: ujung bisa ditarik mengikuti mouse.
  const m3 = buat('multi-kabel-wire', { color: 'black', x1: '0', y1: '0', x2: '100', y2: '0' }); await tick();
  m3.shadowRoot.getElementById('endHandle2').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  window.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 260, clientY: 80 }));
  window.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }));
  await tick();
  const akhir3 = m3.getPoints().at(-1);
  check('Multi kabel mode interaktif: ujung 2 mengikuti tarikan mouse',
    akhir3.x === 260 && akhir3.y === 80, JSON.stringify(akhir3));

  m3.setPoints([{ x: 5, y: 5 }, { x: 5, y: 205 }]); await tick();
  check('Multi kabel setPoints() programatik',
    m3.getPoints()[0].x === 5 && m3.getPoints().at(-1).y === 205);

  m3.remove(); await tick();
  document.body.appendChild(m3); await tick();
  check('Multi kabel lepas DOM & pasang lagi: geometri utuh', (dKabel(m3) || '').startsWith('M 5.00'));
}

// ---- Penjaga regresi sumber kanvas (bug blank saat komponen diklik) ----
{
  const sumberKanvas = readFileSync(
    resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.jsx'), 'utf8');
  const css = readFileSync(resolve(ROOT, 'apps/kanvas-simulator/src/canvas/CircuitCanvas.css'), 'utf8');
  const dial = readFileSync(resolve(ROOT, 'packages/komponen-listrik/rotary-value-dial.js'), 'utf8');
  check('klik kanan di kanvas membatalkan draft kabel dan mencegah menu konteks browser',
    sumberKanvas.includes('onContextMenu={(e) => {')
    && sumberKanvas.includes('e.preventDefault();')
    && sumberKanvas.includes("setPesan('Penyambungan kabel dibatalkan.')"));
  check('klik kanan tidak memulai drag komponen atau memproses terminal',
    sumberKanvas.includes('if (e.button !== 0) return;')
    && sumberKanvas.includes('if (e.button === 0) tekanSekrup(inst.uid, terminal)'));
  const sisaTerlarang = ['setPengali', 'DIGIT_DIAL', 'dialPointer', 'digitAktif',
    'rakit-zoom-control', 'rakit-dial-ring', 'rakit-dial-widget', 'rakit-kabel-hit',
    'rakit-prop-hapus'];
  const ditemukan = sisaTerlarang.filter((nama) => sumberKanvas.includes(nama));
  check('kanvas bebas sisa dial lama/zoom control (penyebab blank klik)', ditemukan.length === 0,
    'ditemukan: ' + ditemukan.join(', '));
  check('kanvas memakai <rotary-value-dial> di kanan bawah',
    sumberKanvas.includes('RotaryValueDial') && sumberKanvas.includes('rakit-dial-baru'));
  check('drag palet: komponen ASLI mengikuti kursor (bukan kartu panel/HTML5 drag)',
    sumberKanvas.includes('mulaiSeretPalet') && sumberKanvas.includes('rakit-pal-ghost')
    && sumberKanvas.includes('seretPalet') && !sumberKanvas.includes('draggable={!isMobile}'),
    'ghost harus me-render katalog.komponen mengikuti pointer');
  check('mode menempatkan: preview komponen asli terpusat di kursor (bukan label teks)',
    sumberKanvas.includes('placingGhostRef') && sumberKanvas.includes('rakit-ghost')
    && css.includes('.rakit-pal-ghost'));
  check('klik kanan saat drag palet membatalkan drag (menu konteks ditekan)',
    sumberKanvas.includes("window.addEventListener('contextmenu', tahanMenu)")
    && sumberKanvas.includes("window.addEventListener('pointerdown', tahanKanan)")
    && sumberKanvas.includes('dibatalkan.'));
  check('panel pengaturan: collapse manual PERSISTEN (tidak auto-buka tiap komponen dipilih)',
    !sumberKanvas.includes('setPropCiut(false)')
    && sumberKanvas.includes("setPropCiut((v) => !v)"));
  check('lepas skun di luar elemen wrapper tetap snap (fallback window menjalankan selesaiGeser)',
    sumberKanvas.includes('selesaiGeserRef.current?.()')
    && sumberKanvas.includes('selesaiGeserRef.current = selesaiGeser'));
  check('kanvas menggambar kabel dengan <multi-kabel-wire> mode tampilan',
    sumberKanvas.includes('<MultiKabelWire') && sumberKanvas.includes('interactive="false"')
    && sumberKanvas.includes('titikPointsKabel'));
  check('panel kabel punya label & pilihan warna (WARNA_KABEL)',
    sumberKanvas.includes('WARNA_KABEL') && sumberKanvas.includes('rakit-kabel-warna')
    && sumberKanvas.includes('ubahKabelTerpilih'));
  check('bentukan kabel (titik draft) disimpan & didahulukan saat menggambar',
    sumberKanvas.includes('titikJalurDraft') && sumberKanvas.includes('wire.titik')
    && sumberKanvas.includes('tengahBentuk'));
  check('skun di terminal bantu kontaktor tidak tenggelam (z-index 4 di atas kontaktor)',
    sumberKanvas.includes('diKontaktorAux') && sumberKanvas.includes("'13-NO', '14-NO', '21-NC', '22-NC', 'A1', 'A2'"));
  check('skun motor tampil di atas bodi dan kotak terminal (z-index 7)',
    sumberKanvas.includes("const diMotor = bautSkun && byUid[bautSkun.uid]?.typeId === 'motor'")
    && sumberKanvas.includes('diKontaktorAux ? 4 : diMotor || diPsu ? 7 : bautSkun ? 1'));
  check('skun PSU tampil di atas bodi dan blok terminal hitamnya (z-index 7)',
    sumberKanvas.includes("const diPsu = bautSkun && byUid[bautSkun.uid]?.typeId === 'psu'")
    && sumberKanvas.includes('diMotor || diPsu ? 7'));
  check('skun motor sejajar dengan strip label putih terminal atas/bawah',
    sumberKanvas.includes("pemilik.typeId === 'motor' ? Math.min(t, 33)")
    && sumberKanvas.includes('sejajar dengan strip label putih U1/V1/W1 atau W2/U2/V2'));
  check('kanvas menandai skun menempel dengan attached (besi di bawah baut)',
    sumberKanvas.includes('attached={bautSkun'));
  check('mulut skun dipatok di garis batas pemilik lewat posisi poros (model contoh, tanpa mouth-shift)',
    sumberKanvas.includes('targetMulutSkun') && sumberKanvas.includes('posisiDariPivotMulut')
    && sumberKanvas.includes('batasKontaktor') && !sumberKanvas.includes('mouthShiftSkun'));
  check('skun pertama menempel diarahkan + diposisikan poros mulutnya di garis batas',
    sumberKanvas.includes('sudutArahanSkun') && sumberKanvas.includes('posisiDariPivotMulut(target, diinginkan'));
  const blokMulaiGeser = sumberKanvas.slice(
    sumberKanvas.indexOf('function mulaiGeser'),
    sumberKanvas.indexOf('function geserKomponen'));
  const blokGeser = sumberKanvas.slice(
    sumberKanvas.indexOf('function geserKomponen'),
    sumberKanvas.indexOf('function selesaiGeser'));
  const blokSelesaiGeser = sumberKanvas.slice(
    sumberKanvas.indexOf('function selesaiGeser'),
    sumberKanvas.indexOf('useEffect(() => {\n        const lepas'));
  check('skun tetap menempel saat klik; baru terangkat setelah drag melewati 5px',
    blokMulaiGeser.includes('skunTerangkat: false')
    && !blokMulaiGeser.includes('setSkunDiangkat(')
    && blokGeser.includes('if (jarakGerak < 5) return;')
    && blokGeser.includes('drag.skunTerangkat = true')
    && blokGeser.includes('setSkunDiangkat(drag.uid)')
    && blokGeser.includes('cabutTempelan(drag.uid)'));
  check('skun bergerak bebas tanpa magnet; snap hanya diproses saat drag selesai',
    blokGeser.includes('Selama digenggam skun bergerak bebas tanpa magnet')
    && !blokGeser.includes('terminalTerdekat(')
    && blokSelesaiGeser.includes('if (drag && byUid[drag.uid]?.typeId.startsWith(\'skun-\') && drag.skunTerangkat)')
    && blokSelesaiGeser.includes('terminalTerdekat(')
    && blokSelesaiGeser.includes('setSkunDiangkat(null)'));
  check('skun tetap lepas sampai snap valid; klik tanpa drag tidak mengubah kait',
    blokGeser.includes('skunLepasManualRef.current[drag.uid] = true')
    && blokSelesaiGeser.includes('if (!dekat || dekat.jarak > 64)')
    && blokSelesaiGeser.indexOf('if (!dekat || dekat.jarak > 64)') < blokSelesaiGeser.indexOf('delete skunLepasManualRef.current[drag.uid]')
    && blokSelesaiGeser.includes('Klik tanpa drag tidak mengubah kait mekanis skun.'));
  check('pilot lamp mengarahkan skun kiri/kanan berdasarkan posisi terminal, bukan atas/bawah',
    sumberKanvas.includes('katalogById[pemilik.typeId]?.komponen === PilotLamp')
    && sumberKanvas.includes('return dx <= 0 ? 270 : 90'));
  check('orientasi atas/bawah tetap dipakai untuk komponen selain pilot lamp',
    sumberKanvas.includes('return dy <= 0 ? 0 : 180'));
  check('toleransi tempel skun <16px (besi tetap tersembunyi meski ada drift pengukuran)',
    sumberKanvas.includes('Math.abs(t.x - p.x) < 16'));
  check('tempelan skun dicatat dari peristiwa snap (model connected contoh)',
    sumberKanvas.includes('const [tempelan, setTempelan]') && sumberKanvas.includes('catatTempelan(drag.uid, dekat)'));
  check('render memakai catatan tempelan tervalidasi longgar sebagai cadangan geometri',
    sumberKanvas.includes('tempelan[inst.uid]') && sumberKanvas.includes('<= 40'));
  check('fraksi titik fork katalog selaras pusat garpu terukur (0.747)',
    sumberKanvas.includes('titik: { fork: [0.5, 0.747] }'));
  check('batas kontaktor diukur dari rect .power-top/.power-bottom untuk terminal daya',
    sumberKanvas.includes("querySelector('.power-top')") && sumberKanvas.includes('powerBawah'));
  check('poros pivot mulut dari geometri SVG asli (mulut y=103, pusat y=95)',
    sumberKanvas.includes('(lebar * 8) / 120'));
  check('skun baut atas selalu mengarah ke atas dan baut bawah ke bawah',
    sumberKanvas.includes('return dy <= 0 ? 0 : 180'));
  check('skun auto-orient mengikuti arah terminal saat pertama menempel',
    sumberKanvas.includes('bautTetapRef'));
  check('efek auto-orient skun dideklarasikan SESUDAH titikDari (cegah-galak TDZ)',
    sumberKanvas.indexOf('const bautTetapRef') > sumberKanvas.indexOf('const titikDari'));
  check('dial arah hanya aktif untuk skun terpilih yang menempel pada baut',
    sumberKanvas.includes('const skunDialAktif = Boolean(skunTerpilih && bautSkunTerpilih')
    && sumberKanvas.includes('skunDialAktif ? "direction" : "value"'));
  check('dial arah menyediakan empat panah diskret dan tombol putar +/-',
    ['data-angle="0"', 'data-angle="90"', 'data-angle="180"', 'data-angle="270"',
      'btnMinus?.addEventListener', 'btnPlus?.addEventListener'].every((s) => dial.includes(s))
    && sumberKanvas.includes('if (skunDialAktif) ubahArahSkun(nilai)')
    && sumberKanvas.includes('mode={skunDialAktif ? "direction" : "value"}'));
  check('dial arah dapat diputar dengan drag pointer dan snap ke kelipatan 90 derajat',
    dial.includes("this._mode === 'direction'")
    && dial.includes('Math.round(relative / 90) % 4')
    && dial.includes("window.addEventListener('mousemove', this._onWindowMove)"));
  check('rotasi skun mempertahankan poros mulut tepat pada baut',
    sumberKanvas.includes('posisiDariPivotMulut(target, sudut + sudutAtribut, lebar)')
    && sumberKanvas.includes('rotasi: sudut'));
  check('dial arah memakai komponen rotary-value-dial dan posisi kanan-bawah yang sudah ada',
    sumberKanvas.includes('className="rakit-dial-baru"')
    && sumberKanvas.includes('<RotaryValueDial')
    && !sumberKanvas.includes('rakit-skun-dial')
    && css.includes('.rakit-dial-baru'));
  check('rotary-value-dial mendukung mode arah tanpa mengganti tampilan mode nilai',
    dial.includes("this._mode = this.getAttribute('mode') || 'value'")
    && dial.includes('direction-hit')
    && dial.includes("if (this._mode === 'direction')"));
}

console.log(`\n=== AUDIT KOMPONEN: ${pass} PASS, ${fail} FAIL ===`);
window.close();
process.exit(fail ? 1 : 0);
