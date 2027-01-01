import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    PlnMeter,
    MCB1Phase,
    MCB2Phase,
    MCCB,
    MCB3Phase,
    Contactor,
    TOR,
    Motor3Phase,
    PushButton,
    PilotLamp,
    TimerH3Y2,
    WallToggleSwitch,
    LoadLamp,
    WallSocket,
    ELCB,
    EmergencyStop,
    ControlPSU,
} from './KomponenListrik.jsx';
import './CircuitCanvas.css';

const LEBAR_PAPAN = 1500;
const TINGGI_PAPAN = 950;

function baris(terminal, posisiY, potongan = 0.16) {
    const hasil = {};
    terminal.forEach((nama, i) => {
        hasil[nama] = [potongan + (i * (1 - potongan * 2)) / Math.max(1, terminal.length - 1 || 1), posisiY];
        if (terminal.length === 1) hasil[nama] = [0.5, posisiY];
    });
    return hasil;
}

function gabungTitik(...daftar) {
    return Object.assign({}, ...daftar);
}

const KATALOG = [
    {
        id: 'meter', nama: 'Meter PLN', komponen: PlnMeter, lebar: 190,
        atribut: { kwh: '45.80', state: 'on', 'load-watt': '0' },
        terminal: ['1', '2', '3', '4'],
        titik: baris(['1', '2', '3', '4'], 0.92),
    },
    {
        id: 'mcb1', nama: 'MCB 1P', komponen: MCB1Phase, lebar: 125,
        atribut: { rating: 'C 16A', state: 'off' },
        terminal: ['line', 'load'],
        titik: gabungTitik(baris(['line'], 0.08), baris(['load'], 0.92)),
    },
    {
        id: 'mcb2', nama: 'MCB 2P', komponen: MCB2Phase, lebar: 155,
        atribut: { rating: 'C 16A', state: 'off' },
        terminal: ['line-1', 'line-2', 'load-1', 'load-2'],
        titik: gabungTitik(baris(['line-1', 'line-2'], 0.08), baris(['load-1', 'load-2'], 0.92)),
    },
    {
        id: 'mccb', nama: 'MCCB 75A', komponen: MCCB, lebar: 215,
        atribut: { ampere: '75', state: 'off' },
        terminal: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'],
        titik: gabungTitik(baris(['line-1', 'line-2', 'line-3'], 0.08), baris(['load-1', 'load-2', 'load-3'], 0.92)),
    },
    {
        id: 'mcb3', nama: 'MCB 3P 50A', komponen: MCB3Phase, lebar: 195,
        atribut: { rating: 'K 50A', state: 'off' },
        terminal: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'],
        titik: gabungTitik(baris(['line-1', 'line-2', 'line-3'], 0.08), baris(['load-1', 'load-2', 'load-3'], 0.92)),
    },
    {
        id: 'kontaktor', nama: 'Kontaktor KM1', komponen: Contactor, lebar: 195,
        atribut: { model: 'LC1D32', state: 'off' },
        terminal: ['1-L1', '3-L2', '5-L3', '13-NO', '14-NO', '21-NC', '22-NC', '2-T1', '4-T2', '6-T3', 'A1', 'A2'],
        titik: gabungTitik(
            baris(['1-L1', '3-L2', '5-L3'], 0.08),
            baris(['2-T1', '4-T2', '6-T3'], 0.92),
            baris(['13-NO', '14-NO', '21-NC', '22-NC'], 0.55),
            baris(['A1', 'A2'], 0.98),
        ),
    },
    {
        id: 'tor', nama: 'TOR LRD21', komponen: TOR, lebar: 200,
        atribut: { model: 'LRD21', 'min-amp': '12', 'max-amp': '18', 'current-amp': '15', tripped: 'false' },
        terminal: ['1L1', '3L2', '5L3', '2T1', '4T2', '6T3', '95', '96', '97', '98'],
        titik: gabungTitik(
            baris(['1L1', '3L2', '5L3'], 0.06),
            baris(['2T1', '4T2', '6T3'], 0.94),
            baris(['95', '96', '97', '98'], 0.98),
        ),
    },
    {
        id: 'motor', nama: 'Motor 3P', komponen: Motor3Phase, lebar: 270,
        atribut: { power: '5.5 kW', rpm: '1450', state: 'stop', connection: 'star', color: 'blue' },
        terminal: ['U1', 'V1', 'W1', 'U2', 'V2', 'W2'],
        titik: gabungTitik(baris(['U1', 'V1', 'W1'], 0.30), baris(['U2', 'V2', 'W2'], 0.78)),
    },
    {
        id: 'tombol-stop', nama: 'STOP (NC)', komponen: PushButton, lebar: 115,
        atribut: { color: 'red', label: 'STOP', contact: 'nc' },
        terminal: ['1', '2'],
        titik: baris(['1', '2'], 0.92),
    },
    {
        id: 'tombol-start', nama: 'START (NO)', komponen: PushButton, lebar: 115,
        atribut: { color: 'green', label: 'START', contact: 'no' },
        terminal: ['3', '4'],
        titik: baris(['3', '4'], 0.92),
    },
    {
        id: 'timer', nama: 'Timer H3Y-2', komponen: TimerH3Y2, lebar: 175,
        atribut: { voltage: '12V DC', 'max-sec': '10', 'set-sec': '3' },
        terminal: ['1', '4', '5', '8', '9', '12', '13', '14'],
        titik: gabungTitik(baris(['1', '4', '5', '8'], 0.08), baris(['9', '12', '13', '14'], 0.92)),
    },
    {
        id: 'lampu-run', nama: 'Pilot RUN', komponen: PilotLamp, lebar: 105,
        atribut: { color: 'green', label: 'RUN', voltage: '220V AC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'lampu-trip', nama: 'Pilot TRIP', komponen: PilotLamp, lebar: 105,
        atribut: { color: 'yellow', label: 'TRIP', voltage: '220V AC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'saklar', nama: 'Saklar Tunggal', komponen: WallToggleSwitch, lebar: 125,
        atribut: { state: 'off', label: 'SAKLAR' },
        terminal: ['in', 'out'],
        titik: { in: [0.12, 0.88], out: [0.88, 0.88] },
    },
    {
        id: 'lampu-beban', nama: 'Lampu Beban', komponen: LoadLamp, lebar: 130,
        atribut: { watt: '60', lit: 'false', label: 'LAMPU', voltage: '220V AC' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'stopkontak', nama: 'Stopkontak', komponen: WallSocket, lebar: 150,
        atribut: { label: 'STOPKONTAK', 'load-watt': '0' },
        terminal: ['L', 'N', 'PE'],
        titik: baris(['L', 'N', 'PE'], 0.94),
    },
    {
        id: 'elcb', nama: 'ELCB 30mA', komponen: ELCB, lebar: 175,
        atribut: { state: 'on', 'sensitivity-ma': '30' },
        terminal: ['in-L', 'in-N', 'out-L', 'out-N'],
        titik: gabungTitik(baris(['in-L', 'in-N'], 0.08), baris(['out-L', 'out-N'], 0.94)),
    },
    {
        id: 'estop', nama: 'E-Stop', komponen: EmergencyStop, lebar: 150,
        atribut: { label: 'E-STOP', pressed: 'false' },
        terminal: ['11', '12', '13', '14'],
        titik: gabungTitik(baris(['11', '12'], 0.92), baris(['13', '14'], 0.08)),
    },
    {
        id: 'psu', nama: 'PSU Kontrol DC', komponen: ControlPSU, lebar: 190,
        atribut: { state: 'on', 'in-voltage': '220V AC', 'out-voltage': '12V DC' },
        terminal: ['L', 'N', 'DC+', 'DC-'],
        titik: gabungTitik(baris(['L', 'N'], 0.08), baris(['DC-', 'DC+'], 0.94)),
    },
    {
        id: 'lampu-dc', nama: 'Pilot DC', komponen: PilotLamp, lebar: 105,
        atribut: { color: 'blue', label: 'DC', voltage: '12V DC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
];

const katalogById = Object.fromEntries(KATALOG.map((k) => [k.id, k]));

function buatPreset(jenis) {
    const specs = jenis === 'dol'
        ? [
            ['meter', 'meter', 36, 50], ['mccb', 'mccb', 300, 42], ['mcb3', 'mcb3', 620, 50],
            ['kontaktor', 'kontaktor', 950, 42], ['tor', 'tor', 950, 330], ['motor', 'motor', 1210, 300],
            ['stop', 'tombol-stop', 330, 620], ['start', 'tombol-start', 560, 620], ['timer', 'timer', 790, 600],
            ['run', 'lampu-run', 1090, 620], ['trip', 'lampu-trip', 1240, 620],
        ]
        : [
            ['meter', 'meter', 50, 70], ['elcb', 'elcb', 430, 64], ['saklar', 'saklar', 790, 80],
            ['lampu', 'lampu-beban', 1120, 70], ['stopkontak', 'stopkontak', 790, 390],
            ['psu', 'psu', 430, 380], ['estop', 'estop', 790, 660], ['lcd', 'lampu-dc', 1120, 600],
        ];

    const instances = specs.map(([kunci, typeId, x, y]) => ({
        uid: `${typeId}-preset-${kunci}`,
        typeId,
        label: katalogById[typeId].nama,
        x,
        y,
        atribut: { ...katalogById[typeId].atribut },
    }));
    const uidDariKunci = Object.fromEntries(specs.map(([kunci, typeId]) => [kunci, `${typeId}-preset-${kunci}`]));

    const kabelSpecs = jenis === 'dol'
        ? [
            ['meter', '2', 'mccb', 'line-1'], ['mccb', 'load-1', 'mcb3', 'line-1'],
            ['mcb3', 'load-1', 'kontaktor', '1-L1'], ['kontaktor', '2-T1', 'tor', '1L1'],
            ['tor', '2T1', 'motor', 'U1'], ['stop', '1', 'start', '3'], ['start', '4', 'timer', '14'],
            ['timer', '13', 'tor', '96'], ['tor', '95', 'kontaktor', 'A1'], ['kontaktor', 'A2', 'stop', '2'],
            ['kontaktor', 'A1', 'run', 'X1'], ['run', 'X2', 'stop', '2'],
        ]
        : [
            ['meter', '2', 'elcb', 'in-L'], ['meter', '1', 'elcb', 'in-N'],
            ['elcb', 'out-L', 'saklar', 'in'], ['saklar', 'out', 'lampu', 'X1'],
            ['lampu', 'X2', 'elcb', 'out-N'], ['elcb', 'out-L', 'stopkontak', 'L'],
            ['elcb', 'out-N', 'stopkontak', 'N'], ['elcb', 'out-L', 'psu', 'L'],
            ['elcb', 'out-N', 'psu', 'N'], ['psu', 'DC+', 'estop', '11'],
            ['estop', '12', 'lcd', 'X1'], ['lcd', 'X2', 'psu', 'DC-'],
        ];

    const wires = kabelSpecs.map(([dariKunci, dariTerm, keKunci, keTerm], i) => ({
        id: `kabel-preset-${i + 1}`,
        from: { uid: uidDariKunci[dariKunci], terminal: dariTerm },
        to: { uid: uidDariKunci[keKunci], terminal: keTerm },
    }));

    return { instances, wires };
}

const kunciTitik = (uid, terminal) => `${uid}|${terminal}`;

export default function CircuitCanvas() {
    const [presetAwal] = useState(() => buatPreset('rumah'));
    const [instances, setInstances] = useState(presetAwal.instances);
    const [wires, setWires] = useState(presetAwal.wires);
    const [titikTerminal, setTitikTerminal] = useState({});
    const [pending, setPending] = useState(null);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });
    const [terpilih, setTerpilih] = useState(null);
    const [pesan, setPesan] = useState('Klik lubang sekrup pertama, lalu klik lubang sekrup tujuan untuk memasang kabel.');

    const boardRef = useRef(null);
    const wrapRefs = useRef({});
    const counterRef = useRef({});
    const dragRef = useRef(null);

    const byUid = useMemo(() => Object.fromEntries(instances.map((i) => [i.uid, i])), [instances]);
    const terminalTerpakai = useMemo(() => {
        const s = new Set();
        wires.forEach((w) => {
            s.add(kunciTitik(w.from.uid, w.from.terminal));
            s.add(kunciTitik(w.to.uid, w.to.terminal));
        });
        return s;
    }, [wires]);

    const ukurTerminal = useCallback(() => {
        if (!boardRef.current) return;
        const next = {};
        instances.forEach((inst) => {
            const wrap = wrapRefs.current[inst.uid];
            const host = wrap?.querySelector('.rakit-host > *');
            if (!wrap || !host) return;
            const wrapRect = wrap.getBoundingClientRect();
            const hostRect = host.getBoundingClientRect();
            const katalog = katalogById[inst.typeId];

            katalog.terminal.forEach((terminal) => {
                let x;
                let y;
                const node = host.shadowRoot?.querySelector(`[data-terminal="${String(terminal).replace(/"/g, '')}"]`);
                if (node) {
                    const r = node.getBoundingClientRect();
                    x = r.left + r.width / 2 - wrapRect.left;
                    y = r.top + r.height / 2 - wrapRect.top;
                } else if (katalog.titik?.[terminal]) {
                    const [fx, fy] = katalog.titik[terminal];
                    x = hostRect.left - wrapRect.left + fx * hostRect.width;
                    y = hostRect.top - wrapRect.top + fy * hostRect.height;
                }
                if (x !== undefined && y !== undefined) next[kunciTitik(inst.uid, terminal)] = { x, y };
            });
        });
        setTitikTerminal(next);
    }, [instances]);

    useEffect(() => {
        const raf = requestAnimationFrame(() => requestAnimationFrame(ukurTerminal));
        window.addEventListener('resize', ukurTerminal);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', ukurTerminal);
        };
    }, [ukurTerminal]);

    const titikDari = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        const off = titikTerminal[kunciTitik(sambungan.uid, sambungan.terminal)];
        if (!inst || !off) return null;
        return { x: inst.x + off.x, y: inst.y + off.y };
    }, [byUid, titikTerminal]);

    const namaSambungan = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        return `${inst ? inst.label : sambungan.uid} • ${sambungan.terminal}`;
    }, [byUid]);

    function tambahKomponen(typeId) {
        const katalog = katalogById[typeId];
        counterRef.current[typeId] = (counterRef.current[typeId] || 0) + 1;
        const nomor = counterRef.current[typeId];
        const uid = `${typeId}-${nomor}`;
        const i = instances.length;
        const inst = {
            uid,
            typeId,
            label: `${katalog.nama} ${nomor}`,
            x: 28 + (i % 6) * 225,
            y: 28 + Math.floor(i / 6) * 205,
            atribut: { ...katalog.atribut },
        };
        setInstances((lama) => [...lama, inst]);
        setTerpilih(uid);
        setPesan(`${katalog.nama} ditambahkan. Geser lewat pegangan kartu, lalu sambungkan kabel pada lubang sekrupnya.`);
    }

    function hapusKomponen(uid) {
        setInstances((lama) => lama.filter((i) => i.uid !== uid));
        setWires((lama) => lama.filter((w) => w.from.uid !== uid && w.to.uid !== uid));
        setTerpilih(null);
        if (pending?.uid === uid) setPending(null);
        setPesan('Komponen dihapus beserta kabel yang terhubung padanya.');
    }

    function klikTerminal(uid, terminal) {
        const tujuan = { uid, terminal };
        if (!pending) {
            setPending(tujuan);
            setPesan(`Kabel dimulai dari ${namaSambungan(tujuan)}. Sekarang klik lubang sekrup tujuan.`);
            return;
        }
        if (pending.uid === uid && pending.terminal === terminal) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            return;
        }
        setWires((lama) => {
            const sama = (a, b) => a.uid === b.uid && a.terminal === b.terminal;
            const sudahAda = lama.some((w) => (sama(w.from, pending) && sama(w.to, tujuan)) || (sama(w.from, tujuan) && sama(w.to, pending)));
            if (sudahAda) return lama;
            return [...lama, { id: `kabel-${Date.now()}`, from: pending, to: tujuan }];
        });
        setPesan(`Kabel tersambung: ${namaSambungan(pending)} → ${namaSambungan(tujuan)}.`);
        setPending(null);
    }

    function posisiDiPapan(e) {
        const rect = boardRef.current.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function mulaiGeser(e, inst) {
        e.preventDefault();
        e.stopPropagation();
        setTerpilih(inst.uid);
        const awal = posisiDiPapan(e);
        dragRef.current = { uid: inst.uid, awalMouse: awal, awalX: inst.x, awalY: inst.y };
        e.currentTarget.setPointerCapture?.(e.pointerId);
    }

    function geserKomponen(e) {
        const drag = dragRef.current;
        if (!drag) return;
        const sekarang = posisiDiPapan(e);
        const dx = sekarang.x - drag.awalMouse.x;
        const dy = sekarang.y - drag.awalMouse.y;
        setInstances((lama) => lama.map((inst) => (inst.uid === drag.uid
            ? {
                ...inst,
                x: Math.max(0, Math.min(LEBAR_PAPAN - 90, drag.awalX + dx)),
                y: Math.max(0, Math.min(TINGGI_PAPAN - 90, drag.awalY + dy)),
            }
            : inst)));
    }

    function selesaiGeser() {
        dragRef.current = null;
        requestAnimationFrame(ukurTerminal);
    }

    function muatPreset(jenis) {
        const preset = buatPreset(jenis);
        setInstances(preset.instances);
        setWires(preset.wires);
        setPending(null);
        setTerpilih(null);
        setPesan(jenis === 'dol'
            ? 'Contoh DOL dimuat. Kabel masih bisa kamu lepas, geser komponennya, lalu sambung ulang pada sekrup lain.'
            : 'Contoh rumah dimuat. Kabel masih bisa kamu lepas, geser komponennya, lalu sambung ulang pada sekrup lain.');
    }

    function bersihkan() {
        setInstances([]);
        setWires([]);
        setPending(null);
        setTerpilih(null);
        setPesan('Kanvas dibersihkan. Tambahkan material dari palet untuk merakit sendiri.');
    }

    function hapusKabel(id) {
        setWires((lama) => lama.filter((w) => w.id !== id));
        setTerpilih(null);
        setPesan('Kabel dihapus.');
    }

    const jalurKabel = (a, b) => {
        const dx = Math.max(42, Math.abs(b.x - a.x) * 0.32);
        return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
    };

    return (
        <div className="rakit-app">
            <header className="rakit-topbar">
                <div>
                    <h1>Electric Circuits Simulator — Rakit Listrik di Kanvas</h1>
                    <p>
                        Ambil material dari palet, geser posisinya, lalu sambungkan kabel sendiri pada
                        lubang sekrup terminal tiap komponen. Klik sekrup pertama, gerakkan mouse, lalu klik sekrup tujuan.
                    </p>
                </div>
            </header>

            <section className="rakit-toolbar" aria-label="Peralatan kanvas">
                <button type="button" className="btn" onClick={() => muatPreset('rumah')}>Contoh Rumah</button>
                <button type="button" className="btn" onClick={() => muatPreset('dol')}>Contoh DOL</button>
                <button type="button" className="btn btn-danger" onClick={bersihkan}>Bersihkan Kanvas</button>
                <span className="rakit-status" aria-live="polite">{pesan}</span>
            </section>

            <div className="rakit-layout">
                <aside className="rakit-panel" aria-labelledby="judulPalet">
                    <h2 id="judulPalet">Palet Material</h2>
                    <p className="hint">Klik material untuk menaruhnya di kanvas. Setelah itu geser lewat pegangan kartunya.</p>
                    <div className="palet-list">
                        {KATALOG.map((item) => (
                            <button key={item.id} type="button" className="palet-item" onClick={() => tambahKomponen(item.id)}>
                                <span>{item.nama}</span>
                                <small>+ Tambah</small>
                            </button>
                        ))}
                    </div>
                </aside>

                <section aria-labelledby="judulPapan">
                    <div className="rakit-canvas-wrap">
                        <div
                            ref={boardRef}
                            className="rakit-board"
                            onPointerMove={(e) => {
                                setMouse(posisiDiPapan(e));
                                geserKomponen(e);
                            }}
                            onPointerDown={(e) => {
                                if (e.target === boardRef.current) {
                                    setPending(null);
                                    setTerpilih(null);
                                }
                            }}
                        >
                            <h2 id="judulPapan" className="sr-only">Papan perakit listrik</h2>

                            <svg className="rakit-svg" aria-hidden="true">
                                {pending && titikDari(pending) ? (
                                    <path
                                        d={jalurKabel(titikDari(pending), mouse)}
                                        fill="none"
                                        stroke="#ffb340"
                                        strokeWidth="3"
                                        strokeDasharray="8 7"
                                    />
                                ) : null}
                                {wires.map((wire) => {
                                    const a = titikDari(wire.from);
                                    const b = titikDari(wire.to);
                                    if (!a || !b) return null;
                                    const d = jalurKabel(a, b);
                                    const dipilih = terpilih === wire.id;
                                    return (
                                        <g key={wire.id}>
                                            <path
                                                className="rakit-kabel-hit"
                                                d={d}
                                                fill="none"
                                                stroke="rgba(0,0,0,0)"
                                                strokeWidth="16"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setTerpilih(wire.id);
                                                    setPesan(`Kabel terpilih: ${namaSambungan(wire.from)} → ${namaSambungan(wire.to)}. Hapus dari daftar kabel bila perlu.`);
                                                }}
                                            />
                                            <path
                                                d={d}
                                                fill="none"
                                                stroke={dipilih ? '#ffb340' : '#f97316'}
                                                strokeWidth={dipilih ? 5 : 3.5}
                                                strokeLinecap="round"
                                            />
                                        </g>
                                    );
                                })}
                            </svg>

                            {instances.map((inst) => {
                                const katalog = katalogById[inst.typeId];
                                const Tag = katalog.komponen;
                                return (
                                    <div
                                        key={inst.uid}
                                        ref={(el) => {
                                            if (el) wrapRefs.current[inst.uid] = el;
                                            else delete wrapRefs.current[inst.uid];
                                        }}
                                        className={`rakit-komponen${terpilih === inst.uid ? ' terpilih' : ''}`}
                                        style={{ left: inst.x, top: inst.y }}
                                        onPointerDown={() => setTerpilih(inst.uid)}
                                    >
                                        <div
                                            className="rakit-handle"
                                            onPointerDown={(e) => mulaiGeser(e, inst)}
                                            onPointerMove={geserKomponen}
                                            onPointerUp={selesaiGeser}
                                            onPointerCancel={selesaiGeser}
                                            title="Seret untuk memindahkan komponen"
                                        >
                                            <span><span className="grip">⠿</span> {inst.label}</span>
                                            <button
                                                type="button"
                                                className="hapus-komponen"
                                                title="Hapus komponen"
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    hapusKomponen(inst.uid);
                                                }}
                                            >
                                                ×
                                            </button>
                                        </div>
                                        <span className="rakit-host">
                                            <Tag id={inst.uid} {...inst.atribut} width={`${katalog.lebar}px`} />
                                        </span>
                                    </div>
                                );
                            })}

                            {instances.flatMap((inst) => {
                                const katalog = katalogById[inst.typeId];
                                return katalog.terminal.map((terminal) => {
                                    const titik = titikDari({ uid: inst.uid, terminal });
                                    if (!titik) return null;
                                    const aktif = pending?.uid === inst.uid && pending?.terminal === terminal;
                                    const terkabel = terminalTerpakai.has(kunciTitik(inst.uid, terminal));
                                    return (
                                        <button
                                            key={kunciTitik(inst.uid, terminal)}
                                            type="button"
                                            className={`rakit-terminal${aktif ? ' aktif' : ''}${terkabel ? ' terkabel' : ''}`}
                                            style={{ left: titik.x, top: titik.y }}
                                            title={`${inst.label} — sekrup ${terminal}`}
                                            aria-label={`Sekrup ${terminal} pada ${inst.label}`}
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                klikTerminal(inst.uid, terminal);
                                            }}
                                        >
                                            {terminal}
                                        </button>
                                    );
                                });
                            })}
                        </div>
                    </div>
                </section>

                <aside className="rakit-panel" aria-labelledby="judulKabelTerpasang">
                    <h2 id="judulKabelTerpasang">Kabel Terpasang</h2>
                    <p className="hint">Setiap baris adalah satu kabel yang disambungkan pada dua lubang sekrup. Klik kabel di papan atau tombol hapus untuk melepasnya.</p>
                    {wires.length === 0 ? (
                        <p className="rakit-kosong">Belum ada kabel. Klik titik sekrup pada komponen, lalu klik sekrup tujuan.</p>
                    ) : (
                        <ul className="rakit-daftar-kabel">
                            {wires.map((wire) => (
                                <li key={wire.id} className={terpilih === wire.id ? 'terpilih' : ''}>
                                    <span>
                                        {namaSambungan(wire.from)}
                                        <br />
                                        → {namaSambungan(wire.to)}
                                    </span>
                                    <button type="button" className="btn btn-danger" onClick={() => hapusKabel(wire.id)}>
                                        Lepas
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="hint">
                        Komponen yang sudah ada tetap bisa diklik untuk memakai kontrol bawaannya
                        (mis. saklar, ELCB, tombol, dan tuas pemutus). Halaman panel lama tetap tersedia di
                        <code> simulasi/index.html</code> sebagai simulasi solver tetap.
                    </p>
                </aside>
            </div>
        </div>
    );
}
