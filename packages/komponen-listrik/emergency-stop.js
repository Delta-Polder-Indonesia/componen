// <emergency-stop> — diekstrak otomatis dari file demo "E-Stop"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <emergency-stop>
         * Tombol darurat jamur latching dengan kontak NC (utama) + NO (bantu).
         */
        class EmergencyStop extends HTMLElement {
            static get observedAttributes() { return ['label', 'pressed', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._label = this.getAttribute('label') || 'E-STOP';
                this._pressed = this.getAttribute('pressed') === 'true';
                this._width = this.getAttribute('width') || '150px';
                this._audioCtx = null;
            }

            connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'label') { this._label = newValue || ''; this.updateUI(); }
                else if (name === 'pressed') { this._pressed = newValue === 'true'; this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '150px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
            }

            get pressed() { return this._pressed; }
            set pressed(val) {
                const next = Boolean(val);
                if (this._pressed === next) return;
                this._pressed = next;
                this.setAttribute('pressed', next ? 'true' : 'false');
                this.updateUI();
                this.playClick();
                this.emitChange();
            }
            get isPressed() { return this._pressed; }
            get isNcClosed() { return !this._pressed; }  // NC 11-12 tertutup saat tidak ditekan
            get isNoClosed() { return this._pressed; }   // NO 13-14 tertutup saat ditekan
            get label() { return this._label; }

            toggle() { this.pressed = !this._pressed; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('estop-change', {
                    bubbles: true, composed: true,
                    detail: { id: this.id || null, type: 'E-STOP', label: this._label, isPressed: this._pressed, ncClosed: this.isNcClosed, noClosed: this.isNoClosed }
                }));
            }

            playClick() {
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (!AudioCtx) return;
                    if (!this._audioCtx) this._audioCtx = new AudioCtx();
                    const ctx = this._audioCtx;
                    const osc = ctx.createOscillator(); const gain = ctx.createGain();
                    osc.type = 'square'; osc.frequency.value = this._pressed ? 900 : 1500;
                    gain.gain.setValueAtTime(0.06, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.start(); osc.stop(ctx.currentTime + 0.08);
                } catch (e) { /* audio tidak tersedia */ }
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const head = this.shadowRoot.querySelector('.estop-head');
                const lab = this.shadowRoot.querySelector('.estop-label');
                if (head) head.classList.toggle('pressed', this._pressed);
                if (lab) lab.textContent = this._label;
            }

            setupEvents() {
                const mush = this.shadowRoot.querySelector('.mushroom');
                if (mush) mush.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .estop-head { display: flex; flex-direction: column; align-items: center; }
                    .collar {
                        width: 76%; aspect-ratio: 1; border-radius: 50%; position: relative;
                        background: radial-gradient(circle at 38% 32%, #ffe45e, #f5b90d 55%, #c98f04);
                        border: 2px solid #8a6508; box-shadow: 0 8px 16px rgba(0,0,0,.5);
                        display: grid; place-items: center;
                    }
                    .mushroom {
                        width: 62%; aspect-ratio: 1; border-radius: 50%; cursor: pointer;
                        background: radial-gradient(circle at 36% 30%, #ff8a75, #e5321c 55%, #a31d0e);
                        border: 2px solid #6d1308;
                        box-shadow: 0 6px 0 #6d1308, 0 12px 18px rgba(0,0,0,.5), inset 0 3px 6px rgba(255,255,255,.35);
                        transition: transform .08s ease, box-shadow .08s ease;
                    }
                    .estop-head.pressed .mushroom {
                        transform: translateY(5px) scale(.96);
                        box-shadow: 0 1px 0 #6d1308, 0 5px 10px rgba(0,0,0,.55), inset 0 3px 8px rgba(0,0,0,.35);
                        background: radial-gradient(circle at 40% 34%, #e06a55, #c02615 60%, #7e150a);
                    }
                    .estop-label {
                        margin-top: 9px; padding: 3px 14px; border-radius: 4px; background: #f5b90d; color: #33240a;
                        border: 1.5px solid #8a6508; font-size: 11px; font-weight: 900; letter-spacing: .14em;
                        box-shadow: 0 2px 4px rgba(0,0,0,.35);
                    }
                    .terms { display: flex; justify-content: space-between; width: 92%; margin-top: 10px; }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 1px; }
                    .term-screw {
                        width: 17px; height: 17px; border-radius: 50%; position: relative;
                        background: radial-gradient(circle at 38% 35%, #e8ebef, #a7adb6 60%, #767d87);
                        border: 1.5px solid #5f666f;
                    }
                    .term-screw::after { content: ''; position: absolute; left: 2px; right: 2px; top: 50%; height: 2px; margin-top: -1px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 800; color: #9aa3b2; letter-spacing: .04em; }
                    .term span.nc { color: #ff9d8a; } .term span.no { color: #7ddba3; }
                </style>
                <div class="estop-head ${this._pressed ? 'pressed' : ''}">
                    <div class="collar"><div class="mushroom" title="Klik: tekan/lock atau lepas (twist-release)"></div></div>
                    <div class="estop-label"></div>
                    <div class="terms">
                        <div class="term"><div class="term-screw" data-terminal="11" title="Terminal 11 (NC masuk)"></div><span class="nc">11</span></div>
                        <div class="term"><div class="term-screw" data-terminal="12" title="Terminal 12 (NC keluar)"></div><span class="nc">12</span></div>
                        <div class="term"><div class="term-screw" data-terminal="13" title="Terminal 13 (NO masuk)"></div><span class="no">13</span></div>
                        <div class="term"><div class="term-screw" data-terminal="14" title="Terminal 14 (NO keluar)"></div><span class="no">14</span></div>
                    </div>
                </div>`;
            }
        }

        customElements.define('emergency-stop', EmergencyStop);

        document.addEventListener('estop-change', (e) => {
            console.log('E-Stop Status:', e.detail);
        });
    
