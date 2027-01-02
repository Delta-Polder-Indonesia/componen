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
 *  - Meter PLN dua mode:
 *    a) Berdiri sendiri (input 1/3 tidak terhubung ke trafo): meter
 *       adalah sumber seperti preset rumah — 1&4 = N, 2&3 = R bila ON.
 *    b) Disuplai trafo (terminal 1:L-IN / 3:N-IN terhubung topologis
 *       ke terminal trafo): meter hanya hidup bila trafo ON dan
 *       pemasangannya benar (fasa R/S/T di 1, N di 3). Saat benar,
 *       keluaran 2:L-OUT / 4:N-OUT bertegangan dan tampilan meter
 *       membaca tegangan fasa-netral trafo + Hz. Salah/tanpa sumber:
 *       meter padam total dan keluaran mati.
 *  - Koil kontaktor & timer di-energize solver lewat driver adapter;
 *    sesudah konvergensi output diterapkan: motor jalan/berhenti,
 *    lampu pilot & LED menyala, meter membaca total daya beban hidup.
 *  - Hubung singkat: pengaman (MCB/MCCB) yang kontak/net-nya terlibat
 *    dalam komponen korslet di-trip-kan, lalu rangkaian di-solve ulang
 *    sekali. Pengaman harus di-ON-kan manual oleh pengguna.
 *  - TOR beban lebih otomatis: bila motor hidup dan estimasi arusnya
 *    melewati setting TOR selama ≥ 2,5 detik (jeda termal), TOR trip
 *    dan rangkaian di-solve ulang (koil kontaktor lepas, motor berhenti).
 *
 * Modul ini tidak tahu React/DOM kanvas: pemanggil memasok daftar
 * instance `{uid, terminals}`, kabel `{id, from, to}`, elemen asli per
 * uid, dan resolver kunci listrik. Bisa diuji langsung di jsdom/node.
 */

const POTENSI_METER = { 1: 'N', 2: 'R', 3: 'R', 4: 'N' };
const JEDA_TERMAL_MS = 2500;

export function buatSolverKanvas(A, NS) {
    if (!A) throw new Error('buatSolverKanvas: SimAdapter wajib diberikan');
    if (!NS) throw new Error('buatSolverKanvas: NetlistSolver wajib diberikan');

    // uid TOR -> timestamp (ms) saat kondisi overload mulai terdeteksi.
    const overloadSejak = new Map();

    function solve({ instances, wires, elemenByUid, resolveKunci, now }) {
        const tNow = typeof now === 'number' ? now : Date.now();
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
        // Union-find topologi sambungan (kabel + kontak internal daya)
        // untuk mendeteksi meter yang disuplai trafo. Status kontak
        // (buka/tutup) sengaja diabaikan: yang dicari adalah jalur kabelnya.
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

        (wires || []).forEach((w) => {
            const a = kunciDari(w.from); const b = kunciDari(w.to);
            links.push(NS.wire(a, b, w.id));
            ufUnion(a, b);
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
                            apply: (on) => {
                                if (tag === 'schneider-contactor') A.syncContactorEnergize(el, on);
                                else A.syncTimerEnergize(el, on);
                            },
                        });
                    }
                    return;
                }
                // Gerbang terisolasi (PSU) bukan jalur suplai topologis.
                if (c.kind !== 'isolated-gate') ufUnion(inst.uid + '|' + c.from, inst.uid + '|' + c.to);
                links.push(NS.contact(
                    inst.uid + '|' + c.from, inst.uid + '|' + c.to,
                    c.closed, inst.uid + ':' + c.id, { isolated: !!c.isolated },
                ));
            });
            A.motorJumpers(el).forEach((j) => {
                netDari(j.from); netDari(j.to);
                ufUnion(inst.uid + '|' + j.from, inst.uid + '|' + j.to);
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

        // 2b) Meter PLN: putuskan mode suplai lalu seed terminalnya.
        // Indeks terminal trafo per akar union-find.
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
        const meterInfo = new Map();
        const seedMeter = (uid, term, pot) => {
            const net = pastikanNet(uid + '|' + term);
            net.potential = pot;
            net.source = true;
            sources.push(uid + '|' + term);
        };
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
            const tersambungTrafo = diRoot1.length > 0 || diRoot3.length > 0;
            if (tersambungTrafo) {
                // Mode suplai trafo: benar hanya bila fasa masuk 1:L-IN dan netral di 3:N-IN.
                const fasaMasuk = diRoot1.find((e) => e.on && e.term !== 'N');
                const netralMasuk = diRoot3.find((e) => e.on && e.term === 'N');
                const benar = !!fasaMasuk && !!netralMasuk;
                meterInfo.set(inst.uid, benar
                    ? { powered: true, voltage: teganganLN(fasaMasuk.el), hz: hzTrafo(fasaMasuk.el) }
                    : { powered: false, voltage: 0, hz: 0 });
                if (benar && el.isConducting) {
                    seedMeter(inst.uid, '1', fasaMasuk.term);
                    seedMeter(inst.uid, '3', 'N');
                    seedMeter(inst.uid, '2', fasaMasuk.term);
                    seedMeter(inst.uid, '4', 'N');
                }
            } else {
                // Mode berdiri sendiri (preset rumah/DOL): meter sumber langsung.
                meterInfo.set(inst.uid, { powered: true, voltage: 220, hz: 50 });
                if (el.isConducting) {
                    Object.entries(POTENSI_METER).forEach(([term, pot]) => seedMeter(inst.uid, term, pot));
                }
            }
        });

        const nl = NS.createNetlist({ nets, sources, links, coils, loads });
        let hasil = NS.solve(nl);
        let pesan = null;

        // 3) Kebijakan hubung singkat: trip pengaman yang terlibat, solve ulang sekali.
        if (hasil.shorts && hasil.shorts.length) {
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
                    A.driveMotor(ld.el, on ? (ld.el.state === 'reverse' ? 'reverse' : 'forward') : 'stop');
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

        let out = terapkanOutput(hasil);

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

        const kabelLive = new Set();
        (wires || []).forEach((w) => {
            const a = resolveKunci ? resolveKunci(w.from) : `${w.from.uid}|${w.from.terminal}`;
            const b = resolveKunci ? resolveKunci(w.to) : `${w.to.uid}|${w.to.terminal}`;
            if (hasil.energized.has(a) || hasil.energized.has(b)) kabelLive.add(w.id);
        });

        const ringkasan = out.bagian.length
            ? `${out.bagian.join(' • ')} • beban ≈ ${Math.round(out.totalWatt).toLocaleString('id-ID')} W`
            : (hasil.shorts && hasil.shorts.length ? 'Hubung singkat terdeteksi.' : 'Rangkaian siaga — tidak ada beban yang hidup.');

        return { hasil, kabelLive, pesan, ringkasan, totalWatt: out.totalWatt, motorWatt: out.motorWatt };
    }

    return { solve };
}
