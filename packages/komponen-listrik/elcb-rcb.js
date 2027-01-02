// <elcb-rcb> — diekstrak otomatis dari file demo "ELCB"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <elcb-rcb>
         * ELCB/RCD 2-kutub: kontak daya in-L->out-L dan in-N->out-N mengikuti satu state.
         */
        class ElcbRcb extends HTMLElement {
            static get observedAttributes() { return ['state', 'sensitivity-ma', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                const s = this.getAttribute('state');
                this._state = ['on', 'off', 'trip'].includes(s) ? s : 'on';
                this._sensMA = Math.max(1, parseFloat(this.getAttribute('sensitivity-ma')) || 30);
                this._width = this.getAttribute('width') || '170px';
                this._audioCtx = null;
            }

            connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'state') { this._state = ['on', 'off', 'trip'].includes(newValue) ? newValue : 'off'; this.updateUI(); }
                else if (name === 'sensitivity-ma') { this._sensMA = Math.max(1, parseFloat(newValue) || 30); this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '170px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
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
            get sensitivityMA() { return this._sensMA; }

            toggle() { this.state = this._state === 'on' ? 'off' : 'on'; } // off->on, trip->on (reset)
            trip() { if (this._state !== 'trip') this.state = 'trip'; }
            reset() { if (this._state !== 'on') this.state = 'on'; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('elcb-change', {
                    bubbles: true, composed: true,
                    detail: { id: this.id || null, type: 'ELCB', state: this._state, isConducting: this.isConducting, isTripped: this.isTripped, sensitivityMA: this._sensMA }
                }));
            }

            playClick() {
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (!AudioCtx) return;
                    if (!this._audioCtx) this._audioCtx = new AudioCtx();
                    const ctx = this._audioCtx;
                    const osc = ctx.createOscillator(); const gain = ctx.createGain();
                    osc.type = 'square'; osc.frequency.value = 1400;
                    gain.gain.setValueAtTime(0.06, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.start(); osc.stop(ctx.currentTime + 0.07);
                } catch (e) { /* audio tidak tersedia */ }
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const body = this.shadowRoot.querySelector('.elcb-body');
                const win = this.shadowRoot.querySelector('.state-window');
                const sens = this.shadowRoot.querySelector('.sens-text');
                if (body) body.dataset.state = this._state;
                if (win) {
                    win.textContent = this._state.toUpperCase();
                    win.className = 'state-window st-' + this._state;
                }
                if (sens) sens.textContent = (this._sensMA % 1 === 0 ? this._sensMA.toFixed(0) : this._sensMA) + ' mA';
            }

            setupEvents() {
                const handle = this.shadowRoot.querySelector('.handle');
                if (handle) handle.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
                const testBtn = this.shadowRoot.querySelector('.test-btn');
                if (testBtn) testBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this._state === 'on') this.trip();
                });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .elcb-body {
                        width: 100%; box-sizing: border-box; border-radius: 7px; padding: 8px 10px;
                        background: linear-gradient(180deg, #e7e9ed, #c9ced5 55%, #aab0b9);
                        border: 1.5px solid #5f666f; box-shadow: 0 10px 22px rgba(0,0,0,.5), inset 0 1px 0 #fff;
                    }
                    .term-row { display: flex; justify-content: space-between; padding: 0 4px; }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 1px; }
                    .term-screw {
                        width: 22px; height: 22px; border-radius: 5px; position: relative;
                        background: radial-gradient(circle at 38% 35%, #f0f2f5, #b4bac2 60%, #828a94);
                        border: 1.5px solid #5f666f; box-shadow: inset 0 1px 2px rgba(255,255,255,.85);
                    }
                    .term-screw::after { content: ''; position: absolute; left: 3px; right: 3px; top: 50%; height: 2.5px; margin-top: -1.25px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 800; color: #4c525b; letter-spacing: .04em; }
                    .mid { display: flex; align-items: flex-start; gap: 10px; margin-top: 8px; }
                    .handle-zone { flex: 0 0 44%; display: flex; flex-direction: column; align-items: center; gap: 5px; }
                    .handle {
                        width: 62%; height: 46px; border-radius: 6px; cursor: pointer; position: relative;
                        background: linear-gradient(180deg, #4a5058, #2e3238); border: 1.5px solid #191c20;
                        box-shadow: 0 3px 6px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.25);
                        transition: transform .09s ease;
                    }
                    .handle::after {
                        content: ''; position: absolute; left: 50%; top: 50%; width: 55%; height: 7px; border-radius: 3px;
                        transform: translate(-50%,-50%); background: linear-gradient(180deg, #f4f5f7, #c3c8d0);
                    }
                    .elcb-body[data-state="on"] .handle { transform: translateY(-5px); }
                    .elcb-body[data-state="off"] .handle, .elcb-body[data-state="trip"] .handle { transform: translateY(5px); }
                    .elcb-body[data-state="trip"] .handle { background: linear-gradient(180deg, #8a3324, #5f1f16); }
                    .side { flex: 1; display: flex; flex-direction: column; gap: 6px; }
                    .state-window {
                        text-align: center; padding: 4px 2px; border-radius: 4px; font-size: 12px; font-weight: 900; letter-spacing: .12em;
                        border: 1.5px solid #3c424a; background: #20242a; color: #9aa3b2;
                    }
                    .state-window.st-on { background: #123d21; color: #4ce38a; border-color: #1d5c34; }
                    .state-window.st-off { background: #2b2f36; color: #9aa3b2; }
                    .state-window.st-trip { background: #4a1408; color: #ff8a70; border-color: #7a2a16; }
                    .test-btn {
                        align-self: flex-end; width: 34px; height: 26px; border-radius: 5px; cursor: pointer;
                        background: linear-gradient(180deg, #ffd23c, #e6a817); border: 1.5px solid #8a6508;
                        color: #4a3200; font-size: 12px; font-weight: 900; line-height: 23px; text-align: center;
                        box-shadow: 0 2px 4px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.6);
                    }
                    .test-btn:active { transform: translateY(1px); }
                    .meta { display: flex; justify-content: space-between; align-items: baseline; margin-top: 2px; }
                    .brand { font-size: 10px; font-weight: 900; letter-spacing: .18em; color: #3c424a; }
                    .sens-text { font-size: 11px; font-weight: 800; color: #b3402a; }
                    .foot { margin-top: 7px; }
                </style>
                <div class="elcb-body" data-state="${this._state}">
                    <div class="term-row">
                        <div class="term"><div class="term-screw" data-terminal="in-L" title="Terminal in-L (fasa dari sumber)"></div><span>in-L</span></div>
                        <div class="term"><div class="term-screw" data-terminal="in-N" title="Terminal in-N (netral dari sumber)"></div><span>in-N</span></div>
                    </div>
                    <div class="mid">
                        <div class="handle-zone">
                            <div class="handle" title="Klik untuk on/off/reset"></div>
                            <div class="test-btn" title="TEST: simulasikan arus bocor">T</div>
                        </div>
                        <div class="side">
                            <div class="state-window st-${this._state}">${this._state.toUpperCase()}</div>
                            <div class="meta"><span class="brand">ELCB</span><span class="sens-text"></span></div>
                        </div>
                    </div>
                    <div class="term-row foot">
                        <div class="term"><div class="term-screw" data-terminal="out-L" title="Terminal out-L (fasa ke beban)"></div><span>out-L</span></div>
                        <div class="term"><div class="term-screw" data-terminal="out-N" title="Terminal out-N (netral ke beban)"></div><span>out-N</span></div>
                    </div>
                </div>`;
            }
        }

        customElements.define('elcb-rcb', ElcbRcb);

        document.addEventListener('elcb-change', (e) => {
            console.log('ELCB Status:', e.detail);
        });
    
