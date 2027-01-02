// <schneider-contactor> — diekstrak otomatis dari file demo "Kontaktor Magnetik Schneider Electric TeSys D LC1D32"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <schneider-contactor>
         * Replika Magnetic Contactor Schneider Electric TeSys D (LC1D32)
         * Dilengkapi terminal daya (1/L1-2/T1, 3/L2-4/T2, 5/L3-6/T3),
         * kontak bantu (13-14 NO, 21-22 NC), terminal koil (A1-A2),
         * serta indikator jendela mekanis tengah yang tertarik masuk saat koil aktif.
         */
        class SchneiderContactor extends HTMLElement {
            static get observedAttributes() {
                return ['state', 'model', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') || 'off';
                this._model = this.getAttribute('model') || 'LC1D32';
                this._width = this.getAttribute('width') || '230px';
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
                } else if (name === 'model') {
                    this._model = newValue;
                    const modelEl = this.shadowRoot?.querySelector('.model-label');
                    if (modelEl) modelEl.textContent = newValue;
                } else if (name === 'width') {
                    this._width = newValue;
                    if (this.shadowRoot?.host) {
                        this.shadowRoot.host.style.width = newValue;
                    }
                }
            }

            get state() {
                return this._state;
            }

            set state(val) {
                if (['on', 'off'].includes(val)) {
                    this.setAttribute('state', val);
                }
            }

            // Status penghantaran kontak utama (1-2, 3-4, 5-6) dan kontak bantu NO (13-14)
            get isConducting() {
                return this._state === 'on';
            }

            // Status kontak bantu NC (21-22): terhubung saat OFF, terputus saat ON
            get isNcClosed() {
                return this._state === 'off';
            }

            // Dipanggil oleh simulasi rangkaian listrik saat koil A1-A2 diberi tegangan
            energize(isPowered) {
                const target = isPowered ? 'on' : 'off';
                if (this._state !== target) {
                    this._state = target;
                    this.setAttribute('state', target);
                    this.updateVisualState();
                    this.playClackSound(isPowered);
                    this.emitChange();
                }
            }

            playClackSound(isOn) {
                try {
                    // Satu AudioContext dipakai ulang: membuat konteks baru
                    // tiap kali berbunyi menumpuk konteks (batas browser).
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const audioCtx = this._audioCtx;
                    if (audioCtx.state === 'suspended') audioCtx.resume();
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    // Suara hentakan elektromagnetik kontaktor ("cetek" berat)
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(isOn ? 165 : 130, audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(42, audioCtx.currentTime + 0.065);
                    
                    gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.065);
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.07);
                } catch (e) {}
            }

            toggle() {
                const nextState = this._state === 'off' ? 'on' : 'off';
                this._state = nextState;
                this.setAttribute('state', nextState);
                this.updateVisualState();
                this.playClackSound(nextState === 'on');
                this.emitChange();
            }

            emitChange() {
                this.dispatchEvent(new CustomEvent('contactor-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        type: 'CONTACTOR',
                        model: this._model,
                        state: this._state,
                        isEnergized: this._state === 'on',
                        mainContactsClosed: this._state === 'on', // 1-2, 3-4, 5-6
                        noContactClosed: this._state === 'on',    // 13-14 NO
                        ncContactClosed: this._state === 'off'    // 21-22 NC
                    }
                }));
            }

            updateVisualState() {
                const deviceEl = this.shadowRoot?.getElementById('contactorDevice');
                if (!deviceEl) return;
                deviceEl.className = `schneider-contactor state-${this._state}`;
            }

            setupEvents() {
                // Klik pada jendela tengah (manual test plunger) untuk menguji ON / OFF kontaktor
                const plungerBtn = this.shadowRoot.getElementById('manualTestWindow');
                plungerBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggle();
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
                        filter: drop-shadow(0 18px 28px rgba(0, 0, 0, 0.6));
                    }

                    * {
                        box-sizing: border-box;
                    }

                    .schneider-contactor {
                        --body-dark: #43474d;
                        --body-dark-edge: #32353a;
                        --body-light: #d2d3cf;
                        --body-mid: #c0c1bd;
                        --body-shadow: #9b9c98;
                        --schneider-green: #009530;

                        width: 100%;
                        aspect-ratio: 225 / 385;
                        background: var(--body-light);
                        border-radius: 3px;
                        border: 1px solid #3c3f44;
                        display: flex;
                        flex-direction: column;
                        position: relative;
                        overflow: hidden;
                    }

                    /* =========================================================
                       1. BLOK TERMINAL DAYA ATAS (1 L1, 3 L2, 5 L3) - ABU GELAP
                       ========================================================= */
                    .power-top {
                        height: 22.5%;
                        background: linear-gradient(180deg, #4b4f56 0%, #3d4046 100%);
                        border-bottom: 1.5px solid #26282c;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        padding: 2% 3% 3%;
                        position: relative;
                    }

                    /* Sekat pemisah vertikal antar terminal daya */
                    .power-pole {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                        border-right: 1.5px solid #2b2d32;
                        padding: 0 6%;
                    }

                    .power-pole:last-child {
                        border-right: none;
                    }

                    .power-label {
                        color: #a9adb3;
                        font-weight: 700;
                        font-size: 13px;
                        letter-spacing: -0.3px;
                        line-height: 1;
                        display: flex;
                        align-items: baseline;
                        gap: 2px;
                    }

                    .power-label small {
                        font-size: 9px;
                        font-weight: 700;
                    }

                    /* Lubang Terminal Daya Besar */
                    .power-hole {
                        width: 66%;
                        aspect-ratio: 1;
                        border-radius: 50%;
                        background: radial-gradient(circle at 50% 55%, #111214 58%, #34373c 100%);
                        border: 1.5px solid #595e66;
                        box-shadow: inset 0 4px 8px rgba(0,0,0,0.95);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    /* =========================================================
                       2. KEPALA SEKRUPS REALISTIS (PLUS-MINUS)
                       ========================================================= */
                    .screw-head {
                        width: 82%;
                        height: 82%;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 30%, #9ea3ab 0%, #5c6068 55%, #2a2c30 100%);
                        border: 1px solid #1d1e21;
                        position: relative;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        box-shadow: 0 1px 2px rgba(0,0,0,0.8);
                    }

                    .screw-head::before {
                        content: '';
                        position: absolute;
                        width: 82%;
                        height: 15%;
                        background: #141517;
                        border-radius: 1px;
                    }

                    .screw-head::after {
                        content: '';
                        position: absolute;
                        width: 15%;
                        height: 68%;
                        background: #141517;
                        border-radius: 1px;
                    }

                    /* =========================================================
                       3. BLOK TERMINAL KONTROL ATAS (13 NO, 21 NC, A1)
                       ========================================================= */
                    .aux-top {
                        height: 16.5%;
                        background: linear-gradient(180deg, #d7d8d4 0%, #c6c7c3 100%);
                        border-bottom: 1.5px solid #969793;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 2% 3.5%;
                        position: relative;
                    }

                    .model-label {
                        font-size: 10.5px;
                        font-weight: 700;
                        color: #5b5d59;
                        letter-spacing: 0.2px;
                        width: 28%;
                        padding-left: 1%;
                    }

                    .aux-terminals-row {
                        width: 72%;
                        height: 100%;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 4%;
                    }

                    .aux-cell {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                    }

                    .aux-label {
                        font-size: 8px;
                        font-weight: 700;
                        color: #4f514d;
                        white-space: nowrap;
                    }

                    .aux-hole {
                        width: 72%;
                        aspect-ratio: 1;
                        border-radius: 50%;
                        background: #1b1c1f;
                        border: 1.5px solid #8f908c;
                        box-shadow: inset 0 2px 5px rgba(0,0,0,0.9);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    /* =========================================================
                       4. AREA TENGAH: LOGO SCHNEIDER & JENDELA PLUNGER AKTIF
                       ========================================================= */
                    .center-body {
                        height: 32%;
                        background: linear-gradient(180deg, #dadbd7 0%, #cacbc7 50%, #bcbdb9 100%);
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        padding: 2.5% 4% 3%;
                        position: relative;
                        border-bottom: 1.5px solid #969793;
                    }

                    /* Efek tutup plastik bening (transparent cover) khas TeSys D */
                    .center-body::before {
                        content: '';
                        position: absolute;
                        left: 1%;
                        right: 1%;
                        top: 34%;
                        bottom: 4%;
                        background: linear-gradient(90deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 8%, rgba(255,255,255,0.04) 92%, rgba(255,255,255,0.28) 100%);
                        border-left: 2px solid rgba(255,255,255,0.5);
                        border-right: 2px solid rgba(255,255,255,0.45);
                        border-top: 1px solid rgba(255,255,255,0.4);
                        border-bottom: 1px solid rgba(0,0,0,0.18);
                        border-radius: 2px;
                        pointer-events: none;
                        z-index: 4;
                    }

                    /* Header Logo Schneider Electric + Garis Hijau */
                    .brand-row {
                        display: flex;
                        align-items: center;
                        gap: 3%;
                        padding: 0 2%;
                    }

                    .schneider-text {
                        color: var(--schneider-green);
                        font-weight: 800;
                        font-size: 11px;
                        line-height: 0.92;
                        letter-spacing: -0.3px;
                    }

                    .schneider-text span {
                        display: block;
                        font-size: 8.5px;
                        font-weight: 700;
                        padding-left: 14px;
                    }

                    .green-bar {
                        flex: 1;
                        height: 4.5px;
                        background: var(--schneider-green);
                        border-radius: 0.5px;
                        margin-bottom: 4px;
                    }

                    /* Jendela Mekanis Tengah (Plunger / Manual Test) */
                    .window-area {
                        flex: 1;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        gap: 6%;
                        position: relative;
                        z-index: 5;
                        padding-top: 4%;
                    }

                    .plunger-window {
                        width: 46%;
                        height: 36%;
                        background: #17181a;
                        border: 1.5px solid #8a8b87;
                        border-radius: 2px;
                        box-shadow: inset 0 3px 6px rgba(0,0,0,0.95);
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        padding: 2px;
                        gap: 2px;
                        cursor: pointer;
                        position: relative;
                        transition: transform 0.12s ease;
                    }

                    .plunger-window:hover {
                        border-color: #009530;
                    }

                    /* Bagian plunger hitam/putih di dalam jendela yang bergerak masuk saat ON */
                    .plunger-left, .plunger-right {
                        background: #2b2d31;
                        border-radius: 1px;
                        transition: all 0.14s ease;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 7px;
                        font-weight: 800;
                        color: transparent;
                    }

                    /* Saat OFF: Plunger rata di luar (gelap) */
                    .schneider-contactor.state-off .plunger-left {
                        background: linear-gradient(180deg, #323438 0%, #1d1e20 100%);
                        box-shadow: 0 1px 2px rgba(0,0,0,0.8);
                    }
                    .schneider-contactor.state-off .plunger-right {
                        background: linear-gradient(180deg, #27292c 0%, #17181a 100%);
                    }

                    /* Saat ON (Energized): Plunger tertarik masuk ke dalam & muncul indikator hijau/putih 'I' */
                    .schneider-contactor.state-on .plunger-window {
                        box-shadow: inset 0 6px 10px rgba(0,0,0,1);
                    }
                    .schneider-contactor.state-on .plunger-left {
                        background: #009530;
                        color: #ffffff;
                        transform: scale(0.92);
                    }
                    .schneider-contactor.state-on .plunger-left::after {
                        content: 'I';
                    }
                    .schneider-contactor.state-on .plunger-right {
                        background: #101112;
                        transform: scale(0.92);
                    }

                    /* Slot tempat label kertas/tag di bawah jendela plunger */
                    .tag-slot {
                        width: 46%;
                        height: 34%;
                        background: #cecfcb;
                        border: 1px solid #8c8d89;
                        border-radius: 1.5px;
                        box-shadow: inset 0 1px 2px rgba(255,255,255,0.6);
                        position: relative;
                    }

                    /* Tulisan vertikal kecil "TeSys" di samping kanan */
                    .tesys-watermark {
                        position: absolute;
                        right: 4%;
                        bottom: 14%;
                        writing-mode: vertical-rl;
                        transform: rotate(180deg);
                        font-size: 8.5px;
                        font-weight: 700;
                        color: #7c7d79;
                        letter-spacing: 0.3px;
                    }

                    /* =========================================================
                       5. BLOK TERMINAL KONTROL BAWAH (14 NO, 22 NC, A2)
                       ========================================================= */
                    .aux-bottom {
                        height: 13.5%;
                        background: linear-gradient(0deg, #cecfcb 0%, #bfc0bc 100%);
                        border-bottom: 1.5px solid #26282c;
                        display: flex;
                        align-items: center;
                        justify-content: flex-end;
                        padding: 1.5% 3.5%;
                    }

                    /* =========================================================
                       6. BLOK TERMINAL DAYA BAWAH (2 T1, 4 T2, 6 T3) - ABU GELAP
                       ========================================================= */
                    .power-bottom {
                        height: 15.5%;
                        background: linear-gradient(0deg, #4b4f56 0%, #3d4046 100%);
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        padding: 2% 3% 2%;
                    }

                    .power-bottom .power-hole {
                        width: 60%;
                    }
                </style>

                <div class="schneider-contactor state-${this._state}" id="contactorDevice">
                    
                    <!-- 1. Terminal Daya Atas: 1 L1, 3 L2, 5 L3 -->
                    <div class="power-top">
                        <div class="power-pole" data-terminal="1-L1">
                            <div class="power-label">1<small>L1</small></div>
                            <div class="power-hole"><div class="screw-head"></div></div>
                        </div>
                        <div class="power-pole" data-terminal="3-L2">
                            <div class="power-label">3<small>L2</small></div>
                            <div class="power-hole"><div class="screw-head"></div></div>
                        </div>
                        <div class="power-pole" data-terminal="5-L3">
                            <div class="power-label">5<small>L3</small></div>
                            <div class="power-hole"><div class="screw-head"></div></div>
                        </div>
                    </div>

                    <!-- 2. Terminal Bantu & Koil Atas: 13 NO, 21 NC, A1 -->
                    <div class="aux-top">
                        <div class="model-label">${this._model}</div>
                        <div class="aux-terminals-row">
                            <div class="aux-cell" data-terminal="13-NO">
                                <div class="aux-label">13 &nbsp;NO</div>
                                <div class="aux-hole"><div class="screw-head"></div></div>
                            </div>
                            <div class="aux-cell" data-terminal="21-NC">
                                <div class="aux-label">21 &nbsp;NC</div>
                                <div class="aux-hole"><div class="screw-head"></div></div>
                            </div>
                            <div class="aux-cell" data-terminal="A1">
                                <div class="aux-label">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;A1</div>
                                <div class="aux-hole"><div class="screw-head"></div></div>
                            </div>
                        </div>
                    </div>

                    <!-- 3. Bodi Tengah: Logo Schneider Electric & Jendela Status Plunger -->
                    <div class="center-body">
                        <div class="brand-row">
                            <div class="schneider-text">
                                Schneider
                                <span>Electric</span>
                            </div>
                            <div class="green-bar"></div>
                        </div>

                        <div class="window-area">
                            <div class="plunger-window" id="manualTestWindow" title="Klik jendela tengah untuk test manual ON / OFF Kontaktor">
                                <div class="plunger-left"></div>
                                <div class="plunger-right"></div>
                            </div>
                            <div class="tag-slot"></div>
                        </div>

                        <div class="tesys-watermark">TeSys</div>
                    </div>

                    <!-- 4. Terminal Bantu & Koil Bawah: 14 NO, 22 NC, A2 -->
                    <div class="aux-bottom">
                        <div class="aux-terminals-row">
                            <div class="aux-cell" data-terminal="14-NO">
                                <div class="aux-hole"><div class="screw-head"></div></div>
                                <div class="aux-label">14 &nbsp;NO</div>
                            </div>
                            <div class="aux-cell" data-terminal="22-NC">
                                <div class="aux-hole"><div class="screw-head"></div></div>
                                <div class="aux-label">22 &nbsp;NC</div>
                            </div>
                            <div class="aux-cell" data-terminal="A2">
                                <div class="aux-hole"><div class="screw-head"></div></div>
                                <div class="aux-label">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;A2</div>
                            </div>
                        </div>
                    </div>

                    <!-- 5. Terminal Daya Bawah: 2 T1, 4 T2, 6 T3 -->
                    <div class="power-bottom">
                        <div class="power-pole" data-terminal="2-T1">
                            <div class="power-hole"><div class="screw-head"></div></div>
                            <div class="power-label">2<small>T1</small></div>
                        </div>
                        <div class="power-pole" data-terminal="4-T2">
                            <div class="power-hole"><div class="screw-head"></div></div>
                            <div class="power-label">4<small>T2</small></div>
                        </div>
                        <div class="power-pole" data-terminal="6-T3">
                            <div class="power-hole"><div class="screw-head"></div></div>
                            <div class="power-label">6<small>T3</small></div>
                        </div>
                    </div>

                </div>
                `;
            }
        }
        customElements.define('schneider-contactor', SchneiderContactor);


        // =========================================================================
        // LISTENER GLOBAL UNTUK KOMPONEN KONTAKTOR SCHNEIDER
        // =========================================================================
        document.addEventListener('contactor-change', (e) => {
            // e.detail berisi status lengkap seluruh kontak:
            // - mainContactsClosed (1-2, 3-4, 5-6)
            // - noContactClosed (13-14 NO)
            // - ncContactClosed (21-22 NC)
            console.log('Perubahan status Kontaktor:', e.detail);
        });
    
