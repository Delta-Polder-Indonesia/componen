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
    LedBulbFitting,
    WallSocket,
    ELCB,
    EmergencyStop,
    ControlPSU,
    ForkSkunLug,
} from '../components/KomponenListrik.jsx';
import './CircuitCanvas.css';

const LEBAR_PAPAN = 12000;
const TINGGI_PAPAN = 12000;
const GRID_SIZE = 20;

const snapGrid = (nilai) => Math.round(nilai / GRID_SIZE) * GRID_SIZE;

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
        id: 'lampu-beban', nama: 'Lampu LED', komponen: LedBulbFitting, lebar: 190,
        atribut: { state: 'off', watt: '9W' },
        terminal: ['center', 'thread'],
        titik: { center: [0.382, 0.104], thread: [0.618, 0.104] },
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
    {
        id: 'skun-kuning', nama: 'Skun Kuning', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'yellow', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.82] },
    },
    {
        id: 'skun-hitam', nama: 'Skun Hitam', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'black', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.82] },
    },
    {
        id: 'skun-biru', nama: 'Skun Biru', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'blue', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.82] },
    },
    {
        id: 'skun-merah', nama: 'Skun Merah', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'red', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.82] },
    },
];

const katalogById = Object.fromEntries(KATALOG.map((k) => [k.id, k]));

// Pengelompokan palet meniru struktur repo referensi; isinya komponen listrik kita.
const KATEGORI = [
    { nama: 'Sumber & Proteksi', ids: ['meter', 'mcb1', 'mcb2', 'mccb', 'mcb3', 'elcb'] },
    { nama: 'Daya & Motor', ids: ['kontaktor', 'tor', 'motor'] },
    { nama: 'Kontrol', ids: ['tombol-stop', 'tombol-start', 'timer'] },
    { nama: 'Rumah & Beban', ids: ['saklar', 'lampu-beban', 'stopkontak', 'lampu-run', 'lampu-trip'] },
    { nama: 'DC Kontrol', ids: ['psu', 'estop', 'lampu-dc'] },
    { nama: 'Aksesoris & Skun', ids: ['skun-kuning', 'skun-hitam', 'skun-biru', 'skun-merah'] },
];

