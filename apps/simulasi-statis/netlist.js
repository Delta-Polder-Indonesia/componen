/**
 * Netlist.js — Mesin solver rangkaian (Phase 2, docs/RENCANA-SIMULASI.md).
 *
 * Model:
 *  - Net    : titik simpul bernama, boleh membawa label potensial
 *             ('R' | 'S' | 'T' | 'N' | null) untuk deteksi hubung singkat.
 *  - Link   : penghubung dua net. `wire` = selalu tertutup;
 *             `contact` = tertutup bila fungsi closed()-nya true
 *             (fungsi ini membaca keadaan komponen asli via adapter,
 *             jadi selalu segar di setiap iterasi).
 *  - Coil   : koil yang bila KEDUA ujungnya bertegangan harus diaktifkan
 *             (apply(true/false) = energize komponen asli). Perubahan
 *             keadaan koil mengubah kontak-kontaknya -> solver mengulang
 *             BFS sampai tidak ada koil yang berubah (titik setimbang).
 *             Inilah yang membuat seal-in & rantai seri bekerja umum.
 *  - Load   : beban/indikator; dievaluasi sesudah konvergensi.
 *             `terminals` + `needs:'all'|'any'`, atau `check(live, hasil)`
 *             kustom (boleh melihat hasil load sebelumnya).
 *  - Sumber : net yang selalu bertegangan (seed BFS).
 *
 * Deteksi hubung singkat: komponen terhubung (union-find atas link yang
 * tertutup) yang memuat >1 potensial berbeda (mis. R dan N terhubung kabel)
 * dilaporkan sebagai short. Beban tidak ikut: motor dinilai sebagai load,
 * bukan link, jadi jalur R->motor->S bukan korslet.
 *
 * Engine ini tidak tahu apa-apa soal DOM/komponen — semua dibaca lewat
 * callback closed()/apply()/isOn() yang dipasok adapter/skenario, sehingga
 * bisa diuji dengan stub polos (lihat tests/jsdom-phase2.test.mjs).
 */
