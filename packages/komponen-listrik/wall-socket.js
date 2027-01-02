// <wall-socket> — diekstrak otomatis dari file demo "Stopkontak"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <wall-socket>
         * Stopkontak dinding 1-fasa dengan terminal L / N / PE.
         */
        class WallSocket extends HTMLElement {
            static get observedAttributes() { return ['label', 'load-watt', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._label = this.getAttribute('label') || 'STOPKONTAK';
                this._loadWatt = Math.max(0, parseFloat(this.getAttribute('load-watt')) || 0);
                this._width = this.getAttribute('width') || '150px';
            }

            connectedCallback() { this.render(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'label') { this._label = newValue || ''; this.updateUI(); }
                else if (name === 'load-watt') { this._loadWatt = Math.max(0, parseFloat(newValue) || 0); this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '150px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
            }

            get loadWatt() { return this._loadWatt; }
            set loadWatt(val) {
                const next = Math.max(0, parseFloat(val) || 0);
                if (this._loadWatt === next) return;
                this._loadWatt = next;
                this.setAttribute('load-watt', String(next));
                this.updateUI();
                this.emitChange();
            }
            get label() { return this._label; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('socket-change', {
                    bubbles: true, composed: true,
                    detail: { id: this.id || null, type: 'SOCKET', label: this._label, loadWatt: this._loadWatt }
                }));
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const lab = this.shadowRoot.querySelector('.sk-label');
                const badge = this.shadowRoot.querySelector('.sk-badge');
                if (lab) lab.textContent = this._label;
                if (badge) badge.textContent = this._loadWatt > 0
                    ? (this._loadWatt % 1 === 0 ? this._loadWatt.toFixed(0) : this._loadWatt) + 'W tercolok'
                    : 'kosong';
                if (badge) badge.classList.toggle('loaded', this._loadWatt > 0);
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .plate {
                        position: relative; width: 100%; box-sizing: border-box; border-radius: 14px; padding: 14px 12px 9px;
                        background: linear-gradient(160deg, #fdfdfd, #e9ebef 55%, #d3d7de);
                        border: 1.5px solid #9aa1ab; box-shadow: 0 8px 18px rgba(0,0,0,.45), inset 0 1px 0 #fff;
                    }
                    .screw-dec { position: absolute; width: 9px; height: 9px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #cfd3da, #8b929c); border: 1px solid #6f767f; }
                    .screw-dec.tl { top: 6px; left: 6px; } .screw-dec.br { bottom: 6px; right: 6px; }
                    .face {
                        width: 62%; aspect-ratio: 1; margin: 2px auto 8px; border-radius: 50%;
                        background: radial-gradient(circle at 42% 38%, #ffffff, #e3e6eb 70%, #c9ced5);
                        border: 1.5px solid #a7adb6; box-shadow: inset 0 2px 6px rgba(0,0,0,.16);
                        position: relative;
                    }
                    .slot-v {
                        position: absolute; top: 26%; width: 8%; height: 30%; border-radius: 4px;
                        background: #2b2f36; box-shadow: inset 0 2px 3px #000;
                    }
                    .slot-v.l { left: 34%; } .slot-v.r { right: 34%; }
                    .slot-gnd {
                        position: absolute; left: 50%; bottom: 20%; width: 12%; aspect-ratio: 1; transform: translateX(-50%);
                        border-radius: 50%; background: #2b2f36; box-shadow: inset 0 2px 3px #000;
                    }
                    .sk-badge {
                        width: fit-content; margin: 0 auto; padding: 2px 10px; border-radius: 999px;
                        background: #14161a; color: #9aa3b2; border: 1px solid #3a3f47;
                        font-size: 10px; font-weight: 700; letter-spacing: .05em;
                    }
                    .sk-badge.loaded { color: #ffb340; }
                    .sk-label { text-align: center; font-size: 10px; font-weight: 700; letter-spacing: .14em; color: #5b626d; margin: 5px 0 7px; }
                    .terms { display: flex; justify-content: space-between; padding: 0 4px; }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 2px; }
                    .term-screw {
                        width: 17px; height: 17px; border-radius: 50%;
                        background: radial-gradient(circle at 38% 35%, #e8ebef, #a7adb6 60%, #767d87);
                        border: 1.5px solid #5f666f; position: relative;
                    }
                    .term-screw::after { content: ''; position: absolute; left: 2px; right: 2px; top: 50%; height: 2px; margin-top: -1px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 700; color: #5b626d; letter-spacing: .08em; }
                </style>
                <div class="plate">
                    <div class="screw-dec tl"></div><div class="screw-dec br"></div>
                    <div class="face">
                        <div class="slot-v l"></div><div class="slot-v r"></div><div class="slot-gnd"></div>
                    </div>
                    <div class="sk-badge">kosong</div>
                    <div class="sk-label"></div>
                    <div class="terms">
                        <div class="term"><div class="term-screw" data-terminal="L" title="Terminal L (fasa)"></div><span>L</span></div>
                        <div class="term"><div class="term-screw" data-terminal="PE" title="Terminal PE (arde)"></div><span>PE</span></div>
                        <div class="term"><div class="term-screw" data-terminal="N" title="Terminal N (netral)"></div><span>N</span></div>
                    </div>
                </div>`;
            }
        }

        customElements.define('wall-socket', WallSocket);

        document.addEventListener('socket-change', (e) => {
            console.log('Stopkontak Status:', e.detail);
        });
    