function useIsMobile() {
    const [mobile, setMobile] = useState(
        () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches,
    );
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 900px)');
        const berubah = () => setMobile(mq.matches);
        berubah();
        mq.addEventListener?.('change', berubah);
        return () => mq.removeEventListener?.('change', berubah);
    }, []);
    return mobile;
}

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
            ['elcb', 'out-L', 'saklar', 'in'], ['saklar', 'out', 'lampu', 'center'],
            ['lampu', 'thread', 'elcb', 'out-N'], ['elcb', 'out-L', 'stopkontak', 'L'],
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
    const [terminalAsli, setTerminalAsli] = useState(() => new Set());
    const [pending, setPending] = useState(null);
    const [draftPoints, setDraftPoints] = useState([]);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });
    const [terpilih, setTerpilih] = useState(null);
    const [pesan, setPesan] = useState('Klik lubang sekrup pertama, lalu klik lubang sekrup tujuan untuk memasang kabel.');
    const isMobile = useIsMobile();
    const [panel, setPanel] = useState({ left: true, right: true, bottom: true });
    const [tabKiri, setTabKiri] = useState('komponen');
    const [searchOpen, setSearchOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [placingType, setPlacingType] = useState(null);
    const [mouseDiPapan, setMouseDiPapan] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });

    const boardRef = useRef(null);
    const boardWrapRef = useRef(null);
    const zoomRef = useRef(1);
    const panViewRef = useRef({ x: 0, y: 0 });
    const panRef = useRef(null);
    const pointersRef = useRef(new Map());
    const pinchRef = useRef(null);
    const clickSuppressedRef = useRef(false);
    const kabelSeretRef = useRef(false);
    const suppressScrewClickRef = useRef(false);
    const wrapRefs = useRef({});
    const counterRef = useRef({});
    const dragRef = useRef(null);
    const draggedRef = useRef(false);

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
        const asli = new Set();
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
                    asli.add(kunciTitik(inst.uid, terminal));
                } else if (katalog.titik?.[terminal]) {
                    const [fx, fy] = katalog.titik[terminal];
                    x = hostRect.left - wrapRect.left + fx * hostRect.width;
                    y = hostRect.top - wrapRect.top + fy * hostRect.height;
                }
                if (x !== undefined && y !== undefined) {
                    next[kunciTitik(inst.uid, terminal)] = { x: x / zoom, y: y / zoom };
                }
            });

            // Jangkar kabel skun: bibir barrel diukur dari DOM komponennya.
            // Kabel berlabuh di sini — skun jadi jembatan ke baut lewat garpunya.
            const jangkar = host.shadowRoot?.querySelector('[data-anchor="kabel"]');
            if (jangkar) {
                const r = jangkar.getBoundingClientRect();
                next[kunciTitik(inst.uid, '__kabel')] = {
                    x: (r.left + r.width / 2 - wrapRect.left) / zoom,
                    y: (r.top + r.height / 2 - wrapRect.top) / zoom,
                };
            }
        });
        setTitikTerminal(next);
        setTerminalAsli(asli);
    }, [instances, zoom]);

    useEffect(() => {
        const raf = requestAnimationFrame(() => requestAnimationFrame(ukurTerminal));
        window.addEventListener('resize', ukurTerminal);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', ukurTerminal);
        };
    }, [ukurTerminal]);

    useEffect(() => {
        instances.forEach((inst) => {
            const host = wrapRefs.current[inst.uid]?.querySelector('.rakit-host > *');
            const root = host?.shadowRoot;
            if (!root) return;
            katalogById[inst.typeId].terminal.forEach((terminal) => {
                const node = root.querySelector(`[data-terminal="${String(terminal).replace(/"/g, '')}"]`);
                if (!node) return;
                const aktif = pending?.uid === inst.uid && pending.terminal === terminal;
                const terkabel = terminalTerpakai.has(kunciTitik(inst.uid, terminal));
                node.setAttribute('data-canvas', aktif ? 'aktif' : terkabel ? 'terkabel' : '');
                node.style.cursor = 'default';
                node.style.filter = aktif
                    ? 'drop-shadow(0 0 5px #c2410c)'
                    : terkabel
                        ? 'drop-shadow(0 0 4px rgba(22, 163, 74, 0.85))'
                        : '';
            });
        });
    }, [instances, pending, terminalTerpakai]);

    const titikDari = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        if (!inst) return null;
        // Skun adalah jembatan ke baut: kabel berlabuh di bibir barrel skun,
        // BUKAN di garpu logamnya. Garpu tetap titik tempel/magnet ke baut
        // (offsetTerminal 'fork' di logika snap tidak berubah).
        if (inst.typeId.startsWith('skun-') && sambungan.terminal === 'fork') {
            const jangkar = titikTerminal[kunciTitik(sambungan.uid, '__kabel')];
            if (jangkar) return { x: inst.x + jangkar.x, y: inst.y + jangkar.y };
            const el = wrapRefs.current[sambungan.uid];
            if (el) return { x: inst.x + 0.5 * el.offsetWidth, y: inst.y + 0.126 * el.offsetHeight };
            return null;
        }
        const off = titikTerminal[kunciTitik(sambungan.uid, sambungan.terminal)];
        if (!off) return null;
        return { x: inst.x + off.x, y: inst.y + off.y };
    }, [byUid, titikTerminal]);

    function offsetTerminal(uid, typeId, terminal) {
        const off = titikTerminal[kunciTitik(uid, terminal)];
        if (off) return off;
        const el = wrapRefs.current[uid];
        const f = katalogById[typeId]?.titik?.[terminal];
        if (el && f) return { x: f[0] * el.offsetWidth, y: f[1] * el.offsetHeight };
        return { x: 0, y: 0 };
    }

    function terminalTerdekat(titik, abaikanUid) {
        let best = null;
        instances.forEach((inst) => {
            if (inst.uid === abaikanUid || inst.typeId.startsWith('skun-')) return;
            katalogById[inst.typeId].terminal.forEach((terminal) => {
                const p = titikDari({ uid: inst.uid, terminal });
                if (!p) return;
                const jarak = Math.hypot(p.x - titik.x, p.y - titik.y);
                if (!best || jarak < best.jarak) best = { uid: inst.uid, terminal, x: p.x, y: p.y, jarak };
            });
        });
        return best;
    }

    function skunDiTerminal(uid, terminal) {
        const sasaran = titikDari({ uid, terminal });
        if (!sasaran) return null;
        return instances.find((inst) => {
            if (!inst.typeId.startsWith('skun-')) return false;
            const off = offsetTerminal(inst.uid, inst.typeId, 'fork');
            return Math.abs(inst.x + off.x - sasaran.x) < 3 && Math.abs(inst.y + off.y - sasaran.y) < 3;
        }) || null;
    }

    function skunMenempelDi(inst) {
        if (!inst.typeId.startsWith('skun-')) return null;
        const off = offsetTerminal(inst.uid, inst.typeId, 'fork');
        const p = { x: inst.x + off.x, y: inst.y + off.y };
        for (const lain of instances) {
            if (lain.uid === inst.uid || lain.typeId.startsWith('skun-')) continue;
            for (const terminal of katalogById[lain.typeId].terminal) {
                const t = titikDari({ uid: lain.uid, terminal });
                if (t && Math.abs(t.x - p.x) < 3 && Math.abs(t.y - p.y) < 3) return lain.uid;
            }
        }
        return null;
    }

    function resolveTujuan(uid, terminal) {
        if (byUid[uid]?.typeId.startsWith('skun-')) return { uid, terminal };
        const skun = skunDiTerminal(uid, terminal);
        return skun ? { uid: skun.uid, terminal: 'fork' } : { uid, terminal };
    }

    const namaSambungan = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        return `${inst ? inst.label : sambungan.uid} • ${sambungan.terminal}`;
    }, [byUid]);

    function tambahKomponen(typeId, posisi) {
        const katalog = katalogById[typeId];
        if (!katalog) return null;
        counterRef.current[typeId] = (counterRef.current[typeId] || 0) + 1;
        const nomor = counterRef.current[typeId];
        const uid = `${typeId}-${nomor}`;
        const i = instances.length;
        let posX = posisi ? Math.max(0, Math.min(LEBAR_PAPAN - 120, snapGrid(posisi.x))) : 28 + (i % 6) * 225;
        let posY = posisi ? Math.max(0, Math.min(TINGGI_PAPAN - 120, snapGrid(posisi.y))) : 28 + Math.floor(i / 6) * 205;
        if (typeId.startsWith('skun-')) {
            const f = katalog.titik.fork;
            const off = { x: f[0] * katalog.lebar, y: f[1] * katalog.lebar * (190 / 120) };
            const dekat = terminalTerdekat({ x: posX + off.x, y: posY + off.y }, null);
            if (dekat && dekat.jarak <= 64) {
                posX = dekat.x - off.x;
                posY = dekat.y - off.y;
            }
        }
        const inst = {
            uid,
            typeId,
            label: `${katalog.nama} ${nomor}`,
            x: posX,
            y: posY,
            atribut: { ...katalog.atribut },
        };
        setInstances((lama) => [...lama, inst]);
        setTerpilih(uid);
        setPlacingType(null);
        setPesan(`${katalog.nama} ditambahkan.`);
        return inst;
    }

    function hapusKomponen(uid) {
        setInstances((lama) => lama.filter((i) => i.uid !== uid));
        setWires((lama) => lama.filter((w) => w.from.uid !== uid && w.to.uid !== uid));
        setTerpilih(null);
        if (pending?.uid === uid) setPending(null);
        setPesan('Komponen dihapus beserta kabel yang terhubung padanya.');
    }

    function selesaikanKabel(uid, terminal) {
        if (!pending) return;
        const tujuan = resolveTujuan(uid, terminal);
        if (tujuan.uid === pending.uid && tujuan.terminal === pending.terminal) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            return;
        }
        if (!byUid[tujuan.uid]?.typeId.startsWith('skun-')) {
            setPesan('Kabel harus lewat skun: pasang skun pada baut tujuan dulu, lalu sambungkan ke skunnya.');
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

    // Mengembalikan true bila tekanan sudah ditangani (menyelesaikan/
    // membatalkan kabel yang sedang keluar). Tanpa pending, tekanan pada
    // baut TIDAK memulai kabel — kabel hanya keluar lewat klik dua kali
    // pada skun; klik satu kali berarti menggeser komponen/skunnya.
    function tekanSekrup(uid, terminal) {
        if (!pending) return false;
        const sama = pending.uid === uid && pending.terminal === terminal;
        if (sama) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            suppressScrewClickRef.current = true;
            kabelSeretRef.current = false;
            return true;
        }
        selesaikanKabel(uid, terminal);
        suppressScrewClickRef.current = true;
        kabelSeretRef.current = false;
        return true;
    }

    function lepasSekrup(uid, terminal) {
        const sama = pending?.uid === uid && pending?.terminal === terminal;
        if (kabelSeretRef.current && pending && !sama) {
            selesaikanKabel(uid, terminal);
            suppressScrewClickRef.current = true;
        }
        kabelSeretRef.current = false;
    }

    function terminalDariEvent(e, inst) {
        const jalur = e.nativeEvent?.composedPath?.() || e.composedPath?.() || [];
        const node = jalur.find((n) => n?.nodeType === 1 && n.hasAttribute?.('data-terminal'));
        if (!node) return null;
        const nama = node.getAttribute('data-terminal');
        return katalogById[inst.typeId].terminal.includes(nama) ? nama : null;
    }

    function klikTerminal(uid, terminal) {
        const tujuan = resolveTujuan(uid, terminal);
        if (!pending) {
            if (!byUid[tujuan.uid]?.typeId.startsWith('skun-')) {
                setPesan('Tidak bisa langsung ke baut. Pasang skun pada baut itu dulu, lalu sambungkan kabel ke skun.');
                return;
            }
            setPending(tujuan);
            setPesan(`Kabel dimulai dari ${namaSambungan(tujuan)}. Sekarang klik garpu skun tujuan.`);
            return;
        }
        if (pending.uid === uid && pending.terminal === terminal) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            return;
        }
        selesaikanKabel(uid, terminal);
    }

    useEffect(() => {
        setDraftPoints([]);
    }, [pending]);

    function posisiDiPapan(e) {
        const rect = boardRef.current.getBoundingClientRect();
        return { x: (e.clientX - rect.left) / zoom, y: (e.clientY - rect.top) / zoom };
    }

    function mulaiGeser(e, inst) {
        e.preventDefault();
        panRef.current = null;
        setTerpilih(inst.uid);
        const awal = posisiDiPapan(e);
        dragRef.current = { uid: inst.uid, awalMouse: awal, awalX: inst.x, awalY: inst.y };
    }

    function geserKomponen(e) {
        if ((e.buttons & 1) === 0) {
            dragRef.current = null;
            return;
        }
        const drag = dragRef.current;
        if (!drag) return;
        const sekarang = posisiDiPapan(e);
        const dx = sekarang.x - drag.awalMouse.x;
        const dy = sekarang.y - drag.awalMouse.y;
        if (dx !== 0 || dy !== 0) draggedRef.current = true;
        let nx = snapGrid(Math.max(0, Math.min(LEBAR_PAPAN - 90, drag.awalX + dx)));
        let ny = snapGrid(Math.max(0, Math.min(TINGGI_PAPAN - 90, drag.awalY + dy)));
        const instDrag = byUid[drag.uid];
        if (instDrag?.typeId.startsWith('skun-')) {
            const off = offsetTerminal(drag.uid, instDrag.typeId, 'fork');
            const dekat = terminalTerdekat({ x: nx + off.x, y: ny + off.y }, drag.uid);
            if (dekat && dekat.jarak <= 28) {
                nx = dekat.x - off.x;
                ny = dekat.y - off.y;
            }
        }
        setInstances((lama) => {
            const asal = lama.find((i) => i.uid === drag.uid);
            if (!asal) return lama;
            const dxGeser = nx - asal.x;
            const dyGeser = ny - asal.y;
            const nempel = new Set();
            if ((dxGeser !== 0 || dyGeser !== 0) && !asal.typeId.startsWith('skun-')) {
                lama.forEach((inst) => {
                    if (!inst.typeId.startsWith('skun-')) return;
                    const offFork = offsetTerminal(inst.uid, inst.typeId, 'fork');
                    const forkPt = { x: inst.x + offFork.x, y: inst.y + offFork.y };
                    katalogById[asal.typeId].terminal.forEach((terminal) => {
                        const offTerm = offsetTerminal(asal.uid, asal.typeId, terminal);
                        if (Math.abs(asal.x + offTerm.x - forkPt.x) < 3 && Math.abs(asal.y + offTerm.y - forkPt.y) < 3) {
                            nempel.add(inst.uid);
                        }
                    });
                });
            }
            return lama.map((inst) => {
                if (inst.uid === drag.uid) return { ...inst, x: nx, y: ny };
                if (nempel.has(inst.uid)) return { ...inst, x: inst.x + dxGeser, y: inst.y + dyGeser };
                return inst;
            });
        });
    }

    function selesaiGeser() {
        const drag = dragRef.current;
        dragRef.current = null;
        if (drag && byUid[drag.uid]?.typeId.startsWith('skun-')) {
            const off = offsetTerminal(drag.uid, byUid[drag.uid].typeId, 'fork');
            setInstances((lama) => {
                const kini = lama.find((i) => i.uid === drag.uid);
                if (!kini) return lama;
                const dekat = terminalTerdekat({ x: kini.x + off.x, y: kini.y + off.y }, drag.uid);
                if (!dekat || dekat.jarak > 64) return lama;
                return lama.map((i) => (i.uid === drag.uid
                    ? { ...i, x: dekat.x - off.x, y: dekat.y - off.y }
                    : i));
            });
        }
        requestAnimationFrame(ukurTerminal);
    }

    useEffect(() => {
        const lepas = (e) => {
            dragRef.current = null;
            pointersRef.current.delete(e.pointerId);
            if (pinchRef.current && pointersRef.current.size < 2) pinchRef.current = null;
        };
        window.addEventListener('pointerup', lepas);
        window.addEventListener('pointercancel', lepas);
        return () => {
            window.removeEventListener('pointerup', lepas);
            window.removeEventListener('pointercancel', lepas);
        };
    }, []);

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

    function duplikatKomponen(uid) {
        const asal = byUid[uid];
        if (!asal) return;
        const katalog = katalogById[asal.typeId];
        counterRef.current[asal.typeId] = (counterRef.current[asal.typeId] || 0) + 1;
        const nomor = counterRef.current[asal.typeId];
        const inst = {
            ...asal,
            uid: `${asal.typeId}-${nomor}`,
            label: `${katalog.nama} ${nomor}`,
            x: Math.min(LEBAR_PAPAN - 140, asal.x + 42),
            y: Math.min(TINGGI_PAPAN - 140, asal.y + 42),
            atribut: { ...asal.atribut },
        };
        setInstances((lama) => [...lama, inst]);
        setTerpilih(inst.uid);
    }

    function hapusTerpilih() {
        if (!terpilih) return;
        if (byUid[terpilih]) hapusKomponen(terpilih);
        else hapusKabel(terpilih);
    }

    function klikPalet(typeId) {
        if (isMobile) {
            tambahKomponen(typeId);
            return;
        }
        setPlacingType((lama) => (lama === typeId ? null : typeId));
        setTabKiri('komponen');
    }

    useEffect(() => {
        const padaTombol = (e) => {
            if (e.key !== 'Escape') return;
            setPlacingType(null);
            setPending(null);
        };
        window.addEventListener('keydown', padaTombol);
        return () => window.removeEventListener('keydown', padaTombol);
    }, []);

    useEffect(() => {
        const padaTombol = (e) => {
            if (e.key !== 'Delete' && e.key !== 'Backspace') return;
            if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
            if (!terpilih) return;
            e.preventDefault();
            hapusTerpilih();
        };
        window.addEventListener('keydown', padaTombol);
        return () => window.removeEventListener('keydown', padaTombol);
    }, [terpilih, instances]);

    // Model viewport ala repo referensi: dunia digambar dengan
    // translate(pan) lalu scale(zoom); layar ke dunia: (titik - pan) / zoom.
    const MIN_ZOOM = 0.35;
    const MAX_ZOOM = 2.5;

    function aturViewport(scaleBaru, panBaru) {
        const dibatasi = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scaleBaru));
        zoomRef.current = dibatasi;
        panViewRef.current = { x: panBaru.x, y: panBaru.y };
        setZoom(dibatasi);
        setPan({ x: panBaru.x, y: panBaru.y });
    }

    function ubahZoom(baru, pusatClient) {
        const dibatasi = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, baru));
        const wrap = boardWrapRef.current;
        if (!wrap) {
            aturViewport(dibatasi, panViewRef.current);
            return;
        }
        const rect = wrap.getBoundingClientRect();
        const titikX = pusatClient ? pusatClient.x - rect.left : wrap.clientWidth / 2;
        const titikY = pusatClient ? pusatClient.y - rect.top : wrap.clientHeight / 2;
        const duniaX = (titikX - panViewRef.current.x) / zoomRef.current;
        const duniaY = (titikY - panViewRef.current.y) / zoomRef.current;
        aturViewport(dibatasi, {
            x: titikX - duniaX * dibatasi,
            y: titikY - duniaY * dibatasi,
        });
    }

    useEffect(() => {
        const wrap = boardWrapRef.current;
        if (!wrap) return undefined;
        const roda = (e) => {
            e.preventDefault();
            const delta = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
            const faktor = Math.exp(-delta * 0.0015);
            ubahZoom(zoomRef.current * faktor, { x: e.clientX, y: e.clientY });
        };
        wrap.addEventListener('wheel', roda, { passive: false });
        return () => wrap.removeEventListener('wheel', roda);
    }, []);

    function pasangkan() {
        const wrap = boardWrapRef.current;
        if (!wrap || !wrap.clientWidth || !wrap.clientHeight) return;
        if (instances.length === 0) {
            aturViewport(1, { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 });
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        instances.forEach((inst) => {
            const el = wrapRefs.current[inst.uid];
            const w = el?.offsetWidth || katalogById[inst.typeId]?.lebar || 160;
            const h = el?.offsetHeight || 160;
            minX = Math.min(minX, inst.x);
            minY = Math.min(minY, inst.y);
            maxX = Math.max(maxX, inst.x + w);
            maxY = Math.max(maxY, inst.y + h);
        });
        minX -= 40;
        minY -= 40;
        maxX += 40;
        maxY += 40;
        const skala = Math.max(
            MIN_ZOOM,
            Math.min(1.5, wrap.clientWidth / (maxX - minX), wrap.clientHeight / (maxY - minY)),
        );
        aturViewport(skala, {
            x: wrap.clientWidth / 2 - ((minX + maxX) / 2) * skala,
            y: wrap.clientHeight / 2 - ((minY + maxY) / 2) * skala,
        });
    }

    useEffect(() => {
        pasangkan();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const panelTerbuka = (sisi) => isMobile || panel[sisi];
    const aturPanel = (sisi, terbuka) => setPanel((lama) => ({ ...lama, [sisi]: terbuka }));
    const ubahAtribut = (uid, nama, nilai) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid
            ? { ...inst, atribut: { ...inst.atribut, [nama]: nilai } }
            : inst)));
    };

    // Rute kabel persis referensi (getWirePath/getRoutePath): satu sudut L;
    // 'hv' ke x tujuan dulu lalu vertikal, 'vh' kebalikannya. Ruas pertama
    // draft memakai bend asal sekrup, ruas berikutnya selalu 'hv'.
    const segmenKabel = (a, b, belok) => {
        if (a.x === b.x || a.y === b.y) return `L ${b.x} ${b.y}`;
        return belok === 'vh' ? `V ${b.y} H ${b.x}` : `H ${b.x} V ${b.y}`;
    };

    const jalurKabel = (a, b, belok) => `M ${a.x} ${a.y} ${segmenKabel(a, b, belok)}`;

    // Kabel antar-skun: keluar dari bibir barrel secara vertikal, menyeberang,
    // lalu turun vertikal masuk bibir barrel skun tujuan — kabel tidak pernah
    // menyentuh baut/garpu; skunnya yang menjembatani ke baut.
    const jalurSkun = (a, b) => {
        const naik = Math.min(48, Math.max(16, Math.abs(b.y - a.y) / 2));
        return `M ${a.x} ${a.y} V ${a.y - naik} H ${b.x} V ${b.y}`;
    };

    const jalurDraft = (awal, titikTengah, akhir, bend) => {
        let d = `M ${awal.x} ${awal.y}`;
        let prev = awal;
        let pertama = true;
        [...titikTengah, akhir].forEach((titik) => {
            d += ` ${segmenKabel(prev, titik, pertama ? bend : undefined)}`;
            prev = titik;
            pertama = false;
        });
        return d;
    };

    const kiriTerbuka = panelTerbuka('left');
    const kananTerbuka = panelTerbuka('right');
    const bawahTerbuka = panelTerbuka('bottom');
    const kata = query.trim().toLowerCase();
    const kategoriTersaring = KATEGORI.map((kategori) => ({
        ...kategori,
        items: kategori.ids
            .map((id) => katalogById[id])
            .filter((item) => !kata || `${item.nama} ${kategori.nama} ${item.id}`.toLowerCase().includes(kata)),
    })).filter((kategori) => kategori.items.length > 0);
    const instTerpilih = byUid[terpilih] || null;
    const kabelTerpilih = wires.find((w) => w.id === terpilih) || null;
    const jumlahSekrup = instances.reduce((total, inst) => total + (katalogById[inst.typeId]?.terminal.length || 0), 0);

    return (
        <div className={`rakit-app${kiriTerbuka ? '' : ' rakit-kiri-ciut'}${kananTerbuka ? '' : ' rakit-kanan-ciut'}${bawahTerbuka ? '' : ' rakit-bawah-ciut'}`}>
            <header className="rakit-topbar">
                <div className="rakit-topbar-row">
                    <h1 className="rakit-judul">Electric Circuits Simulator</h1>
                    <div className="rakit-topbar-actions">
                        <button type="button" className="btn-primary" onClick={() => muatPreset('rumah')}>Contoh Rumah</button>
                        <button type="button" className="btn" onClick={() => muatPreset('dol')}>Contoh DOL</button>
                        <button type="button" className="btn" disabled={!terpilih} onClick={hapusTerpilih}>Hapus</button>
                        <button type="button" className="btn" onClick={pasangkan}>Paskan</button>
                        <button type="button" className="btn btn-danger" onClick={bersihkan}>Kosongkan</button>
                    </div>
                    <span className="rakit-meta">{instances.length} komponen · {wires.length} kabel · {jumlahSekrup} sekrup</span>
                </div>
                <div className="rakit-statusbar">
                    <span className="rakit-status-dot" aria-hidden="true" />
                    <span className="rakit-status-teks">{pesan}</span>
                    {placingType && !isMobile ? (
                        <span className="rakit-status-mode">Menempatkan: {katalogById[placingType].nama} — klik kanvas untuk menaruh · Esc batal</span>
                    ) : null}
                </div>
            </header>

            <aside className="rakit-panel-kiri" aria-label="Panel komponen dan contoh">
                {kiriTerbuka ? (
                    <>
                        <div className="rakit-tabs" role="tablist" aria-label="Panel kiri">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tabKiri === 'komponen'}
                                className={tabKiri === 'komponen' ? 'tab-aktif' : ''}
                                onClick={() => {
                                    if (tabKiri === 'komponen') setSearchOpen((v) => !v);
                                    else { setTabKiri('komponen'); setSearchOpen(true); }
                                }}
                            >
                                Komponen
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tabKiri === 'contoh'}
                                className={tabKiri === 'contoh' ? 'tab-aktif' : ''}
                                onClick={() => { setTabKiri('contoh'); setSearchOpen(false); }}
                            >
                                Sirkuit Contoh
                            </button>
                            {!isMobile ? (
                                <button type="button" className="rakit-toggle-panel" onClick={() => aturPanel('left', false)} aria-label="Sembunyikan panel kiri" title="Sembunyikan panel">‹</button>
                            ) : null}
                        </div>

                        {tabKiri === 'komponen' && searchOpen ? (
                            <div className="rakit-search">
                                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari material…" aria-label="Cari material" />
                                {query ? <button type="button" onClick={() => setQuery('')} aria-label="Bersihkan pencarian">×</button> : null}
                            </div>
                        ) : null}

                        {tabKiri === 'komponen' ? (
                            <div className="rakit-palet-scroll">
                                {kategoriTersaring.length === 0 ? (
                                    <p className="rakit-kosong">Tidak ada material cocok.</p>
                                ) : kategoriTersaring.map((kategori) => (
                                    <div key={kategori.nama}>
                                        <h2 className="rakit-kategori-judul">{kategori.nama}</h2>
                                        <div className="rakit-palet-grid">
                                            {kategori.items.map((item) => (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    className={`rakit-palet-item${placingType === item.id ? ' menempatkan' : ''}`}
                                                    onClick={() => klikPalet(item.id)}
                                                    onDoubleClick={(e) => { e.preventDefault(); tambahKomponen(item.id); }}
                                                    title={isMobile ? `Tambah ${item.nama}` : `${item.nama}: klik lalu klik kanvas, seret ke kanvas, atau klik dua kali untuk langsung menaruh`}
                                                    draggable={!isMobile}
                                                    onDragStart={(e) => {
                                                        e.dataTransfer.setData('text/plain', item.id);
                                                        e.dataTransfer.effectAllowed = 'copy';
                                                    }}
                                                >
                                                    <span className="rakit-palet-ikon" aria-hidden="true">{item.nama.slice(0, 2).toUpperCase()}</span>
                                                    <span className="rakit-palet-nama">{item.nama}</span>
                                                    <small>{isMobile ? '+ Tambah' : '+ Letakkan'}</small>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="rakit-contoh-list">
                                <button type="button" className="rakit-contoh-item" onClick={() => muatPreset('rumah')}>
                                    <strong>Contoh Rumah</strong>
                                    <span>MCB, saklar, lampu, stopkontak</span>
                                </button>
                                <button type="button" className="rakit-contoh-item" onClick={() => muatPreset('dol')}>
                                    <strong>Contoh DOL</strong>
                                    <span>Motor 3 fasa, kontaktor, TOR</span>
                                </button>
                            </div>
                        )}
                    </>
                ) : (
                    <button type="button" className="rakit-strip-btn" onClick={() => aturPanel('left', true)} aria-label="Tampilkan panel kiri" title="Panel komponen">›</button>
                )}
            </aside>

            <main className="rakit-kanvas-area" aria-label="Kanvas perakit listrik">
                <div
                    ref={boardWrapRef}
                    className={`rakit-canvas-wrap${placingType && !isMobile ? ' menempatkan' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                    onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData('text/plain');
                        if (id && katalogById[id]) tambahKomponen(id, posisiDiPapan(e));
                    }}
                    onClick={(e) => {
                        const pan = panRef.current;
                        panRef.current = null;
                        if (pan?.bergeser) return;
                        if (clickSuppressedRef.current) {
                            clickSuppressedRef.current = false;
                            return;
                        }
                        if (draggedRef.current) {
                            draggedRef.current = false;
                            return;
                        }
                        if (placingType && !isMobile && e.target === boardRef.current) {
                            tambahKomponen(placingType, posisiDiPapan(e));
                        }
                    }}
                    onPointerLeave={() => { panRef.current = null; }}
                >
                    <div
                        ref={boardRef}
                        className="rakit-board"
                        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                        onPointerEnter={() => setMouseDiPapan(true)}
                        onPointerLeave={() => setMouseDiPapan(false)}
                        onPointerMove={(e) => {
                            setMouse(posisiDiPapan(e));
                            if (pointersRef.current.has(e.pointerId)) {
                                pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                            }
                            if (pinchRef.current && pointersRef.current.size >= 2) {
                                const [a, b] = [...pointersRef.current.values()];
                                const wrap = boardWrapRef.current;
                                const awal = pinchRef.current;
                                if (wrap && a && b) {
                                    const rect = wrap.getBoundingClientRect();
                                    const jarak = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
                                    const tengahX = (a.x + b.x) / 2 - rect.left;
                                    const tengahY = (a.y + b.y) / 2 - rect.top;
                                    const duniaX = (awal.tengahX - awal.pan.x) / awal.zoom;
                                    const duniaY = (awal.tengahY - awal.pan.y) / awal.zoom;
                                    const skalaBaru = Math.max(
                                        MIN_ZOOM,
                                        Math.min(MAX_ZOOM, (awal.zoom * jarak) / awal.jarak),
                                    );
                                    aturViewport(skalaBaru, {
                                        x: tengahX - duniaX * skalaBaru,
                                        y: tengahY - duniaY * skalaBaru,
                                    });
                                }
                                return;
                            }
                            if (!panRef.current) geserKomponen(e);
                            const panGerak = panRef.current;
                            if (panGerak && (e.buttons & 1) === 0) {
                                panRef.current = null;
                            } else if (panGerak) {
                                const dx = e.clientX - panGerak.mulaiX;
                                const dy = e.clientY - panGerak.mulaiY;
                                if (Math.abs(dx) + Math.abs(dy) > 4) panGerak.bergeser = true;
                                if (panGerak.bergeser) {
                                    aturViewport(zoomRef.current, {
                                        x: panGerak.panAwal.x + dx,
                                        y: panGerak.panAwal.y + dy,
                                    });
                                }
                            }
                        }}
                        onPointerUp={(e) => {
                            const panKlik = panRef.current;
                            selesaiGeser();
                            pointersRef.current.delete(e.pointerId);
                            if (pinchRef.current && pointersRef.current.size < 2) {
                                pinchRef.current = null;
                                clickSuppressedRef.current = true;
                            }
                            if (panKlik && !panKlik.bergeser && pending && e.target === boardRef.current) {
                                const titikKlik = posisiDiPapan(e);
                                setDraftPoints((lama) => [...lama, { x: snapGrid(titikKlik.x), y: snapGrid(titikKlik.y) }]);
                            }
                            if (!panKlik?.bergeser) panRef.current = null;
                        }}
                        onPointerCancel={(e) => {
                            selesaiGeser();
                            pointersRef.current.delete(e.pointerId);
                            if (pinchRef.current && pointersRef.current.size < 2) {
                                pinchRef.current = null;
                                clickSuppressedRef.current = true;
                            }
                        }}
                        onPointerDown={(e) => {
                            draggedRef.current = false;
                            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                            if (pointersRef.current.size === 2) {
                                const [a, b] = [...pointersRef.current.values()];
                                const rect = boardWrapRef.current?.getBoundingClientRect();
                                pinchRef.current = {
                                    jarak: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
                                    tengahX: (a.x + b.x) / 2 - (rect?.left || 0),
                                    tengahY: (a.y + b.y) / 2 - (rect?.top || 0),
                                    zoom: zoomRef.current,
                                    pan: { ...panViewRef.current },
                                };
                                panRef.current = null;
                                dragRef.current = null;
                                return;
                            }
                            if (e.target === boardRef.current) {
                                if (!pending) setTerpilih(null);
                                dragRef.current = null;
                                panRef.current = {
                                    mulaiX: e.clientX,
                                    mulaiY: e.clientY,
                                    panAwal: { ...panViewRef.current },
                                    bergeser: false,
                                };
                            }
                        }}
                    >
                        <h2 className="sr-only">Papan perakit listrik</h2>

                        {placingType && mouseDiPapan && !isMobile ? (
                            <div className="rakit-ghost" style={{ left: mouse.x, top: mouse.y }} aria-hidden="true">
                                <span>{katalogById[placingType].nama}</span>
                            </div>
                        ) : null}

                        <svg className="rakit-svg" aria-hidden="true">
                            {pending && titikDari(pending) ? (() => {
                                const awal = titikDari(pending);
                                const instAsal = byUid[pending.uid];
                                const bendAwal = instAsal?.typeId.startsWith('skun-')
                                    ? 'vh'
                                    : instAsal && Math.abs(awal.x - instAsal.x) > Math.abs(awal.y - instAsal.y) ? 'hv' : 'vh';
                                const akhir = { x: snapGrid(mouse.x), y: snapGrid(mouse.y) };
                                return (
                                    <>
                                        <path d={jalurDraft(awal, draftPoints, akhir, bendAwal)} fill="none" stroke="#c2410c" strokeWidth="2.5" strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" />
                                        {draftPoints.map((titik, idx) => (
                                            <circle key={`titik-draft-${idx}`} cx={titik.x} cy={titik.y} r="3" fill="#c2410c" />
                                        ))}
                                    </>
                                );
                            })() : null}
                            {wires.map((wire) => {
                                const a = titikDari(wire.from);
                                const b = titikDari(wire.to);
                                if (!a || !b) return null;
                                const ujungSkun = byUid[wire.from.uid]?.typeId.startsWith('skun-')
                                    || byUid[wire.to.uid]?.typeId.startsWith('skun-');
                                const d = !wire.belok && ujungSkun ? jalurSkun(a, b) : jalurKabel(a, b, wire.belok);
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
                                                setPesan(`Kabel terpilih: ${namaSambungan(wire.from)} → ${namaSambungan(wire.to)}. Hapus dari panel bawah bila perlu.`);
                                            }}
                                            onDoubleClick={(e) => {
                                                e.stopPropagation();
                                                setTerpilih(wire.id);
                                                setWires((lama) => lama.map((w) => (w.id === wire.id
                                                    ? { ...w, belok: w.belok === 'vh' ? 'hv' : 'vh' }
                                                    : w)));
                                                setPesan('Arah tikungan kabel dibalik.');
                                            }}
                                        />
                                        {dipilih ? (
                                            <path d={d} fill="none" stroke="rgba(194, 65, 12, 0.3)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
                                        ) : null}
                                        <path d={d} fill="none" stroke="#8b929c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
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
                                    style={{ left: inst.x, top: inst.y, zIndex: skunMenempelDi(inst) ? 1 : undefined }}
                                    onPointerDown={(e) => {
                                        setTerpilih(inst.uid);
                                        const term = terminalDariEvent(e, inst);
                                        if (term) {
                                            // Klik 1x pada baut: bila kabel sedang keluar,
                                            // tekanan ini menyelesaikannya; selain itu
                                            // berarti menggeser komponen/skunnya.
                                            if (tekanSekrup(inst.uid, term)) return;
                                            mulaiGeser(e, inst);
                                            return;
                                        }
                                        if (e.target?.closest?.('button, input, select, textarea, a')) return;
                                        mulaiGeser(e, inst);
                                    }}
                                    onPointerMove={geserKomponen}
                                    onPointerUp={(e) => {
                                        const term = terminalDariEvent(e, inst);
                                        if (term) lepasSekrup(inst.uid, term);
                                        selesaiGeser();
                                    }}
                                    onPointerCancel={selesaiGeser}
                                    onClick={(e) => {
                                        const term = terminalDariEvent(e, inst);
                                        if (!term || !pending) return;
                                        e.stopPropagation();
                                        if (suppressScrewClickRef.current) {
                                            suppressScrewClickRef.current = false;
                                            return;
                                        }
                                        klikTerminal(inst.uid, term);
                                    }}
                                    onDoubleClick={(e) => {
                                        let tujuan = null;
                                        if (inst.typeId.startsWith('skun-')) {
                                            tujuan = { uid: inst.uid, terminal: 'fork' };
                                        } else {
                                            const term = terminalDariEvent(e, inst);
                                            if (term) {
                                                const skun = skunDiTerminal(inst.uid, term);
                                                if (skun) tujuan = { uid: skun.uid, terminal: 'fork' };
                                            }
                                        }
                                        if (!tujuan) return;
                                        dragRef.current = null;
                                        if (!pending) {
                                            setPending(tujuan);
                                            setPesan(`Kabel keluar dari ${namaSambungan(tujuan)}. Klik skun tujuan untuk menyambung.`);
                                        } else if (pending.uid === tujuan.uid && pending.terminal === tujuan.terminal) {
                                            setPending(null);
                                            setPesan('Penyambungan kabel dibatalkan.');
                                        } else {
                                            selesaikanKabel(tujuan.uid, tujuan.terminal);
                                        }
                                    }}
                                >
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
                                if (terminalAsli.has(kunciTitik(inst.uid, terminal))) return null;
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
                                        onPointerDown={() => tekanSekrup(inst.uid, terminal)}
                                        onPointerUp={(e) => {
                                            e.stopPropagation();
                                            lepasSekrup(inst.uid, terminal);
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (suppressScrewClickRef.current) {
                                                suppressScrewClickRef.current = false;
                                                return;
                                            }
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
                <div className="rakit-kanvas-hint" aria-hidden="true">
                    {pending ? 'Klik sekrup tujuan…' : placingType ? 'Klik kanvas untuk menaruh…' : 'Seret latar: geser · scroll mouse: zoom'}
                </div>
                <div className="rakit-zoom-control" aria-label="Kontrol zoom kanvas">
                    <button type="button" onClick={() => ubahZoom(zoom * 0.8)} aria-label="Zoom out" title="Zoom out">−</button>
                    <button type="button" className="rakit-zoom-persen" onClick={() => ubahZoom(1)} title="Zoom 100%">{Math.round(zoom * 100)}%</button>
                    <button type="button" onClick={() => ubahZoom(zoom * 1.25)} aria-label="Zoom in" title="Zoom in">+</button>
                    <button type="button" onClick={pasangkan} title="Paskan seluruh papan ke layar">Paskan</button>
                </div>
            </main>

            <aside className="rakit-panel-kanan" aria-label="Inspector">
                {kananTerbuka ? (
                    <>
                        <div className="rakit-panel-head">
                            <h2>Inspector</h2>
                            {!isMobile ? (
                                <button type="button" className="rakit-toggle-panel" onClick={() => aturPanel('right', false)} aria-label="Sembunyikan inspector" title="Sembunyikan">›</button>
                            ) : null}
                        </div>
                        {instTerpilih ? (
                            <div className="rakit-inspector">
                                <div className="rakit-inspector-judul">
                                    <strong>{instTerpilih.label}</strong>
                                    <span>{katalogById[instTerpilih.typeId].nama}</span>
                                </div>
                                <div className="rakit-inspector-aksi">
                                    <button type="button" className="btn" onClick={() => duplikatKomponen(instTerpilih.uid)}>Duplikat</button>
                                    <button type="button" className="btn btn-danger" onClick={() => hapusKomponen(instTerpilih.uid)}>Hapus</button>
                                </div>
                                <h3>Atribut</h3>
                                {Object.entries(instTerpilih.atribut).map(([nama, nilai]) => (
                                    <label key={nama} className="rakit-field">
                                        <span>{nama}</span>
                                        {typeof nilai === 'boolean' ? (
                                            <input type="checkbox" checked={nilai} onChange={(e) => ubahAtribut(instTerpilih.uid, nama, e.target.checked)} />
                                        ) : typeof nilai === 'number' ? (
                                            <input type="number" value={nilai} onChange={(e) => ubahAtribut(instTerpilih.uid, nama, Number(e.target.value))} />
                                        ) : (
                                            <input type="text" value={String(nilai)} onChange={(e) => ubahAtribut(instTerpilih.uid, nama, e.target.value)} />
                                        )}
                                    </label>
                                ))}
                                <h3>Terminal</h3>
                                <ul className="rakit-terminal-list">
                                    {katalogById[instTerpilih.typeId].terminal.map((terminal) => (
                                        <li key={terminal}>
                                            <span aria-hidden="true">●</span> {terminal}
                                            {terminalTerpakai.has(kunciTitik(instTerpilih.uid, terminal)) ? ' — terkabel' : ''}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : kabelTerpilih ? (
                            <div className="rakit-inspector">
                                <div className="rakit-inspector-judul">
                                    <strong>Kabel</strong>
                                    <span>{namaSambungan(kabelTerpilih.from)} → {namaSambungan(kabelTerpilih.to)}</span>
                                </div>
                                <button type="button" className="btn btn-danger" onClick={() => hapusKabel(kabelTerpilih.id)}>Hapus Kabel</button>
                            </div>
                        ) : (
                            <div className="rakit-inspector-kosong">
                                <p>Pilih komponen atau kabel di kanvas untuk melihat detailnya.</p>
                                <div className="rakit-legenda">
                                    <span><i className="legenda-kabel" /> Kabel terpasang</span>
                                    <span><i className="legenda-pending" /> Kabel menunggu titik tujuan</span>
                                    <span><i className="legenda-sekrup" /> Lubang sekrup terminal</span>
                                </div>
                            </div>
                        )}
                    </>
                ) : (
                    <button type="button" className="rakit-strip-btn" onClick={() => aturPanel('right', true)} aria-label="Tampilkan inspector" title="Inspector">‹</button>
                )}
            </aside>

            <section className="rakit-panel-bawah" aria-label="Kabel terpasang">
                {bawahTerbuka ? (
                    <>
                        <div className="rakit-panel-head">
                            <h2>Kabel Terpasang <span className="rakit-jumlah">({wires.length})</span></h2>
                            <div className="rakit-panel-head-aksi">
                                {wires.length > 0 ? (
                                    <button type="button" className="btn btn-kecil" onClick={() => { const salin = [...wires]; salin.forEach((wire) => hapusKabel(wire.id)); setWires([]); }}>Lepas Semua</button>
                                ) : null}
                                {!isMobile ? (
                                    <button type="button" className="rakit-toggle-panel" onClick={() => aturPanel('bottom', false)} aria-label="Sembunyikan panel bawah" title="Sembunyikan">⌄</button>
                                ) : null}
                            </div>
                        </div>
                        <div className="rakit-bawah-scroll">
                            {wires.length === 0 ? (
                                <p className="rakit-kosong">Belum ada kabel.</p>
                            ) : (
                                <ul className="rakit-daftar-kabel-horizontal">
                                    {wires.map((wire) => (
                                        <li key={wire.id} className={terpilih === wire.id ? 'terpilih' : ''}>
                                            <button type="button" className="rakit-kabel-item" onClick={() => setTerpilih(wire.id)}>
                                                {namaSambungan(wire.from)} → {namaSambungan(wire.to)}
                                            </button>
                                            <button type="button" className="btn btn-kecil btn-danger" onClick={() => hapusKabel(wire.id)}>Lepas</button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </>
                ) : (
                    <button type="button" className="rakit-strip-btn-horizontal" onClick={() => aturPanel('bottom', true)} aria-label="Tampilkan panel kabel" title="Kabel terpasang">⌃</button>
                )}
            </section>
        </div>
    );
}
