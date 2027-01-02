import React from 'react';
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
import '../../../packages/komponen-listrik/elcb-rcb.js';
import '../../../packages/komponen-listrik/emergency-stop.js';
import '../../../packages/komponen-listrik/control-psu.js';
import '../../../packages/komponen-listrik/fork-skun-lug.js';
import '../../../packages/komponen-listrik/three-phase-transformer.js';
import '../../../packages/komponen-listrik/rotary-value-dial.js';

// Gaya halaman yang sama dengan versi HTML statis.
import '../../simulasi-statis/simulasi.css';

createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
