/**
 * solverKanvas.js — solver netlist untuk kanvas bebas (tombol Simulation).
 *
 * Memakai mesin yang sama dengan halaman statis: kontak abstrak dari
 * `SimAdapter` (apps/simulasi-statis/adapter.js) + BFS iteratif
 * `NetlistSolver` (netlist.js). Bedanya, netlist dibangun dari
 * rangkaian rakitan pengguna di kanvas:
 *
 *  - Tiap terminal komponen = satu net bernama `${uid}|${terminal}`.
 *  - Kabel pengguna = link `wire` antar-net. Ujung kabel yang menempel
 *    pada skun diselesaikan pemanggil lewat `resolveKunci` menjadi
 *    kunci baut pemiliknya (skun adalah jembatan listrik ke baut).
 *  - Kontak internal komponen diimpor dari adapter apa adanya
 *    (MCB/MCCB/kontaktor/TOR/tombol/timer/saklar/ELCB/E-stop/PSU),
 *    termasuk jumper star/delta motor.
 *  - Sumber tegangan (seed BFS): terminal trafo R/S/T/N bila trafo ON.
 *    Potensial hanya melekat pada terminal sumber — itulah dasar
 *    deteksi hubung singkat, sehingga penukaran fasa yang sah
 *    (mis. balik putaran) tidak disalahartikan sebagai korslet.
 *  - Meter PLN bukan sumber tegangan: ia hanya meneruskan daya
 *    dari trafo. Bila inputnya (1:L-IN / 3:N-IN) tidak terhubung
 *    topologis ke trafo, meter padam total (LCD & LED mati) dan
 *    keluarannya tidak bertegangan — meter menunggu kabelnya
 *    tersambung benar. Bila terhubung, meter hanya hidup bila
 *    trafo ON dan pemasangannya benar (fasa R/S/T di 1, N di 3);
 *    saat benar, keluaran 2:L-OUT / 4:N-OUT bertegangan dan
 *    tampilan meter membaca tegangan fasa-netral trafo + Hz.
 *    Salah/tanpa sumber: meter padam total dan keluaran mati.
 *    Info ini (hitungInfoMeter) juga dipakai kanvas menyinkronkan
 *    tampilan meter setiap kabel berubah — play atau tidak.
 *  - Koil kontaktor & timer di-energize solver lewat driver adapter;
 *    sesudah konvergensi output diterapkan: motor jalan/berhenti,
 *    lampu pilot & LED menyala, meter membaca total daya beban hidup.
 *  - Hubung singkat: pengaman (MCB/MCCB) yang kontak/net-nya terlibat
 *    dalam komponen korslet di-trip-kan, lalu rangkaian di-solve ulang
 *    sekali. Pengaman harus di-ON-kan manual oleh pengguna.
 *  - Arus kabel & pengaman: sesudah konvergensi, arus tiap beban
 *    ditelusuri pulang ke sumbernya (pohon BFS). Kabel yang arusnya
 *    melebihi kapasitas ukuran kabelnya (KHA) ditandai panas;
 *    MCB/MCCB/RCBO yang arusnya melebihi ratingnya di-trip-kan
 *    (magnetik seketika >5x rating, termal 1 detik selebihnya),
 *    lalu rangkaian di-solve ulang sekali.
 *  - Penanda masalah kabel (efek merah di kanvas) HANYA untuk:
 *    kabel panas (arus melebihi kapasitas ukuran kabelnya), kabel
 *    yang terlibat hubung singkat, dan kabel input meter yang salah
 *    pasang (`kabelBermasalah`). Kabel bertegangan pada pemasangan
 *    yang benar TIDAK ditandai — tampilannya biasa saja seperti
 *    kabel tak bertegangan (warna kabelnya sendiri).
 *  - TOR beban lebih otomatis: bila motor hidup dan estimasi arusnya
 *    melewati setting TOR selama ≥ 2,5 detik (jeda termal), TOR trip
 *    dan rangkaian di-solve ulang (koil kontaktor lepas, motor berhenti).
 *
 * Modul ini tidak tahu React/DOM kanvas: pemanggil memasok daftar
 * instance `{uid, terminals}`, kabel `{id, from, to}`, elemen asli per
 * uid, dan resolver kunci listrik. Bisa diuji langsung di jsdom/node.
 */

