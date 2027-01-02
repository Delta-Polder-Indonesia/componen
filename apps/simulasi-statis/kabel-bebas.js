/**
 * KabelBebas.js — Phase 3: kanvas kabel bebas <skun-wire> antar-terminal.
 *
 * Lapisan ini TIDAK mengubah komponen material. Ia bekerja di atas perilaku
 * <skun-wire> apa adanya:
 *  - host <skun-wire> adalah `position:fixed; inset:0` dan koordinat
 *    ujungnya adalah koordinat VIEWPORT (clientX/clientY), sama dengan
 *    hasil getBoundingClientRect() terminal — jadi snap = setEndpoints()
 *    ke titik tengah terminal.
 *  - komponen sendiri yang menggerakkan ujung saat drag dan memancarkan
 *    `wire-drag` (selama bergerak) serta `wire-drop` (saat lepas) dengan
 *    detail {id, activeHandle/releasedHandle, start, end}.
 *  - lapisan ini hanya: mencari terminal terdekat, menandai valid/tidak
 *    valid selama drag, memvalidasi pasangan terminal, men-snap ujung ke
 *    titik terminal (atau mengembalikan ke posisi asal bila ditolak),
 *    lalu mendaftarkan kabel aktif sebagai link 'wire' ke netlist solver.
 *
 * Validasi korslet dilakukan BEFORE kabel masuk netlist, berdasarkan net
 * aktual kedua terminal: komponen terhubung yang dibentuk link-link kabel
 * permanen (kind 'wire' pada netlist, termasuk kabel bebas lain) tidak
 * boleh mencampur potensial berbeda (R/S/T/N). Korslet tidak langsung
 * lewat terminal bersama (dua kabel pada terminal yang sama) ikut tertolak
 * karena komponen gabungannya dihitung utuh.
 *
 * Titik snap terminal atas TOR (1L1/3L2/5L3) memakai offset logis adapter
 * (terminalSnapPoint) karena pin tembaga itu tidak punya data-terminal.
 */
