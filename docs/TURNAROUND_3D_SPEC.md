# Guia Técnico de Escopos & Turnarounds 3D — Teorema 3D

Este documento define o padrão técnico oficial para criação das **pranchas de 4 vistas ortográficas** (**Frente, Costas, Perfil Direito, Perfil Esquerdo**) destinadas à modelagem 3D manual (Blender / ZBrush / Maya) ou reconstrução estruturada dos **5 heróis prioritários** (**Barbarof, Cédrico, Bendigo, Slibibi e R4-ID3N**).

> [!NOTE]
> **Grace Inkyr** já possui modelo `.glb` externo e não entra neste lote inicial, servindo apenas como referência de escala (`1.72 m`).

---

## 1. Regras Globais de Câmera, Pose & Proporção

1. **Projeção 100% Ortográfica (0% Perspectiva) & Fundo 100% Sólido:**
   - Todas as 4 vistas devem estar alinhadas horizontalmente pela **linha do solo (`Y = 0.00 m`)**, topo da cabeça e linha dos ombros/quadril.
   - Fundo sólido **100% uniforme e limpo (`#E5E5E5`)**: **PROIBIDO** desenhar linhas horizontais de altura, grades, réguas, marcas de medida, texto ou rótulos na imagem (atrapalham o recorte e o envio ao Tripo). As alturas reais ficam registradas apenas em `SharedData/turnaround_scopes.json`.
   - Sem sombras projetadas no chão, sem vinheta e sem iluminação dramática que esconda detalhes de modelagem.
2. **Pose Padrão — T-Pose Estrita (Braços a 90° Horizontais):**
   - Braços **100% esticados na horizontal (90° em relação ao tronco)** com palmas voltadas para baixo e dedos estendidos/neutros, facilitando *rigging*, *skinning* e separação limpa de membros sem oclusão.
   - Pernas retas e paralelas na largura dos ombros, pés retos apontando para frente (`+Z`).
   - **Sem oclusão:** Armas, escudos, capas longas, chapéus/capuzes ou mantos **não devem cobrir o tronco, cabeça nem os braços** nas vistas principais — devem ser gerados em folhas individuais separadas.
3. **Escala Real em Metros (`SharedData/teorema3d_roster.json`):**

| Herói | Raça / Classe | Altura (`Y`) | Raio Colisão | Porte / Proporção (Cabeças) |
| :--- | :--- | :---: | :---: | :--- |
| **Slibibi** | Grung — Ninja | `1.24 m` | `0.36 m` | ~4.5 cabeças (compacto, cabeça larga de rã, membros ágeis) |
| *Grace (Ref.)* | *Humana — Barda* | *`1.68 m`* | *`0.42 m`* | *~6.5 cabeças (esguia, atlética)* |
| **Cédrico** | Humano — Mago | `1.72 m` | `0.44 m` | ~7.0 cabeças (longilíneo, ombros médios) |
| **R4-ID3N** | Forjado — Clérigo | `1.82 m` | `0.52 m` | ~6.5 cabeças (tronco robusto mecânico, ombros largos) |
| **Bendigo** | Bugurso — Guerreiro | `2.10 m` | `0.60 m` | ~6.0 cabeças (claramente maior; tronco largo, braços longos de bugbear) |
| **Barbarof** | Orcquídeo — Bárbaro | `2.20 m` | `0.64 m` | ~6.5 cabeças (colossal, tórax em V muito largo) |

---

## 2. Escopo dos 4 Ângulos por Herói

### 1) Barbarof (`2.15 m` — Colossal / Bruiser)
- **Arte Conceitual Base:** `Assets/Art/ConceptArt/BarbarofCS.png`
- **Frente (`+Z`):** Rosto largo com presas inferiores, expressão firme, dreadlocks com amarras turquesa; pele acinzentada com marcas assimétricas de vitiligo no rosto, peito e braços; pele de urso pardo sobre os ombros com a **cabeça do urso ancorada no ombro esquerdo**; cinto largo com fivela rúnica, calça/saia de couro e botas pesadas.
- **Costas (`-Z`):** Volume completo da pele de urso descendo pelas costas até a cintura; cauda/bordas irregulares da pelagem; amarras traseiras dos dreadlocks; parte posterior do cinto e panturrilhas musculosas.
- **Perfil Direito (`+X`) & Perfil Esquerdo (`-X`):** Silhueta profunda do tórax e trapézio; no **Perfil Esquerdo**, destaque total para o volume da cabeça do urso no ombro; no **Perfil Direito**, ombro exposto mostrando vitiligo e braçadeira de couro.
- **Props Separados:** **Machado Elétrico Ichimalia** (vista frontal + perfil da lâmina dupla/assimétrica com núcleo de raios ciano).