// Potensial meter ditentukan mode suplainya di langkah 2b (fasa
// dari trafo diteruskan ke L-OUT, N ke N-OUT bila pemasangan benar).

// Ukuran kabel tembaga (mm2) dan kapasitas hantar arus (KHA) perkiraan
// instalasi dalam conduit (acuan umum PUIL). Ukuran hanya mengubah
// sifat listrik kabel (kapasitas + tahanan), bukan tebal gambarnya.
// Tahanan per meter dari resistivitas tembaga 0,0175 ohm.mm2/m.
export const KAPASITAS_KABEL = [
    { mm: 0.75, kha: 10 },
    { mm: 1.5, kha: 16 },
    { mm: 2.5, kha: 25 },
    { mm: 4, kha: 32 },
    { mm: 6, kha: 41 },
    { mm: 10, kha: 57 },
    { mm: 16, kha: 76 },
];
export const UKURAN_KABEL_DEFAULT = 1.5;
const RHO_TEMBAGA = 0.0175;
export function kapasitasKabel(mm) {
    const baris = KAPASITAS_KABEL.find((k) => Math.abs(k.mm - mm) < 1e-9);
    return baris ? baris.kha : null;
}
export function tahananPerMeter(mm) { return mm > 0 ? RHO_TEMBAGA / mm : 0; }
const JEDA_TERMAL_MS = 2500;

/**
 * Info suplai tiap meter PLN dari topologi kabelnya — dipakai solver
 * untuk seeding DAN kanvas untuk menyinkronkan tampilan meter setiap
 * kabel berubah, play atau tidak (perilaku meter asli: lepas kabel =
 * padam). Mengembalikan Map uid -> { powered, voltage, hz, fasa }.
 * powered hanya true bila input 1:L-IN menerima fasa R/S/T dan
 * 3:N-IN menerima N dari trafo yang ON. Jalur dicari dengan
 * union-find kabel + kontak internal daya (status kontak diabaikan;
 * coil/gate/terisolasi bukan jalur suplai).
 */
