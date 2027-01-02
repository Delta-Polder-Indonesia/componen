// <three-phase-motor> — diekstrak otomatis dari file demo "Motor Listrik 3-Phase"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <three-phase-motor>
         * Motor Induksi 3-Phase Berwarna dengan bentuk sesuai ilustrasi industri:
         * - Penutup kipas melengkung di kiri dengan celah ventilasi radial & kaki dudukan bawah
         * - Rangka stator bersirip pendingin horizontal
         * - Kotak terminal (Terminal Box) terbuka di sisi depan dengan 6 terminal sekrup:
         *   Baris Atas : U1, V1, W1
         *   Baris Bawah: W2, U2, V2
         * - Poros rotor (shaft) di sisi kanan dengan indikator putaran CW / CCW
         * - Pelat jumper tembaga opsional (Star / Delta / Lepas)
         */
        class ThreePhaseMotor extends HTMLElement {
            static get observedAttributes() {
                return ['power', 'rpm', 'state', 'connection', 'color', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._power = this.getAttribute('power') || '5.5 kW';
                this._rpm = this.getAttribute('rpm') || '1450';
                this._state = this.getAttribute('state') || 'stop'; // 'stop' | 'forward' | 'reverse'
                this._connection = this.getAttribute('connection') || 'none'; // 'none' | 'star' | 'delta'
                this._color = this.getAttribute('color') || 'blue';
                this._width = this.getAttribute('width') || '380px';

                this._angle = 0;
                this._currentSpeed = 0;
                this._animFrameId = null;
                this._lastTime = null;
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateUI();
                this.startAnimationLoop();
            }

            disconnectedCallback() {
                if (this._animFrameId) {
                    cancelAnimationFrame(this._animFrameId);
                }
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'power') this._power = newValue;
                if (name === 'rpm') this._rpm = newValue;
                if (name === 'state') {
                    this._state = newValue;
                    this.updateUI();
                    return;
                }
                if (name === 'connection') {
                    this._connection = newValue;
                    this.updateUI();
                    return;
                }
                if (name === 'color') this._color = newValue;
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            get state() {
                return this._state;
            }

            set state(val) {
                if (!['stop', 'forward', 'reverse'].includes(val)) return; // abaikan nilai tak valid, pertahankan keadaan
                const valid = val;
                if (this._state === valid) return;
                this._state = valid;
                this.setAttribute('state', valid);
                this.updateUI();
                this.emitChange();
            }

            get connection() {
                return this._connection;
            }

            set connection(val) {
                const valid = ['none', 'star', 'delta'].includes(val) ? val : 'none';
                if (this._connection === valid) return;
                this._connection = valid;
                this.setAttribute('connection', valid);
                this.updateUI();
                this.emitChange();
            }

            runForward() { this.state = 'forward'; }
            runReverse() { this.state = 'reverse'; }
            stop() { this.state = 'stop'; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('motor-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        state: this._state,
                        connection: this._connection,
                        isRunning: this._state !== 'stop',
                        direction: this._state === 'forward' ? 'CW' : (this._state === 'reverse' ? 'CCW' : 'NONE')
                    }
                }));
            }

            startAnimationLoop() {
                const step = (timestamp) => {
                    if (!this._lastTime) this._lastTime = timestamp;
                    const dt = (timestamp - this._lastTime) / 1000;
                    this._lastTime = timestamp;

                    let targetSpeed = 0;
                    if (this._state === 'forward') targetSpeed = 600;
                    if (this._state === 'reverse') targetSpeed = -600;

                    this._currentSpeed += (targetSpeed - this._currentSpeed) * Math.min(dt * 4.5, 1);

                    if (Math.abs(this._currentSpeed) > 0.5) {
                        this._angle = (this._angle + this._currentSpeed * dt) % 360;
                        const shaftStripe = this.shadowRoot.getElementById('shaftStripe');
                        const rotorWheel = this.shadowRoot.getElementById('rotorWheel');
                        if (shaftStripe) {
                            // Simulasi garis pasak poros berputar naik-turun
                            const yOffset = Math.sin((this._angle * Math.PI) / 180) * 6;
                            shaftStripe.style.transform = `translateY(${yOffset.toFixed(1)}px)`;
                        }
                        if (rotorWheel) {
                            rotorWheel.style.transform = `rotate(${this._angle.toFixed(1)}deg)`;
                        }
                    }

                    this._animFrameId = requestAnimationFrame(step);
                };
                this._animFrameId = requestAnimationFrame(step);
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const statusPill = this.shadowRoot.getElementById('statusPill');
                const jumperStar = this.shadowRoot.getElementById('jumperStar');
                const jumperDelta = this.shadowRoot.getElementById('jumperDelta');
                const connBtn = this.shadowRoot.getElementById('connBtn');

                if (statusPill) {
                    if (this._state === 'forward') {
                        statusPill.textContent = `↻ FORWARD (${this._rpm} RPM)`;
                        statusPill.className = 'status-pill active-cw';
                    } else if (this._state === 'reverse') {
                        statusPill.textContent = `↺ REVERSE (${this._rpm} RPM)`;
                        statusPill.className = 'status-pill active-ccw';
                    } else {
                        statusPill.textContent = `STOP • ${this._power}`;
                        statusPill.className = 'status-pill';
                    }
                }

                if (jumperStar && jumperDelta && connBtn) {
                    jumperStar.style.display = this._connection === 'star' ? 'block' : 'none';
                    jumperDelta.style.display = this._connection === 'delta' ? 'flex' : 'none';

                    if (this._connection === 'star') {
                        connBtn.textContent = 'JUMPER: STAR (Y)';
                        connBtn.style.background = '#15803d';
                    } else if (this._connection === 'delta') {
                        connBtn.textContent = 'JUMPER: DELTA (Δ)';
                        connBtn.style.background = '#b45309';
                    } else {
                        connBtn.textContent = 'JUMPER: LEPAS';
                        connBtn.style.background = '#374151';
                    }
                }
            }

            setupEvents() {
                const shaftHitbox = this.shadowRoot.getElementById('shaftHitbox');
                const connBtn = this.shadowRoot.getElementById('connBtn');

                // Klik poros motor di kanan untuk uji putaran manual (Stop -> Forward -> Reverse)
                if (shaftHitbox) {
                    shaftHitbox.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (this._state === 'stop') this.state = 'forward';
                        else if (this._state === 'forward') this.state = 'reverse';
                        else this.state = 'stop';
                    });
                }

                // Klik tombol Jumper di pojok kotak terminal untuk memasang/melepas pelat tembaga Star/Delta
                if (connBtn) {
                    connBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (this._connection === 'none') this.connection = 'star';
                        else if (this._connection === 'star') this.connection = 'delta';
                        else this.connection = 'none';
                    });
                }
            }

            getBodyPalette() {
                if (this._color === 'green') {
                    return {
                        light: '#34d399',
                        mid: '#059669',
                        dark: '#064e3b',
                        finTop: '#6ee7b7',
                        finBot: '#047857',
                        stroke: '#022c22'
                    };
                }
                if (this._color === 'grey') {
                    return {
                        light: '#9ca3af',
                        mid: '#6b7280',
                        dark: '#374151',
                        finTop: '#d1d5db',
                        finBot: '#4b5563',
                        stroke: '#111827'
                    };
                }
                // Default: Biru Industri Realistis (Siemens / ABB Blue)
                return {
                    light: '#60a5fa',
                    mid: '#2563eb',
                    dark: '#1e3a8a',
                    finTop: '#93c5fd',
                    finBot: '#1d4ed8',
                    stroke: '#0f172a'
                };
            }

            render() {
                const pal = this.getBodyPalette();

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    .motor-scene {
                        width: 100%;
                        position: relative;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                    }

                    /* Baris Atas Mini Kontrol (Status Putaran & Opsi Jumper Pelat Tembaga) */
                    .top-meta-bar {
                        width: 92%;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 4px;
                        padding: 0 4px;
                        box-sizing: border-box;
                    }

                    .status-pill {
                        font-size: 9.5px;
                        font-weight: 800;
                        padding: 2px 8px;
                        border-radius: 10px;
                        background: #1f2937;
                        color: #cbd5e1;
                        border: 1px solid #4b5563;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.4);
                    }

                    .status-pill.active-cw {
                        background: #15803d;
                        color: #ffffff;
                        border-color: #4ade80;
                        box-shadow: 0 0 8px rgba(34, 197, 94, 0.75);
                    }

                    .status-pill.active-ccw {
                        background: #b45309;
                        color: #ffffff;
                        border-color: #fbbf24;
                        box-shadow: 0 0 8px rgba(245, 158, 11, 0.75);
                    }

                    .conn-btn {
                        font-size: 9px;
                        font-weight: 800;
                        padding: 2px 8px;
                        border-radius: 10px;
                        background: #374151;
                        color: #f8fafc;
                        border: 1px solid #6b7280;
                        cursor: pointer;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.4);
                    }

                    .conn-btn:hover {
                        filter: brightness(1.15);
                    }

                    /* --- KONTAINER UTAMA BODI MOTOR (PERSIS PROPORSI GAMBAR) --- */
                    .motor-body-wrap {
                        width: 100%;
                        aspect-ratio: 1.68 / 1;
                        position: relative;
                        display: flex;
                        align-items: center;
                    }

                    /* Layer SVG Gambar Bodi Motor Berwarna (Kipas Kiri, Sirip Pendingin, Kaki, Poros) */
                    .motor-svg {
                        width: 100%;
                        height: 100%;
                        display: block;
                        filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.6));
                    }

                    /* --- KOTAK TERMINAL TERBUKA DI SISI DEPAN TENGAH (SESUAI GAMBAR) --- */
                    .terminal-box-front {
                        position: absolute;
                        left: 38.5%;
                        top: 23.5%;
                        width: 44.5%;
                        height: 54%;
                        background: linear-gradient(180deg, #4b5563 0%, #374151 50%, #1f2937 100%);
                        border: 2.5px solid #111827;
                        border-radius: 6px;
                        box-shadow: 
                            0 4px 10px rgba(0, 0, 0, 0.7),
                            inset 0 1px 1px rgba(255, 255, 255, 0.35),
                            inset 0 -2px 4px rgba(0, 0, 0, 0.8);
                        padding: 4px 6px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        z-index: 5;
                    }

                    /* Kuping Baut Tutup Terminal Box (Kiri & Kanan) */
                    .box-ear-left,
                    .box-ear-right {
                        position: absolute;
                        top: 50%;
                        transform: translateY(-50%);
                        width: 8px;
                        height: 16px;
                        background: #4b5563;
                        border: 1.5px solid #111827;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    .box-ear-left {
                        left: -8px;
                        border-radius: 4px 0 0 4px;
                        border-right: none;
                    }

                    .box-ear-right {
                        right: -8px;
                        border-radius: 0 4px 4px 0;
                        border-left: none;
                    }

                    .box-ear-left::after,
                    .box-ear-right::after {
                        content: '';
                        width: 3px;
                        height: 3px;
                        border-radius: 50%;
                        background: #0f172a;
                    }

                    /* Label Kotak Putih/Krem U1 - V1 - W1 & W2 - U2 - V2 */
                    .label-strip {
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 4px;
                        z-index: 4;
                    }

                    .term-tag {
                        background: linear-gradient(180deg, #f8fafc 0%, #cbd5e1 100%);
                        border: 1.5px solid #1e293b;
                        border-radius: 3px;
                        text-align: center;
                        font-size: 10px;
                        font-weight: 900;
                        color: #0f172a;
                        line-height: 1.25;
                        box-shadow: 0 1px 2px rgba(0,0,0,0.5);
                    }

                    /* Blok Bakelit Tengah Tempat 6 Sekrup Terminal */
                    .screw-deck {
                        flex: 1;
                        margin: 3px 0;
                        background: linear-gradient(180deg, #7c2d12 0%, #5c1d0c 100%);
                        border: 1.5px solid #1f2937;
                        border-radius: 4px;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        grid-template-rows: repeat(2, 1fr);
                        place-items: center;
                        position: relative;
                        box-shadow: inset 0 2px 4px rgba(0,0,0,0.8);
                    }

                    /* Sekrup Terminal Kuningan/Baja (Target Skun Kabel) */
                    .term-screw {
                        width: 19px;
                        height: 19px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #fef08a 0%, #d97706 60%, #78350f 100%);
                        border: 1.5px solid #1e293b;
                        box-shadow: 0 2px 3px rgba(0,0,0,0.8), inset 0 1px 1px rgba(255,255,255,0.85);
                        position: relative;
                        cursor: crosshair;
                        z-index: 3;
                    }

                    .term-screw::before,
                    .term-screw::after {
                        content: '';
                        position: absolute;
                        background: #451a03;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                    }

                    .term-screw::before {
                        width: 11px;
                        height: 2px;
                    }

                    .term-screw::after {
                        width: 2px;
                        height: 11px;
                    }

                    /* Pelat Jumper Tembaga Star (Y) di Baris Bawah W2-U2-V2 */
                    .jumper-star {
                        position: absolute;
                        bottom: 18%;
                        left: 14%;
                        width: 72%;
                        height: 7px;
                        background: linear-gradient(180deg, #fbbf24 0%, #b45309 100%);
                        border: 1px solid #451a03;
                        border-radius: 3px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.7);
                        z-index: 2;
                        display: none;
                        pointer-events: none;
                    }

                    /* Pelat Jumper Tembaga Delta (Δ) Vertikal (U1-W2, V1-U2, W1-V2) */
                    .jumper-delta {
                        position: absolute;
                        top: 16%;
                        left: 14.5%;
                        width: 71%;
                        height: 68%;
                        display: none;
                        justify-content: space-between;
                        z-index: 2;
                        pointer-events: none;
                    }

                    .delta-plate {
                        width: 7px;
                        height: 100%;
                        background: linear-gradient(90deg, #fbbf24 0%, #b45309 100%);
                        border: 1px solid #451a03;
                        border-radius: 3px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.7);
                    }

                    /* Hitbox Poros Rotor di Kanan */
                    .shaft-hitbox {
                        position: absolute;
                        right: 0;
                        top: 36%;
                        width: 14%;
                        height: 28%;
                        cursor: pointer;
                        z-index: 6;
                    }
                </style>

                <div class="motor-scene">
                    <!-- Mini Bar Status & Tombol Jumper -->
                    <div class="top-meta-bar">
                        <span class="status-pill" id="statusPill">STOP • ${this._power}</span>
                        <button type="button" class="conn-btn" id="connBtn" title="Klik untuk pasang/lepas pelat jumper Star/Delta">JUMPER: LEPAS</button>
                    </div>

                    <!-- Bodi Motor Berwarna (SVG + Terminal Box Interaktif) -->
                    <div class="motor-body-wrap">
                        <svg class="motor-svg" viewBox="0 0 380 226" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                                <!-- Gradasi Bodi Utama -->
                                <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stop-color="${pal.light}" />
                                    <stop offset="35%" stop-color="${pal.mid}" />
                                    <stop offset="80%" stop-color="${pal.dark}" />
                                    <stop offset="100%" stop-color="${pal.stroke}" />
                                </linearGradient>
                                <!-- Gradasi Tutup Kipas Belakang -->
                                <linearGradient id="cowlGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stop-color="${pal.finTop}" />
                                    <stop offset="40%" stop-color="${pal.mid}" />
                                    <stop offset="90%" stop-color="${pal.dark}" />
                                    <stop offset="100%" stop-color="${pal.stroke}" />
                                </linearGradient>
                                <!-- Gradasi Poros Baja -->
                                <linearGradient id="steelGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stop-color="#94a3b8" />
                                    <stop offset="35%" stop-color="#f8fafc" />
                                    <stop offset="75%" stop-color="#64748b" />
                                    <stop offset="100%" stop-color="#1e293b" />
                                </linearGradient>
                            </defs>

                            <!-- 1. Kaki Dudukan Motor (Mounting Feet Kiri & Kanan) -->
                            <path d="M 55 182 L 138 182 L 138 202 L 45 202 L 45 190 Q 45 182 55 182 Z" fill="${pal.dark}" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <rect x="40" y="198" width="102" height="9" rx="2" fill="${pal.mid}" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <ellipse cx="75" cy="192" rx="7" ry="3.5" fill="#0f172a"/>

                            <path d="M 245 182 L 315 182 Q 325 182 325 190 L 325 202 L 245 202 Z" fill="${pal.dark}" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <rect x="242" y="198" width="88" height="9" rx="2" fill="${pal.mid}" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <ellipse cx="295" cy="192" rx="7" ry="3.5" fill="#0f172a"/>

                            <!-- 2. Bodi Rangka Stator Utama -->
                            <rect x="115" y="34" width="198" height="154" rx="10" fill="url(#bodyGrad)" stroke="${pal.stroke}" stroke-width="2.5"/>

                            <!-- Sirip-Sirip Pendingin Horizontal (Cooling Fins) -->
                            <g stroke="${pal.stroke}" stroke-width="2">
                                <rect x="126" y="28" width="174" height="7" rx="2" fill="${pal.finTop}"/>
                                <rect x="122" y="40" width="182" height="7" rx="2" fill="${pal.finTop}"/>
                                <rect x="120" y="52" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="64" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="76" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="88" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="100" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="112" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="124" width="186" height="7" rx="2" fill="${pal.mid}"/>
                                <rect x="120" y="136" width="186" height="7" rx="2" fill="${pal.finBot}"/>
                                <rect x="120" y="148" width="186" height="7" rx="2" fill="${pal.finBot}"/>
                                <rect x="122" y="160" width="182" height="7" rx="2" fill="${pal.finBot}"/>
                                <rect x="126" y="172" width="174" height="7" rx="2" fill="${pal.dark}"/>
                            </g>

                            <!-- 3. Penutup Kipas Belakang (Fan Cowl Melengkung di Sisi Kiri) -->
                            <path d="M 88 38 C 32 42 12 72 12 111 C 12 150 32 180 88 184 Z" fill="url(#cowlGrad)" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <!-- Sabuk Pengikat Penutup Kipas -->
                            <rect x="84" y="34" width="34" height="154" rx="5" fill="url(#bodyGrad)" stroke="${pal.stroke}" stroke-width="2.5"/>

                            <!-- Celah Ventilasi Radial Kipas Belakang (Persis seperti gambar) -->
                            <g stroke="${pal.stroke}" stroke-width="2.5" stroke-linecap="round">
                                <line x1="34" y1="62" x2="68" y2="75"/>
                                <line x1="24" y1="78" x2="64" y2="88"/>
                                <line x1="18" y1="95" x2="62" y2="101"/>
                                <line x1="16" y1="111" x2="62" y2="111"/>
                                <line x1="18" y1="127" x2="62" y2="121"/>
                                <line x1="24" y1="144" x2="64" y2="134"/>
                                <line x1="34" y1="160" x2="68" y2="147"/>
                            </g>

                            <!-- 4. Tutup Depan (Drive End Shield) & Bearing Housing di Kanan -->
                            <path d="M 310 42 C 328 45 334 65 334 111 C 334 157 328 177 310 180 Z" fill="url(#cowlGrad)" stroke="${pal.stroke}" stroke-width="2.5"/>
                            <rect x="330" y="88" width="12" height="46" rx="3" fill="${pal.dark}" stroke="${pal.stroke}" stroke-width="2"/>

                            <!-- 5. Poros Rotor Baja (Drive Shaft) di Sisi Kanan -->
                            <g>
                                <rect x="342" y="96" width="32" height="30" rx="2" fill="url(#steelGrad)" stroke="#0f172a" stroke-width="2"/>
                                <!-- Garis Pasak Berputar (Indikator Visual Putaran Poros) -->
                                <rect id="shaftStripe" x="347" y="108" width="22" height="5" rx="1.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.8"/>
                            </g>
                        </svg>

                        <!-- Kotak Terminal Terbuka di Tengah Bodi (U1-V1-W1 & W2-U2-V2) -->
                        <div class="terminal-box-front">
                            <div class="box-ear-left"></div>
                            <div class="box-ear-right"></div>

                            <!-- Baris Label Atas: U1, V1, W1 -->
                            <div class="label-strip">
                                <div class="term-tag">U1</div>
                                <div class="term-tag">V1</div>
                                <div class="term-tag">W1</div>
                            </div>

                            <!-- 6 Sekrup Terminal & Pelat Jumper -->
                            <div class="screw-deck">
                                <div class="jumper-star" id="jumperStar"></div>
                                <div class="jumper-delta" id="jumperDelta">
                                    <div class="delta-plate"></div>
                                    <div class="delta-plate"></div>
                                    <div class="delta-plate"></div>
                                </div>

                                <!-- Sekrup Baris Atas -->
                                <div class="term-screw" id="term-U1" data-terminal="U1" title="Terminal U1"></div>
                                <div class="term-screw" id="term-V1" data-terminal="V1" title="Terminal V1"></div>
                                <div class="term-screw" id="term-W1" data-terminal="W1" title="Terminal W1"></div>

                                <!-- Sekrup Baris Bawah -->
                                <div class="term-screw" id="term-W2" data-terminal="W2" title="Terminal W2"></div>
                                <div class="term-screw" id="term-U2" data-terminal="U2" title="Terminal U2"></div>
                                <div class="term-screw" id="term-V2" data-terminal="V2" title="Terminal V2"></div>
                            </div>

                            <!-- Baris Label Bawah: W2, U2, V2 -->
                            <div class="label-strip">
                                <div class="term-tag">W2</div>
                                <div class="term-tag">U2</div>
                                <div class="term-tag">V2</div>
                            </div>
                        </div>

                        <!-- Area Klik pada Poros untuk Uji Putaran -->
                        <div class="shaft-hitbox" id="shaftHitbox" title="Klik poros untuk uji putaran (Stop / Forward / Reverse)"></div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('three-phase-motor', ThreePhaseMotor);
    
