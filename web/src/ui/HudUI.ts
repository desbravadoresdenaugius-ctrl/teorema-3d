import type { AnimationEventClip, FighterState } from "../types";

export interface HudSnapshot {
  screen: "title" | "playing" | "victory" | "defeat";
  selectedHeroId: string;
  playerName: string;
  playerRole: string;
  playerHp: number;
  playerMaxHp: number;
  playerSp: number;
  playerMaxSp: number;
  allyName: string;
  allyHp: number;
  allyMaxHp: number;
  areaId: string;
  areaName: string;
  waveInfo: string;
  comboCount: number;
  showGoArrow: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase2: boolean;
  inspectorOpen: boolean;
  playerState: FighterState;
  playerTripoStatus: string;
  activeClip: AnimationEventClip | null;
  normalizedTime: number;
  phase: string;
  canCancel: boolean;
  inHitstop: boolean;
  enemiesRemaining: number;
  throwsPerformed: number;
}

export class HudUI {
  private root: HTMLElement;
  private onSelectHero: (id: string) => void;
  private onStart: () => void;
  private onRestart: () => void;
  private onToggleInspector: () => void;
  private lastScreen = "";
  private lastHero = "";

  // Cached DOM refs for zero-thrash 60fps playing HUD updates
  private els: Record<string, HTMLElement | null> = {};

  constructor(
    root: HTMLElement,
    callbacks: {
      onSelectHero: (id: string) => void;
      onStart: () => void;
      onRestart: () => void;
      onToggleInspector: () => void;
    }
  ) {
    this.root = root;
    this.onSelectHero = callbacks.onSelectHero;
    this.onStart = callbacks.onStart;
    this.onRestart = callbacks.onRestart;
    this.onToggleInspector = callbacks.onToggleInspector;
  }

