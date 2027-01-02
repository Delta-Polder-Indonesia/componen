import React, { Component } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// Registrasi material Web Components lama sebagai efek samping import.
import '../../../packages/komponen-listrik/pln-kwh-meter.js';
import '../../../packages/komponen-listrik/mitsubishi-mccb.js';
import '../../../packages/komponen-listrik/abb-mcb.js';
import '../../../packages/komponen-listrik/abb-mcb-2p.js';
import '../../../packages/komponen-listrik/abb-mcb-3p.js';
import '../../../packages/komponen-listrik/schneider-contactor.js';
import '../../../packages/komponen-listrik/schneider-tor.js';
import '../../../packages/komponen-listrik/three-phase-motor.js';
import '../../../packages/komponen-listrik/industrial-push-button.js';
import '../../../packages/komponen-listrik/industrial-pilot-lamp.js';
import '../../../packages/komponen-listrik/omron-timer-h3y2.js';
import '../../../packages/komponen-listrik/wall-toggle-switch.js';
import '../../../packages/komponen-listrik/led-bulb-fitting.js';
import '../../../packages/komponen-listrik/wall-socket.js';
import '../../../packages/komponen-listrik/elcb-1p.js';
import '../../../packages/komponen-listrik/elcb-2p.js';
import '../../../packages/komponen-listrik/elcb-3p.js';
import '../../../packages/komponen-listrik/elcb-4p.js';
import '../../../packages/komponen-listrik/huyu-rcbo.js';
import '../../../packages/komponen-listrik/busbar-terminal.js';
import '../../../packages/komponen-listrik/emergency-stop.js';
import '../../../packages/komponen-listrik/control-psu.js';
import '../../../packages/komponen-listrik/fork-skun-lug.js';
import '../../../packages/komponen-listrik/three-phase-transformer.js';
import '../../../packages/komponen-listrik/rotary-value-dial.js';
import '../../../packages/komponen-listrik/multi-kabel-wire.js';

// Gaya halaman yang sama dengan versi HTML statis.
import '../../simulasi-statis/simulasi.css';

// Penjaga: bila ada error render, tampilkan pesannya (bukan layar blank bisu).
class PenjagaError extends Component {
    constructor(props) { super(props); this.state = { salah: null }; }
    static getDerivedStateFromError(err) { return { salah: err }; }
    componentDidCatch(err) { console.error(err); }
    render() {
        if (this.state.salah) {
            return (
                <div style={{ fontFamily: 'system-ui, sans-serif', padding: 24, color: '#b91c1c' }}>
                    <p><strong>Terjadi kesalahan saat menggambar kanvas:</strong></p>
                    <pre style={{ whiteSpace: 'pre-wrap' }}>{String(this.state.salah.message || this.state.salah)}</pre>
                    <p>Muat ulang halaman untuk mencoba lagi.</p>
                </div>
            );
        }
        return this.props.children;
    }
}

createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <PenjagaError>
            <App />
        </PenjagaError>
    </React.StrictMode>,
);
