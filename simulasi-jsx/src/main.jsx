import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// Registrasi material Web Components lama sebagai efek samping import.
import '../../components/pln-kwh-meter.js';
import '../../components/mitsubishi-mccb.js';
import '../../components/abb-mcb.js';
import '../../components/abb-mcb-2p.js';
import '../../components/abb-mcb-3p.js';
import '../../components/schneider-contactor.js';
import '../../components/schneider-tor.js';
import '../../components/three-phase-motor.js';
import '../../components/industrial-push-button.js';
import '../../components/industrial-pilot-lamp.js';
import '../../components/omron-timer-h3y2.js';
import '../../components/wall-toggle-switch.js';
import '../../components/led-bulb-fitting.js';
import '../../components/wall-socket.js';
import '../../components/elcb-rcb.js';
import '../../components/emergency-stop.js';
import '../../components/control-psu.js';
import '../../components/fork-skun-lug.js';

// Gaya halaman yang sama dengan versi HTML statis.
import '../../simulasi/simulasi.css';

createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
