// <mitsubishi-mccb> — diekstrak otomatis dari file demo "MCCB Mitsubishi NF125-CV 75A"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <mitsubishi-mccb>
         * Menggunakan Shadow DOM agar CSS & JS terisolasi dan tidak bentrok
         * dengan komponen rangkaian listrik lainnya (kabel, kontaktor, lampu, dll).
         */
        class MitsubishiMCCB extends HTMLElement {
            static get observedAttributes() {
                return ['state', 'ampere', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') || 'off';
                this._ampere = this.getAttribute('ampere') || '75';
                this._width = this.getAttribute('width') || '280px';
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateVisualState();
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'state') {
                    this._state = newValue;
                    this.updateVisualState();
                } else if (name === 'ampere') {
                    this._ampere = newValue;
                    if (this.shadowRoot.querySelector('.amp-num')) {
                        this.shadowRoot.querySelectorAll('.amp-num').forEach(el => el.textContent = newValue);
                    }
                } else if (name === 'width') {
                    this._width = newValue;
                    if (this.shadowRoot.host) {
                        this.shadowRoot.host.style.width = newValue;
                    }
                }
            }

            // Getter & Setter untuk memudahkan integrasi logika rangkaian listrik via JS
            get state() {
                return this._state;
            }

            set state(val) {
                if (['on', 'off', 'trip'].includes(val)) {
                    this.setAttribute('state', val);
                }
            }

            // Mengecek apakah arus listrik mengalir melewati MCCB ini
            get isConducting() {
                return this._state === 'on';
            }

            playClickSound(type) {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.type = type === 'trip' ? 'sawtooth' : 'triangle';
                    osc.frequency.setValueAtTime(type === 'on' ? 180 : (type === 'trip' ? 260 : 140), audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.08);
                    
                    gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.09);
                } catch (e) {}
            }

            changeState(newState, triggerEvent = true) {
                if (this._state === newState) return;
                
                this._state = newState;
                this.setAttribute('state', newState);
                this.updateVisualState();
                this.playClickSound(newState);

                // Mengirimkan sinyal/event ke sistem rangkaian listrik luar setiap kali MCB berubah status
                if (triggerEvent) {
                    this.dispatchEvent(new CustomEvent('breaker-change', {
                        bubbles: true,
                        composed: true,
                        detail: {
                            id: this.id || null,
                            state: this._state,
                            isConducting: this._state === 'on',
                            ampere: Number(this._ampere)
                        }
                    }));
                }
            }

            updateVisualState() {
                const mccbEl = this.shadowRoot?.getElementById('mccbDevice');
                if (!mccbEl) return;
                mccbEl.className = `mccb state-${this._state}`;
            }

            setupEvents() {
                const switchSlot = this.shadowRoot.getElementById('switchSlot');
                const tripBtn = this.shadowRoot.getElementById('btnHardwareTrip');

                // Klik tuas tengah untuk ON / OFF / Reset dari Trip
                switchSlot.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this._state === 'off') {
                        this.changeState('on');
                    } else if (this._state === 'on' || this._state === 'trip') {
                        this.changeState('off');
                    }
                });

                // Klik tombol merah PUSH TO TRIP di bodi MCCB
                tripBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this._state === 'on') {
                        this.changeState('trip');
                    } else {
                        this.playClickSound('off');
                    }
                });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-tap-highlight-color: transparent;
                        font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
                        filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.55));
                    }

                    * {
                        box-sizing: border-box;
                    }

                    .mccb {
                        --body-light: #b8b8b0;
                        --body-main: #a5a59d;
                        --body-dark: #8e8e86;
                        --body-shadow: #6e6e67;
                        --text-dark: #252522;
                        --text-muted: #454540;
                        --green-off: #136e42;
                        --red-on: #c4182d;
                        --trip-btn: #c81428;

                        width: 100%;
                        aspect-ratio: 340 / 515;
                        display: flex;
                        flex-direction: column;
                        position: relative;
                    }

                    /* Terminal Atas & Bawah (3 Kutub - Titik Koneksi Kabel Rangkaian) */
                    .terminals {
                        height: 14%;
                        display: flex;
                        justify-content: space-between;
                        padding: 0 2%;
                        position: relative;
                        z-index: 1;
                    }

                    .barrier {
                        width: 7%;
                        height: 100%;
                        background: linear-gradient(90deg, var(--body-light) 0%, var(--body-main) 60%, var(--body-dark) 100%);
                        border-left: 1px solid #c7c7bf;
                        border-right: 1px solid var(--body-shadow);
                        position: relative;
                    }

                    .terminals.top .barrier {
                        border-radius: 3px 3px 0 0;
                        box-shadow: inset 0 2px 3px rgba(255,255,255,0.4);
                    }

                    .terminals.bottom .barrier {
                        border-radius: 0 0 3px 3px;
                        box-shadow: inset 0 -3px 5px rgba(0,0,0,0.3);
                    }

                    .barrier.notch-top::after {
                        content: '';
                        position: absolute;
                        top: 0;
                        left: 25%;
                        width: 50%;
                        height: 65%;
                        background: #222428;
                        border-radius: 0 0 8px 8px;
                        box-shadow: inset 0 3px 6px rgba(0,0,0,0.9);
                    }

                    .barrier.notch-bottom::after {
                        content: '';
                        position: absolute;
                        bottom: 0;
                        left: 22%;
                        width: 56%;
                        height: 58%;
                        background: #1a1c20;
                        border-radius: 8px 8px 0 0;
                        box-shadow: inset 0 -3px 6px rgba(0,0,0,0.9);
                    }

                    .pole-bay {
                        flex: 1;
                        background: linear-gradient(180deg, #1b1d20 0%, #3a3d42 100%);
                        display: flex;
                        flex-direction: column;
                        justify-content: flex-end;
                        align-items: center;
                        padding: 6px 4px;
                        position: relative;
                    }

                    .terminals.bottom .pole-bay {
                        justify-content: flex-start;
                        background: linear-gradient(0deg, #16181b 0%, #32353a 100%);
                    }

                    .busbar {
                        width: 82%;
                        height: 55%;
                        background: linear-gradient(180deg, #b0b3b8 0%, #86898f 100%);
                        border-radius: 2px;
                        border: 1px solid #555;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        box-shadow: inset 0 1px 2px rgba(255,255,255,0.6);
                    }

                    .busbar-hole {
                        width: 34%;
                        aspect-ratio: 1;
                        border-radius: 50%;
                        background: #1f2124;
                        border: 2px solid #6b6e75;
                        box-shadow: inset 0 2px 4px rgba(0,0,0,0.9);
                    }

                    /* Badan Utama MCCB */
                    .main-body {
                        height: 72%;
                        background: linear-gradient(165deg, var(--body-light) 0%, var(--body-main) 45%, var(--body-dark) 100%);
                        border-radius: 4px;
                        border: 1.5px solid var(--body-shadow);
                        box-shadow:
                            inset 0 2px 2px rgba(255, 255, 255, 0.45),
                            inset 0 -3px 6px rgba(0, 0, 0, 0.25),
                            0 4px 10px rgba(0, 0, 0, 0.4);
                        position: relative;
                        z-index: 2;
                        padding: 3.5% 3%;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                    }

                    .top-cover-area {
                        height: 17%;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        padding: 0 8% 0 26%;
                        position: relative;
                    }

                    .screw {
                        width: 20px;
                        height: 20px;
                        border-radius: 50%;
                        background: #202226;
                        padding: 2.5px;
                        box-shadow: inset 0 2px 4px rgba(0,0,0,0.9), 0 1px 1px rgba(255,255,255,0.4);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    .screw-head {
                        width: 100%;
                        height: 100%;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #eef1f5, #8e939c 70%, #5a5e66 100%);
                        position: relative;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    .screw-head::before, .screw-head::after {
                        content: '';
                        position: absolute;
                        background: #3b3e45;
                        border-radius: 1px;
                    }

                    .screw-head::before { width: 65%; height: 2px; }
                    .screw-head::after { width: 2px; height: 65%; }

                    .cert-marks {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        color: var(--text-dark);
                        line-height: 1;
                    }

                    .ccc-logo {
                        border: 1.5px solid var(--text-dark);
                        border-radius: 50%;
                        padding: 1px 4px;
                        font-size: 8px;
                        font-weight: 800;
                        letter-spacing: -0.5px;
                        margin-bottom: 2px;
                    }

                    .ce-logo {
                        font-size: 15px;
                        font-weight: 700;
                        letter-spacing: 1px;
                        font-family: Arial, sans-serif;
                    }

                    .center-panel {
                        height: 65%;
                        display: flex;
                        gap: 2%;
                        align-items: stretch;
                    }

                    /* Panel Kiri */
                    .left-plate {
                        width: 34.5%;
                        border: 1px solid var(--body-shadow);
                        border-radius: 3px;
                        background: linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.05) 100%);
                        padding: 3px 4px;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        color: var(--text-dark);
                        box-shadow: inset 0 1px 1px rgba(255,255,255,0.3);
                    }

                    .mitsubishi-header {
                        display: flex;
                        align-items: center;
                        gap: 3px;
                    }

                    .mitsu-diamonds {
                        width: 13px;
                        height: 11px;
                        flex-shrink: 0;
                    }

                    .mitsu-title {
                        font-size: 7.2px;
                        font-weight: 900;
                        letter-spacing: 0.2px;
                    }

                    .sub-title {
                        font-size: 5px;
                        font-weight: 700;
                        color: var(--text-muted);
                        margin-top: 1px;
                    }

                    .model-row {
                        display: flex;
                        align-items: baseline;
                        justify-content: space-between;
                        margin-top: 1px;
                    }

                    .model-label {
                        font-size: 4.8px;
                        color: var(--text-muted);
                    }

                    .model-name {
                        font-size: 8.8px;
                        font-weight: 800;
                        letter-spacing: -0.2px;
                    }

                    .amp-box {
                        border: 1px solid var(--text-muted);
                        padding: 1.5px 3px;
                        margin: 1.5px 0;
                        background: rgba(0,0,0,0.03);
                    }

                    .amp-top-row {
                        display: flex;
                        justify-content: space-between;
                        font-size: 4.8px;
                        color: var(--text-muted);
                    }

                    .amp-value {
                        text-align: center;
                        font-size: 13px;
                        font-weight: 700;
                        line-height: 1.1;
                    }

                    .amp-value span {
                        font-size: 7px;
                        font-weight: 600;
                    }

                    .spec-lines {
                        font-size: 4.8px;
                        line-height: 1.3;
                        color: var(--text-dark);
                        border-top: 1px solid rgba(0,0,0,0.2);
                        padding-top: 1.5px;
                    }

                    .spec-row {
                        display: flex;
                        justify-content: space-between;
                        border-bottom: 1px solid rgba(0,0,0,0.12);
                        padding: 0.5px 0;
                    }

                    .trip-area {
                        display: flex;
                        align-items: center;
                        gap: 5px;
                        padding-top: 2px;
                    }

                    .push-trip-btn {
                        width: 17px;
                        height: 17px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #ff3b52, var(--trip-btn) 75%, #7a0915 100%);
                        border: 1.5px solid #4a060d;
                        box-shadow: 0 2px 3px rgba(0,0,0,0.5), inset 0 1px 2px rgba(255,255,255,0.5);
                        cursor: pointer;
                        transition: transform 0.1s ease;
                        flex-shrink: 0;
                        padding: 0;
                    }

                    .push-trip-btn:active {
                        transform: scale(0.86);
                    }

                    .trip-text {
                        font-size: 4.8px;
                        font-weight: 700;
                        line-height: 1.1;
                        color: var(--text-muted);
                    }

                    /* Panel Tengah: Tuas Switch */
                    .switch-housing {
                        width: 29%;
                        background: linear-gradient(180deg, #b3b3ab 0%, #9b9b93 100%);
                        border: 1.5px solid #4d4d47;
                        border-radius: 4px;
                        box-shadow:
                            inset 0 1px 2px rgba(255,255,255,0.5),
                            0 2px 5px rgba(0,0,0,0.35);
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                        padding: 8px 5px 5px;
                        position: relative;
                    }

                    .switch-slot {
                        width: 72%;
                        height: 76%;
                        background: #181a1d;
                        border-radius: 3px;
                        border: 1.5px solid #595952;
                        box-shadow: inset 0 4px 10px rgba(0,0,0,0.95);
                        position: relative;
                        overflow: hidden;
                        cursor: pointer;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                    }

                    .ind-off {
                        height: 46%;
                        background: linear-gradient(180deg, #17824e 0%, var(--green-off) 100%);
                        color: #e8fff2;
                        font-size: 11px;
                        font-weight: 800;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        letter-spacing: 0.5px;
                        text-shadow: 0 1px 2px rgba(0,0,0,0.6);
                        border-bottom: 1px solid #0b4227;
                    }

                    .ind-on {
                        height: 46%;
                        background: linear-gradient(180deg, var(--red-on) 0%, #991020 100%);
                        color: #ffe8eb;
                        font-size: 11px;
                        font-weight: 800;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        letter-spacing: 0.5px;
                        text-shadow: 0 1px 2px rgba(0,0,0,0.6);
                        border-top: 1px solid #6e0a15;
                    }

                    .toggle-handle {
                        position: absolute;
                        left: 3%;
                        width: 94%;
                        height: 36%;
                        background: linear-gradient(180deg, #3b3e45 0%, #1d1f22 30%, #101113 75%, #2b2d33 100%);
                        border-radius: 4px;
                        border: 1px solid #080809;
                        box-shadow:
                            0 6px 10px rgba(0,0,0,0.85),
                            inset 0 2px 2px rgba(255,255,255,0.28),
                            inset 0 -2px 3px rgba(0,0,0,0.9);
                        transition: top 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
                        z-index: 5;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    .toggle-handle::after {
                        content: '';
                        width: 65%;
                        height: 35%;
                        background: repeating-linear-gradient(
                            0deg,
                            rgba(255,255,255,0.08),
                            rgba(255,255,255,0.08) 2px,
                            transparent 2px,
                            transparent 4px
                        );
                    }

                    .mccb.state-off .toggle-handle { top: 44%; }
                    .mccb.state-on .toggle-handle { top: 18%; }
                    .mccb.state-trip .toggle-handle { top: 32%; }

                    .handle-amp {
                        font-size: 11px;
                        font-weight: 700;
                        color: var(--text-dark);
                    }

                    .handle-amp span {
                        font-size: 7px;
                    }

                    /* Panel Kanan */
                    .right-plate {
                        width: 32.5%;
                        border: 1px solid var(--body-shadow);
                        border-radius: 3px;
                        background: linear-gradient(180deg, rgba(255,255,255,0.1) 0%, rgba(0,0,0,0.05) 100%);
                        padding: 3px 4px;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        color: var(--text-dark);
                    }

                    .rating-table {
                        width: 100%;
                        border-collapse: collapse;
                        font-size: 4.3px;
                        line-height: 1.2;
                    }

                    .rating-table th {
                        text-align: left;
                        font-weight: 700;
                        border-bottom: 1px solid rgba(0,0,0,0.25);
                        padding-bottom: 1px;
                    }

                    .rating-table td {
                        padding: 0.5px 0;
                        border-bottom: 1px solid rgba(0,0,0,0.1);
                    }

                    .rating-table td:last-child, .rating-table th:last-child {
                        text-align: right;
                    }

                    .section-divider td {
                        font-weight: 700;
                        padding-top: 1.5px;
                        border-bottom: 1px solid rgba(0,0,0,0.25);
                    }

                    .brand-footer {
                        font-size: 4.3px;
                        font-weight: 800;
                        border-top: 1px solid rgba(0,0,0,0.25);
                        padding-top: 1.5px;
                    }

                    .brand-footer span {
                        display: block;
                        font-weight: 500;
                        font-size: 4px;
                        color: var(--text-muted);
                    }

                    /* Bagian Bawah Cover */
                    .bottom-cover-area {
                        height: 14%;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 2px 12% 0 4%;
                        position: relative;
                    }

                    .qr-box {
                        width: 18px;
                        height: 18px;
                        border: 1px solid var(--text-muted);
                        padding: 1.5px;
                        background: rgba(255,255,255,0.25);
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 1px;
                    }

                    .qr-dot { background: var(--text-dark); }
                    .qr-dot.w { background: transparent; }

                    .clip-slot {
                        width: 14px;
                        height: 15px;
                        border-left: 1.5px solid var(--body-shadow);
                        border-right: 1.5px solid var(--body-shadow);
                        border-top: 1.5px solid var(--body-shadow);
                        background: rgba(0,0,0,0.06);
                    }
                </style>

                <div class="mccb state-${this._state}" id="mccbDevice">
                    <!-- Terminal Atas (Line: R, S, T) -->
                    <div class="terminals top">
                        <div class="barrier"></div>
                        <div class="pole-bay" data-terminal="line-1"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier notch-top"></div>
                        <div class="pole-bay" data-terminal="line-2"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier"></div>
                        <div class="pole-bay" data-terminal="line-3"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier"></div>
                    </div>

                    <!-- Bodi Utama -->
                    <div class="main-body">
                        <div class="top-cover-area">
                            <div class="screw"><div class="screw-head"></div></div>
                            <div class="screw"><div class="screw-head"></div></div>
                            <div class="cert-marks">
                                <div class="ccc-logo">CCC</div>
                                <div class="ce-logo">CE</div>
                            </div>
                        </div>

                        <div class="center-panel">
                            <!-- Nameplate Kiri -->
                            <div class="left-plate">
                                <div>
                                    <div class="mitsubishi-header">
                                        <svg class="mitsu-diamonds" viewBox="0 0 100 88">
                                            <polygon points="50,0 67,29 50,58 33,29" fill="#252522"/>
                                            <polygon points="50,58 83,58 100,87 67,87" fill="#252522"/>
                                            <polygon points="50,58 17,58 0,87 33,87" fill="#252522"/>
                                        </svg>
                                        <span class="mitsu-title">MITSUBISHI</span>
                                    </div>
                                    <div class="sub-title">NO-FUSE BREAKER</div>
                                    <div class="model-row">
                                        <span class="model-label">MODEL</span>
                                        <span class="model-name">NF125-CV</span>
                                    </div>
                                </div>

                                <div class="amp-box">
                                    <div class="amp-top-row">
                                        <span>In</span>
                                        <span>40°C(45°C)</span>
                                    </div>
                                    <div class="amp-value"><span class="amp-num" style="font-size:inherit;font-weight:inherit;">${this._ampere}</span> <span>A</span></div>
                                </div>

                                <div class="spec-lines">
                                    <div class="spec-row"><span>AC/DC</span><span>3P 50/60Hz</span></div>
                                    <div class="spec-row"><span>Ui 600V</span><span>Uimp 8kV</span></div>
                                    <div class="spec-row"><span>Cat.A</span><span>~</span></div>
                                    <div style="font-size: 4.5px; margin-top: 1px;">THERM-MAGN.</div>
                                </div>

                                <div class="trip-area">
                                    <button class="push-trip-btn" id="btnHardwareTrip" title="Push to Trip"></button>
                                    <div class="trip-text">PUSH TO<br>TRIP</div>
                                </div>
                            </div>

                            <!-- Tuas Switch Tengah -->
                            <div class="switch-housing">
                                <div class="switch-slot" id="switchSlot" title="Klik tuas untuk ON / OFF">
                                    <div class="ind-off">OFF</div>
                                    <div class="toggle-handle"></div>
                                    <div class="ind-on">ON</div>
                                </div>
                                <div class="handle-amp"><span class="amp-num" style="font-size:inherit;">${this._ampere}</span> <span>A</span></div>
                            </div>

                            <!-- Tabel Rating Kanan -->
                            <div class="right-plate">
                                <table class="rating-table">
                                    <tr>
                                        <th colspan="2">IEC 60947-2 EN 60947-2<br>JIS C 8201-2-1 ANN.1</th>
                                    </tr>
                                    <tr><td>Ue</td><td>Icu / Ics</td></tr>
                                    <tr><td>500VAC</td><td>7.5/4kA</td></tr>
                                    <tr><td>440VAC</td><td>10/5kA</td></tr>
                                    <tr><td>380/415VAC</td><td>10/5kA</td></tr>
                                    <tr><td>200/230VAC</td><td>25/13kA</td></tr>
                                    <tr><td>250VDC</td><td>7.5/4kA</td></tr>
                                    <tr class="section-divider"><td>UL 489/489A</td><td>AIR</td></tr>
                                    <tr><td>480VAC</td><td>10kA</td></tr>
                                    <tr><td>277/480VAC</td><td>10kA</td></tr>
                                    <tr><td>240VAC</td><td>25kA</td></tr>
                                    <tr><td>250VDC</td><td>7.5kA</td></tr>
                                    <tr class="section-divider"><td>GB 14048.2</td><td>Icu</td></tr>
                                    <tr><td>400VAC</td><td>10kA</td></tr>
                                    <tr><td>230VAC</td><td>25kA</td></tr>
                                </table>

                                <div class="brand-footer">
                                    MITSUBISHI ELECTRIC CORPORATION
                                    <span>MADE IN JAPAN</span>
                                </div>
                            </div>
                        </div>

                        <!-- QR & Klip Bawah -->
                        <div class="bottom-cover-area">
                            <div class="qr-box">
                                <div class="qr-dot"></div><div class="qr-dot w"></div><div class="qr-dot"></div><div class="qr-dot"></div>
                                <div class="qr-dot w"></div><div class="qr-dot"></div><div class="qr-dot w"></div><div class="qr-dot"></div>
                                <div class="qr-dot"></div><div class="qr-dot"></div><div class="qr-dot w"></div><div class="qr-dot w"></div>
                                <div class="qr-dot"></div><div class="qr-dot w"></div><div class="qr-dot"></div><div class="qr-dot"></div>
                            </div>
                            <div class="clip-slot"></div>
                            <div class="clip-slot"></div>
                        </div>
                    </div>

                    <!-- Terminal Bawah (Load: U, V, W) -->
                    <div class="terminals bottom">
                        <div class="barrier"></div>
                        <div class="pole-bay" data-terminal="load-1"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier"></div>
                        <div class="pole-bay" data-terminal="load-2"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier notch-bottom"></div>
                        <div class="pole-bay" data-terminal="load-3"><div class="busbar"><div class="busbar-hole"></div></div></div>
                        <div class="barrier"></div>
                    </div>
                </div>
                `;
            }
        }

        // Daftarkan elemen kustom <mitsubishi-mccb> ke browser
        customElements.define('mitsubishi-mccb', MitsubishiMCCB);

        // =========================================================================
        // CONTOH EVENT LISTENER UNTUK MENGHUBUNGKAN KE RANGKAIAN LISTRIK ANDA
        // =========================================================================
        document.addEventListener('breaker-change', (e) => {
            // e.detail berisi: { id: 'mccb1', state: 'on'|'off'|'trip', isConducting: true|false, ampere: 75 }
            console.log('Status MCCB berubah:', e.detail);
            
            // Contoh logika rangkaian:
            // if (e.detail.isConducting) { nyalakanKontaktorAtauLampu(); }
        });
    