### 2) Cédrico Galeanor (`1.82 m` — Mago / Zoner)
- **Arte Conceitual Base:** `Assets/Art/ConceptArt/CedricoCS.png`
- **Frente (`+Z`):** Cabelos lilás-púrpura com mechas ciano na franja, cavanhaque fino; túnica azul real com gola estruturada e **medalhão planetário** no peito; cinto com bolsas arcanas; botas altas. *(Sem a capa cobrindo os braços na A-Pose base).*
- **Costas (`-Z`):** Corte traseiro dos cabelos lilás, costura central da túnica azul real e cinturão traseiro.
- **Perfil Direito (`+X`) & Perfil Esquerdo (`-X`):** Nariz/cavanhaque bem definidos, caimento da túnica na altura dos joelhos, alinhamento da coluna e punhos com mangas ajustadas.
- **Props Separados:** **Capa Negra Estrelada** (folha individual com Frente, Costas e **visões laterais cortadas ao meio / cutaway** ao longo da linha central, expondo a parte interna sem oclusão entre os lados), **Cajado da Galáxia** e **Grimório do Cordexário**.

### 3) Bendigo (`2.08 m` — Guerreiro Espectral)
- **Arte Conceitual Base:** `Assets/Art/ConceptArt/BendigoCS.png`
- **Frente (`+Z`):** Bugurso de pelos roxos, barba branca cheia, bandana vermelha na testa, orelhas pontudas; **ombreira de aço** no ombro esquerdo; casaco pirata carmesim aberto com bordados dourados; **lanterna de chamas azuis** presa no cinto (lado direito); calças escuras e botas de bucaneiro.
- **Costas (`-Z`):** Casaco pirata carmesim com dobra da gola e fenda traseira; pelos roxos na nuca sob a bandana; cinto traseiro.
- **Perfil Direito (`+X`) & Perfil Esquerdo (`-X`):** Postura levemente curvada de bugbear (ombros projetados), braços mais longos que a média humana; **Perfil Esquerdo** foca a ombreira de aço; **Perfil Direito** foca a lanterna de Balthazar no cinto.
- **Props Separados:** **Glaive Vulcânica de Obsidiana** (haste longa + lâmina serrilhada) e **Lanterna de Balthazar** isolada.

### 4) Slibibi (`1.24 m` — Grung Ninja)
- **Arte Conceitual Base:** `Assets/Art/ConceptArt/SlibibiV2.png`
- **Frente (`+Z`):** Rã antropomórfica laranja vibrante com manchas azul-cobalto e negras; **chapéu cônico de palha (kasa)**; **cachecol vermelho** enrolado no pescoço (ponta curta na frente); gi ninja azul-marinho sobre cota de malha; mãos e pés com dedos de rã (membranas/almofadas).
- **Costas (`-Z`):** Topo e aba traseira do chapéu kasa; nó e caimento do cachecol vermelho; costas do gi azul-marinho; padrão de manchas dorsais caso visíveis.
- **Perfil Direito (`+X`) & Perfil Esquerdo (`-X`):** Cabeça larga e focinho curto de rã sob o chapéu kasa; **caimento longo do cachecol vermelho para trás**; joelhos levemente flexionados em postura ágil (mas mantendo solado nivelado em `Y = 0`).
- **Props Separados:** **Kusarigama** (foice + corrente + peso de ferro) e versão **sem chapéu** (opcional para rig facial).

### 5) R4-ID3N ("R4") (`1.88 m` — Forjado Clérigo)
- **Arte Conceitual Base:** `Assets/Art/ConceptArt/R4ID3NCS.png`
- **Frente (`+Z`):** Corpo antigo de **madeira entalhada** com juntas mecânicas e **engrenagens de bronze aparentes**; cabeça em formato de elmo/máscara de madeira com **olhos azuis luminosos**; **peitoral de aço** com a **runa ciano de Pietros** gravada no centro; antebraços e canelas com placas metálicas presas por rebites.
- **Costas (`-Z`):** Núcleo traseiro de engrenagens e pistões de bronze entre as escápulas; placas de madeira entalhada na lombar e parte posterior dos joelhos articulados.
- **Perfil Direito (`+X`) & Perfil Esquerdo (`-X`):** Espessura do peitoral de aço, encaixe cilíndrico das juntas de ombro/cotovelo/joelho e silhueta limpa da cabeça sem oclusão.
- **Props Separados:** **Martelo de Guerra de Synchristal Elétrico** (cabeça cúbica/chanfrada com cristais ciano).

---

## 3. Próximo Passo (Produção das Pranchas)
Quando formos gerar ou desenhar as pranchas, cada arquivo será salvo em:
- `Assets/Art/Turnarounds3D/<Hero>_4view.png` (4 vistas ortográficas alinhadas)
- `Assets/Art/Turnarounds3D/<Hero>_props.png` (armas, capas e acessórios isolados)
