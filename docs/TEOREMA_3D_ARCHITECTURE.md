# Arquitetura Técnica — Teorema 3D

## 1. Motivação da Mudança (Sprite Art 2D → True 3D)
No protótipo anterior (`cronica-do-teorema`), os tempos de animação foram originalmente acoplados à quantidade discreta de quadros de spritesheets 2D (`idle 6f`, `combo 12f`, etc.). Quando novos modelos e tempos dinâmicos de combate eram introduzidos, ocorriam conflitos de sincronização entre janela de hitbox, recovery e pose visual.

No **Teorema 3D**, essa classe de bug é eliminada por construção:
- **Fonte única da verdade em tempo normalizado (`0.0 → 1.0`):** Toda ação em `SharedData/teorema3d_roster.json` define `durationSec`, `blendInSec`, `hitboxStart`, `hitboxEnd`, `comboCancelStart` e `hitstopSec` em frações normalizadas.
- **Desacoplado de FPS e contagem de frames:** Tanto o `Unity Animator` quanto o `AnimationTimeline3D` (Three.js) avaliam o estado da ação pelo mesmo progresso normalizado `t ∈ [0, 1]`.

---

## 2. Frentes de Engenharia (Organização do Time)

| Frente | Responsabilidade Principal | Entregas no Marco 1 |
| :--- | :--- | :--- |
| **Combate 3D & Física** | Movimento 360° real, hitboxes volumétricas, combos com buffer, agarrão & arremesso com colisão em cadeia (*The Bouncer*). | `BeatEmUpMotor3D.cs`, `CombatVolume3D.cs`, `FighterController3D.cs`, `web/src/combat/CombatSystem3D.ts` |
| **Animação Orientada a Eventos** | Linha do tempo normalizada (`0..1`), crossfade/blend, hitstop sem quebrar timers. | `AnimationEventProfile3D.cs`, `web/src/engine/AnimationTimeline3D.ts`, Inspector `F1` |
| **Câmera 3/4 Co-op (1–4P)** | Câmera elevada fixa/dinâmica, zoom por dispersão do grupo, bounds de arena e *screen shake*. | `CoopCameraRig3D.cs`, `web/src/engine/CoopCamera3D.ts` |
| **IA & Chefes** | Posicionamento em anel 3D, fichas de ataque simultâneo, bot aliado IA e chefe de 2 fases. | `EnemyBrain3D.cs`, `GarraDeCzarBoss3D.cs`, `AllyBotBrain3D.cs` |
| **Arte Cel-Shading & Tripo 3D** | Shader NPR 3 bandas + contorno *inverted-hull*, ingestão automatizada de `.glb` via API Tripo v2. | `Teorema3DCelURP.shader`, `tools/tripo_pipeline.py`, `CelMaterial.ts`, `CharacterRig3D.ts` |
| **SharedData & QA** | Contrato único JSON entre Unity e Web, verificação de build, Playwright visual QA. | `SharedData/*.json`, `SharedDataLoader3D.cs`, build Vite & testes E2E |

---

## 3. Pipeline Tripo 3D → Unity / Web 3D

```text
Arte Conceitual (Assets/Art/ConceptArt/*.png) ou Prompt
                    │
                    ▼
        tools/tripo_pipeline.py (API v2)
     [upload → task → polling → download .glb]
                    │
          ┌─────────┴─────────┐
          ▼                   ▼
Assets/Models3D/Tripo/   web/public/models/
    (Unity 3D URP)        (Three.js Web)
          │                   │
          ▼                   ▼
 Teorema3DCelURP.shader   CelMaterial.ts
          └─────────┬─────────┘
                    ▼
   SharedData/tripo_manifest.json + Rig/Eventos 0..1
```

### Estratégia de Fallback Seguro
Se um `.glb` do Tripo ainda não foi gerado ou estiver sem esqueleto/animações embutidas:
1. **GLB estático:** Carregado normalmente com material cel-shading e animado no *root/escala/inclinação/VFX* via `AnimationTimeline3D` até receber auto-rig.
2. **Sem GLB:** O protótipo renderiza automaticamente um **rig articulado 3D procedural** fiel às proporções e paleta de `SharedData/teorema3d_roster.json`, garantindo jogabilidade imediata desde o dia 1.

---

## 4. Conceitos Basilares Preservados do Original
- **Elenco D&D & Classes:** Grace (Barda Acrobata), Cédrico (Mago), Barbarof (Bárbaro), Bendigo (Guerreiro Espectral + Balthazar), Slibibi (Ninja Grung), R4-ID3N (Forjado Clérigo + forma secreta **R4 Tychaelos**), mais 4 slots de expansão.
- **10 Fases + Fase Secreta 4.5:** Do *Desastre no Promenado* até a *Fuga Explosiva do Promenado*, mantendo o *Plano dos Sonhos* (Beholder).
- **Segredos Preservados:**
  - `4A` — Chefe secreto **Olhos de Lince** (dropa Gema Coração de Dragão + Colar dos Sonhos → `4.5`).
  - `4D` — **Coroa Obsidiana** de Ravena (transforma R4 em **R4 Tychaelos**).
  - `8A` — **Criatura Extraplanar Fúngica** (habilita **Pilar** em `9B`).
  - `10A` — Direção inversa à seta → Salão do Trono vs. **O Czar**.
