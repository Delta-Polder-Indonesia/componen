// <control-psu> — PSU kontrol DIN (tampilan adaptasi demo HTML pengguna
// "Power Supply Emico" S-48-12).
//
// Terminal: atas DC+ / DC- (output DC, blok biru), bawah L / N / PE
// (input AC, blok merah). Gerbang terisolasi AC->DC mengikuti state
// (adapter: gate-dc-plus L->DC+, gate-dc-minus N->DC-); PE adalah
// titik ground tanpa kontak internal.
//
// Klik pelat logam depan (.psu-switch) menyalakan/memadamkan PSU;
// klik sekrup terminal memutarnya 45° (perilaku demo).
// Atribut: state (on|off), in-voltage, out-voltage, width
// (px, tinggi menyusul rasio 152:468)
const PSU_STAGE_W = 152;
const PSU_STAGE_H = 468;
const PSU_TERMINALS = ['DC+', 'DC-', 'L', 'N', 'PE'];
const PSU_NATURAL_ANGLES = [15, -22, 35, -12, 24];

class ControlPsu extends HTMLElement {
    static get observedAttributes() { return ['state', 'in-voltage', 'out-voltage', 'width']; }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._state = this.getAttribute('state') === 'off' ? 'off' : 'on';
        this._inV = this.getAttribute('in-voltage') || '220V AC';
        this._outV = this.getAttribute('out-voltage') || '12V DC';
        this._width = this.getAttribute('width') || (PSU_STAGE_W + 'px');
        this._angles = PSU_NATURAL_ANGLES.slice();
        this._audioCtx = null;
    }

    connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'state') { this._state = newValue === 'off' ? 'off' : 'on'; this.updateUI(); }
        else if (name === 'in-voltage') { this._inV = newValue || ''; this.updateUI(); }
        else if (name === 'out-voltage') { this._outV = newValue || ''; this.updateUI(); }
        else if (name === 'width') {
            this._width = newValue || (PSU_STAGE_W + 'px');
            if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width;
            this._applyScale();
        }
    }

    get state() { return this._state; }
    set state(val) {
        const next = val === 'off' ? 'off' : 'on';
        if (this._state === next) return;
        this._state = next;
        this.setAttribute('state', next);
        this.updateUI();
        this.playClick();
        this.emitChange();
    }
    get isConducting() { return this._state === 'on'; } // gerbang AC->DC aktif
    get inVoltage() { return this._inV; }
    get outVoltage() { return this._outV; }

    toggle() { this.state = this._state === 'on' ? 'off' : 'on'; }

    emitChange() {
        this.dispatchEvent(new CustomEvent('psu-change', {
            bubbles: true, composed: true,
            detail: { id: this.id || null, type: 'CONTROL-PSU', state: this._state, isConducting: this.isConducting, inVoltage: this._inV, outVoltage: this._outV }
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
            osc.type = 'square'; osc.frequency.value = 1600;
            gain.gain.setValueAtTime(0.045, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(); osc.stop(ctx.currentTime + 0.06);
        } catch (e) { /* audio tidak tersedia */ }
    }

    updateUI() {
        if (!this.shadowRoot) return;
        const chassis = this.shadowRoot.querySelector('.psu-chassis');
        const led = this.shadowRoot.querySelector('.psu-led');
        const inLab = this.shadowRoot.querySelector('.in-label');
        const outLab = this.shadowRoot.querySelector('.out-label');
        if (chassis) chassis.classList.toggle('off', this._state === 'off');
        if (led) led.classList.toggle('on', this._state === 'on');
        if (inLab) inLab.textContent = this._inV;
        if (outLab) outLab.textContent = this._outV;
    }

    // Panggung digambar pada ukuran asli demo lalu diskalakan ke lebar atribut.
    _applyScale() {
        const w = parseFloat(this._width) || PSU_STAGE_W;
        const scale = w / PSU_STAGE_W;
        const stage = this.shadowRoot?.querySelector('.psu-stage');
        if (stage) stage.style.transform = `scale(${scale})`;
        const host = this.shadowRoot?.host;
        if (host) host.style.height = `${PSU_STAGE_H * scale}px`;
    }

    setupEvents() {
        const zone = this.shadowRoot.querySelector('.psu-switch');
        if (zone) zone.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
        this.shadowRoot.querySelectorAll('.screw-cup').forEach((cup) => {
            cup.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = PSU_TERMINALS.indexOf(cup.dataset.terminal);
                if (idx < 0) return;
                this._angles[idx] += 45;
                const screw = cup.querySelector('.screw');
                if (screw) screw.style.transform = `rotate(${this._angles[idx]}deg)`;
            });
        });
    }

    render() {
        const cup = (term, idx, title) =>
            `<div class="screw-cup" data-terminal="${term}" title="${title}"><div class="screw" style="transform: rotate(${this._angles[idx]}deg)"></div></div>`;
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
            .psu-stage {
                position: absolute;
                left: 0;
                top: 0;
                width: ${PSU_STAGE_W}px;
                height: ${PSU_STAGE_H}px;
                transform-origin: 0 0;
            }

            /* Rangka Samping Hitam (Side Rails) */
            .psu-chassis {
                position: relative;
                width: 152px;
                height: 468px;
                display: flex;
                flex-direction: column;
                align-items: center;
                filter: drop-shadow(0 14px 22px rgba(0, 0, 0, 0.42));
            }

            .psu-chassis.off .metal-cover { filter: brightness(0.72); }

            .side-rail {
                position: absolute;
                top: 4px;
                bottom: 4px;
                width: 11px;
                z-index: 1;
            }

            .side-rail.left {
                left: 0;
                background: linear-gradient(90deg, #151618 0%, #3b3e42 45%, #0c0d0e 100%);
                border-top-left-radius: 2px;
                border-bottom-left-radius: 2px;
            }

            .side-rail.right {
                right: 0;
                background: linear-gradient(90deg, #0c0d0e 0%, #3b3e42 55%, #151618 100%);
                border-top-right-radius: 2px;
                border-bottom-right-radius: 2px;
            }

            /* Area Terminal (Biru = Output DC di atas, Merah = Input AC di bawah) */
            .terminal-bay {
                position: relative;
                width: 132px;
                height: 76px;
                background: linear-gradient(180deg, #101215 0%, #1c1f24 100%);
                z-index: 2;
                display: flex;
                align-items: flex-end;
                justify-content: flex-start;
                padding: 0 6px;
            }

            .terminal-bay.bottom {
                align-items: flex-start;
                justify-content: center;
                height: 78px;
            }

            .terminal-block {
                position: relative;
                display: flex;
                height: 64px;
                border-radius: 2px;
                box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.5);
            }

            .terminal-block.blue {
                width: 88px;
                background: linear-gradient(180deg, #14499e 0%, #0d3578 100%);
                border: 1px solid #092454;
                margin-left: 4px;
            }

            .terminal-block.red {
                width: 122px;
                background: linear-gradient(180deg, #a81c22 0%, #7d1116 100%);
                border: 1px solid #57090d;
            }

            .term-cell {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                position: relative;
            }

            .terminal-block.blue .term-cell:not(:last-child) {
                border-right: 3px solid #1c62cc;
            }

            .terminal-block.red .term-cell:not(:last-child) {
                border-right: 3px solid #d12830;
            }

            /* Lubang Sekrup & Kepala Baut Logam */
            .screw-cup {
                width: 32px;
                height: 32px;
                border-radius: 50%;
                background: radial-gradient(circle at 40% 40%, #2a2d32, #0d0e10);
                box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.85);
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
            }

            .screw {
                width: 26px;
                height: 26px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 30%, #f4f5f7 0%, #b5b9bf 55%, #676b70 100%);
                border: 1px solid #494c50;
                position: relative;
                box-shadow: 0 2px 3px rgba(0, 0, 0, 0.75);
                transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
            }

            .screw::before,
            .screw::after {
                content: "";
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background-color: #2f3236;
                border-radius: 1px;
            }

            .screw::before { width: 15px; height: 3.5px; }
            .screw::after { width: 3.5px; height: 15px; }

            /* Tutup Plastik Transparan di Atas Blok Terminal */
            .plastic-cover {
                position: absolute;
                left: 4px;
                right: 4px;
                top: 5px;
                bottom: 5px;
                background: linear-gradient(
                    180deg,
                    rgba(255, 255, 255, 0.32) 0%,
                    rgba(255, 255, 255, 0.08) 45%,
                    rgba(255, 255, 255, 0.22) 100%
                );
                border: 1px solid rgba(255, 255, 255, 0.45);
                border-radius: 2px;
                box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35);
                pointer-events: none;
            }

            /* Pelat Penutup Depan Abu-abu Logam (Main Metal Cover) */
            .metal-cover {
                position: relative;
                width: 138px;
                height: 306px;
                background: linear-gradient(
                    90deg,
                    #8e9196 0%,
                    #a7aaaf 10%,
                    #9fa2a7 50%,
                    #a6a9ae 90%,
                    #878a8f 100%
                );
                border-top: 1px solid #c8cbd0;
                border-bottom: 1px solid #6b6e73;
                box-shadow:
                    0 4px 8px rgba(0, 0, 0, 0.35),
                    0 -3px 6px rgba(0, 0, 0, 0.25),
                    inset 0 1px 0 rgba(255, 255, 255, 0.5);
                z-index: 3;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                padding: 10px 10px 8px 10px;
                cursor: pointer;
            }

            /* Lingkaran Emboss V+ dan V- di Kiri Atas (+ LED status PSU) */
            .emboss-row-top {
                display: flex;
                align-items: center;
                gap: 10px;
                padding-left: 6px;
            }

            .emboss-circle {
                width: 30px;
                height: 30px;
                border-radius: 50%;
                border: 1.5px solid rgba(75, 78, 82, 0.55);
                box-shadow:
                    inset 1px 1px 1px rgba(255, 255, 255, 0.38),
                    1px 1px 1px rgba(255, 255, 255, 0.32);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 13px;
                font-weight: 700;
                color: rgba(65, 68, 72, 0.72);
                text-shadow: 0 1px 0 rgba(255, 255, 255, 0.45);
                letter-spacing: -0.5px;
            }

            .psu-led {
                margin-left: auto;
                width: 13px;
                height: 13px;
                border-radius: 50%;
                background: #3a3f47;
                border: 1.5px solid #101216;
            }

            .psu-led.on {
                background: radial-gradient(circle at 38% 35%, #b6ffd2, #22c55e 65%, #15803d);
                box-shadow: 0 0 9px rgba(34,197,94,.8);
            }

            /* Baris 3 Lubang Ventilasi Heksagonal */
            .hex-row {
                display: flex;
                justify-content: center;
                gap: 12px;
                margin: 2px 0;
            }

            .hex-hole {
                width: 19px;
                height: 21px;
                background: radial-gradient(circle at 45% 45%, #181a1d 0%, #070809 100%);
                clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
                box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.95);
            }

            /* Bingkai Label Spesifikasi Tengah (Emico CE) */
            .spec-plate {
                width: 100%;
                height: 92px;
                border: 1px solid rgba(255, 255, 255, 0.32);
                border-radius: 6px;
                box-shadow:
                    inset 0 1px 2px rgba(0, 0, 0, 0.2),
                    0 1px 0 rgba(255, 255, 255, 0.28);
                padding: 8px 7px;
                display: flex;
                align-items: center;
                gap: 7px;
                color: rgba(242, 244, 247, 0.85);
                text-shadow: 0 1px 1px rgba(70, 72, 76, 0.55);
            }

            .ce-mark {
                font-size: 21px;
                font-weight: 700;
                letter-spacing: -1.5px;
                line-height: 1;
                flex-shrink: 0;
                padding-left: 1px;
            }

            .spec-details {
                display: flex;
                flex-direction: column;
                gap: 2.5px;
                font-size: 6.4px;
                line-height: 1.25;
                letter-spacing: 0.1px;
                font-weight: 600;
            }

            .brand-name {
                font-family: Georgia, "Times New Roman", serif;
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 0.6px;
                margin-bottom: 1px;
                color: rgba(248, 250, 252, 0.9);
            }

            /* Lingkaran Emboss L, N, Ground di Bawah Pelat Logam */
            .emboss-row-bottom {
                display: flex;
                justify-content: space-between;
                padding: 0 4px;
            }

            .ground-svg {
                width: 15px;
                height: 15px;
                stroke: rgba(65, 68, 72, 0.72);
                stroke-width: 1.6;
                fill: none;
            }
        </style>
        <div class="psu-stage">
          <div class="psu-chassis">
            <div class="side-rail left"></div>
            <div class="side-rail right"></div>

            <!-- Terminal Atas (Output DC: V+, V-) -->
            <div class="terminal-bay top">
              <div class="terminal-block blue">
                <div class="term-cell">${cup('DC+', 0, 'Terminal DC+ / V+ (Klik untuk memutar sekrup) — keluar (+12V)')}</div>
                <div class="term-cell">${cup('DC-', 1, 'Terminal DC- / V- (Klik untuk memutar sekrup)')}</div>
                <div class="plastic-cover"></div>
              </div>
            </div>

            <!-- Pelat Penutup Depan Abu-abu (klik = on/off PSU) -->
            <div class="metal-cover psu-switch" title="Klik: on/off (simulasi saklar internal)">
              <div class="emboss-row-top">
                <div class="emboss-circle">V+</div>
                <div class="emboss-circle">V-</div>
                <div class="psu-led"></div>
              </div>

              <div class="hex-row">
                <div class="hex-hole"></div>
                <div class="hex-hole"></div>
                <div class="hex-hole"></div>
              </div>

              <div class="spec-plate">
                <div class="ce-mark">CE</div>
                <div class="spec-details">
                  <div class="brand-name">Emico</div>
                  <div>MODEL : S-48-12</div>
                  <div>AC INPUT: <span class="in-label"></span></div>
                  <div>DC OUTPUT: <span class="out-label"></span></div>
                  <div>MADE IN CHINA 2024/03</div>
                </div>
              </div>

              <div class="hex-row">
                <div class="hex-hole"></div>
                <div class="hex-hole"></div>
                <div class="hex-hole"></div>
              </div>

              <div class="emboss-row-bottom">
                <div class="emboss-circle">L</div>
                <div class="emboss-circle">N</div>
                <div class="emboss-circle" aria-label="Ground">
                  <svg class="ground-svg" viewBox="0 0 20 20">
                    <line x1="10" y1="3" x2="10" y2="11" />
                    <line x1="4" y1="11" x2="16" y2="11" />
                    <line x1="6.5" y1="14" x2="13.5" y2="14" />
                    <line x1="8.5" y1="17" x2="11.5" y2="17" />
                  </svg>
                </div>
              </div>
            </div>

            <!-- Terminal Bawah (Input AC: L, N, Ground) -->
            <div class="terminal-bay bottom">
              <div class="terminal-block red">
                <div class="term-cell">${cup('L', 2, 'Terminal L / Line (Klik untuk memutar sekrup) — masuk AC')}</div>
                <div class="term-cell">${cup('N', 3, 'Terminal N / Netral (Klik untuk memutar sekrup) — masuk AC')}</div>
                <div class="term-cell">${cup('PE', 4, 'Terminal Ground / PE (Klik untuk memutar sekrup)')}</div>
                <div class="plastic-cover"></div>
              </div>
            </div>
          </div>
        </div>`;
        this._applyScale();
    }
}

customElements.define('control-psu', ControlPsu);
