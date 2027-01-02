// <wall-toggle-switch> — Saklar Tunggal in-wall.
// Terminal tercetak di bodi: L (masuk, dari sumber/fasa) dan L1 (keluar,
// ke beban). Sifatnya hanya memutus/menyambung aliran pada jalur fasa
// itu (satu kutub) — bukan sumber tegangan dan tidak menyambung netral.
// Penanda status fisik di bodi: jendela LED + teks ON hijau / OFF merah.
        /**
         * Definisi Custom Web Component: <wall-toggle-switch>
         * Saklar tunggal in-wall: satu pasang kontak daya L -> L1.
         */
        class WallToggleSwitch extends HTMLElement {
            static get observedAttributes() { return ['state', 'label', 'width']; }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') === 'on' ? 'on' : 'off';
                this._label = this.getAttribute('label') || 'SAKLAR';
                this._width = this.getAttribute('width') || '120px';
                this._audioCtx = null;
            }

            connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'state') { this._state = newValue === 'on' ? 'on' : 'off'; this.updateUI(); }
                else if (name === 'label') { this._label = newValue || ''; this.updateUI(); }
                else if (name === 'width') { this._width = newValue || '120px'; if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width; }
            }

            get state() { return this._state; }
            set state(val) {
                const next = val === 'on' ? 'on' : 'off';
                if (this._state === next) return;
                this._state = next;
                this.setAttribute('state', next);
                this.updateUI();
                this.playClick();
                this.emitChange();
            }
            get isConducting() { return this._state === 'on'; } // kontak L-L1 tertutup (fasa tersambung ke beban)
            get label() { return this._label; }

            toggle() { this.state = this._state === 'on' ? 'off' : 'on'; }

            emitChange() {
                this.dispatchEvent(new CustomEvent('switch-change', {
                    bubbles: true, composed: true,
                    detail: { id: this.id || null, type: 'WALL-SWITCH', state: this._state, isConducting: this.isConducting, label: this._label }
                }));
            }

            playClick() {
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (!AudioCtx) return;
                    if (!this._audioCtx) this._audioCtx = new AudioCtx();
                    const ctx = this._audioCtx;
                    const osc = ctx.createOscillator(); const gain = ctx.createGain();
                    osc.type = 'square'; osc.frequency.value = 1900;
                    gain.gain.setValueAtTime(0.05, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.start(); osc.stop(ctx.currentTime + 0.05);
                } catch (e) { /* audio tidak tersedia */ }
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const rocker = this.shadowRoot.querySelector('.rocker');
                const plate = this.shadowRoot.querySelector('.plate');
                const lab = this.shadowRoot.querySelector('.ws-label');
                const status = this.shadowRoot.querySelector('.ws-status');
                const statusText = this.shadowRoot.querySelector('.ws-state');
                if (rocker) rocker.classList.toggle('on', this._state === 'on');
                if (plate) plate.classList.toggle('on', this._state === 'on');
                if (lab) lab.textContent = this._label;
                // Penanda fisik ON (hijau) / OFF (merah) di bodi mengikuti state.
                if (status) status.classList.toggle('on', this._state === 'on');
                if (statusText) statusText.textContent = this._state === 'on' ? 'ON' : 'OFF';
            }

            setupEvents() {
                const rocker = this.shadowRoot.querySelector('.rocker');
                if (rocker) rocker.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
                const plate = this.shadowRoot.querySelector('.plate');
                if (plate) plate.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host { display: inline-block; width: ${this._width}; user-select: none; -webkit-user-select: none; font-family: Arial, Helvetica, sans-serif; }
                    .plate {
                        position: relative; width: 100%; box-sizing: border-box; border-radius: 12px; padding: 10px 10px 8px;
                        background: linear-gradient(160deg, #fdfdfd, #e8eaee 55%, #d5d9df);
                        border: 1.5px solid #9aa1ab; box-shadow: 0 8px 18px rgba(0,0,0,.45), inset 0 1px 0 #fff;
                    }
                    .screw-dec { position: absolute; width: 9px; height: 9px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #cfd3da, #8b929c); border: 1px solid #6f767f; }
                    .screw-dec.tl { top: 6px; left: 6px; } .screw-dec.br { bottom: 6px; right: 6px; }
                    .rocker {
                        margin: 4px auto 6px; width: 52%; height: 56px; border-radius: 8px; cursor: pointer; position: relative;
                        background: linear-gradient(180deg, #f4f5f7 0%, #dfe2e7 48%, #c3c8d0 52%, #eef0f3 100%);
                        border: 1.5px solid #878e99; box-shadow: 0 3px 6px rgba(0,0,0,.35), inset 0 1px 0 #fff;
                        transition: transform .08s ease, background .12s ease;
                    }
                    .rocker::after {
                        content: ''; position: absolute; left: 50%; top: 8px; width: 34%; height: 5px; border-radius: 3px;
                        transform: translateX(-50%); background: #9aa1ab; box-shadow: inset 0 1px 2px rgba(0,0,0,.4);
                    }
                    .plate.on .rocker { transform: translateY(2px); background: linear-gradient(180deg, #d7dbe1 0%, #eef0f3 48%, #fdfdfd 52%, #dfe2e7 100%); }
                    .ws-label { text-align: center; font-size: 10px; font-weight: 700; letter-spacing: .14em; color: #5b626d; margin-bottom: 6px; }
                    .ws-status {
                        display: flex; align-items: center; justify-content: center; gap: 5px;
                        width: max-content; margin: 0 auto 5px; padding: 2.5px 9px; border-radius: 999px;
                        background: #111827; border: 1px solid #374151;
                        font-size: 9px; font-weight: 800; letter-spacing: .12em; color: #f87171;
                    }
                    .ws-status .ws-led { width: 7px; height: 7px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 5px #ef4444; }
                    .ws-status.on { color: #4ade80; }
                    .ws-status.on .ws-led { background: #22c55e; box-shadow: 0 0 5px #22c55e; }
                    .terms { display: flex; justify-content: space-between; padding: 0 6px; }
                    .term { display: flex; flex-direction: column; align-items: center; gap: 2px; }
                    .term-screw {
                        width: 17px; height: 17px; border-radius: 50%;
                        background: radial-gradient(circle at 38% 35%, #e8ebef, #a7adb6 60%, #767d87);
                        border: 1.5px solid #5f666f; box-shadow: inset 0 1px 2px rgba(255,255,255,.8);
                        position: relative;
                    }
                    .term-screw::after { content: ''; position: absolute; left: 2px; right: 2px; top: 50%; height: 2px; margin-top: -1px; background: #4c525b; border-radius: 1px; }
                    .term span { font-size: 9px; font-weight: 700; color: #5b626d; letter-spacing: .08em; }
                </style>
                <div class="plate">
                    <div class="screw-dec tl"></div><div class="screw-dec br"></div>
                    <div class="ws-status" title="Penanda ON/OFF saklar"><span class="ws-led"></span><span class="ws-state">OFF</span></div>
                    <div class="rocker" title="Klik untuk on/off"></div>
                    <div class="ws-label"></div>
                    <div class="terms">
                        <div class="term"><div class="term-screw" data-terminal="L" title="Terminal L (masuk, dari sumber/fasa)"></div><span>L</span></div>
                        <div class="term"><div class="term-screw" data-terminal="L1" title="Terminal L1 (keluar, ke beban) — saklar hanya memutus jalur ini"></div><span>L1</span></div>
                    </div>
                </div>`;
            }
        }

        customElements.define('wall-toggle-switch', WallToggleSwitch);

        document.addEventListener('switch-change', (e) => {
            console.log('Saklar Tunggal Status:', e.detail);
        });
    
