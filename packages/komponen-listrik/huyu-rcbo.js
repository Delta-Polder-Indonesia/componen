// <huyu-rcbo> — RCBO HUYU EXB3LE-63 C16: MCB 2 kutub + modul RCD 30 mA
// dalam satu unit (adaptasi dari demo HTML pengguna).
//
// Terminal daya: atas 1 / N1 (masuk), bawah 2 / N2 (keluar ke beban).
// Kedua kutub menghantar hanya saat state 'on' (isConducting).
// State: 'on' | 'off' | 'trip' (setter menerima ketiganya; nilai lain
// jatuh ke 'off', sama seperti <elcb-2p>).
//
// Perilaku tuas (dari kode demo pengguna):
// - Klik tuas saat OFF & belum trip  -> ON
// - Klik tuas saat ON                -> OFF
// - Klik tuas saat TRIP              -> mental kembali (wiggle), tetap trip
// - Tombol Test oranye saat ON       -> trip (OFF + tombol R menyembul)
// - Tombol Reset R saat trip         -> trip ter-reset ke OFF (tuas tetap
//   harus di-ON-kan manual; berbeda dari reset <elcb-2p> yang langsung ON)
//
// Trip otomatis arus bocor TIDAK dimodelkan solver (tidak ada jalur
// gangguan ke tanah/PE) — tombol Test adalah jalan trip manualnya,
// selain jalur hubung-singkat solver yang memakai setter state='trip'.
//
// Event 'rcbo-change' (bubbles+composed) setiap state berubah:
// detail = { id, type:'RCBO', state, isConducting, isTripped,
//            rating:'C16', sensitivityMA:30 }
//
// Atribut: state (on|off|trip), width (px, tinggi menyusul rasio 312:416)
class HuyuRcbo extends HTMLElement {
    static get observedAttributes() { return ['state', 'width']; }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        const s = this.getAttribute('state');
        this._state = ['on', 'off', 'trip'].includes(s) ? s : 'off';
        this._width = this.getAttribute('width') || '156px';
        this._audioCtx = null;
        this._wiggleTimer = null;
    }

    connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

    disconnectedCallback() {
        if (this._wiggleTimer) { clearTimeout(this._wiggleTimer); this._wiggleTimer = null; }
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'state') {
            this._state = ['on', 'off', 'trip'].includes(newValue) ? newValue : 'off';
            this.updateUI();
        } else if (name === 'width') {
            this._width = newValue || '156px';
            if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width;
            this._applyScale();
        }
    }

    get state() { return this._state; }
    set state(val) {
        const next = ['on', 'off', 'trip'].includes(val) ? val : 'off';
        if (this._state === next) return;
        this._state = next;
        this.setAttribute('state', next);
        this.updateUI();
        this.playClick();
        this.emitChange();
    }
    get isConducting() { return this._state === 'on'; }
    get isTripped() { return this._state === 'trip'; }

    // Tuas merah: ON<->OFF; saat trip tuas mental kembali sampai di-reset.
    toggle() {
        if (this._state === 'on') { this.state = 'off'; return; }
        if (this._state === 'trip') { this._wiggle(); return; }
        this.state = 'on';
    }
    // Dipakai tombol Test: hanya dari posisi ON (perilaku demo pengguna).
    trip() { if (this._state === 'on') this.state = 'trip'; }
    // Tombol R: menghapus kondisi trip ke OFF (tuas tetap harus di-ON-kan).
    reset() { if (this._state === 'trip') this.state = 'off'; }

    _wiggle() {
        const dev = this.shadowRoot?.getElementById('rcboDevice');
        if (!dev) return;
        dev.classList.add('is-on');
        if (this._wiggleTimer) clearTimeout(this._wiggleTimer);
        this._wiggleTimer = setTimeout(() => dev.classList.remove('is-on'), 140);
    }

    emitChange() {
        this.dispatchEvent(new CustomEvent('rcbo-change', {
            bubbles: true, composed: true,
            detail: {
                id: this.id || null, type: 'RCBO', state: this._state,
                isConducting: this.isConducting, isTripped: this.isTripped,
                rating: 'C16', sensitivityMA: 30,
            }
        }));
    }

    playClick() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._audioCtx) this._audioCtx = new AudioCtx();
            const ctx = this._audioCtx;
            if (ctx.state === 'suspended') ctx.resume();
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.type = 'square'; osc.frequency.value = 1400;
            gain.gain.setValueAtTime(0.06, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(); osc.stop(ctx.currentTime + 0.07);
        } catch (e) { /* audio tidak tersedia */ }
    }

    updateUI() {
        const dev = this.shadowRoot?.getElementById('rcboDevice');
        if (!dev) return;
        dev.classList.toggle('is-on', this._state === 'on');
        dev.classList.toggle('is-tripped', this._state === 'trip');
    }

    // Panggung digambar pada ukuran asli 312x416 lalu diskalakan ke lebar
    // atribut, supaya tata letak piksel demo utuh di lebar berapa pun.
    _applyScale() {
        const w = parseFloat(this._width) || 156;
        const scale = w / 312;
        const stage = this.shadowRoot?.querySelector('.rcbo-stage');
        if (stage) stage.style.transform = `scale(${scale})`;
        const host = this.shadowRoot?.host;
        if (host) host.style.height = `${416 * scale}px`;
    }

    setupEvents() {
        const lever = this.shadowRoot.getElementById('toggleLever');
        if (lever) lever.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
        const btnTest = this.shadowRoot.getElementById('btnTest');
        if (btnTest) btnTest.addEventListener('click', (e) => { e.stopPropagation(); this.trip(); });
        const btnReset = this.shadowRoot.getElementById('btnReset');
        if (btnReset) btnReset.addEventListener('click', (e) => { e.stopPropagation(); this.reset(); });
    }

    render() {
        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: block;
                position: relative;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                -webkit-tap-highlight-color: transparent;
                font-family: Arial, Helvetica, sans-serif;
            }
            .rcbo-stage {
                position: absolute;
                left: 0;
                top: 0;
                width: 312px;
                height: 416px;
                transform-origin: 0 0;
            }
            .rcbo-device, .rcbo-device *, .rcbo-device *::before, .rcbo-device *::after {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }
            .rcbo-device button { font: inherit; }

            /* Kontainer Utama Unit RCBO (2 Modul MCB + 1 Modul Residual) */
            .rcbo-device {
                position: relative;
                width: 312px;
                height: 416px;
                display: flex;
                filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.35));
            }

            /* Gaya Umum Sekrup Terminal */
            .screw-socket {
                width: 34px;
                height: 34px;
                border-radius: 50%;
                background: linear-gradient(145deg, #a6a6a6, #d0d0d0);
                box-shadow: inset 0 2px 4px rgba(0,0,0,0.45), 0 1px 1px rgba(255,255,255,0.4);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .screw-head {
                width: 24px;
                height: 24px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 35%, #d6d6d6, #8f8f8f);
                border: 1px solid #6b6b6b;
                position: relative;
                box-shadow: 0 1px 2px rgba(0,0,0,0.5);
            }

            /* Alur Plus/Pozidriv pada sekrup */
            .screw-head::before,
            .screw-head::after {
                content: "";
                position: absolute;
                background-color: #4a4a4a;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                border-radius: 1px;
            }

            .screw-head::before {
                width: 14px;
                height: 3.5px;
            }

            .screw-head::after {
                width: 3.5px;
                height: 14px;
            }

            /* Tanda terminal tercetak di dekat sekrup (1/3 atas, 2/4 bawah kanan) */
            .term-mark {
                position: absolute;
                left: 50%;
                transform: translateX(-50%);
                font-size: 9px;
                font-weight: 800;
                line-height: 1;
                color: #5f5f5f;
                pointer-events: none;
            }
            .mcb-bottom-pole { position: relative; }

            /* =========================================
               BAGIAN KIRI: 2 MODUL MCB (184px)
               ========================================= */
            .mcb-section {
                width: 184px;
                height: 100%;
                display: flex;
                flex-direction: column;
                position: relative;
            }

            /* Blok Terminal Atas MCB */
            .mcb-top-block {
                height: 76px;
                background: linear-gradient(to bottom, #b8b8b8 0%, #c6c6c6 12%, #c0c0c0 100%);
                border-top-left-radius: 3px;
                display: flex;
                border-bottom: 1px solid #999;
                position: relative;
            }

            .mcb-top-pole {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                position: relative;
            }

            .mcb-top-pole:first-child {
                border-right: 1px solid #8c8c8c;
            }

            /* Coakan kecil di atas sesuai gambar */
            .mcb-top-pole::before,
            .mcb-top-pole::after {
                content: "";
                position: absolute;
                top: 0;
                width: 14px;
                height: 4px;
                background-color: #7d7d7d;
            }
            .mcb-top-pole::before { left: 10px; }
            .mcb-top-pole::after { right: 10px; }

            /* Badan Depan MCB (Menonjol) */
            .mcb-front-body {
                height: 214px;
                background: linear-gradient(to right, #cccccc, #d3d3d3 50%, #c9c9c9);
                display: flex;
                position: relative;
                box-shadow: 0 4px 6px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.5);
                z-index: 4;
            }

            .mcb-pole-face {
                flex: 1;
                position: relative;
                padding: 16px 8px 0 10px;
            }

            .mcb-pole-face:first-child {
                border-right: 1px solid #969696;
            }

            /* Garis Merah Khas HUYU */
            .red-stripe-left {
                position: absolute;
                top: 26px;
                right: 0;
                width: 32px;
                height: 5px;
                background-color: #b71c1c;
            }

            .red-stripe-right {
                position: absolute;
                top: 26px;
                left: 0;
                right: 4px;
                height: 5px;
                background-color: #b71c1c;
            }

            /* Logo & Teks Spesifikasi */
            .brand-logo {
                font-weight: 900;
                font-size: 16px;
                color: #b71c1c;
                letter-spacing: -0.5px;
                line-height: 1;
                margin-bottom: 6px;
                font-family: "Arial Black", Impact, sans-serif;
            }

            .model-code {
                font-size: 11px;
                font-weight: 700;
                color: #222;
                line-height: 1.15;
            }

            .rating-code {
                font-size: 13px;
                font-weight: 800;
                color: #111;
                margin-top: 1px;
                margin-bottom: 3px;
            }

            .spec-lines {
                font-size: 8.2px;
                font-weight: 600;
                color: #333;
                line-height: 1.25;
            }

            /* Simbol Sakelar Kecil di sebelah spesifikasi */
            .switch-symbol {
                position: absolute;
                right: 7px;
                top: 74px;
                width: 16px;
                height: 22px;
                color: #222;
            }

            /* Jendela Indikator Status (Hijau = OFF, Merah = ON) */
            .status-window {
                position: absolute;
                top: 52px;
                width: 18px;
                height: 7px;
                background-color: #1b5e20;
                border: 1px solid #666;
                box-shadow: inset 0 1px 2px rgba(0,0,0,0.6);
                transition: background-color 0.15s ease;
            }

            .mcb-pole-face:first-child .status-window {
                right: 16px;
            }

            .mcb-pole-face:last-child .status-window {
                left: 34px;
            }

            .rcbo-device.is-on .status-window {
                background-color: #c62828;
            }

            /* =========================================
               TUAS MERAH GANDA (INTERAKTIF ON/OFF)
               ========================================= */
            .toggle-recess-row {
                position: absolute;
                bottom: 8px;
                left: 6px;
                right: 6px;
                height: 92px;
                display: flex;
                gap: 10px;
                cursor: pointer;
            }

            .pole-slot {
                flex: 1;
                height: 100%;
                background-color: #5c5c5c;
                border-radius: 3px;
                box-shadow: inset 0 4px 8px rgba(0,0,0,0.7);
                position: relative;
                overflow: hidden;
            }

            /* Silinder / Drum merah yang berputar di dalam slot */
            .red-drum {
                position: absolute;
                left: 3px;
                right: 3px;
                top: 4px;
                bottom: 4px;
                border-radius: 4px;
                background: linear-gradient(
                    to bottom,
                    #5e0b0b 0%,
                    #a81818 22%,
                    #8a1111 48%,
                    #4a0707 52%,
                    #961414 78%,
                    #660c0c 100%
                );
                transition: transform 0.18s cubic-bezier(0.25, 0.8, 0.25, 1);
            }

            .rcbo-device.is-on .red-drum {
                background: linear-gradient(
                    to bottom,
                    #660c0c 0%,
                    #961414 22%,
                    #4a0707 48%,
                    #8a1111 52%,
                    #a81818 78%,
                    #5e0b0b 100%
                );
            }

            /* Batang Penghubung Tuas Merah Horizontal (Handle Bar) */
            .red-handle-bar {
                position: absolute;
                left: -3px;
                right: -3px;
                height: 28px;
                bottom: 4px;
                background: linear-gradient(to bottom, #c62828 0%, #a51818 45%, #7a0e0e 100%);
                border-radius: 3px;
                box-shadow: 0 4px 6px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,150,150,0.4);
                z-index: 6;
                transition: transform 0.18s cubic-bezier(0.25, 0.8, 0.25, 1), box-shadow 0.18s ease;
            }

            /* Saat tuas dinaikkan ke posisi ON */
            .rcbo-device.is-on .red-handle-bar {
                transform: translateY(-56px);
                background: linear-gradient(to bottom, #d32f2f 0%, #b71c1c 55%, #820f0f 100%);
                box-shadow: 0 6px 8px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,180,180,0.5);
            }

            /* Blok Terminal Bawah MCB */
            .mcb-bottom-block {
                height: 78px;
                background: linear-gradient(to bottom, #b5b5b5, #c4c4c4);
                display: flex;
                border-top: 1px solid #8e8e8e;
                border-bottom: 1px solid #8a8a8a;
            }

            .mcb-bottom-pole {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .mcb-bottom-pole:first-child {
                border-right: 1px solid #8c8c8c;
            }

            /* Penutup Kaki Bawah MCB */
            .mcb-foot-block {
                flex: 1;
                background: linear-gradient(to bottom, #bebebe, #b3b3b3);
                border-bottom-left-radius: 3px;
            }

            /* =========================================
               BAGIAN KANAN: MODUL RESIDUAL / ELB (128px)
               ========================================= */
            .rcd-section {
                width: 128px;
                height: 100%;
                display: flex;
                flex-direction: column;
                border-left: 1px solid #888888;
                position: relative;
            }

            /* Bagian Atas Modul Kanan */
            .rcd-top-block {
                height: 76px;
                background: linear-gradient(to bottom, #b8b8b8, #c4c4c4);
                border-top-right-radius: 3px;
                display: flex;
                align-items: center;
                padding-left: 18px;
                border-bottom: 1px solid #999;
            }

            /* Lingkaran cetakan kosong di kiri atas */
            .blank-cap {
                width: 34px;
                height: 34px;
                border-radius: 50%;
                background: linear-gradient(145deg, #b5b5b5, #cecece);
                box-shadow: inset 0 1px 3px rgba(0,0,0,0.35), 0 1px 1px rgba(255,255,255,0.4);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .blank-cap-inner {
                width: 22px;
                height: 22px;
                border-radius: 50%;
                border: 1px solid #8a8a8a;
                background-color: #c2c2c2;
            }

            /* Badan Depan Modul Kanan (Tombol R, Tombol Oranye & Diagram) */
            .rcd-front-body {
                height: 214px;
                background: linear-gradient(to right, #cccccc, #c7c7c7);
                box-shadow: 0 4px 6px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.5);
                padding: 20px 10px 10px 12px;
                position: relative;
                z-index: 4;
            }

            /* Baris Kedua Tombol (Reset R & Test Oranye) */
            .buttons-row {
                display: flex;
                justify-content: space-between;
                padding: 0 4px;
            }

            .btn-col {
                display: flex;
                flex-direction: column;
                align-items: center;
                width: 46px;
            }

            /* Tombol Abu-abu (R / Reset) */
            .btn-reset {
                width: 34px;
                height: 30px;
                background: linear-gradient(to bottom, #828282, #6b6b6b);
                border: 1px solid #4a4a4a;
                border-radius: 4px;
                color: #4f4f4f;
                text-shadow: 0 1px 0 rgba(255,255,255,0.35);
                font-weight: 800;
                font-size: 16px;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                box-shadow: 0 3px 3px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,255,255,0.3);
                transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
            }

            /* Saat RCBO trip karena tombol Test ditekan, tombol Reset (R) menyembul keluar */
            .rcbo-device.is-tripped .btn-reset {
                transform: translateY(-3px) scale(1.04);
                background: linear-gradient(to bottom, #969696, #7a7a7a);
                box-shadow: 0 6px 7px rgba(0,0,0,0.55), inset 0 1px 2px rgba(255,255,255,0.5);
                color: #222;
            }

            .btn-reset:active {
                transform: translateY(2px) scale(0.97) !important;
                box-shadow: 0 1px 1px rgba(0,0,0,0.5) !important;
            }

            /* Tombol Oranye (Test Monthly) */
            .btn-test {
                width: 34px;
                height: 30px;
                background: linear-gradient(to bottom, #e65100, #bf360c);
                border: 1px solid #7f2200;
                border-radius: 4px;
                cursor: pointer;
                box-shadow: 0 3px 3px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,190,140,0.45);
                transition: transform 0.1s ease, box-shadow 0.1s ease, filter 0.1s ease;
            }

            .btn-test:hover {
                filter: brightness(1.06);
            }

            .btn-test:active {
                transform: translateY(2px) scale(0.96);
                box-shadow: 0 1px 1px rgba(0,0,0,0.5);
            }

            /* Panah Kecil & Teks Instruksi di bawah Tombol */
            .btn-arrow {
                margin-top: 6px;
                width: 12px;
                height: 11px;
                color: #333;
            }

            .btn-caption {
                margin-top: 2px;
                font-size: 6.8px;
                font-weight: 700;
                color: #2a2a2a;
                text-align: center;
                line-height: 1.15;
            }

            /* Skema Diagram Sirkuit di bagian tengah kanan */
            .schematic-box {
                margin-top: 8px;
                width: 100%;
                display: flex;
                flex-direction: column;
                align-items: center;
            }

            .rcd-specs {
                margin-top: 4px;
                width: 100%;
                padding-left: 10px;
                font-size: 7.5px;
                font-weight: 700;
                color: #262626;
                line-height: 1.25;
            }

            /* Bagian Terminal Bawah Modul Kanan */
            .rcd-bottom-block {
                height: 78px;
                background: linear-gradient(to bottom, #b5b5b5, #c4c4c4);
                border-top: 1px solid #8e8e8e;
                display: flex;
                align-items: center;
                justify-content: space-evenly;
                padding: 0 6px;
            }

            /* Soket terminal keluar 2/4 jadi induk tanda .term-mark-nya */
            .rcd-bottom-block .screw-socket { position: relative; }

            /* Bagian Kaki Bawah Modul Kanan (Label "Load end" + 2 Pin Kaki) */
            .rcd-foot-area {
                flex: 1;
                display: flex;
                position: relative;
            }

            .load-end-tab {
                width: 38px;
                height: 100%;
                background: linear-gradient(to bottom, #bebebe, #b3b3b3);
                border-right: 1px solid #8c8c8c;
                border-bottom-right-radius: 2px;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                font-size: 8.5px;
                font-weight: 700;
                color: #222;
                line-height: 1.1;
                text-align: center;
                padding-top: 2px;
            }

            .load-end-tab svg {
                width: 11px;
                height: 11px;
                margin-top: 2px;
                color: #222;
            }

            .pins-container {
                flex: 1;
                position: relative;
            }

            .bottom-pin {
                position: absolute;
                top: 0;
                width: 9px;
                height: 36px;
                background: linear-gradient(to right, #a8a8a8, #c8c8c8, #9e9e9e);
                border-bottom-left-radius: 3px;
                border-bottom-right-radius: 3px;
                box-shadow: 0 2px 3px rgba(0,0,0,0.3);
            }

            .bottom-pin.pin-1 {
                left: 22px;
            }

            .bottom-pin.pin-2 {
                left: 58px;
            }
        </style>
        <div class="rcbo-stage">
          <div class="rcbo-device" id="rcboDevice">

            <!-- BAGIAN KIRI: 2 KUTUB MCB -->
            <div class="mcb-section">
              <div class="mcb-top-block">
                <div class="mcb-top-pole">
                  <div class="screw-socket" data-terminal="1" title="Terminal 1 (fasa masuk)"><div class="screw-head"></div></div>
                  <span class="term-mark" style="top:7px">1</span>
                </div>
                <div class="mcb-top-pole">
                  <div class="screw-socket" data-terminal="3" title="Terminal 3 (netral masuk)"><div class="screw-head"></div></div>
                  <span class="term-mark" style="top:7px">3</span>
                </div>
              </div>

              <div class="mcb-front-body">
                <div class="mcb-pole-face">
                  <div class="red-stripe-left"></div>
                  <div class="brand-logo">HUYU</div>
                  <div class="model-code">EXB3LE-63</div>
                  <div class="rating-code">C16</div>
                  <div class="spec-lines">
                    230V~<br>
                    50/60Hz<br>
                    6000A<br>
                    IEC61009-1
                  </div>
                  <svg class="switch-symbol" viewBox="0 0 20 26" fill="none" stroke="currentColor" stroke-width="1.3">
                    <line x1="6" y1="2" x2="6" y2="8" />
                    <line x1="6" y1="8" x2="2" y2="17" />
                    <line x1="6" y1="18" x2="6" y2="24" />
                    <line x1="14" y1="4" x2="14" y2="9" />
                    <circle cx="14" cy="20" r="2.2" />
                  </svg>
                  <div class="status-window" id="ind1"></div>
                </div>

                <div class="mcb-pole-face">
                  <div class="red-stripe-right"></div>
                  <div class="status-window" id="ind2"></div>
                </div>

                <div class="toggle-recess-row" id="toggleLever" title="Klik untuk ON / OFF">
                  <div class="pole-slot">
                    <div class="red-drum"></div>
                  </div>
                  <div class="pole-slot">
                    <div class="red-drum"></div>
                  </div>
                  <div class="red-handle-bar"></div>
                </div>
              </div>

              <!-- Baut bawah kiri: sambungan internal pabrik unit MCB 2P ke
                   modul RCBO di kanan — BUKAN terminal kabel; arus beban
                   keluar lewat terminal 2 & 4 di blok bawah kanan. -->
              <div class="mcb-bottom-block">
                <div class="mcb-bottom-pole">
                  <div class="screw-socket"><div class="screw-head"></div></div>
                </div>
                <div class="mcb-bottom-pole">
                  <div class="screw-socket"><div class="screw-head"></div></div>
                </div>
              </div>

              <div class="mcb-foot-block"></div>
            </div>

            <!-- BAGIAN KANAN: MODUL DETEKSI ARUS BOCOR -->
            <div class="rcd-section">
              <div class="rcd-top-block">
                <div class="blank-cap">
                  <div class="blank-cap-inner"></div>
                </div>
              </div>

              <div class="rcd-front-body">
                <div class="buttons-row">
                  <div class="btn-col">
                    <button type="button" class="btn-reset" id="btnReset" title="Tombol Reset (R)">R</button>
                    <svg class="btn-arrow" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.4">
                      <path d="M8 1 L2 7 H5.5 V13 H10.5 V7 H14 Z" />
                    </svg>
                    <div class="btn-caption">Press before<br>closing</div>
                  </div>

                  <div class="btn-col">
                    <button type="button" class="btn-test" id="btnTest" title="Tombol Test (Uji Trip)"></button>
                    <svg class="btn-arrow" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.4">
                      <path d="M8 1 L2 7 H5.5 V13 H10.5 V7 H14 Z" />
                    </svg>
                    <div class="btn-caption">Test monthly</div>
                  </div>
                </div>

                <div class="schematic-box">
                  <svg width="102" height="58" viewBox="0 0 110 64" fill="none" stroke="#222" stroke-width="1.2">
                    <text x="8" y="9" font-size="7" fill="#222" stroke="none" font-weight="bold">1</text>
                    <text x="22" y="9" font-size="7" fill="#222" stroke="none" font-weight="bold">3</text>
                    <line x1="10" y1="11" x2="10" y2="20" />
                    <line x1="24" y1="11" x2="24" y2="20" />
                    <line x1="10" y1="20" x2="6" y2="29" />
                    <line x1="24" y1="20" x2="20" y2="29" />
                    <line x1="10" y1="30" x2="10" y2="54" />
                    <line x1="24" y1="30" x2="24" y2="54" />
                    <text x="8" y="62" font-size="7" fill="#222" stroke="none" font-weight="bold">2</text>
                    <text x="22" y="62" font-size="7" fill="#222" stroke="none" font-weight="bold">4</text>
                    <line x1="8" y1="25" x2="54" y2="25" stroke-dasharray="2.5 2" />
                    <rect x="54" y="21" width="10" height="8" />
                    <line x1="59" y1="14" x2="59" y2="21" />
                    <line x1="59" y1="29" x2="59" y2="38" />
                    <ellipse cx="17" cy="40" rx="11" ry="4" />
                    <line x1="28" y1="40" x2="48" y2="40" />
                    <rect x="48" y="34" width="22" height="12" />
                    <line x1="10" y1="33" x2="84" y2="33" />
                    <line x1="84" y1="33" x2="84" y2="38" />
                    <line x1="84" y1="38" x2="88" y2="44" />
                    <line x1="84" y1="45" x2="84" y2="50" />
                    <rect x="75" y="47" width="8" height="4" />
                    <line x1="75" y1="49" x2="24" y2="49" />
                    <text x="89" y="44" font-size="7" fill="#222" stroke="none" font-weight="bold">T</text>
                  </svg>
                </div>

                <div class="rcd-specs">
                  IΔn 30mA IΔno 15mA<br>
                  t ≤ 0.1s
                </div>
              </div>

              <!-- Terminal keluar ke beban: 2 (fasa) & 4 (netral) di kanan
                   label panah "Load end" — dari sini arus beban keluar dan
                   dibandingkan sensor bocor 30 mA (t <= 0.1s). -->
              <div class="rcd-bottom-block">
                <div class="screw-socket" data-terminal="2" title="Terminal 2 (fasa keluar ke beban)"><div class="screw-head"></div><span class="term-mark" style="bottom:-13px">2</span></div>
                <div class="screw-socket" data-terminal="4" title="Terminal 4 (netral keluar ke beban)"><div class="screw-head"></div><span class="term-mark" style="bottom:-13px">4</span></div>
              </div>

              <div class="rcd-foot-area">
                <div class="load-end-tab">
                  Load<br>end
                  <svg viewBox="0 0 14 14" fill="currentColor">
                    <path d="M5 1 H9 V7 H12.5 L7 13 L1.5 7 H5 Z" />
                  </svg>
                </div>
                <div class="pins-container">
                  <div class="bottom-pin pin-1"></div>
                  <div class="bottom-pin pin-2"></div>
                </div>
              </div>
            </div>

          </div>
        </div>`;
        this._applyScale();
    }
}

customElements.define('huyu-rcbo', HuyuRcbo);
