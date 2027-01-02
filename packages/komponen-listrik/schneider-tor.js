// <schneider-tor> — diekstrak otomatis dari file demo "Thermal Overload Relay /Thermal Overload Relay"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <schneider-tor>
         * Thermal Overload Relay Schneider Electric TeSys LRD Series
         * Dilengkapi fitur interaktif lengkap sesuai TOR asli:
         * - 3 Pin Tembaga Atas (1 L1, 3 L2, 5 L3) untuk masuk ke terminal bawah Kontaktor
         * - Dial Pengatur Batas Arus (Ampere Setting Dial) yang bisa diklik untuk memutar nilai
         * - Tombol Merah STOP (uji buka kontak NC 95-96 sesaat)
         * - Tuas Geser Merah TEST (untuk men-trip-kan TOR secara manual)
         * - Tombol Biru RESET (mengembalikan posisi kontak 95-96 & 97-98 setelah Trip)
         * - Jendela Indikator Trip (Hijau = Normal, Kuning/Merah = Trip)
         * - Terminal Bantu 95-96 (NC) & 97-98 (NO) + Terminal Daya Bawah 2 T1, 4 T2, 6 T3
         */
        class SchneiderTOR extends HTMLElement {
            static get observedAttributes() {
                return ['model', 'min-amp', 'max-amp', 'current-amp', 'tripped', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._model = this.getAttribute('model') || 'LRD21';
                this._minAmp = parseFloat(this.getAttribute('min-amp')) || 12;
                this._maxAmp = parseFloat(this.getAttribute('max-amp')) || 18;
                this._currentAmp = parseFloat(this.getAttribute('current-amp')) || 15;
                this._tripped = this.getAttribute('tripped') === 'true';
                this._stopPressed = false;
                this._width = this.getAttribute('width') || '245px';
                this._audioCtx = null;
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'model') this._model = newValue;
                if (name === 'min-amp') this._minAmp = parseFloat(newValue);
                if (name === 'max-amp') this._maxAmp = parseFloat(newValue);
                if (name === 'current-amp') {
                    this._currentAmp = parseFloat(newValue);
                    this.updateUI();
                    return;
                }
                if (name === 'tripped') {
                    this._tripped = newValue === 'true';
                    this.updateUI();
                    return;
                }
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            // Properti untuk dibaca/dikontrol oleh sistem simulasi rangkaian listrik Anda
            get isTripped() {
                return this._tripped;
            }

            // Kontak bantu NC (95 - 96): Tertutup saat normal, TERBUKA saat trip atau tombol STOP ditekan
            get isNc95_96Closed() {
                return !this._tripped && !this._stopPressed;
            }

            // Kontak bantu NO (97 - 98): Terbuka saat normal, TERTUTUP saat trip (untuk menyalakan Pilot Lamp TRIP)
            get isNo97_98Closed() {
                return this._tripped;
            }

            get settingAmpere() {
                return this._currentAmp;
            }

            // Memicu trip otomatis dari logika beban lebih (Overload) rangkaian Anda
            trip(emit = true) {
                if (this._tripped) return;
                this._tripped = true;
                this.setAttribute('tripped', 'true');
                this.playTripSound(true);
                this.updateUI();
                if (emit) this.emitChange('trip');
            }

            // Mereset TOR kembali ke kondisi normal
            reset(emit = true) {
                if (!this._tripped) return;
                this._tripped = false;
                this.setAttribute('tripped', 'false');
                this.playTripSound(false);
                this.updateUI();
                if (emit) this.emitChange('reset');
            }

            emitChange(action) {
                this.dispatchEvent(new CustomEvent('tor-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        model: this._model,
                        action: action,
                        isTripped: this._tripped,
                        nc95_96Closed: this.isNc95_96Closed, // Putus koil kontaktor saat false
                        no97_98Closed: this.isNo97_98Closed, // Nyalakan lampu indikator trip saat true
                        settingAmpere: this._currentAmp
                    }
                }));
            }

            playTripSound(isTrip) {
                try {
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(isTrip ? 190 : 280, this._audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(isTrip ? 65 : 110, this._audioCtx.currentTime + 0.06);

                    gain.gain.setValueAtTime(0.22, this._audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this._audioCtx.currentTime + 0.065);

                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start();
                    osc.stop(this._audioCtx.currentTime + 0.07);
                } catch (e) {}
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const tripFlag = this.shadowRoot.getElementById('tripFlag');
                const testSlider = this.shadowRoot.getElementById('testSlider');
                const dialKnob = this.shadowRoot.getElementById('dialKnob');
                const dialReadout = this.shadowRoot.getElementById('dialReadout');

                // Update Jendela Indikator Trip & Tuas Test
                if (tripFlag) {
                    if (this._tripped) {
                        tripFlag.classList.add('tripped');
                        tripFlag.textContent = 'TRIP';
                    } else {
                        tripFlag.classList.remove('tripped');
                        tripFlag.textContent = 'OK';
                    }
                }

                if (testSlider) {
                    testSlider.style.transform = this._tripped ? 'translateX(12px)' : 'translateX(0px)';
                }

                // Update Sudut Putar Dial Ampere
                if (dialKnob) {
                    const ratio = Math.min(Math.max((this._currentAmp - this._minAmp) / (this._maxAmp - this._minAmp), 0), 1);
                    const angle = -120 + ratio * 240; // Rentang putaran -120 deg sampai +120 deg
                    dialKnob.style.transform = `rotate(${angle}deg)`;
                }

                if (dialReadout) {
                    dialReadout.textContent = `${this._currentAmp.toFixed(1)}A`;
                }
            }

            setupEvents() {
                const testSlider = this.shadowRoot.getElementById('testSlider');
                const resetBtn = this.shadowRoot.getElementById('resetBtn');
                const stopBtn = this.shadowRoot.getElementById('stopBtn');
                const dialKnob = this.shadowRoot.getElementById('dialKnob');

                // 1. Geser/Klik Tuas Merah TEST -> Memicu Trip
                if (testSlider) {
                    testSlider.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.trip(true);
                    });
                }

                // 2. Klik Tombol Biru RESET -> Mereset Trip
                if (resetBtn) {
                    resetBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.reset(true);
                    });
                }

                // 3. Tekan Tombol Merah STOP -> Membuka kontak NC 95-96 sesaat (uji rangkaian kontrol)
                if (stopBtn) {
                    const downStop = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        this._stopPressed = true;
                        stopBtn.classList.add('pressed');
                        this.playTripSound(false);
                        this.emitChange('stop-press');
                    };
                    const upStop = () => {
                        if (!this._stopPressed) return;
                        this._stopPressed = false;
                        stopBtn.classList.remove('pressed');
                        this.emitChange('stop-release');
                    };
                    stopBtn.addEventListener('mousedown', downStop);
                    stopBtn.addEventListener('touchstart', downStop, { passive: false });
                    window.addEventListener('mouseup', upStop);
                    window.addEventListener('touchend', upStop);
                }

                // 4. Klik Dial Pengatur Arus -> Menaikkan setting ampere secara bertahap (putar siklus)
                if (dialKnob) {
                    dialKnob.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const step = (this._maxAmp - this._minAmp) / 6;
                        let nextVal = this._currentAmp + step;
                        if (nextVal > this._maxAmp + 0.05) {
                            nextVal = this._minAmp;
                        }
                        this._currentAmp = Math.round(nextVal * 10) / 10;
                        this.updateUI();
                        this.emitChange('dial-adjust');
                    });
                }
            }

            render() {
                const midAmp = ((this._minAmp + this._maxAmp) / 2).toFixed(0);

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    .tor-unit {
                        width: 100%;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        position: relative;
                    }

                    /* --- BAGIAN 1: 3 PIN TEMBAGA ATAS (MASUK KE TERMINAL 2-4-6 KONTAKTOR) --- */
                    .copper-pins-row {
                        width: 84%;
                        height: 22px;
                        display: flex;
                        justify-content: space-between;
                        padding: 0 12px;
                        box-sizing: border-box;
                    }

                    .copper-pin {
                        width: 14px;
                        height: 100%;
                        background: linear-gradient(90deg, #b45309 0%, #f59e0b 45%, #fbbf24 65%, #92400e 100%);
                        border: 1px solid #78350f;
                        border-bottom: none;
                        border-radius: 3px 3px 0 0;
                        box-shadow: inset 0 2px 3px rgba(255,255,255,0.5);
                        position: relative;
                    }

                    .copper-pin::after {
                        content: '';
                        position: absolute;
                        top: 4px;
                        left: 50%;
                        transform: translateX(-50%);
                        width: 4px;
                        height: 10px;
                        background: #451a03;
                        border-radius: 2px;
                    }

                    /* --- BODI UTAMA TOR SCHNEIDER LRD --- */
                    .tor-body {
                        width: 100%;
                        background: linear-gradient(180deg, #d6d9de 0%, #c4c8cf 60%, #b5bac2 100%);
                        border: 1.5px solid #4b5563;
                        border-radius: 5px;
                        box-shadow: 0 12px 24px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255,255,255,0.85);
                        overflow: hidden;
                        display: flex;
                        flex-direction: column;
                    }

                    /* Header Logo & Seri LRD */
                    .tor-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        padding: 6px 10px 4px 10px;
                        border-bottom: 1px solid #9ca3af;
                        background: #cfd3d9;
                    }

                    .schneider-brand {
                        display: flex;
                        align-items: center;
                        gap: 5px;
                    }

                    .brand-text {
                        color: #009530;
                        font-weight: 800;
                        font-size: 12px;
                        letter-spacing: -0.3px;
                    }

                    .brand-bar {
                        width: 36px;
                        height: 4px;
                        background: #009530;
                        border-radius: 1px;
                    }

                    .model-code {
                        font-size: 11px;
                        font-weight: 800;
                        color: #374151;
                    }

                    /* --- AREA KONTROL TENGAH (DIAL AMPERE, STOP, TEST, RESET, FLAG) --- */
                    .control-deck {
                        display: grid;
                        grid-template-columns: 1.15fr 1fr;
                        gap: 8px;
                        padding: 8px 10px;
                        background: #e2e5ea;
                        border-bottom: 1.5px solid #8b929e;
                    }

                    /* Panel Kiri: Dial Pengatur Arus (Ampere Setting) */
                    .dial-box {
                        background: #cfd4dc;
                        border: 1px solid #8b929e;
                        border-radius: 4px;
                        padding: 5px;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                        position: relative;
                    }

                    .dial-scale-labels {
                        width: 100%;
                        display: flex;
                        justify-content: space-between;
                        font-size: 8.5px;
                        font-weight: 800;
                        color: #374151;
                        padding: 0 4px;
                        box-sizing: border-box;
                    }

                    .dial-knob {
                        width: 44px;
                        height: 44px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #f8fafc 0%, #cbd5e1 65%, #64748b 100%);
                        border: 2px solid #334155;
                        box-shadow: 0 3px 6px rgba(0,0,0,0.4), inset 0 1px 2px #fff;
                        position: relative;
                        cursor: pointer;
                        transition: transform 0.15s ease;
                        margin: 3px 0;
                    }

                    .dial-knob:hover {
                        filter: brightness(1.05);
                    }

                    /* Alur Obeng & Jarum Penunjuk Merah pada Dial */
                    .dial-slot {
                        position: absolute;
                        top: 50%;
                        left: 50%;
                        width: 28px;
                        height: 5px;
                        background: #334155;
                        transform: translate(-50%, -50%);
                        border-radius: 1px;
                    }

                    .dial-pointer {
                        position: absolute;
                        top: 2px;
                        left: 50%;
                        transform: translateX(-50%);
                        width: 0;
                        height: 0;
                        border-left: 4px solid transparent;
                        border-right: 4px solid transparent;
                        border-bottom: 8px solid #dc2626;
                    }

                    .dial-readout {
                        font-size: 10px;
                        font-weight: 800;
                        color: #111827;
                        background: #f3f4f6;
                        border: 1px solid #9ca3af;
                        padding: 1px 6px;
                        border-radius: 2px;
                    }

                    /* Panel Kanan: Tombol Biru RESET, Merah STOP, Tuas TEST & Jendela Trip */
                    .buttons-box {
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        gap: 5px;
                    }

                    .top-btn-row {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 5px;
                    }

                    /* Tombol Biru RESET */
                    .btn-reset {
                        flex: 1;
                        height: 24px;
                        background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%);
                        border: 1.5px solid #1e3a8a;
                        border-radius: 3px;
                        color: #ffffff;
                        font-size: 9px;
                        font-weight: 800;
                        cursor: pointer;
                        box-shadow: 0 2px 3px rgba(0,0,0,0.4), inset 0 1px 1px rgba(255,255,255,0.5);
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    .btn-reset:active {
                        transform: translateY(1px);
                        box-shadow: inset 0 2px 4px rgba(0,0,0,0.6);
                    }

                    /* Tombol Merah STOP */
                    .btn-stop {
                        flex: 1;
                        height: 24px;
                        background: linear-gradient(180deg, #ef4444 0%, #b91c1c 100%);
                        border: 1.5px solid #7f1d1d;
                        border-radius: 3px;
                        color: #ffffff;
                        font-size: 9px;
                        font-weight: 800;
                        cursor: pointer;
                        box-shadow: 0 2px 3px rgba(0,0,0,0.4), inset 0 1px 1px rgba(255,255,255,0.5);
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    .btn-stop.pressed {
                        transform: translateY(1.5px);
                        filter: brightness(0.85);
                        box-shadow: inset 0 2px 4px rgba(0,0,0,0.7);
                    }

                    /* Baris Bawah: Tuas Geser Merah TEST & Jendela Indikator Trip */
                    .test-trip-row {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        background: #cfd4dc;
                        border: 1px solid #8b929e;
                        border-radius: 3px;
                        padding: 4px 5px;
                    }

                    .test-track {
                        width: 34px;
                        height: 14px;
                        background: #374151;
                        border-radius: 2px;
                        padding: 1.5px;
                        box-sizing: border-box;
                        position: relative;
                        cursor: pointer;
                    }

                    .test-slider {
                        width: 18px;
                        height: 11px;
                        background: #dc2626;
                        border-radius: 1.5px;
                        color: #fff;
                        font-size: 6.5px;
                        font-weight: 800;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        transition: transform 0.12s ease;
                        box-shadow: 0 1px 2px rgba(0,0,0,0.6);
                    }

                    /* Jendela Indikator Trip (Hijau = OK, Kuning/Merah = TRIP) */
                    .trip-flag {
                        padding: 2px 6px;
                        border-radius: 2px;
                        font-size: 8.5px;
                        font-weight: 800;
                        background: #16a34a;
                        color: #ffffff;
                        border: 1px solid #14532d;
                        box-shadow: inset 0 1px 2px rgba(0,0,0,0.4);
                        transition: background 0.12s ease;
                    }

                    .trip-flag.tripped {
                        background: #facc15;
                        color: #7f1d1d;
                        border-color: #b45309;
                        box-shadow: 0 0 6px rgba(250, 204, 21, 0.8);
                    }

                    /* --- BAGIAN 3: TERMINAL BANTU 95-96 (NC) & 97-98 (NO) --- */
                    .aux-terminals {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 4px;
                        padding: 6px 8px;
                        background: #c8cdd5;
                        border-bottom: 1.5px solid #6b7280;
                    }

                    .aux-cell {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 2px;
                    }

                    .aux-label {
                        font-size: 8.5px;
                        font-weight: 800;
                        color: #1f2937;
                    }

                    .aux-sub {
                        font-size: 7px;
                        font-weight: 700;
                        color: #4b5563;
                    }

                    /* --- BAGIAN 4: TERMINAL DAYA UTAMA BAWAH (2 T1, 4 T2, 6 T3) --- */
                    .power-terminals {
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        background: #3d434c;
                        padding: 6px 8px 8px 8px;
                        gap: 6px;
                    }

                    .power-cell {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 3px;
                    }

                    .power-label {
                        font-size: 11px;
                        font-weight: 800;
                        color: #d1d5db;
                    }

                    .power-label span {
                        font-size: 8.5px;
                        font-weight: 700;
                    }

                    /* Sekrup Terminal (Bantu & Daya) */
                    .screw-hole {
                        width: 22px;
                        height: 22px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #e5e7eb 0%, #9ca3af 55%, #374151 100%);
                        border: 2px solid #1f2937;
                        box-shadow: inset 0 2px 3px rgba(0,0,0,0.75);
                        position: relative;
                        cursor: crosshair;
                    }

                    .screw-hole.power-screw {
                        width: 28px;
                        height: 28px;
                        background: radial-gradient(circle at 35% 35%, #9ca3af 0%, #4b5563 60%, #111827 100%);
                        border-color: #111827;
                    }

                    .screw-hole::before,
                    .screw-hole::after {
                        content: '';
                        position: absolute;
                        background: #1f2937;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                    }

                    .screw-hole::before {
                        width: 65%;
                        height: 2.5px;
                    }

                    .screw-hole::after {
                        width: 2.5px;
                        height: 65%;
                    }
                </style>

                <div class="tor-unit">
                    <!-- 1. 3 Pin Tembaga Atas (1 L1, 3 L2, 5 L3) -->
                    <div class="copper-pins-row" title="Pin Tembaga TOR (Pasangkan ke terminal 2-4-6 Kontaktor)">
                        <div class="copper-pin" id="pin-1" data-terminal="1L1" title="Terminal 1 L1 (pin tembaga atas - dari 2 T1 kontaktor)"></div>
                        <div class="copper-pin" id="pin-3" data-terminal="3L2" title="Terminal 3 L2 (pin tembaga atas - dari 4 T2 kontaktor)"></div>
                        <div class="copper-pin" id="pin-5" data-terminal="5L3" title="Terminal 5 L3 (pin tembaga atas - dari 6 T3 kontaktor)"></div>
                    </div>

                    <!-- 2. Bodi Utama TOR Schneider LRD -->
                    <div class="tor-body">
                        <!-- Header Logo -->
                        <div class="tor-header">
                            <div class="schneider-brand">
                                <span class="brand-text">Schneider</span>
                                <div class="brand-bar"></div>
                            </div>
                            <span class="model-code">${this._model}</span>
                        </div>

                        <!-- Area Kontrol Tengah -->
                        <div class="control-deck">
                            <!-- Kiri: Dial Pengatur Batas Arus (Ampere) -->
                            <div class="dial-box" title="Klik dial untuk memutar setting batas arus (Ampere)">
                                <div class="dial-scale-labels">
                                    <span>${this._minAmp}</span>
                                    <span>${midAmp}</span>
                                    <span>${this._maxAmp}</span>
                                </div>
                                <div class="dial-knob" id="dialKnob">
                                    <div class="dial-pointer"></div>
                                    <div class="dial-slot"></div>
                                </div>
                                <div class="dial-readout" id="dialReadout">${this._currentAmp.toFixed(1)}A</div>
                            </div>

                            <!-- Kanan: Tombol RESET, STOP, TEST & Indikator Trip -->
                            <div class="buttons-box">
                                <div class="top-btn-row">
                                    <div class="btn-reset" id="resetBtn" title="Klik untuk RESET setelah Trip">RESET</div>
                                    <div class="btn-stop" id="stopBtn" title="Tekan untuk uji buka kontak NC 95-96">STOP</div>
                                </div>

                                <div class="test-trip-row">
                                    <div class="test-track" id="testSlider" title="Klik untuk simulasi TRIP (Beban Lebih)">
                                        <div class="test-slider">TEST</div>
                                    </div>
                                    <div class="trip-flag" id="tripFlag">OK</div>
                                </div>
                            </div>
                        </div>

                        <!-- 3. Terminal Bantu Kontrol: 95-96 (NC) & 97-98 (NO) -->
                        <div class="aux-terminals">
                            <div class="aux-cell" data-terminal="95">
                                <span class="aux-label">95 <span class="aux-sub">NC</span></span>
                                <div class="screw-hole" id="term-95" title="Terminal 95 (NC - Masuk dari sumber kontrol)"></div>
                            </div>
                            <div class="aux-cell" data-terminal="96">
                                <span class="aux-label">96 <span class="aux-sub">NC</span></span>
                                <div class="screw-hole" id="term-96" title="Terminal 96 (NC - Keluar ke tombol STOP)"></div>
                            </div>
                            <div class="aux-cell" data-terminal="97">
                                <span class="aux-label">97 <span class="aux-sub">NO</span></span>
                                <div class="screw-hole" id="term-97" title="Terminal 97 (NO - Masuk sumber lampu trip)"></div>
                            </div>
                            <div class="aux-cell" data-terminal="98">
                                <span class="aux-label">98 <span class="aux-sub">NO</span></span>
                                <div class="screw-hole" id="term-98" title="Terminal 98 (NO - Keluar ke Pilot Lamp TRIP)"></div>
                            </div>
                        </div>

                        <!-- 4. Terminal Daya Utama Bawah (2 T1, 4 T2, 6 T3 ke Motor) -->
                        <div class="power-terminals">
                            <div class="power-cell" data-terminal="2T1">
                                <div class="screw-hole power-screw" id="term-2T1" title="Terminal 2 T1 (Ke U1 Motor)"></div>
                                <span class="power-label">2 <span>T1</span></span>
                            </div>
                            <div class="power-cell" data-terminal="4T2">
                                <div class="screw-hole power-screw" id="term-4T2" title="Terminal 4 T2 (Ke V1 Motor)"></div>
                                <span class="power-label">4 <span>T2</span></span>
                            </div>
                            <div class="power-cell" data-terminal="6T3">
                                <div class="screw-hole power-screw" id="term-6T3" title="Terminal 6 T3 (Ke W1 Motor)"></div>
                                <span class="power-label">6 <span>T3</span></span>
                            </div>
                        </div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('schneider-tor', SchneiderTOR);


        // =========================================================================
        // CONTOH EVENT LISTENER UNTUK INTEGRASI RANGKAIAN KONTROL ANDA
        // =========================================================================
        document.addEventListener('tor-change', (e) => {
            // e.detail berisi: { id, model, action, isTripped, nc95_96Closed, no97_98Closed, settingAmpere }
            console.log('TOR Status:', e.detail);
        });
    