(function (global) {
    'use strict';

    function wire(from, to, id) {
        return { id: id || null, from, to, kind: 'wire', closed: () => true };
    }

    function contact(from, to, closed, id, opts) {
        // opts.isolated: gerbang antar-domain (mis. PSU AC->DC). Tetap menghantar
        // untuk BFS, tetapi TIDAK ikut union-find deteksi korslet (domain beda
        // potensial memang seharusnya terpisah secara galvanis).
        return { id: id || null, from, to, kind: 'contact', closed, isolated: !!(opts && opts.isolated) };
    }

    function createNetlist(def) {
        def = def || {};
        const nets = {};
        Object.keys(def.nets || {}).forEach((name) => {
            const n = def.nets[name] || {};
            nets[name] = { name, potential: n.potential || null, source: !!n.source };
        });
        const sources = (def.sources || []).slice();
        Object.keys(nets).forEach((name) => { if (nets[name].source && sources.indexOf(name) < 0) sources.push(name); });

        function mustNet(name, where) {
            if (!nets[name]) throw new Error('Netlist: net tidak dikenal "' + name + '" di ' + where);
        }
        (def.links || []).forEach((l, i) => {
            mustNet(l.from, 'link#' + i + ' (' + (l.id || '?') + ') from');
            mustNet(l.to, 'link#' + i + ' (' + (l.id || '?') + ') to');
            if (typeof l.closed !== 'function') throw new Error('Netlist: link#' + i + ' closed harus fungsi');
        });
        (def.coils || []).forEach((c) => {
            mustNet(c.a, 'coil ' + c.id + ' a');
            mustNet(c.b, 'coil ' + c.id + ' b');
            if (typeof c.apply !== 'function' || typeof c.isOn !== 'function') {
                throw new Error('Netlist: coil ' + c.id + ' wajib punya apply() dan isOn()');
            }
        });
        (def.loads || []).forEach((ld) => {
            (ld.terminals || []).forEach((t) => mustNet(t, 'load ' + ld.id));
        });
        sources.forEach((s) => mustNet(s, 'sources'));

        return {
            nets,
            sources,
            links: (def.links || []).slice(),
            coils: (def.coils || []).slice(),
            loads: (def.loads || []).slice()
        };
    }

    /* BFS dari semua sumber melewati link yang saat ini tertutup. */
    function energizedNets(nl, closedLinks) {
        const adj = {};
        closedLinks.forEach((l) => {
            (adj[l.from] = adj[l.from] || []).push(l.to);
            (adj[l.to] = adj[l.to] || []).push(l.from);
        });
        const live = new Set(nl.sources);
        const queue = nl.sources.slice();
        while (queue.length) {
            const cur = queue.shift();
            (adj[cur] || []).forEach((nxt) => {
                if (!live.has(nxt)) { live.add(nxt); queue.push(nxt); }
            });
        }
        return live;
    }

    /* Union-find atas link tertutup -> komponen yang mencampur potensial = korslet.
       Link isolated (gerbang PSU AC->DC) dikecualikan: ia memang menghubungkan
       dua domain potensial yang terpisah secara galvanis. */
    function detectShorts(nl, closedLinks) {
        closedLinks = closedLinks.filter((l) => !l.isolated);
        const parent = {};
        Object.keys(nl.nets).forEach((n) => { parent[n] = n; });
        function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
        closedLinks.forEach((l) => { const a = find(l.from), b = find(l.to); if (a !== b) parent[a] = b; });

        const groups = {};
        Object.keys(nl.nets).forEach((n) => {
            const root = find(n);
            (groups[root] = groups[root] || { nets: [], potentials: {}, links: [] }).nets.push(n);
            const p = nl.nets[n].potential;
            if (p) groups[root].potentials[p] = true;
        });
        closedLinks.forEach((l) => {
            const g = groups[find(l.from)];
            if (g) g.links.push(l);
        });

        return Object.keys(groups).map((r) => groups[r])
            .filter((g) => Object.keys(g.potentials).length > 1)
            .map((g) => ({
                nets: g.nets.slice().sort(),
                potentials: Object.keys(g.potentials).sort(),
                links: g.links.map((l) => l.id || (l.from + '<->' + l.to))
            }));
    }

    /**
     * Solve sampai titik setimbang.
     * @returns {{energized:Set, shorts:Array, coils:Object, loads:Object,
     *            iterations:number, converged:boolean}}
     */
    function solve(nl, opts) {
        const maxIterations = (opts && opts.maxIterations) || 50;
        let iterations = 0;
        let converged = false;
        let live = new Set(nl.sources);
        let closedLinks = [];
        let shorts = [];

        while (iterations < maxIterations) {
            iterations++;
            closedLinks = nl.links.filter((l) => !!l.closed());
            live = energizedNets(nl, closedLinks);
            shorts = detectShorts(nl, closedLinks);

            let changed = false;
            nl.coils.forEach((coil) => {
                const coilLive = live.has(coil.a) && live.has(coil.b);
                const before = !!coil.isOn();
                if (coilLive !== before) {
                    coil.apply(coilLive);
                    // Perubahan dinilai dari keadaan nyata sesudah apply — koil yang
                    // sengaja tidak diaktifkan (mis. timer saat mode mati) bukan osilasi.
                    if (!!coil.isOn() !== before) changed = true;
                }
            });
            if (!changed) { converged = true; break; }
        }
        if (!converged) { // state akhir sesudah iterasi terakhir tetap dilaporkan apa adanya
            closedLinks = nl.links.filter((l) => !!l.closed());
            live = energizedNets(nl, closedLinks);
            shorts = detectShorts(nl, closedLinks);
        }

        const coilResults = {};
        nl.coils.forEach((coil) => {
            coilResults[coil.id] = {
                live: live.has(coil.a) && live.has(coil.b),
                isOn: !!coil.isOn(),
                a: coil.a, b: coil.b
            };
        });

        const loadResults = {};
        nl.loads.forEach((ld) => {
            const liveTerminals = (ld.terminals || []).filter((t) => live.has(t));
            let on;
            if (typeof ld.check === 'function') on = !!ld.check(live, loadResults);
            else if (ld.needs === 'any') on = liveTerminals.length > 0;
            else on = (ld.terminals || []).length > 0 && liveTerminals.length === ld.terminals.length;
            loadResults[ld.id] = { energized: on, liveTerminals, terminals: (ld.terminals || []).slice() };
        });

        return {
            energized: live,
            energizedList: Array.from(live).sort(),
            shorts,
            coils: coilResults,
            loads: loadResults,
            iterations,
            converged
        };
    }

    global.NetlistSolver = { createNetlist, solve, wire, contact };
})(window);