export function hitungInfoMeter(A, instances, wires, elemenByUid, resolveKunci) {
    const hasil = new Map();
    if (!A) return hasil;
    const kunciDari = (s) => (resolveKunci ? resolveKunci(s) : `${s.uid}|${s.terminal}`);
    const ufParent = new Map();
    const ufFind = (k) => {
        let r = k;
        while (ufParent.has(r)) r = ufParent.get(r);
        let cur = k;
        while (ufParent.has(cur)) { const nx = ufParent.get(cur); ufParent.set(cur, r); cur = nx; }
        return r;
    };
    const ufUnion = (a, b) => {
        const ra = ufFind(a); const rb = ufFind(b);
        if (ra !== rb) ufParent.set(ra, rb);
    };
    (wires || []).forEach((w) => ufUnion(kunciDari(w.from), kunciDari(w.to)));
    (instances || []).forEach((inst) => {
        const el = elemenByUid && elemenByUid[inst.uid];
        if (!el) return;
        A.contactsFor(el).forEach((c) => {
            if (c.kind === 'coil' || c.kind === 'gate' || c.kind === 'isolated-gate') return;
            ufUnion(inst.uid + '|' + c.from, inst.uid + '|' + c.to);
        });
        A.motorJumpers(el).forEach((j) => ufUnion(inst.uid + '|' + j.from, inst.uid + '|' + j.to));
    });
    const trafoPerRoot = new Map();
    (instances || []).forEach((inst) => {
        const el = elemenByUid && elemenByUid[inst.uid];
        if (!el || A.typeOf(el) !== 'three-phase-transformer') return;
        const on = typeof el.isEnergized === 'boolean' ? el.isEnergized : el.state === 'on';
        ['R', 'S', 'T', 'N'].forEach((term) => {
            const root = ufFind(inst.uid + '|' + term);
            if (!trafoPerRoot.has(root)) trafoPerRoot.set(root, []);
            trafoPerRoot.get(root).push({ term, on, el });
        });
    });
    const teganganLN = (el) => {
        const mentah = String((el && el.getAttribute && el.getAttribute('voltage')) || (el && el.voltage) || '380/220');
        const bagian = mentah.split('/').map((s) => parseFloat(s)).filter((n) => n > 0);
        return bagian.length ? bagian[bagian.length - 1] : 220;
    };
    const hzTrafo = (el) => {
        const mentah = el && el.getAttribute && (el.getAttribute('hz') || el.getAttribute('freq'));
        const n = parseFloat(mentah);
        return n > 0 ? n : 50;
    };
    (instances || []).forEach((inst) => {
        const el = elemenByUid && elemenByUid[inst.uid];
        if (!el || A.typeOf(el) !== 'pln-kwh-meter') return;
        const diRoot1 = trafoPerRoot.get(ufFind(inst.uid + '|1')) || [];
        const diRoot3 = trafoPerRoot.get(ufFind(inst.uid + '|3')) || [];
        const fasaMasuk = diRoot1.find((e) => e.on && e.term !== 'N');
        const netralMasuk = diRoot3.find((e) => e.on && e.term === 'N');
        const benar = !!fasaMasuk && !!netralMasuk;
        const sebab = benar ? null
            : (diRoot1.length || diRoot3.length)
                ? (diRoot1.concat(diRoot3).some((e) => e.on) ? 'salah-pasangan' : 'trafo-off')
                : 'tanpa-trafo';
        hasil.set(inst.uid, benar
            ? { powered: true, voltage: teganganLN(fasaMasuk.el), hz: hzTrafo(fasaMasuk.el), fasa: fasaMasuk.term, sebab: null }
            : { powered: false, voltage: 0, hz: 0, fasa: null, sebab });
    });
    return hasil;
}

