// <load-lamp> — diekstrak otomatis dari file demo "Lampu Beban"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <load-lamp>
         * Lampu pijar/LED sebagai beban rangkaian: X1 -> filamen -> X2.
         */
        class LoadLamp extends HTMLElement {
            static get observedAttributes() { return ['watt', 'lit', 'label', 'voltage', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._watt = Math.max(0, parseFloat(this.getAttribute('watt')) || 0);
                this._lit = this.getAttribute('lit') === 'true';
                this._label = this.getAttribute('label') || 'LAMPU';
                this._voltage = this.getAttribute('voltage') || '220V AC';
                this._width = this.getAttribute('width') || '130px';
            }

            connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'watt') { this._watt = Math.max(0, parseFloat(newValue) || 0); this.updateUI(); }
                else if (name === 'lit') { this._lit = newValue === 'true'; this.updateUI(); }
                else if (name === 'label') { this._label = newValue || ''; this.updateUI(); }
                else if (name === 'voltage') { this._voltage = newValue || ''; this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '130px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
            }

            get lit() { return this._lit; }
            set lit(val) {
                const next = Boolean(val);
                if (this._lit === next) return;
                this._lit = next;
                this.setAttribute('lit', next ? 'true' : 'false');
                this.updateUI();
                this.emitChange();
            }
            get watt() { return this._watt; }
            set watt(val) {
                const next = Math.max(0, parseFloat(val) || 0);
                if (this._watt === next) return;
                this._watt = next;
                this.setAttribute('watt', String(next));
                this.updateUI();
                this.emitChange();
            }
            get loadWatt() { return this._lit ? this._watt : 0; }
            get label() { return this._label; }
            get voltage() { return this._voltage; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('lamp-load-change', {
                    bubbles: true, composed: true,
                    detail: { id: this.id || null, type: 'LOAD-LAMP', label: this._label, lit: this._lit, watt: this._watt, voltage: this._voltage }
                }));
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const bulb = this.shadowRoot.querySelector('.bulb');
                const halo = this.shadowRoot.querySelector('.halo');
                const badge = this.shadowRoot.querySelector('.badge');
                const lab = this.shadowRoot.querySelector('.lamp-label');
                if (bulb) bulb.classList.toggle('lit', this._lit);
                if (halo) halo.classList.toggle('lit', this._lit);
                if (badge) badge.textContent = (this._watt % 1 === 0 ? this._watt.toFixed(0) : this._watt) + 'W';
                if (lab) lab.textContent = this._label;
            }

            setupEvents() {
                const bulb = this.shadowRoot.querySelector('.bulb-zone');
                // Sengaja TIDAK ada klik manual: lampu menyala hanya bila
                // dialiri arus (lit digerakkan solver). Klik hanya berhenti
                // menyebar agar tidak mengganggu drag komponen.
                if (bulb) bulb.addEventListener('click', (e) => { e.stopPropagation(); });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .holder {
                        position: relative; width: 58%; margin: 0 auto; box-sizing: border-box;
                        background: linear-gradient(180deg, #3a3f47, #23262c); border: 1.5px solid #111318; border-radius: 8px 8px 4px 4px;
                        padding: 7px 8px 9px; display: flex; justify-content: space-between;
                        box-shadow: 0 4px 8px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.18);
                    }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 2px; }
                    .term-screw {
                        width: 16px; height: 16px; border-radius: 50%;
                        background: radial-gradient(circle at 38% 35%, #e8ebef, #a7adb6 60%, #767d87);
                        border: 1.5px solid #5f666f; position: relative;
                    }
                    .term-screw::after { content: ''; position: absolute; left: 2px; right: 2px; top: 50%; height: 2px; margin-top: -1px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 700; color: #c9ced6; letter-spacing: .08em; }
                    .bulb-zone { position: relative; width: 86%; margin: 2px auto 0; cursor: default; }
                    .halo {
                        position: absolute; left: 50%; top: 46%; width: 150%; aspect-ratio: 1; transform: translate(-50%,-50%);
                        border-radius: 50%; opacity: 0; transition: opacity .15s ease; pointer-events: none;
                        background: radial-gradient(circle, rgba(255,196,64,.55) 0%, rgba(255,160,32,.22) 45%, rgba(255,160,32,0) 70%);
                    }
                    .halo.lit { opacity: 1; }
                    .bulb {
                        position: relative; width: 62%; aspect-ratio: 1; margin: 0 auto; border-radius: 50% 50% 48% 48%;
                        background: radial-gradient(circle at 38% 32%, #f2f4f6, #c9ced4 55%, #9aa1ab);
                        border: 1.5px solid #7d848f; box-shadow: inset 0 -6px 12px rgba(0,0,0,.18);
                        transition: background .15s ease, box-shadow .15s ease;
                    }
                    .bulb.lit {
                        background: radial-gradient(circle at 42% 38%, #fff6cf, #ffd964 48%, #ff9d1c 82%, #e07f08);
                        box-shadow: 0 0 22px rgba(255,183,32,.75), inset 0 -4px 10px rgba(190,110,0,.45);
                    }
                    .bulb::after {
                        content: ''; position: absolute; left: 50%; top: 16%; width: 26%; height: 34%;
                        transform: translateX(-50%); border-radius: 40%;
                        background: linear-gradient(180deg, rgba(90,90,90,.0), rgba(90,90,90,.55), rgba(90,90,90,0));
                    }
                    .badge {
                        width: fit-content; margin: 8px auto 0; padding: 2px 10px; border-radius: 999px;
                        background: #14161a; color: #ffb340; border: 1px solid #3a3f47;
                        font-size: 11px; font-weight: 800; letter-spacing: .06em;
                    }
                    .lamp-label { text-align: center; font-size: 10px; font-weight: 700; letter-spacing: .16em; color: #9aa3b2; margin-top: 5px; }
                </style>
                <div class="holder">
                    <div class="term"><div class="term-screw" data-terminal="X1" title="Terminal X1 (fasa masuk)"></div><span>X1</span></div>
                    <div class="term"><div class="term-screw" data-terminal="X2" title="Terminal X2 (netral keluar)"></div><span>X2</span></div>
                </div>
                <div class="bulb-zone" title="Lampu menyala hanya bila dialiri arus listrik">
                    <div class="halo"></div>
                    <div class="bulb"></div>
                </div>
                <div class="badge">60W</div>
                <div class="lamp-label"></div>`;
            }
        }

        customElements.define('load-lamp', LoadLamp);

        document.addEventListener('lamp-load-change', (e) => {
            console.log('Lampu Beban Status:', e.detail);
        });
    
