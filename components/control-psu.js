// <control-psu> — diekstrak otomatis dari file demo "PSU Kontrol DC"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <control-psu>
         * Catu daya kontrol DIN: input AC L/N di atas, output DC DC+/DC- di bawah.
         */
        class ControlPsu extends HTMLElement {
            static get observedAttributes() { return ['state', 'in-voltage', 'out-voltage', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') === 'off' ? 'off' : 'on';
                this._inV = this.getAttribute('in-voltage') || '220V AC';
                this._outV = this.getAttribute('out-voltage') || '12V DC';
                this._width = this.getAttribute('width') || '190px';
                this._audioCtx = null;
            }

            connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'state') { this._state = newValue === 'off' ? 'off' : 'on'; this.updateUI(); }
                else if (name === 'in-voltage') { this._inV = newValue || ''; this.updateUI(); }
                else if (name === 'out-voltage') { this._outV = newValue || ''; this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '190px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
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
                const box = this.shadowRoot.querySelector('.psu-box');
                const led = this.shadowRoot.querySelector('.psu-led');
                const inLab = this.shadowRoot.querySelector('.in-label');
                const outLab = this.shadowRoot.querySelector('.out-label');
                if (box) box.classList.toggle('off', this._state === 'off');
                if (led) led.classList.toggle('on', this._state === 'on');
                if (inLab) inLab.textContent = this._inV;
                if (outLab) outLab.textContent = this._outV;
            }

            setupEvents() {
                const zone = this.shadowRoot.querySelector('.psu-switch');
                if (zone) zone.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .psu-box {
                        width: 100%; box-sizing: border-box; border-radius: 8px; padding: 9px 11px 10px;
                        background: linear-gradient(180deg, #454b54, #2c3037 55%, #22262d);
                        border: 1.5px solid #14171b; box-shadow: 0 10px 22px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.16);
                        color: #cfd5df;
                    }
                    .psu-box.off { opacity: .72; }
                    .term-row { display: flex; justify-content: space-between; padding: 0 4px; }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 1px; }
                    .term-screw {
                        width: 21px; height: 21px; border-radius: 5px; position: relative;
                        background: radial-gradient(circle at 38% 35%, #f0f2f5, #b4bac2 60%, #828a94);
                        border: 1.5px solid #101216; box-shadow: inset 0 1px 2px rgba(255,255,255,.85);
                    }
                    .term-screw::after { content: ''; position: absolute; left: 3px; right: 3px; top: 50%; height: 2.5px; margin-top: -1.25px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 800; letter-spacing: .04em; }
                    .term.ac span { color: #ffd23c; } .term.dc span { color: #7ddba3; }
                    .mid { display: flex; align-items: center; gap: 10px; margin: 9px 2px; }
                    .vents { flex: 0 0 34%; display: grid; gap: 4px; }
                    .vents i { display: block; height: 5px; border-radius: 2px; background: #14171b; box-shadow: inset 0 1px 2px #000, 0 1px 0 rgba(255,255,255,.12); }
                    .psu-switch { flex: 1; display: flex; flex-direction: column; gap: 5px; cursor: pointer; }
                    .psu-ledrow { display: flex; align-items: center; gap: 7px; }
                    .psu-led { width: 13px; height: 13px; border-radius: 50%; background: #3a3f47; border: 1.5px solid #101216; }
                    .psu-led.on { background: radial-gradient(circle at 38% 35%, #b6ffd2, #22c55e 65%, #15803d); box-shadow: 0 0 9px rgba(34,197,94,.8); }
                    .psu-label { font-size: 11px; font-weight: 900; letter-spacing: .16em; color: #e8eaee; }
                    .in-label, .out-label { font-size: 10px; font-weight: 800; letter-spacing: .08em; }
                    .in-label { color: #ffd23c; } .out-label { color: #7ddba3; }
                    .vlabel { display: flex; justify-content: space-between; margin-top: 3px; }
                </style>
                <div class="psu-box">
                    <div class="term-row">
                        <div class="term ac"><div class="term-screw" data-terminal="L" title="AC in: L (fasa)"></div><span>L</span></div>
                        <div class="term ac"><div class="term-screw" data-terminal="N" title="AC in: N (netral)"></div><span>N</span></div>
                    </div>
                    <div class="mid">
                        <div class="vents"><i></i><i></i><i></i><i></i></div>
                        <div class="psu-switch" title="Klik: on/off (simulasi saklar internal)">
                            <div class="psu-ledrow"><div class="psu-led"></div><span class="psu-label">PSU</span></div>
                            <div class="vlabel"><span class="in-label"></span><span class="out-label"></span></div>
                        </div>
                    </div>
                    <div class="term-row">
                        <div class="term dc"><div class="term-screw" data-terminal="DC+" title="DC out: (+)"></div><span>DC+</span></div>
                        <div class="term dc"><div class="term-screw" data-terminal="DC-" title="DC out: (-)"></div><span>DC−</span></div>
                    </div>
                </div>`;
            }
        }

        customElements.define('control-psu', ControlPsu);

        document.addEventListener('psu-change', (e) => {
            console.log('PSU Kontrol Status:', e.detail);
        });
    