export function buatSolverKanvas(A, NS) {
    if (!A) throw new Error('buatSolverKanvas: SimAdapter wajib diberikan');
    if (!NS) throw new Error('buatSolverKanvas: NetlistSolver wajib diberikan');

    // uid TOR -> timestamp (ms) saat kondisi overload mulai terdeteksi.
    const overloadSejak = new Map();
    // uid pengaman -> timestamp overload arus mulai terdeteksi (trip termal).
    const overloadMcbSejak = new Map();

    function solve({ instances, wires, elemenByUid, resolveKunci, now, pratinjau }) {
        const tNow = typeof now === 'number' ? now : Date.now();
        // Mode pratinjau (di luar Simulation): hitung energisasi dari
        // topologi kabel APA ADANYA dan gerakkan HANYA lampu (LED/pilot)
        // + tampilan meter — seperti rangkaian asli yang dialiri arus.
        // Koil kontaktor/timer TIDAK diterapkan, motor tidak diputar,
        // dan pengaman tidak pernah trip dalam mode ini.
        const preview = !!pratinjau;
        const nets = {};
        const sources = [];
        const pastikanNet = (kunci) => {
            if (!nets[kunci]) nets[kunci] = { potential: null, source: false };
            return nets[kunci];
        };

        // 1) Net per terminal + penandaan sumber bertegangan.
        (instances || []).forEach((inst) => {
            const el = elemenByUid && elemenByUid[inst.uid];
            const tag = el ? A.typeOf(el) : '';
            (inst.terminals || []).forEach((term) => {
                const kunci = inst.uid + '|' + term;
                const net = pastikanNet(kunci);
                if (!el) return;
                if (tag === 'three-phase-transformer' && ['R', 'S', 'T', 'N'].includes(term)) {
                    const on = typeof el.isEnergized === 'boolean' ? el.isEnergized : el.state === 'on';
                    if (on) { net.potential = term; net.source = true; sources.push(kunci); }
                }
                // Meter tidak di-seed di sini: modenya (sumber sendiri vs
                // disuplai trafo) diputuskan sesudah graf sambungan
                // dibangun lewat langkah 2b.
            });
        });

        // 2) Link: kabel pengguna + kontak internal komponen.
        const links = [];
        const coils = [];
        const loads = [];
        const kunciDari = (s) => {
            const kunci = resolveKunci ? resolveKunci(s) : `${s.uid}|${s.terminal}`;
            pastikanNet(kunci);
            return kunci;
        };
        (wires || []).forEach((w) => {
            links.push(NS.wire(kunciDari(w.from), kunciDari(w.to), w.id));
        });

        (instances || []).forEach((inst) => {
            const el = elemenByUid && elemenByUid[inst.uid];
            if (!el) return;
            const tag = A.typeOf(el);
            const netDari = (term) => pastikanNet(inst.uid + '|' + term);

            A.contactsFor(el).forEach((c) => {
                // Gerbang meter ke bus R/S/T/N milik model halaman statis;
                // di kanvas meter diperlakukan sebagai sumber langsung.
                if (tag === 'pln-kwh-meter' && c.kind === 'gate') return;
                netDari(c.from);
                netDari(c.to);
                // Koil BUKAN link daya: ia hanya membuat kedua ujungnya syarat
                // energize. Memasukkannya sebagai link akan menyatukan potensial
                // sisi kontrol (fasa+netral) dan terbaca sebagai hubung singkat.
                if (c.kind === 'coil') {
                    if (tag === 'schneider-contactor' || tag === 'omron-timer-h3y2') {
                        coils.push({
                            id: inst.uid + '-coil',
                            a: inst.uid + '|' + c.from,
                            b: inst.uid + '|' + c.to,
                            isOn: () => !!c.closed(),
                            apply: preview ? () => {} : (on) => {
                                if (tag === 'schneider-contactor') A.syncContactorEnergize(el, on);
                                else A.syncTimerEnergize(el, on);
                            },
                        });
                    }
                    return;
                }
                links.push(NS.contact(
                    inst.uid + '|' + c.from, inst.uid + '|' + c.to,
                    c.closed, inst.uid + ':' + c.id, { isolated: !!c.isolated },
                ));
            });
            A.motorJumpers(el).forEach((j) => {
                netDari(j.from); netDari(j.to);
                links.push(NS.contact(
                    inst.uid + '|' + j.from, inst.uid + '|' + j.to,
                    j.closed, inst.uid + ':' + j.id,
                ));
            });

            // Beban yang dinilai sesudah konvergensi.
            const net = (term) => inst.uid + '|' + term;
            if (tag === 'three-phase-motor') {
                loads.push({ id: inst.uid, terminals: [net('U1'), net('V1'), net('W1')], needs: 'all', jenis: 'motor', el, uid: inst.uid });
            } else if (tag === 'industrial-pilot-lamp' || tag === 'load-lamp') {
                loads.push({ id: inst.uid, terminals: [net('X1'), net('X2')], needs: 'all', jenis: 'lampu', el, uid: inst.uid });
            } else if (tag === 'led-bulb-fitting') {
                loads.push({ id: inst.uid, terminals: [net('center'), net('thread')], needs: 'all', jenis: 'led', el, uid: inst.uid });
            } else if (tag === 'wall-socket') {
                loads.push({ id: inst.uid, terminals: [net('L'), net('N')], needs: 'all', jenis: 'socket', el, uid: inst.uid });
            }
        });

        // 2b) Meter PLN: seed terminalnya dari info suplai topologi
        // kabel (fungsi bersama hitungInfoMeter, juga dipakai kanvas
        // menyinkronkan tampilan meter di luar mode Simulation).
        const meterInfo = hitungInfoMeter(A, instances || [], wires || [], elemenByUid, resolveKunci);
        const seedMeter = (uid, term, pot) => {
            const net = pastikanNet(uid + '|' + term);
            net.potential = pot;
            net.source = true;
            sources.push(uid + '|' + term);
        };
        (instances || []).forEach((inst) => {
            const el = elemenByUid && elemenByUid[inst.uid];
            if (!el || A.typeOf(el) !== 'pln-kwh-meter') return;
            const info = meterInfo.get(inst.uid);
            if (info && info.powered && info.fasa && el.isConducting) {
                seedMeter(inst.uid, '1', info.fasa);
                seedMeter(inst.uid, '3', 'N');
                seedMeter(inst.uid, '2', info.fasa);
                seedMeter(inst.uid, '4', 'N');
            }
        });

        // Pesan diagnostik suplai meter (nanti ditimpa pesan korslet/
        // trip bila ada): jelaskan ke pengguna kenapa meter padam.
        let pesanMeter = null;
        meterInfo.forEach((info, uid) => {
            if (pesanMeter || info.powered || !info.sebab) return;
            const inst = (instances || []).find((x) => x.uid === uid);
            const nama = (inst && inst.label) || uid;
            pesanMeter = info.sebab === 'trafo-off'
                ? `Meter ${nama} terhubung ke trafo, tetapi trafo OFF — klik tangki trafo sampai indikatornya ON.`
                : info.sebab === 'salah-pasangan'
                    ? `Pemasangan meter ${nama} salah: fasa (R/S/T) harus ke 1:L-IN dan netral (N) ke 3:N-IN.`
                    : `Meter ${nama} belum terhubung ke trafo: tempelkan garpu skun pada baut bushing trafo dan terminal meter 1:L-IN (fasa) & 3:N-IN (netral) sampai menempel (snap).`;
        });

        // Kabel input meter yang salah pasang (penyebab #1 efek merah):
        // setiap kabel yang menempel pada terminal 1/3 meter yang
        // sebabnya 'salah-pasangan' (polaritas tertukar / fasa-fasa).
        // Sebab lain (tanpa trafo / trafo OFF) bukan salah pasang -> tanpa efek.
        const kabelSalahPasang = new Set();
        meterInfo.forEach((info, uid) => {
            if (!info || info.powered || info.sebab !== 'salah-pasangan') return;
            const kunciMasalah = new Set([`${uid}|1`, `${uid}|3`]);
            (wires || []).forEach((w) => {
                if (kunciMasalah.has(kunciDari(w.from)) || kunciMasalah.has(kunciDari(w.to))) {
                    kabelSalahPasang.add(w.id);
                }
            });
        });

        const nl = NS.createNetlist({ nets, sources, links, coils, loads });
        let hasil = NS.solve(nl);
        let pesan = pesanMeter;

        // 3) Kebijakan hubung singkat: trip pengaman yang terlibat, solve ulang sekali.
        // Kabel pengguna yang link-nya ada di kelompok korslet dicatat
        // SEBELUM solve ulang (sesudah trip korsletnya hilang dari hasil)
        // — inilah penyebab #2 efek merah.
        const kabelShort = new Set();
        if (!preview && hasil.shorts && hasil.shorts.length) {
            const idKabelUser = new Set((wires || []).map((w) => w.id));
            hasil.shorts.forEach((g) => {
                (g.links || []).forEach((lid) => {
                    if (idKabelUser.has(lid)) kabelShort.add(lid);
                });
            });
            const terkena = new Set();
            hasil.shorts.forEach((g) => {
                (g.links || []).forEach((lid) => {
                    const uid = String(lid).split(':')[0];
                    if (uid) terkena.add(uid);
                });
                (g.nets || []).forEach((n) => terkena.add(String(n).split('|')[0]));
            });
            const namaTrip = [];
            (instances || []).forEach((inst) => {
                if (!terkena.has(inst.uid)) return;
                const el = elemenByUid && elemenByUid[inst.uid];
                if (!el) return;
                const tag = A.typeOf(el);
                if (tag.startsWith('abb-mcb') || tag === 'mitsubishi-mccb' || tag === 'huyu-rcbo') {
                    if (A.tripBreaker) A.tripBreaker(el);
                    else el.setAttribute('state', 'trip');
                    if (el.isConducting) el.setAttribute('state', 'trip'); // verifikasi terakhir
                    namaTrip.push(inst.label || inst.uid);
                }
            });
            const pot = hasil.shorts[0].potentials.join('–');
            pesan = namaTrip.length
                ? `Hubung singkat (${pot}) — pengaman trip: ${namaTrip.join(', ')}. Lepas penyebab korslet, lalu ON-kan manual.`
                : `Hubung singkat terdeteksi (${pot}). Lepas kabel penyebabnya.`;
            hasil = NS.solve(nl);
        }

        // 4) Terapkan output; kembalikan juga keadaan untuk ringkasan & pewarnaan kabel.
        function terapkanOutput(h) {
            let totalWatt = 0;
            let motorWatt = 0;
            const bagian = [];
            loads.forEach((ld) => {
                const res = h.loads[ld.id];
                if (!res) return;
                const on = !!res.energized;
                if (ld.jenis === 'motor') {
                    // Arah putar manual pengguna dipertahankan bila ia memilih reverse.
                    // Pratinjau tidak memutar motor (hanya lampu yang live).
                    if (!preview) A.driveMotor(ld.el, on ? (ld.el.state === 'reverse' ? 'reverse' : 'forward') : 'stop');
                    if (on) {
                        motorWatt += A.motorPowerWatt ? A.motorPowerWatt(ld.el) : 0;
                        bagian.push('motor jalan');
                    }
                } else if (ld.jenis === 'lampu') {
                    A.driveLamp(ld.el, on);
                } else if (ld.jenis === 'led') {
                    if (!!ld.el.isLit !== on) ld.el.state = on ? 'on' : 'off';
                    if (on) totalWatt += A.loadWattOf(ld.el);
                } else if (ld.jenis === 'socket') {
                    if (on) totalWatt += parseFloat(ld.el.loadWatt) || 0;
                }
            });
            totalWatt += motorWatt;

            (instances || []).forEach((inst) => {
                const el = elemenByUid && elemenByUid[inst.uid];
                if (!el) return;
                if (A.typeOf(el) === 'pln-kwh-meter') {
                    const info = meterInfo.get(inst.uid);
                    if (info && A.driveMeterSupply) A.driveMeterSupply(el, info);
                    if (A.driveMeterLoad) A.driveMeterLoad(el, totalWatt);
                }
                if (A.typeOf(el) === 'schneider-contactor' && el.state === 'on') bagian.push('kontaktor ON');
            });
            return { totalWatt, motorWatt, bagian };
        }

        // 4a) Arus per kabel & per kontak pengaman dari keadaan hasil
        // solve: BFS multi-sumber pada graf setelah solve, arus tiap
        // beban hidup ditelusuri pulang ke sumber terdekatnya.
        function hitungArus(h) {
            const arusKabel = new Map(); // wireId -> A
            const arusKontak = new Map(); // `${uid}:${kontakId}` -> A
            if (!h || !h.loads) return { arusKabel, arusKontak };
            const kunciDari2 = (s) => (resolveKunci ? resolveKunci(s) : `${s.uid}|${s.terminal}`);
            const adj = new Map();
            const tambahSisi = (a, b, wireId, kontakKey) => {
                if (!adj.has(a)) adj.set(a, []);
                if (!adj.has(b)) adj.set(b, []);
                adj.get(a).push({ to: b, wireId, kontakKey });
                adj.get(b).push({ to: a, wireId, kontakKey });
            };
            (wires || []).forEach((w) => tambahSisi(kunciDari2(w.from), kunciDari2(w.to), w.id, null));
            (instances || []).forEach((inst) => {
                const el = elemenByUid && elemenByUid[inst.uid];
                if (!el) return;
                const amanClosed = (fn) => { try { return !!fn(); } catch (e) { return false; } };
                A.contactsFor(el).forEach((c) => {
                    if (c.kind === 'coil' || c.kind === 'gate') return;
                    if (amanClosed(c.closed)) tambahSisi(inst.uid + '|' + c.from, inst.uid + '|' + c.to, null, inst.uid + ':' + c.id);
                });
                A.motorJumpers(el).forEach((j) => {
                    if (amanClosed(j.closed)) tambahSisi(inst.uid + '|' + j.from, inst.uid + '|' + j.to, null, inst.uid + ':' + j.id);
                });
            });
            const orangTua = new Map(); // key -> {prev, wireId, kontakKey} | null (akar sumber)
            const antre = [];
            Object.keys(nets).forEach((k) => {
                if (nets[k].source) { orangTua.set(k, null); antre.push(k); }
            });
            for (let i = 0; i < antre.length; i++) {
                const k = antre[i];
                (adj.get(k) || []).forEach((s) => {
                    if (!orangTua.has(s.to)) {
                        orangTua.set(s.to, { prev: k, wireId: s.wireId, kontakKey: s.kontakKey });
                        antre.push(s.to);
                    }
                });
            }
            const telusuri = (key, amp) => {
                let cur = key;
                const pernah = new Set();
                while (orangTua.has(cur) && orangTua.get(cur) && !pernah.has(cur)) {
                    pernah.add(cur);
                    const p = orangTua.get(cur);
                    if (p.wireId) arusKabel.set(p.wireId, (arusKabel.get(p.wireId) || 0) + amp);
                    if (p.kontakKey) arusKontak.set(p.kontakKey, (arusKontak.get(p.kontakKey) || 0) + amp);
                    cur = p.prev;
                }
            };
            loads.forEach((ld) => {
                const res = h.loads[ld.id];
                if (!res || !res.energized) return;
                let amp = 0;
                if (ld.jenis === 'motor') amp = A.motorCurrentAmp ? A.motorCurrentAmp(A.motorPowerWatt ? A.motorPowerWatt(ld.el) : 0) : 0;
                else if (ld.jenis === 'socket') amp = (parseFloat(ld.el.loadWatt) || 0) / 220;
                else amp = (A.loadWattOf ? A.loadWattOf(ld.el) : 0) / 220;
                if (!(amp > 0)) return;
                ld.terminals.forEach((t) => telusuri(t, amp));
            });
            return { arusKabel, arusKontak };
        }

        let out = terapkanOutput(hasil);

        if (!preview) {
        // 5) TOR beban lebih otomatis (jeda termal 2,5 detik).
        const arusMotor = A.motorCurrentAmp ? A.motorCurrentAmp(out.motorWatt) : 0;
        let torTripBaru = false;
        (instances || []).forEach((inst) => {
            const el = elemenByUid && elemenByUid[inst.uid];
            if (!el || A.typeOf(el) !== 'schneider-tor') return;
            if (el.isTripped || out.motorWatt <= 0) { overloadSejak.delete(inst.uid); return; }
            const setting = el.settingAmpere != null ? el.settingAmpere
                : (parseFloat(el.getAttribute && el.getAttribute('current-amp')) || 0);
            if (setting > 0 && arusMotor > setting) {
                if (!overloadSejak.has(inst.uid)) overloadSejak.set(inst.uid, tNow);
                if (tNow - overloadSejak.get(inst.uid) >= JEDA_TERMAL_MS) {
                    A.tripTor(el);
                    overloadSejak.delete(inst.uid);
                    torTripBaru = true;
                    pesan = `TOR trip otomatis: beban lebih ≈ ${arusMotor.toFixed(1)} A melewati setting ${setting} A.`;
                }
            } else {
                overloadSejak.delete(inst.uid);
            }
        });
        if (torTripBaru) {
            hasil = NS.solve(nl);
            out = terapkanOutput(hasil);
        }
        }

        // 5b) MCB/MCCB/RCBO beban lebih: trip bila arus yang lewat
        // melebihi rating pengamannya. >5x rating trip magnetik
        // seketika; selebihnya trip termal sesudah 1 detik menerus.
        // ELCB tidak ikut: ia RCCB murni tanpa proteksi arus lebih.
        if (!preview) {
            const { arusKontak } = hitungArus(hasil);
            const namaTripArus = [];
            (instances || []).forEach((inst) => {
                const el = elemenByUid && elemenByUid[inst.uid];
                if (!el) return;
                const tag = A.typeOf(el);
                const jenisPengaman = tag.startsWith('abb-mcb') || tag === 'mitsubishi-mccb' || tag === 'huyu-rcbo';
                if (!jenisPengaman || !el.isConducting) { overloadMcbSejak.delete(inst.uid); return; }
                const ratingTeks = tag === 'mitsubishi-mccb'
                    ? el.getAttribute('ampere')
                    : (el.getAttribute('rating') || (tag === 'huyu-rcbo' ? 'C16' : null));
                const parsed = A.parseRating ? A.parseRating(ratingTeks) : null;
                const rating = parsed && parsed.ampere > 0 ? parsed.ampere : 0;
                const amp = Math.max(0, ...A.contactsFor(el).map((c) => arusKontak.get(inst.uid + ':' + c.id) || 0));
                if (!(rating > 0) || !(amp > rating)) { overloadMcbSejak.delete(inst.uid); return; }
                let tripSekarang = amp > rating * 5;
                if (!tripSekarang) {
                    if (!overloadMcbSejak.has(inst.uid)) overloadMcbSejak.set(inst.uid, tNow);
                    tripSekarang = (tNow - overloadMcbSejak.get(inst.uid)) >= 1000;
                }
                if (tripSekarang) {
                    if (A.tripBreaker) A.tripBreaker(el);
                    else el.setAttribute('state', 'trip');
                    if (el.isConducting) el.setAttribute('state', 'trip');
                    overloadMcbSejak.delete(inst.uid);
                    namaTripArus.push(`${inst.label || inst.uid} (${amp.toFixed(1)}A > ${rating}A)`);
                }
            });
            if (namaTripArus.length) {
                pesan = `Pengaman trip arus lebih: ${namaTripArus.join(', ')}. Turunkan beban, lalu ON-kan manual.`;
                hasil = NS.solve(nl);
                out = terapkanOutput(hasil);
            }
        }

        // 6) Laporan arus kabel keadaan akhir: kapasitas vs arus nyata
        // per kabel (untuk panel kabel, pewarnaan merah kabel panas).
        const arusAkhir = hitungArus(hasil);
        const infoKabel = {};
        const kabelPanas = new Set();
        (wires || []).forEach((w) => {
            const mm = parseFloat(w.ukuran) > 0 ? parseFloat(w.ukuran) : UKURAN_KABEL_DEFAULT;
            const kha = kapasitasKabel(mm) || 16;
            const amp = arusAkhir.arusKabel.get(w.id) || 0;
            const panjangM = Math.max(0, parseFloat(w.panjangM) || 0);
            const tahanan = tahananPerMeter(mm) * panjangM;
            const info = {
                ukuran: mm, kapasitas: kha, arus: amp,
                panjangM, tahanan, jatuhV: amp * tahanan,
                panas: amp > kha,
            };
            infoKabel[w.id] = info;
            if (info.panas) kabelPanas.add(w.id);
        });

        const kabelLive = new Set();
        (wires || []).forEach((w) => {
            const a = resolveKunci ? resolveKunci(w.from) : `${w.from.uid}|${w.from.terminal}`;
            const b = resolveKunci ? resolveKunci(w.to) : `${w.to.uid}|${w.to.terminal}`;
            if (hasil.energized.has(a) || hasil.energized.has(b)) kabelLive.add(w.id);
        });

        const ringkasan = out.bagian.length
            ? `${out.bagian.join(' • ')} • beban ≈ ${Math.round(out.totalWatt).toLocaleString('id-ID')} W`
            : (hasil.shorts && hasil.shorts.length ? 'Hubung singkat terdeteksi.' : 'Rangkaian siaga — tidak ada beban yang hidup.');

        // Efek merah HANYA untuk kabel bermasalah: panas (ukuran
        // kekecilan, penyebab #3) + terlibat short (#2) + salah pasang
        // input meter (#1). Kabel live yang benar tidak masuk sini.
        const kabelBermasalah = new Set([...kabelPanas, ...kabelShort, ...kabelSalahPasang]);

        return { hasil, kabelLive, pesan, ringkasan, totalWatt: out.totalWatt, motorWatt: out.motorWatt, infoKabel, kabelPanas, kabelBermasalah };
    }

    return { solve };
}
