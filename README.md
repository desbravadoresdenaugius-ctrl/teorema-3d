# Teorema 3D — Desbravadores de Naugius

**Beat'em Up Rogue-like 3D Co-op (1–4 Jogadores)** em alta fantasia cartoonesca com **Cel-Shading NPR**, combate físico inspirado em *The Bouncer* (agarrão, arremesso com colisão em cadeia, hitstop) e fluxo de arenas/ondas estilo *Beat 'Em Up Game Template 3D*.

Este repositório é um fork arquitetural limpo do projeto original `cronica-do-teorema`, criado para **eliminar de vez o conflito de tempos de animação de sprites 2D**, adotando **animação esquelética 3D orientada a eventos normalizados (`0.0 → 1.0`)** e integração direta com o **Tripo 3D**.

---

## Arquitetura Híbrida

- **`SharedData/`** — Contrato único de dados (JSON) compartilhado entre Unity 3D e Web 3D:
  - `teorema3d_roster.json`: Elenco completo (6 heróis base + 4 expansão), proporções 3D em metros, perfis de animação por tempo normalizado e prompts Tripo 3D.
  - `teorema3d_campaign.json`: Campanha completa (**10 fases + Fase Secreta 4.5**), áreas `1A–10D`, chefes e todos os segredos (Olhos de Lince, Coroa Obsidiana/R4 Tychaelos, Criatura Fúngica/Pilar, Rota Secreta do Czar).
  - `stage01_promenado.json`: Especificação 3D completa do **Marco 1 (Vertical Slice)** — Fase 1: *O Desastre no Promenado* (`1A–1D` + **Comandante Garra de Czar**).
  - `tripo_manifest.json`: Manifesto de modelos `.glb` gerados via Tripo 3D.
- **`Assets/`** — Base limpa **Unity 3D (C# / URP)**:
  - `Assets/Scripts/Core/`: Tipos 3D, `AnimationEventProfile3D`, `SharedDataLoader3D`.
  - `Assets/Scripts/Combat/`: `BeatEmUpMotor3D` (movimento 360° + física de arremesso em cadeia), `CombatVolume3D`, `FighterController3D`.
  - `Assets/Scripts/Camera/`: `CoopCameraRig3D` (câmera 3/4 elevada dinâmica para 1–4P).
  - `Assets/Scripts/AI/`: `EnemyBrain3D`, `GarraDeCzarBoss3D`, `AllyBotBrain3D`.
  - `Assets/Scripts/Stages/`: `StageDirector3D`.
  - `Assets/Shaders/Teorema3DCelURP.shader`: Cel-Shading URP 3 bandas + hachura + rim light + contorno *inverted-hull*.
  - `Assets/Art/ConceptArt/`: Artes conceituais oficiais migradas para referência e geração via Tripo 3D.
- **`web/`** — Protótipo **Web 3D jogável (Three.js + TypeScript + Vite)** compartilhando os mesmos JSONs de `SharedData/`.
- **`tools/tripo_pipeline.py`** — Pipeline automatizado para **Tripo 3D API v2** (`image-to-model`, `text-to-model`, auto-rig opcional, exportação `.glb` para Unity e Web).

---

## Como Rodar o Protótipo Web 3D

```bash
cd web
npm install
npm run dev
```

### Controles (Vertical Slice — Fase 1)
| Ação | Teclado |
| :--- | :--- |
| Mover 360° | `W A S D` ou `Setas` |
| Pular | `Espaço` |
| Ataque / Combo 3-Hits | `J` ou `Z` |
| Especial D&D | `K` ou `X` |
| Esquiva (Grace) / Guarda (Barbarof) | `L` ou `Shift` |
| Agarrão & Arremesso 3D (*The Bouncer*) | `U` ou `E` |
| Trocar Herói (Grace ↔ Barbarof) | `Tab` ou `1` / `2` |
| Timing & Tripo Inspector | `F1` |

---

## Como Gerar Modelos no Tripo 3D

Configure `TRIPO_API_KEY` no ambiente e rode:

```bash
# Image-to-model a partir da arte conceitual oficial
python3 tools/tripo_pipeline.py image --id grace --image Assets/Art/ConceptArt/Gracev2vis.png

# Text-to-model para um inimigo da Fase 1
python3 tools/tripo_pipeline.py text --id escama_draconica --prompt "Stylized cel-shaded fantasy imperial guard soldier in dark slate armor with crimson cape..."
```

Os arquivos `.glb` são salvos em `Assets/Models3D/Tripo/`, espelhados em `web/public/models/` e registrados em `SharedData/tripo_manifest.json`. O protótipo Web 3D carrega automaticamente qualquer `.glb` presente e aplica o shader Cel-Shading + contorno *inverted-hull*.