  public render(snap: HudSnapshot): void {
    if (snap.screen === "title") {
      if (this.lastScreen !== "title" || this.lastHero !== snap.selectedHeroId) {
        this.lastScreen = "title";
        this.lastHero = snap.selectedHeroId;
        this.root.innerHTML = `
          <div class="title-overlay interactive">
            <div class="title-badge">Desbravadores de Naugius • Cel-Shading NPR • Tripo 3D</div>
            <div class="title-logo">Teorema 3D</div>
            <div class="title-subtitle">
              Vertical Slice — <strong>Fase 1: O Desastre no Promenado</strong> (1A→1D + Comandante Garra de Czar).
              Câmera 3/4 Co-op, animações 3D orientadas a eventos (<code>0.0→1.0</code>) e agarrão/arremesso estilo <em>The Bouncer</em>.
            </div>
            <div class="hero-picker">
              <div class="hero-card ${snap.selectedHeroId === "grace" ? "selected" : ""}" data-hero-id="grace">
                <h3>Grace Inkyr</h3>
                <div class="hero-role">Barda Acrobata • Ágil</div>
                <p>Combos velozes de rapieira, esquiva acrobática com i-frames e Chuva de Adagas em 360°.</p>
              </div>
              <div class="hero-card ${snap.selectedHeroId === "barbarof" ? "selected" : ""}" data-hero-id="barbarof">
                <h3>Barbarof</h3>
                <div class="hero-role">Bárbaro • Colossal</div>
                <p>Machado elétrico Ichimalia, guarda/parry resistente, arremesso devastador e Fúria Elétrica.</p>
              </div>
            </div>
            <button class="btn-start" id="btn-start-game">Iniciar Fase 1</button>
            <div class="controls-strip">
              Mover: <strong>WASD/Setas</strong> • Pulo: <strong>Espaço</strong> • Combo: <strong>J/Z</strong> • Especial: <strong>K/X</strong> • Esquiva/Guarda: <strong>L/Shift</strong> • Agarrar/Arremessar: <strong>U/E</strong> • Trocar: <strong>Tab</strong> • Inspector: <strong>F1</strong>
            </div>
          </div>
        `;
        this.root.querySelectorAll("[data-hero-id]").forEach((el) => {
          el.addEventListener("click", () => {
            const id = el.getAttribute("data-hero-id");
            if (id) this.onSelectHero(id);
          });
        });
        this.root.querySelector("#btn-start-game")?.addEventListener("click", this.onStart);
      }
      return;
    }

    if (snap.screen === "victory" || snap.screen === "defeat") {
      if (this.lastScreen !== snap.screen) {
        this.lastScreen = snap.screen;
        const isWin = snap.screen === "victory";
        this.root.innerHTML = `
          <div class="result-overlay interactive">
            <h2>${isWin ? "VITÓRIA NO CAIS!" : "DERROTA..."}</h2>
            <p>${isWin ? "Comandante Garra de Czar derrotado! O Teorema está pronto para zarpar para Porto Sartori." : "Os Escamas Dracônicas cercaram o bando. Tente novamente!"}</p>
            <div class="controls-strip">Arremessos em Cadeia: <strong>${snap.throwsPerformed}</strong></div>
            <button class="btn-start" id="btn-restart-game">${isWin ? "Jogar Novamente" : "Tentar Novamente"}</button>
          </div>
        `;
        this.root.querySelector("#btn-restart-game")?.addEventListener("click", this.onRestart);
      }
      return;
    }

    if (this.lastScreen !== "playing") {
      this.lastScreen = "playing";
      this.root.innerHTML = `
        <div class="hud-top">
          <div class="party-hud">
            <div class="fighter-bar">
              <div class="fighter-bar-head"><span id="hud-p-name"></span><span class="tag">P1</span></div>
              <div class="bar-track"><div class="bar-fill hp" id="hud-p-hp"></div></div>
              <div class="bar-track small"><div class="bar-fill sp" id="hud-p-sp"></div></div>
            </div>
            <div class="fighter-bar ally">
              <div class="fighter-bar-head"><span id="hud-a-name"></span><span class="tag">BOT IA</span></div>
              <div class="bar-track small"><div class="bar-fill hp" id="hud-a-hp"></div></div>
            </div>
          </div>

          <div class="stage-pill">
            <div class="area-label" id="hud-wave"></div>
            <div class="area-name" id="hud-area"></div>
          </div>

          <div class="hud-right">
            <button class="hud-btn interactive" id="btn-toggle-inspector">Inspector (F1)</button>
            <div class="combo-box" id="hud-combo" style="display:none"></div>
          </div>
        </div>
        <div class="go-banner" id="hud-go" style="display:none">AVANCE →</div>
        <div class="boss-bar" id="hud-boss" style="display:none">
          <div class="boss-head">
            <span id="hud-boss-name"></span>
            <span id="hud-boss-num"></span>
          </div>
          <div class="bar-track"><div class="bar-fill hp" id="hud-boss-hp"></div></div>
        </div>
        <div class="inspector interactive" id="hud-inspector" style="display:none">
          <h4>Timing & Tripo Inspector (F1)</h4>
          <div class="kv-row"><span>Estado / Fase</span><strong id="ins-state"></strong></div>
          <div class="kv-row"><span>Clipe</span><strong id="ins-clip"></strong></div>
          <div class="timeline-track">
            <div class="timeline-active" id="ins-active"></div>
            <div class="timeline-cancel" id="ins-cancel"></div>
            <div class="timeline-head" id="ins-head"></div>
          </div>
          <div class="kv-row"><span>Tempo Normalizado</span><strong id="ins-time"></strong></div>
          <div class="kv-row"><span>Tripo Asset Status</span><strong id="ins-tripo"></strong></div>
          <div class="kv-row"><span>Inimigos Ativos</span><strong id="ins-enemies"></strong></div>
          <div class="kv-row"><span>Arremessos 3D</span><strong id="ins-throws"></strong></div>
        </div>
        <div class="hud-bottom-left">
          WASD/Setas • Espaço: Pulo • J/Z: Combo • K/X: Especial • L/Shift: Defesa • U/E: Agarrar • Tab: Trocar
        </div>
      `;
      this.els = {
        pName: this.root.querySelector("#hud-p-name"),
        pHp: this.root.querySelector("#hud-p-hp"),
        pSp: this.root.querySelector("#hud-p-sp"),
        aName: this.root.querySelector("#hud-a-name"),
        aHp: this.root.querySelector("#hud-a-hp"),
        wave: this.root.querySelector("#hud-wave"),
        area: this.root.querySelector("#hud-area"),
        combo: this.root.querySelector("#hud-combo"),
        go: this.root.querySelector("#hud-go"),
        boss: this.root.querySelector("#hud-boss"),
        bossName: this.root.querySelector("#hud-boss-name"),
        bossNum: this.root.querySelector("#hud-boss-num"),
        bossHp: this.root.querySelector("#hud-boss-hp"),
        btnIns: this.root.querySelector("#btn-toggle-inspector"),
        ins: this.root.querySelector("#hud-inspector"),
        insState: this.root.querySelector("#ins-state"),
        insClip: this.root.querySelector("#ins-clip"),
        insActive: this.root.querySelector("#ins-active"),
        insCancel: this.root.querySelector("#ins-cancel"),
        insHead: this.root.querySelector("#ins-head"),
        insTime: this.root.querySelector("#ins-time"),
        insTripo: this.root.querySelector("#ins-tripo"),
        insEnemies: this.root.querySelector("#ins-enemies"),
        insThrows: this.root.querySelector("#ins-throws"),
      };
      this.els.btnIns?.addEventListener("click", this.onToggleInspector);
    }

    const hpPct = Math.max(0, Math.min(100, (snap.playerHp / Math.max(1, snap.playerMaxHp)) * 100));
    const spPct = Math.max(0, Math.min(100, (snap.playerSp / Math.max(1, snap.playerMaxSp)) * 100));
    const allyPct = Math.max(0, Math.min(100, (snap.allyHp / Math.max(1, snap.allyMaxHp)) * 100));

    if (this.els.pName) this.els.pName.textContent = snap.playerName;
    if (this.els.pHp) this.els.pHp.style.width = `${hpPct}%`;
    if (this.els.pSp) this.els.pSp.style.width = `${spPct}%`;
    if (this.els.aName) this.els.aName.textContent = snap.allyName;
    if (this.els.aHp) this.els.aHp.style.width = `${allyPct}%`;
    if (this.els.wave) this.els.wave.textContent = `Fase 1 • ${snap.waveInfo}`;
    if (this.els.area) this.els.area.textContent = `${snap.areaId} — ${snap.areaName}`;
    if (this.els.btnIns) this.els.btnIns.textContent = `${snap.inspectorOpen ? "Ocultar" : "Mostrar"} Inspector (F1)`;

    if (this.els.combo) {
      if (snap.comboCount >= 2) {
        this.els.combo.style.display = "block";
        this.els.combo.textContent = `${snap.comboCount} HITS!`;
      } else {
        this.els.combo.style.display = "none";
      }
    }

    if (this.els.go) this.els.go.style.display = snap.showGoArrow ? "block" : "none";

    if (this.els.boss) {
      if (snap.bossName !== null) {
        this.els.boss.style.display = "block";
        if (this.els.bossName) this.els.bossName.textContent = `${snap.bossName}${snap.bossPhase2 ? " • FASE 2" : ""}`;
        if (this.els.bossNum) this.els.bossNum.textContent = `${Math.ceil(snap.bossHp)} / ${snap.bossMaxHp}`;
        if (this.els.bossHp) this.els.bossHp.style.width = `${Math.max(0, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100)}%`;
      } else {
        this.els.boss.style.display = "none";
      }
    }

    if (this.els.ins) {
      this.els.ins.style.display = snap.inspectorOpen ? "block" : "none";
      if (snap.inspectorOpen) {
        const clip = snap.activeClip;
        if (this.els.insState) this.els.insState.textContent = `${snap.playerState} • ${snap.phase}`;
        if (this.els.insClip) this.els.insClip.textContent = clip ? clip.clipName : "—";
        if (this.els.insActive) {
          this.els.insActive.style.left = `${clip ? clip.hitboxStart * 100 : 0}%`;
          this.els.insActive.style.width = `${clip ? (clip.hitboxEnd - clip.hitboxStart) * 100 : 0}%`;
        }
        if (this.els.insCancel) this.els.insCancel.style.left = `${clip ? clip.comboCancelStart * 100 : 0}%`;
        if (this.els.insHead) this.els.insHead.style.left = `${snap.normalizedTime * 100}%`;
        if (this.els.insTime) {
          this.els.insTime.textContent = `${snap.normalizedTime.toFixed(2)}${snap.canCancel ? " [CANCEL]" : ""}${snap.inHitstop ? " [HITSTOP]" : ""}`;
        }
        if (this.els.insTripo) this.els.insTripo.textContent = snap.playerTripoStatus;
        if (this.els.insEnemies) this.els.insEnemies.textContent = `${snap.enemiesRemaining}`;
        if (this.els.insThrows) this.els.insThrows.textContent = `${snap.throwsPerformed}`;
      }
    }
  }
}
