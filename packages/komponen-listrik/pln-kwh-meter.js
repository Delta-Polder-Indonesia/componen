// <pln-kwh-meter> — diekstrak otomatis dari file demo "Meteran listrik"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <pln-kwh-meter>
         * Desain Presisi Meteran Listrik Prabayar PLN - Hexing HXE116-KP (sesuai gambar):
         * - Casing polikarbonat transparan abu-abu terang dengan penutup blok terminal bening di bagian bawah
         * - Pelat Nama Atas:
         *   * Kiri Atas: Logo Kuning petir merah PLN + tulisan kecil "MILIK PLN" & simbol SPLN
         *   * Tengah Atas: Layar LCD digital + 3 LED indikator (Kredit/Power, Impulse, Tamper/Alarm)
         *   * Kanan Atas: Port komunikasi optik bulat (Optical Probe Port) dengan dua mata sensor
         *   * Kiri Bawah Pelat: Merek "Hexing", tipe "HXE116-KP", spesifikasi "230V 5(60)A 50Hz 1000imp/kWh", & kotak putih nomor meter
         *   * Kanan Bawah Pelat: Keypad 3x4 berbingkai gelap dengan tombol hijau Enter (↵) di pojok kanan bawah
         * - Bagian Bawah Transparan: Blok terminal 4 pasang sekrup kuningan (1:L-IN, 2:L-OUT, 3:N-IN, 4:N-OUT) & 2 sekrup segel
         */
        class PlnKwhMeter extends HTMLElement {
            static get observedAttributes() {
                return ['kwh', 'state', 'load-watt', 'width', 'solver-driven'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._kwh = parseFloat(this.getAttribute('kwh')) || 45.80;
                this._state = (this.getAttribute('state') || 'on').toLowerCase(); // 'on' | 'off'
                this._loadWatt = parseFloat(this.getAttribute('load-watt')) || 0;
                this._width = this.getAttribute('width') || '245px';

                this._inputBuffer = '';
                this._statusMessage = '';
                this._messageTimeout = null;
                this._pulseTimer = null;
                this._audioCtx = null;
                // Info suplai dari solver kanvas: null = legacy (selalu powered);
                // false = mode solver-driven, padam sampai solver memastikan suplai benar.
                this._supplyPowered = this.hasAttribute('solver-driven') ? false : null;
                this._supplyVoltage = 0;
                this._supplyHz = 0;
                this._dispPage = 0;
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateUI();
                this.startMeterSimulation();
            }

            disconnectedCallback() {
                if (this._pulseTimer) clearInterval(this._pulseTimer);
                if (this._messageTimeout) clearTimeout(this._messageTimeout);
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'kwh') this._kwh = parseFloat(newValue) || 0;
                if (name === 'state') {
                    this._state = newValue.toLowerCase();
                    this.updateUI();
                    return;
                }
                if (name === 'load-watt') {
                    this._loadWatt = parseFloat(newValue) || 0;
                    this.updateUI();
                    return;
                }
                if (name === 'solver-driven') {
                    // Mode kanvas: gelap sejak awal sampai solver memastikan
                    // suplai masuk dengan benar (jangan menyala sendiri).
                    if (this._supplyPowered === null) {
                        this._supplyPowered = false;
                        this.updateUI();
                    }
                    return;
                }
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            // Properti publik untuk integrasi simulasi rangkaian listrik Anda
            get isConducting() {
                // Menghantar ditentukan saklar daya saja — kWh adalah energi
                // terakumulasi, bukan syarat aliran (meter baru 0 kWh tetap ON).
                return this._state === 'on';
            }

            // --- Info suplai dari solver (trafo -> meter -> beban) ---
            // powered=false: LCD & LED padam total (tidak ada sumber / kabel salah).
            // powered=true: LCD hidup; tegangan/Hz ditampilkan bergiliran dengan kWh/A.
            // Belum pernah dipanggil solver: legacy selalu powered; mode
            // solver-driven (kanvas) mulai false/padam sampai dipastikan solver.
            get isPowered() { return this._supplyPowered === null ? true : this._supplyPowered; }
            get supplyVoltage() { return this._supplyVoltage; }
            get supplyHz() { return this._supplyHz; }

            driveSupply(info) {
                if (!info) return;
                const powered = !!info.powered;
                const voltage = Math.max(0, parseFloat(info.voltage) || 0);
                const hz = Math.max(0, parseFloat(info.hz) || 0);
                const berubah = this._supplyPowered !== powered
                    || this._supplyVoltage !== voltage || this._supplyHz !== hz;
                this._supplyPowered = powered;
                this._supplyVoltage = voltage;
                this._supplyHz = hz;
                if (berubah) this.updateUI();
            }

            get state() { return this._state; }
            set state(val) {
                const next = val === 'on' ? 'on' : 'off';
                if (this._state === next) return;
                this._state = next;
                this.setAttribute('state', next);
                this.playRelayClick(next === 'on');
                this.updateUI();
                this.emitChange('relay-switch');
            }

            get kwh() { return this._kwh; }
            set kwh(val) {
                this._kwh = Math.max(0, parseFloat(val) || 0);
                this.updateUI();
            }

            get loadWatt() { return this._loadWatt; }
            set loadWatt(val) {
                this._loadWatt = Math.max(0, parseFloat(val) || 0);
                this.updateUI();
            }

            emitChange(reason) {
                this.dispatchEvent(new CustomEvent('meter-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        reason,
                        state: this._state,
                        isConducting: this.isConducting,
                        kwh: Number(this._kwh.toFixed(2)),
                        loadWatt: this._loadWatt
                    }
                }));
            }

            playRelayClick(turningOn) {
                try {
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(turningOn ? 250 : 170, this._audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(60, this._audioCtx.currentTime + 0.045);

                    gain.gain.setValueAtTime(0.22, this._audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this._audioCtx.currentTime + 0.05);

                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start();
                    osc.stop(this._audioCtx.currentTime + 0.055);
                } catch (e) {}
            }

            playBeep(freq = 1900, dur = 0.045) {
                try {
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, this._audioCtx.currentTime);
                    gain.gain.setValueAtTime(0.07, this._audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.005, this._audioCtx.currentTime + dur);
                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start();
                    osc.stop(this._audioCtx.currentTime + dur);
                } catch (e) {}
            }

            startMeterSimulation() {
                let tickCount = 0;
                this._pulseTimer = setInterval(() => {
                    tickCount++;
                    const ledPulse = this.shadowRoot.getElementById('ledPulse');
                    if (this.isPowered && this.isConducting && this._loadWatt > 0) {
                        const period = this._loadWatt > 1000 ? 2 : (this._loadWatt > 300 ? 4 : 6);
                        if (tickCount % period === 0 && ledPulse) {
                            ledPulse.classList.add('blink');
                            setTimeout(() => ledPulse && ledPulse.classList.remove('blink'), 120);
                        }
                        this._kwh = Math.max(0, this._kwh - (this._loadWatt / 3600000) * 15);
                        if (this._kwh === 0) {
                            this.emitChange('out-of-credit');
                        }
                        if (!this._inputBuffer && !this._statusMessage) {
                            this.updateLcdDisplay();
                        }
                    }
                    // Rotasi halaman bacaan LCD: kWh -> V -> A -> Hz tiap ~3 detik
                    // (hanya bila solver memasok info suplai; halaman statis legacy tetap kWh).
                    if (this._supplyPowered !== null && this.isPowered && this.isConducting
                        && !this._inputBuffer && !this._statusMessage) {
                        const page = Math.floor(tickCount / 12) % 4;
                        if (page !== this._dispPage) {
                            this._dispPage = page;
                            this.updateLcdDisplay();
                        }
                    }
                }, 250);
            }

            showTempMessage(msg) {
                this._statusMessage = msg;
                this.updateLcdDisplay();
                if (this._messageTimeout) clearTimeout(this._messageTimeout);
                this._messageTimeout = setTimeout(() => {
                    this._statusMessage = '';
                    this.updateLcdDisplay();
                }, 1800);
            }

            handleKeypadPress(key) {
                this.playBeep(1950, 0.04);
                if (key === 'BACK') {
                    this._inputBuffer = this._inputBuffer.slice(0, -1);
                    this.updateLcdDisplay();
                    return;
                }
                if (key === 'ENTER') {
                    if (!this._inputBuffer) {
                        this.showTempMessage(`${Math.round(this._loadWatt)} W`);
                        return;
                    }
                    if (this._inputBuffer === '00') {
                        this.showTempMessage(`${Math.round(this._loadWatt)} W`);
                    } else if (this._inputBuffer === '01') {
                        const amp = (this.isConducting && this.isPowered) ? (this._loadWatt / (this._supplyVoltage > 0 ? this._supplyVoltage : 220)).toFixed(2) : '0.00';
                        this.showTempMessage(`${amp} A`);
                    } else {
                        this._kwh += 20.00;
                        this.playBeep(2450, 0.14);
                        this.showTempMessage('BENAR +20');
                        this.emitChange('token-added');
                    }
                    this._inputBuffer = '';
                    this.updateUI();
                    return;
                }

                if (this._inputBuffer.length < 20) {
                    this._inputBuffer += key;
                    this.updateLcdDisplay();
                }
            }

            updateLcdDisplay() {
                if (!this.shadowRoot) return;
                const lcdMain = this.shadowRoot.getElementById('lcdMain');
                const lcdSub = this.shadowRoot.getElementById('lcdSub');
                if (!lcdMain || !lcdSub) return;

                if (!this.isPowered) {
                    // Tanpa suplai (tidak ada sumber / pemasangan salah): LCD padam total.
                    lcdMain.textContent = '';
                    lcdSub.textContent = '';
                    return;
                }

                if (this._statusMessage) {
                    lcdMain.textContent = this._statusMessage;
                    lcdSub.textContent = 'INFO';
                    return;
                }

                if (this._inputBuffer.length > 0) {
                    const grouped = this._inputBuffer.replace(/(.{4})/g, '$1-').replace(/-$/, '');
                    lcdMain.textContent = grouped.slice(-11);
                    lcdSub.textContent = `TKN:${this._inputBuffer.length}`;
                    return;
                }

                if (this._state === 'off') {
                    lcdMain.textContent = 'OFF';
                    lcdSub.textContent = 'RELAY OPEN';
                    return;
                }

                // Halaman bacaan bila solver memberi info suplai (tegangan/Hz trafo):
                // rotasi kWh -> V -> A -> Hz. Tanpa info suplai: tetap kWh (legacy).
                if (this._supplyPowered !== null && this._supplyVoltage > 0) {
                    const volt = this._supplyVoltage;
                    if (this._dispPage === 1) {
                        lcdMain.textContent = `${Math.round(volt)}`;
                        lcdSub.textContent = 'V';
                        return;
                    }
                    if (this._dispPage === 2) {
                        lcdMain.textContent = (this._loadWatt / volt).toFixed(2);
                        lcdSub.textContent = 'A';
                        return;
                    }
                    if (this._dispPage === 3) {
                        lcdMain.textContent = this._supplyHz > 0
                            ? (Math.round(this._supplyHz * 10) / 10).toFixed(1)
                            : '50.0';
                        lcdSub.textContent = 'Hz';
                        return;
                    }
                }

                lcdMain.textContent = `${this._kwh.toFixed(2)}`;
                lcdSub.textContent = 'kWh';
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const isOn = this._state === 'on';
                const ledPower = this.shadowRoot.getElementById('ledPower');
                const ledAlarm = this.shadowRoot.getElementById('ledAlarm');
                const opticalPort = this.shadowRoot.getElementById('opticalPort');

                const powered = this.isPowered;
                if (ledPower) {
                    ledPower.classList.toggle('on', powered && isOn && this._kwh > 5);
                }
                if (ledAlarm) {
                    ledAlarm.classList.toggle('on', powered && (!isOn || this._kwh <= 5));
                }
                if (opticalPort) {
                    opticalPort.classList.toggle('off-state', !isOn || !powered);
                }
                this.updateLcdDisplay();
            }

            setupEvents() {
                // Klik pada port optik bulat kanan atas (atau layar LCD) untuk ON / OFF suplai meteran PLN
                const opticalPort = this.shadowRoot.getElementById('opticalPort');
                const lcdHitbox = this.shadowRoot.getElementById('lcdHitbox');

                const togglePower = (e) => {
                    e.stopPropagation();
                    this.state = this._state === 'on' ? 'off' : 'on';
                };

                if (opticalPort) opticalPort.addEventListener('click', togglePower);
                if (lcdHitbox) lcdHitbox.addEventListener('click', togglePower);

                const keys = this.shadowRoot.querySelectorAll('.hx-key');
                keys.forEach((btn) => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const k = btn.getAttribute('data-key');
                        this.handleKeypadPress(k);
                    });
                });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    /* --- CASING POLIKARBONAT TRANSPARAN ABU-ABU TERANG (HEXING HXE116-KP) --- */
                    .hexing-casing {
                        width: 100%;
                        aspect-ratio: 1 / 1.48;
                        background: linear-gradient(180deg, #cfd4da 0%, #bfc5cc 58%, #adb4bc 100%);
                        border: 2px solid #7d858e;
                        border-radius: 5px;
                        box-shadow: 
                            0 14px 30px rgba(0, 0, 0, 0.65),
                            inset 0 1px 2px rgba(255, 255, 255, 0.85),
                            inset 0 0 0 2px rgba(130, 138, 148, 0.45);
                        padding: 6px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        position: relative;
                        overflow: hidden;
                    }

                    /* Tekstur Casing Transparan Bagian Atas */
                    .upper-chamber {
                        width: 100%;
                        height: 63%;
                        background: linear-gradient(180deg, #d7dce0 0%, #c8ced4 100%);
                        border: 1.5px solid #8c949e;
                        border-radius: 3px;
                        padding: 4px 5px;
                        box-sizing: border-box;
                        position: relative;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                    }

                    /* Tulisan Merah Tipis di Paling Atas Pelat Nama */
                    .top-warning-text {
                        font-size: 5px;
                        font-weight: 800;
                        color: #b91c1c;
                        text-align: center;
                        letter-spacing: 0.25px;
                        line-height: 1;
                        margin-bottom: 3px;
                    }

                    /* Baris Atas Pelat: [Logo Kuning PLN] [LCD + 3 LED] [Sensor Optik Bulat] */
                    .face-top-grid {
                        display: grid;
                        grid-template-columns: 28px 1fr 56px;
                        gap: 4px;
                        align-items: start;
                    }

                    /* Kolom Kiri Atas: Kotak Kuning PLN & Simbol SPLN */
                    .left-emblems {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 4px;
                        padding-top: 1px;
                    }

                    .pln-yellow-box {
                        width: 22px;
                        height: 24px;
                        background: #facc15;
                        border: 1px solid #ca8a04;
                        border-radius: 2px;
                        position: relative;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                    }

                    .pln-red-bolt {
                        width: 0;
                        height: 0;
                        border-left: 4px solid transparent;
                        border-right: 1.5px solid transparent;
                        border-bottom: 8px solid #dc2626;
                        transform: skewX(-18deg) translateY(-1px);
                        position: relative;
                    }

                    .pln-red-bolt::after {
                        content: '';
                        position: absolute;
                        top: 5px;
                        left: -1.5px;
                        width: 0;
                        height: 0;
                        border-left: 1.5px solid transparent;
                        border-right: 4px solid transparent;
                        border-top: 8px solid #dc2626;
                    }

                    .pln-blue-lines {
                        width: 14px;
                        height: 2.5px;
                        background: #0284c7;
                        margin-top: 2px;
                    }

                    .pln-mini-label {
                        font-size: 4.5px;
                        font-weight: 900;
                        color: #1e293b;
                        line-height: 1;
                        margin-top: 1px;
                    }

                    .spln-mark {
                        width: 16px;
                        height: 12px;
                        border: 1.5px solid #1e293b;
                        border-radius: 50%;
                        font-size: 7px;
                        font-weight: 900;
                        color: #1e293b;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        transform: rotate(-15deg);
                    }

                    /* Kolom Tengah Atas: Layar LCD Gelap & 3 Titik LED di Bawahnya */
                    .center-lcd-col {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 5px;
                    }

                    .lcd-window {
                        width: 100%;
                        height: 24px;
                        background: linear-gradient(180deg, #525d53 0%, #647065 100%);
                        border: 1.5px solid #3f4740;
                        border-radius: 2px;
                        box-shadow: inset 0 1.5px 3px rgba(0, 0, 0, 0.55);
                        padding: 2px 4px;
                        box-sizing: border-box;
                        display: flex;
                        justify-content: space-between;
                        align-items: baseline;
                        cursor: pointer;
                    }

                    .lcd-val {
                        font-family: 'Courier New', monospace;
                        font-size: 13px;
                        font-weight: 900;
                        color: #111812;
                        letter-spacing: 0.3px;
                    }

                    .lcd-tag {
                        font-size: 6px;
                        font-weight: 800;
                        color: #1a241b;
                    }

                    /* 3 Titik LED Indikator di Bawah Layar LCD */
                    .three-leds-row {
                        width: 100%;
                        display: flex;
                        justify-content: space-around;
                        align-items: center;
                        padding-top: 1px;
                    }

                    .mini-led-unit {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 2px;
                    }

                    .mini-dot {
                        width: 5px;
                        height: 5px;
                        border-radius: 50%;
                        background: #27272a;
                        border: 0.5px solid #52525b;
                        transition: all 0.1s ease;
                    }

                    .mini-dot.green.on {
                        background: #22c55e;
                        box-shadow: 0 0 6px #22c55e;
                    }

                    .mini-dot.red.blink {
                        background: #ef4444;
                        box-shadow: 0 0 7px #ef4444;
                    }

                    .mini-dot.yellow.on {
                        background: #eab308;
                        box-shadow: 0 0 6px #eab308;
                    }

                    .mini-led-lbl {
                        font-size: 4.5px;
                        font-weight: 700;
                        color: #334155;
                        line-height: 1;
                    }

                    /* Kolom Kanan Atas: Port Sensor Optik Bulat Besar (Seperti di Foto) */
                    .optical-port {
                        width: 52px;
                        height: 52px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #a1aab2 0%, #7d8690 65%, #5b636c 100%);
                        border: 1.5px solid #525962;
                        box-shadow: 
                            inset 0 2px 4px rgba(0,0,0,0.45),
                            0 1px 2px rgba(255,255,255,0.6);
                        position: relative;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        cursor: pointer;
                        transition: filter 0.15s ease;
                    }

                    .optical-port:hover {
                        filter: brightness(1.06);
                    }

                    .optical-port::before,
                    .optical-port::after {
                        content: '';
                        position: absolute;
                        left: 50%;
                        transform: translateX(-50%);
                        width: 12px;
                        height: 4px;
                        background: #4b525a;
                        border: 1px solid #33383e;
                    }

                    .optical-port::before { top: -3px; border-radius: 2px 2px 0 0; }
                    .optical-port::after  { bottom: -3px; border-radius: 0 0 2px 2px; }

                    .optical-eyes {
                        width: 18px;
                        height: 9px;
                        background: #475569;
                        border: 1px solid #1e293b;
                        border-radius: 2px;
                        display: flex;
                        justify-content: space-around;
                        align-items: center;
                        padding: 0 2px;
                    }

                    .eye-dot {
                        width: 4px;
                        height: 4px;
                        border-radius: 50%;
                        background: #0f172a;
                    }

                    /* Bagian Bawah Pelat Atas: Kiri (Spesifikasi Hexing HXE116-KP) & Kanan (Keypad 3x4) */
                    .face-bottom-grid {
                        display: grid;
                        grid-template-columns: 1fr 82px;
                        gap: 5px;
                        align-items: stretch;
                        margin-top: 2px;
                    }

                    /* Spesifikasi Kiri & Kotak Putih Nomor Seri */
                    .spec-panel {
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        padding-left: 2px;
                    }

                    .hexing-brand-row {
                        display: flex;
                        align-items: baseline;
                        gap: 4px;
                    }

                    .hexing-logo {
                        font-size: 11px;
                        font-weight: 900;
                        color: #4f46e5;
                        letter-spacing: -0.2px;
                    }

                    .hexing-sub {
                        font-size: 4.5px;
                        font-weight: 700;
                        color: #475569;
                    }

                    .model-code {
                        font-size: 7.5px;
                        font-weight: 900;
                        color: #0f172a;
                        margin-top: 1px;
                    }

                    .spec-lines {
                        font-size: 4.8px;
                        font-weight: 700;
                        color: #1e293b;
                        line-height: 1.35;
                        margin: 2px 0;
                    }

                    .serial-white-box {
                        width: 92%;
                        height: 16px;
                        background: #f8fafc;
                        border: 1px solid #94a3b8;
                        border-radius: 1.5px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-family: 'Courier New', monospace;
                        font-size: 6.5px;
                        font-weight: 800;
                        color: #334155;
                        letter-spacing: 0.5px;
                    }

                    /* Keypad Kanan Berbingkai Gelap (Persis Foto Hexing) */
                    .keypad-bezel {
                        background: linear-gradient(180deg, #374151 0%, #1f2937 100%);
                        border: 1.5px solid #4b5563;
                        border-radius: 6px;
                        padding: 4px;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 3px;
                        box-shadow: inset 0 1px 3px rgba(0,0,0,0.8);
                    }

                    .hx-key {
                        background: linear-gradient(180deg, #9ca3af 0%, #6b7280 100%);
                        border: 1px solid #111827;
                        border-radius: 2px;
                        color: #ffffff;
                        font-size: 8.5px;
                        font-weight: 900;
                        padding: 2.5px 0;
                        cursor: pointer;
                        text-shadow: 0 1px 1px rgba(0,0,0,0.6);
                        box-shadow: 0 1px 0 #111827;
                    }

                    .hx-key:active {
                        transform: translateY(1px);
                        box-shadow: none;
                    }

                    /* Tombol Enter Hijau Khas Hexing di Pojok Kanan Bawah */
                    .hx-key.green-enter {
                        background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);
                        color: #ffffff;
                    }

                    /* --- BAGIAN BAWAH TRANSPARAN: BLOK TERMINAL & TUTUP SEGEL --- */
                    .lower-transparent-cover {
                        width: 100%;
                        height: 35%;
                        background: linear-gradient(180deg, rgba(203, 210, 217, 0.75) 0%, rgba(182, 190, 199, 0.85) 100%);
                        border: 1.5px solid #88929d;
                        border-radius: 3px;
                        padding: 5px 6px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        position: relative;
                    }

                    /* Baris Sekrup Terminal 4 Kutub (Terlihat di Balik Tutup Transparan) */
                    .terminal-bay {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 5px;
                        background: rgba(148, 156, 166, 0.45);
                        border: 1px solid #7d8690;
                        border-radius: 3px;
                        padding: 4px 5px;
                    }

                    .term-column {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 3px;
                    }

                    .term-hole-double {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 2px;
                    }

                    .screw-head {
                        width: 15px;
                        height: 15px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #f1f5f9 0%, #94a3b8 60%, #475569 100%);
                        border: 1.2px solid #334155;
                        box-shadow: inset 0 1.5px 2px rgba(0,0,0,0.65);
                        position: relative;
                        cursor: crosshair;
                    }

                    .screw-head::before,
                    .screw-head::after {
                        content: '';
                        position: absolute;
                        background: #1e293b;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                    }

                    .screw-head::before { width: 8px; height: 1.5px; }
                    .screw-head::after { width: 1.5px; height: 8px; }

                    .term-id-tag {
                        font-size: 6.5px;
                        font-weight: 900;
                        color: #1e293b;
                        line-height: 1;
                    }

                    /* Dua Sekrup Segel Samping & Kotak Bawah */
                    .seal-screws-row {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        padding: 0 2px;
                    }

                    .side-seal-dot {
                        width: 9px;
                        height: 9px;
                        border-radius: 50%;
                        background: radial-gradient(circle, #334155 35%, #0f172a 100%);
                        border: 1px solid #64748b;
                    }

                    .bottom-diagram-box {
                        width: 55%;
                        height: 16px;
                        border: 1px solid rgba(100, 116, 139, 0.55);
                        border-radius: 2px;
                        margin: 0 auto;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 5px;
                        font-weight: 800;
                        color: #475569;
                        letter-spacing: 0.3px;
                    }
                </style>

                <div class="hexing-casing">
                    <!-- BAGIAN ATAS: PELAT NAMA, LCD, SENSOR OPTIK & KEYPAD -->
                    <div class="upper-chamber">
                        <div class="top-warning-text">AWAS! MERUSAK SEGEL & METER DIDENDA/PIDANA</div>

                        <!-- Baris Atas: Logo PLN + LCD/LED + Sensor Optik Bulat -->
                        <div class="face-top-grid">
                            <div class="left-emblems">
                                <div class="pln-yellow-box">
                                    <div class="pln-red-bolt"></div>
                                    <div class="pln-blue-lines"></div>
                                    <span class="pln-mini-label">PLN</span>
                                </div>
                                <div class="spln-mark">S</div>
                            </div>

                            <div class="center-lcd-col">
                                <div class="lcd-window" id="lcdHitbox" title="Klik layar LCD atau sensor bulat kanan untuk ON/OFF suplai meteran">
                                    <span class="lcd-val" id="lcdMain">${this._kwh.toFixed(2)}</span>
                                    <span class="lcd-tag" id="lcdSub">kWh</span>
                                </div>
                                <div class="three-leds-row">
                                    <div class="mini-led-unit">
                                        <span class="mini-dot green" id="ledPower"></span>
                                        <span class="mini-led-lbl">POWER</span>
                                    </div>
                                    <div class="mini-led-unit">
                                        <span class="mini-dot red" id="ledPulse"></span>
                                        <span class="mini-led-lbl">IMPULSE</span>
                                    </div>
                                    <div class="mini-led-unit">
                                        <span class="mini-dot yellow" id="ledAlarm"></span>
                                        <span class="mini-led-lbl">ALARM</span>
                                    </div>
                                </div>
                            </div>

                            <div class="optical-port" id="opticalPort" title="Klik sensor optik untuk ON/OFF suplai listrik meteran">
                                <div class="optical-eyes">
                                    <span class="eye-dot"></span>
                                    <span class="eye-dot"></span>
                                </div>
                            </div>
                        </div>

                        <!-- Baris Bawah Pelat Atas: Spesifikasi Hexing HXE116-KP & Keypad 3x4 -->
                        <div class="face-bottom-grid">
                            <div class="spec-panel">
                                <div>
                                    <div class="hexing-brand-row">
                                        <span class="hexing-logo">Hexing</span>
                                        <span class="hexing-sub">MILIK PLN</span>
                                    </div>
                                    <div class="model-code">HXE116-KP &nbsp;&nbsp; 1 Ø</div>
                                    <div class="spec-lines">
                                        kWh Meter Fase Tunggal 2 Kawat<br>
                                        230V 5(60)A 50Hz<br>
                                        1000 imp/kWh Kelas 1<br>
                                        SPLN D3.009-1:2010
                                    </div>
                                </div>
                                <div class="serial-white-box">1420 8891 042</div>
                            </div>

                            <!-- Keypad 3x4 dengan Tombol Hijau Enter -->
                            <div class="keypad-bezel">
                                <button type="button" class="hx-key" data-key="1">1</button>
                                <button type="button" class="hx-key" data-key="2">2</button>
                                <button type="button" class="hx-key" data-key="3">3</button>
                                <button type="button" class="hx-key" data-key="4">4</button>
                                <button type="button" class="hx-key" data-key="5">5</button>
                                <button type="button" class="hx-key" data-key="6">6</button>
                                <button type="button" class="hx-key" data-key="7">7</button>
                                <button type="button" class="hx-key" data-key="8">8</button>
                                <button type="button" class="hx-key" data-key="9">9</button>
                                <button type="button" class="hx-key" data-key="BACK">←</button>
                                <button type="button" class="hx-key" data-key="0">0</button>
                                <button type="button" class="hx-key green-enter" data-key="ENTER">↵</button>
                            </div>
                        </div>
                    </div>

                    <!-- BAGIAN BAWAH TRANSPARAN: TERMINAL SEKRUP & SEGEL -->
                    <div class="lower-transparent-cover">
                        <div class="terminal-bay">
                            <div class="term-column" data-terminal="1">
                                <div class="term-hole-double">
                                    <div class="screw-head" id="term-1" title="Terminal 1: Fasa Masuk (L-IN)"></div>
                                    <div class="screw-head"></div>
                                </div>
                                <span class="term-id-tag">1 L-IN</span>
                            </div>
                            <div class="term-column" data-terminal="2">
                                <div class="term-hole-double">
                                    <div class="screw-head" id="term-2" title="Terminal 2: Fasa Keluar (L-OUT)"></div>
                                    <div class="screw-head"></div>
                                </div>
                                <span class="term-id-tag">2 L-OUT</span>
                            </div>
                            <div class="term-column" data-terminal="3">
                                <div class="term-hole-double">
                                    <div class="screw-head" id="term-3" title="Terminal 3: Netral Masuk (N-IN)"></div>
                                    <div class="screw-head"></div>
                                </div>
                                <span class="term-id-tag">3 N-IN</span>
                            </div>
                            <div class="term-column" data-terminal="4">
                                <div class="term-hole-double">
                                    <div class="screw-head" id="term-4" title="Terminal 4: Netral Keluar (N-OUT)"></div>
                                    <div class="screw-head"></div>
                                </div>
                                <span class="term-id-tag">4 N-OUT</span>
                            </div>
                        </div>

                        <div class="seal-screws-row">
                            <span class="side-seal-dot" title="Segel Kiri"></span>
                            <div class="bottom-diagram-box">1-L IN &nbsp; 2-L OUT &nbsp; 3-N IN &nbsp; 4-N OUT</div>
                            <span class="side-seal-dot" title="Segel Kanan"></span>
                        </div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('pln-kwh-meter', PlnKwhMeter);
    