(function (global) {
    'use strict';

    const SNAP_RADIUS = 56; // px viewport
    const WIRE_DEFS = [
        { id: 'kabelR', color: '#dc2626', lugType: 'fork', label: 'R (merah)' },
        { id: 'kabelS', color: '#eab308', lugType: 'fork', label: 'S (kuning)' },
        { id: 'kabelT', color: '#18181b', lugType: 'ring', label: 'T (hitam)' },
        { id: 'kabelN', color: '#2563eb', lugType: 'fork', label: 'N (biru)' }
    ];

    function createKabelBebas(opts) {
        const A = opts.adapter;
        const NS = opts.solver;
        const netlist = opts.netlist;
        const schedule = opts.schedule || (() => {});
        const log = opts.log || (() => {});
        const elemen = opts.elemen || {};          // compId -> elemen komponen
        const terminalNet = opts.terminalNet || {}; // "compId|terminal" -> nama net
        const dockEl = opts.dockEl || null;
        const listEl = opts.listEl || null;
        const hostEl = opts.hostEl || document.body;

        const registry = Object.keys(terminalNet).map((key) => {
            const sep = key.indexOf('|');
            const compId = key.slice(0, sep);
            const terminal = key.slice(sep + 1);
            return { key, compId, terminal, net: terminalNet[key], el: elemen[compId] || null };
        }).filter((e) => !!e.el);

        // Phase 5: daftarkan net baru (H.*/DC.*) ke netlist bila belum ada,
        // agar link kabel bebas yang menunjuknya sah bagi solver.
        (opts.netBaru || (A && A.NET_BARU) || []).forEach((def) => {
            if (def && def.name && !netlist.nets[def.name]) {
                netlist.nets[def.name] = { name: def.name, potential: def.potential || null, source: false };
            }
        });

        const registryByKey = {};
        registry.forEach((e) => { registryByKey[e.key] = e; });

        // Phase 5: potensial net baru (H.* rumah, DC.* kontrol) dari adapter
        // dipakai sebagai fallback bila net belum terdaftar di netlist skenario.
        const potensiBaru = opts.potensiNetBaru || (A && A.NET_POTENTIALS_BARU) || {};
        function potensiNet(net) {
            const n = netlist.nets[net];
            if (n && n.potential) return n.potential;
            return potensiBaru[net] || null;
        }

        /* ---- union-find potensial atas link kabel permanen ---- */
        function potensiGabungan(netA, netB, excludeWireId) {
            const parent = {};
            Object.keys(netlist.nets).forEach((n) => { parent[n] = n; });
            function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
            function union(a, b) { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; }
            netlist.links.forEach((l) => {
                if (l.kind !== 'wire') return;
                if (excludeWireId && l.id === 'kabel-bebas:' + excludeWireId) return;
                union(l.from, l.to);
            });
            union(netA, netB);
            const root = find(netA);
            const pots = {};
            Object.keys(netlist.nets).forEach((n) => {
                if (find(n) === root && potensiNet(n)) pots[potensiNet(n)] = true;
            });
            return Object.keys(pots).sort();
        }

        /* ---------------- state kabel ---------------- */
        const wires = {};    // id -> {id,label,color,el,ends:{start:{ref},end:{ref}},energized}
        const dragOrigin = {}; // wireId -> {start:{x,y},end:{x,y}} sebelum drag

        function endLain(end) { return end === 'start' ? 'end' : 'start'; }
        function refLabel(ref) { return ref ? (ref.compId + ' ' + ref.terminal + ' → ' + ref.net) : 'bebas'; }

        function validasiRef(wireId, end, ref) {
            const wire = wires[wireId];
            if (!wire) return { ok: false, kode: 'kabel-tidak-dikenal', alasan: 'Kabel ' + wireId + ' tidak dikenal.' };
            if (!ref || !ref.net) return { ok: false, kode: 'di-luar-registry', alasan: 'Terminal di luar registry kabel bebas.' };
            const other = wire.ends[endLain(end)].ref;
            if (other && other.compId === ref.compId && other.terminal === ref.terminal) {
                return { ok: false, kode: 'terminal-sama', alasan: 'Kedua ujung ' + wireId + ' pada terminal yang sama (' + ref.compId + ' ' + ref.terminal + ').' };
            }
            if (!other) return { ok: true };
            if (other.net === ref.net) return { ok: true, netSama: true };
            const pots = potensiGabungan(other.net, ref.net, wireId);
            if (pots.length > 1) {
                return {
                    ok: false, kode: 'korslet', potensi: pots,
                    alasan: 'Korsleting ' + pots.join('–') + ': menghubungkan net ' + other.net + ' dengan ' + ref.net + '.'
                };
            }
            return { ok: true };
        }

        function validasi(wireId, end, compId, terminal) {
            const net = terminalNet[compId + '|' + terminal];
            if (!net) return { ok: false, kode: 'di-luar-registry', alasan: 'Terminal ' + compId + ' ' + terminal + ' tidak ada di registry.' };
            return validasiRef(wireId, end, { compId, terminal, net });
        }

        function klasifikasi(wireId, end) {
            const out = {};
            registry.forEach((e) => {
                const v = validasiRef(wireId, end, { compId: e.compId, terminal: e.terminal, net: e.net });
                out[e.key] = { valid: v.ok, kode: v.kode || null, alasan: v.alasan || null, net: e.net };
            });
            return out;
        }

        function titikTerminal(entry) {
            return A.terminalSnapPoint(entry.el, entry.terminal);
        }

        function terminalTerdekat(point, radius) {
            if (!point) return null;
            const r = radius == null ? SNAP_RADIUS : radius;
            let best = null;
            registry.forEach((e) => {
                const pt = titikTerminal(e);
                if (!pt) return;
                const jarak = Math.hypot(pt.x - point.x, pt.y - point.y);
                if (jarak <= r && (!best || jarak < best.jarak)) {
                    best = { compId: e.compId, terminal: e.terminal, net: e.net, key: e.key, point: pt, jarak };
                }
            });
            return best;
        }

        /* ---- sinkronkan link kabel ini ke netlist ---- */
        function sinkronLink(wire) {
            const linkId = 'kabel-bebas:' + wire.id;
            for (let i = netlist.links.length - 1; i >= 0; i--) {
                if (netlist.links[i].id === linkId) netlist.links.splice(i, 1);
            }
            const a = wire.ends.start.ref;
            const b = wire.ends.end.ref;
            if (a && b && a.net !== b.net) netlist.links.push(NS.wire(a.net, b.net, linkId));
        }

        function setUjungKeTitik(wire, end, pt) {
            if (!pt || !wire.el || typeof wire.el.setEndpoints !== 'function') return;
            const ep = wire.el.endpoints || { start: { x: 0, y: 0 }, end: { x: 0, y: 0 } };
            if (end === 'start') wire.el.setEndpoints(pt.x, pt.y, ep.end.x, ep.end.y);
            else wire.el.setEndpoints(ep.start.x, ep.start.y, pt.x, pt.y);
        }

        function pasang(wireId, end, compId, terminal) {
            const wire = wires[wireId];
            const verdict = validasi(wireId, end, compId, terminal);
            if (!verdict.ok) return verdict;
            const entry = registryByKey[compId + '|' + terminal];
            wire.ends[end].ref = { compId, terminal, net: terminalNet[compId + '|' + terminal] };
            const pt = entry ? titikTerminal(entry) : null;
            if (pt) setUjungKeTitik(wire, end, pt);
            sinkronLink(wire);
            renderDaftar();
            schedule();
            log('Kabel ' + wireId + ' ujung ' + end + ' tercolok ke ' + compId + ' ' + terminal +
                (verdict.netSama ? ' (net sama dengan ujung lain — tidak menambah jalur).' : '.'));
            return verdict;
        }

        function lepas(wireId, end) {
            const wire = wires[wireId];
            if (!wire) return;
            wire.ends[end].ref = null;
            sinkronLink(wire);
            renderDaftar();
            schedule();
        }

        function lepasSemua(silent) {
            Object.keys(wires).forEach((id) => {
                wires[id].ends.start.ref = null;
                wires[id].ends.end.ref = null;
                sinkronLink(wires[id]);
            });
            renderDaftar();
            if (!silent) log('Semua kabel bebas dilepas dari terminal.');
            schedule();
        }

        function daftarKabel() {
            return WIRE_DEFS.map((d) => {
                const w = wires[d.id];
                return {
                    id: d.id, label: d.label, color: d.color,
                    start: w.ends.start.ref ? Object.assign({}, w.ends.start.ref) : null,
                    end: w.ends.end.ref ? Object.assign({}, w.ends.end.ref) : null,
                    energized: !!w.energized
                };
            });
        }

        function reposisiSemua() {
            Object.keys(wires).forEach((id) => {
                const w = wires[id];
                ['start', 'end'].forEach((end) => {
                    const ref = w.ends[end].ref;
                    if (!ref) return;
                    const entry = registryByKey[ref.compId + '|' + ref.terminal];
                    if (entry) { const pt = titikTerminal(entry); if (pt) setUjungKeTitik(w, end, pt); }
                });
            });
        }

        function perbaruiEnergized(res) {
            if (!res || !res.energized) return;
            Object.keys(wires).forEach((id) => {
                const w = wires[id];
                const a = w.ends.start.ref, b = w.ends.end.ref;
                const on = !!(a && b && res.energized.has(a.net) && res.energized.has(b.net));
                if (on !== w.energized) {
                    w.energized = on;
                    try {
                        if (w.el) w.el.energized = on; // setter komponen: alur cahaya saat bertegangan
                    } catch (e) { if (w.el) w.el.setAttribute('energized', on ? 'true' : 'false'); }
                }
            });
            renderDaftar();
        }

        /* ---------------- daftar kabel di panel ---------------- */
        let lastListSig = '';
        function renderDaftar() {
            if (!listEl) return;
            const rows = daftarKabel();
            const sig = rows.map((r) => r.id + ':' + (r.start ? r.start.compId + r.start.terminal : '-') + '>' +
                (r.end ? r.end.compId + r.end.terminal : '-') + ':' + (r.energized ? '1' : '0')).join('|');
            if (sig === lastListSig) return;
            lastListSig = sig;
            listEl.textContent = '';
            rows.forEach((r) => {
                const li = document.createElement('li');
                li.className = 'kabel-row';
                const chip = document.createElement('span');
                chip.className = 'kabel-chip';
                chip.style.background = r.color;
                const both = r.start && r.end;
                const status = r.energized ? '⚡ bertegangan'
                    : both ? (r.start.net === r.end.net ? 'satu net (loop)' : 'aktif di netlist')
                    : (r.start || r.end) ? 'sebagian tercolok' : 'bebas';
                const text = document.createElement('span');
                text.textContent = r.id + ' (' + r.label + '): ' + refLabel(r.start) + '  ⇄  ' + refLabel(r.end) + '  —  ' + status;
                li.appendChild(chip);
                li.appendChild(text);
                listEl.appendChild(li);
            });
        }

        /* ---------------- penandaan terminal selama drag ---------------- */
        const marker = document.createElement('div');
        marker.className = 'snap-marker';
        marker.style.display = 'none';
        document.body.appendChild(marker);

        let highlighted = []; // {node} yang diberi boxShadow sementara
        function bersihkanTanda() {
            highlighted.forEach((n) => { try { n.style.boxShadow = ''; } catch (e) {} });
            highlighted = [];
            marker.style.display = 'none';
            marker.className = 'snap-marker';
        }

        function tandaiDrag(wireId, end, nearest) {
            bersihkanTanda();
            registry.forEach((e) => {
                const v = validasiRef(wireId, end, { compId: e.compId, terminal: e.terminal, net: e.net });
                if (!v.ok) return;
                const node = A.terminalNode(e.el, e.terminal);
                if (node) { node.style.boxShadow = '0 0 0 2px rgba(55,214,122,.45)'; highlighted.push(node); }
            });
            if (nearest) {
                const v = validasiRef(wireId, end, { compId: nearest.compId, terminal: nearest.terminal, net: nearest.net });
                const node = A.terminalNode((elemen[nearest.compId] || null), nearest.terminal);
                if (node) { node.style.boxShadow = v.ok ? '0 0 0 3px #37d67a' : '0 0 0 3px #ff5347'; highlighted.push(node); }
                marker.className = 'snap-marker ' + (v.ok ? 'valid' : 'invalid');
                marker.style.display = 'block';
                marker.style.left = nearest.point.x + 'px';
                marker.style.top = nearest.point.y + 'px';
                marker.title = nearest.compId + ' ' + nearest.terminal + (v.ok ? ' — valid' : ' — TIDAK VALID: ' + v.alasan);
            }
        }

        /* ---------------- pembuatan elemen <skun-wire> ---------------- */
        function titikParkir(i, end) {
            let left = 90, top = 140;
            if (dockEl && typeof dockEl.getBoundingClientRect === 'function') {
                const r = dockEl.getBoundingClientRect();
                if (r && r.width) { left = r.left + 90; top = r.top + 34; }
            }
            return end === 'start'
                ? { x: left + (i % 2) * 240, y: top + Math.floor(i / 2) * 74 }
                : { x: left + (i % 2) * 240 + 150, y: top + Math.floor(i / 2) * 74 + 26 };
        }

        const disposers = [];
        function bind(win, type, fn, opts) {
            win.addEventListener(type, fn, opts);
            disposers.push(() => win.removeEventListener(type, fn, opts));
        }

        WIRE_DEFS.forEach((def, i) => {
            const wireEl = document.createElement('skun-wire');
            wireEl.id = def.id;
            wireEl.setAttribute('color', def.color);
            wireEl.setAttribute('lug-type', def.lugType);
            const p1 = titikParkir(i, 'start'), p2 = titikParkir(i, 'end');
            wireEl.setAttribute('x1', String(Math.round(p1.x)));
            wireEl.setAttribute('y1', String(Math.round(p1.y)));
            wireEl.setAttribute('x2', String(Math.round(p2.x)));
            wireEl.setAttribute('y2', String(Math.round(p2.y)));
            wireEl.setAttribute('energized', 'false');
            hostEl.appendChild(wireEl);

            wires[def.id] = {
                id: def.id, label: def.label, color: def.color, el: wireEl,
                ends: { start: { ref: null }, end: { ref: null } }, energized: false
            };

            // Simpan posisi asal SEBELUM komponen mulai menggerakkan ujung.
            const capture = () => {
                try { dragOrigin[def.id] = JSON.parse(JSON.stringify(wireEl.endpoints)); }
                catch (e) { dragOrigin[def.id] = null; }
            };
            bind(wireEl, 'mousedown', capture);
            bind(wireEl, 'touchstart', capture);

            bind(wireEl, 'wire-drag', (e) => {
                const d = e.detail || {};
                const handle = d.activeHandle;
                if (handle !== 'start' && handle !== 'end') return; // 'bend': geser lengkungan saja
                if (!dragOrigin[def.id]) {
                    dragOrigin[def.id] = { start: { x: d.start.x, y: d.start.y }, end: { x: d.end.x, y: d.end.y } };
                }
                const pt = handle === 'start' ? d.start : d.end;
                tandaiDrag(def.id, handle, terminalTerdekat(pt));
            });

            bind(wireEl, 'wire-drop', (e) => {
                const d = e.detail || {};
                const handle = d.releasedHandle;
                const origin = dragOrigin[def.id];
                delete dragOrigin[def.id];
                if (handle !== 'start' && handle !== 'end') { bersihkanTanda(); return; }
                const pt = handle === 'start' ? d.start : d.end;
                const nearest = terminalTerdekat(pt);
                bersihkanTanda();
                if (!nearest) {
                    lepas(def.id, handle);
                    log('Ujung ' + handle + ' kabel ' + def.id + ' dilepas bebas (tidak menempel terminal).');
                    return;
                }
                const result = pasang(def.id, handle, nearest.compId, nearest.terminal);
                if (!result.ok) {
                    if (origin && wireEl.endpoints) {
                        wireEl.setEndpoints(origin.start.x, origin.start.y, origin.end.x, origin.end.y);
                    }
                    log('⚠ Kabel ' + def.id + ' DITOLAK di ' + nearest.compId + ' ' + nearest.terminal + ': ' + result.alasan + ' Ujung dikembalikan ke posisi asal.');
                    renderDaftar();
                }
            });
        });

        // Koordinat skun adalah viewport: reposisi saat halaman bergerak.
        bind(window, 'scroll', reposisiSemua, { passive: true, capture: true });
        bind(window, 'resize', reposisiSemua);

        renderDaftar();

        return {
            pasang, lepas, lepasSemua, validasi, klasifikasi,
            terminalTerdekat, titikTerminal, reposisiSemua, perbaruiEnergized,
            daftarKabel, registry, potensiNet,
            wires: () => wires,
            destroy() {
                disposers.forEach((fn) => { try { fn(); } catch (e) {} });
                Object.keys(wires).forEach((id) => { const elx = wires[id].el; if (elx && elx.parentNode) elx.parentNode.removeChild(elx); });
                if (marker.parentNode) marker.parentNode.removeChild(marker);
                bersihkanTanda();
            }
        };
    }

    global.SimKabelBebas = { create: createKabelBebas, SNAP_RADIUS, WIRE_DEFS };
})(window);
