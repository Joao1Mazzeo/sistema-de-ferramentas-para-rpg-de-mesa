1. Visão Geral do Projeto
1.1 Objetivo
O RPG Grid Pro é uma aplicação web local-first e offline-first projetada exclusivamente para mestres de RPG de mesa. O objetivo é fornecer um ambiente completo de Virtual Tabletop (VTT) que:

Rode integralmente no navegador do mestre, sem depender de servidores externos ou conexão com a internet (exceto para o carregamento inicial da aplicação).

Permita a preparação e o gerenciamento de campanhas de forma autônoma.

Exiba mapas, tokens e informações em uma segunda tela ou projetor para os jogadores na mesa física.

Gere recursos visuais estáticos (prints de alta resolução) e, futuramente, animações (GIFs/WebMs) para documentar e compartilhar momentos da sessão.

Seja extremamente otimizado para funcionar em computadores modestos (ex.: "PC da Xuxa"), garantindo fluidez e baixo consumo de memória.

1.2 Público-Alvo
Mestres de RPG que:

Preferem ou necessitam de uma solução totalmente local, sem assinaturas, sem marketplace e sem dependência de nuvem.

Utilizam um único computador para gerenciar a mesa e exibir o conteúdo para os jogadores.

Buscam uma ferramenta leve e focada na preparação e execução da sessão, sem a complexidade de VTTs voltados para jogo online.

1.3 Premissas e Restrições
Local e Offline: A aplicação é servida estaticamente e todos os dados são persistidos no próprio navegador, utilizando localStorage para configurações e bibliotecas leves, e IndexedDB para assets pesados (imagens, mapas completos).

Sem Inteligência Artificial (inicialmente): O foco está nas ferramentas fundamentais de um VTT.

Sem Marketplace: Todo o conteúdo é criado e gerenciado pelo próprio mestre.

Alta Performance: Técnicas de virtualização e renderização otimizada são mandatórias para garantir fluidez em hardware limitado.

2. Arquitetura e Tecnologias
2.1 Pilha Tecnológica
Frontend: HTML5, CSS3 e JavaScript (ES6+). Não há dependência de frameworks pesados (React, Vue, Angular) para minimizar o overhead e manter total controle sobre o ciclo de renderização.

Armazenamento:

localStorage: Para dados de configuração da aplicação, definições de bibliotecas (texturas, terrenos, itens, lojas, etc.) e estado da UI.

IndexedDB: Para armazenamento de imagens em Base64 (fundos de mapa, tilesets, avatares de tokens) e snapshots completos do estado do mapa (incluindo grid, props, FOW). O IndexedDB é a escolha ideal para dados binários grandes e complexos, pois é assíncrono e não bloqueia a thread principal, essencial para a performance.

Renderização do Mapa:

Grid e Células: O mapa é renderizado utilizando um pool de elementos <div> reciclados. Apenas as células visíveis na viewport (com uma margem de overscan) são renderizadas, uma técnica conhecida como virtualização de grid para otimização extrema.

Sobrecamadas (Efeitos, Caminhos, Templates): Utilização de SVG sobreposto ao grid para desenhar réguas, áreas de magia e caminhos de movimento. Isso permite desenho vetorial nítido e independente da escala do zoom.

Exportação de Imagem: A biblioteca html2canvas é utilizada para capturar o estado do mapa (incluindo todas as camadas) e gerar uma imagem PNG. Para garantir alta resolução, a opção scale é configurada (ex.: scale: 2 ou scale: 3).

2.2 Estrutura de Módulos
A aplicação é organizada nos seguintes módulos principais:

Módulo	Responsabilidade
state.js	Gerenciamento central do estado da aplicação (grid, tokens, ferramentas, etc.) com sistema de histórico (Undo/Redo).
grid.js	Renderização otimizada do grid, terrenos e objetos. Contém a lógica de virtualização.
entities.js	Gerenciamento e renderização de tokens (entidades).
input.js	Captura e tratamento de todos os eventos de mouse, teclado e toque para interação com o mapa.
ui.js	Gerenciamento da interface do usuário (painéis, modais, listas).
dice.js	Motor de rolagem de dados com sintaxe avançada (estilo Rollem).
turn-tracker.js	Gerenciamento de iniciativa, turnos e status de combate.
library-manager.js	Gerenciamento das bibliotecas de conteúdo do mestre (terrenos, props, itens, lojas, etc.).
utils.js	Funções utilitárias gerais (clonagem profunda, formatação, segurança, etc.).
3. Funcionalidades Detalhadas
3.1 Mapa e Grid
3.1.1 Configuração do Grid
Dimensões: O mestre define o número de colunas e linhas (ex.: 18x18).

Tamanho da Célula: Configurável (ex.: 56px), permitindo ajuste fino ao tamanho da tela.

Coordenadas: Sistema de exibição opcional de coordenadas das células (ex.: A1, B2) para referência rápida.

Virtualização: O GridManager renderiza exclusivamente as células dentro da área visível do viewport, mais uma margem de segurança (overscan). À medida que o mestre move o mapa (pan) ou altera o zoom, as células são recicladas e reposicionadas, mantendo o número de elementos no DOM constante e baixo. Isso é crucial para a performance em mapas grandes.

3.1.2 Ferramentas de Navegação
Pan (Arrastar): Movimentação livre pelo mapa. Pode ser ativada pela ferramenta "Mão", pressionando a tecla Espaço ou com o botão do meio do mouse.

Zoom: Zoom in/out suave com a roda do mouse (scroll), mantendo o ponto central do zoom sob o cursor.

3.1.3 Camadas (Layers)
O mapa é composto por camadas distintas, que podem ser reordenadas e ter sua visibilidade/opacidade controladas individualmente:

Terreno (Terrain): Camada base. Cada célula possui um tipo de terreno (ex.: grama, pedra, água) que define sua textura, cor e custo de movimento.

Objetos de Chão (Ground Props): Objetos decorativos que ficam "colados" ao chão (ex.: manchas de sangue, tapetes). Não bloqueiam movimento ou visão.

Objetos (Objects/Props): Itens interativos e bloqueadores (ex.: paredes, portas, árvores, pilares). Podem ter propriedades de bloqueio de movimento (blocksMovement) e de visão (blocksLOS).

Overhead: Objetos que ficam "acima" dos tokens (ex.: copas de árvores, telhados). Bloqueiam visão, mas não movimento.

Entidades (Entities/Tokens): Camada de personagens, monstros e NPCs.

Efeitos (Effects): Camada de sobreposição para áreas de magia, névoa, etc. (renderizada via SVG).

Névoa de Guerra (Fog of War): Camada que oculta áreas ainda não exploradas do mapa.

3.2 Tokens e Entidades
3.2.1 Criação e Personalização
Criação: Tokens podem ser criados a partir de uma biblioteca ou arrastando uma imagem local.

Personalização:

Nome: Exibido opcionalmente sobre o token.

Tamanho: Minúsculo, Pequeno, Médio, Grande, Enorme, Imenso (definindo o número de células ocupadas).

Facção: Define a cor da borda do token (ex.: Jogador, Aliado, Neutro, Inimigo, Chefe).

Avatar: Imagem do token (carregada localmente e convertida para Base64).

Aura: Anel colorido ao redor do token, com raio configurável, útil para representar auras de magia.

Direção: Seta indicando para onde o token está voltado.

3.2.2 Status e Estatísticas
Barras de Vida (HP): Exibidas sobre o token, com valor atual e máximo. A cor da barra pode mudar (verde > amarelo > vermelho) conforme a vida diminui.

Condições: Ícones que representam estados como Envenenado, Atordoado, Caído, etc..

3.2.3 Movimentação
Snap-to-Grid: Os tokens se alinham automaticamente ao grid ao serem movidos.

Movimentação em Grupo: Seleção múltipla de tokens (Shift+Click ou arrastar seleção) e movimentação simultânea, mantendo suas posições relativas.

Pathfinding (A*): Ao mover um token, o sistema calcula o caminho mais curto (evitando obstáculos) e exibe uma prévia do trajeto.

3.3 Linha de Visão (LOS) e Névoa de Guerra (FOW)
3.3.1 Linha de Visão (LOS)
Algoritmo Base: A LOS é calculada célula a célula usando o algoritmo de Bresenham para traçar uma linha reta entre a origem (centro do token) e o destino. Se a linha interceptar uma célula contendo um objeto com a propriedade blocksLOS, a visão é bloqueada.

Alcance de Visão: Cada token possui um alcance de visão configurável (em células). A LOS é limitada a esse raio.

3.3.2 Névoa de Guerra (FOW)
Revelação Automática: À medida que os tokens se movem, a FOW é automaticamente removida das células que entram em sua linha de visão. Opcionalmente, áreas já exploradas podem permanecer visíveis (modo "explorado"), mas sem mostrar a posição atual de inimigos.

Ferramentas Manuais:

Pincel de Revelar/Ocultar: O mestre pode pintar livremente para revelar ou esconder áreas do mapa, com opções de ajuste de tamanho do pincel.

Formas Geométricas: Ferramentas para revelar/ocultar áreas retangulares ou poligonais de uma só vez, ideais para salas inteiras.

3.4 Sistema de Combate
3.4.1 Rastreador de Iniciativa
Adição de Combatentes: Tokens podem ser adicionados ao rastreador com um clique.

Rolagem de Iniciativa: O mestre pode rolar a iniciativa para todos os combatentes de uma vez, com suporte a modificadores individuais. O sistema ordena automaticamente a lista (maior iniciativa primeiro) e resolve empates com critérios configuráveis (ex.: maior Destreza).

Controle de Turnos:

Exibição clara do combatente atual e do número da rodada (Round).

Botões "Próximo Turno" e "Turno Anterior".

Ações rápidas para aplicar dano ou cura diretamente no rastreador, sincronizando com a barra de HP do token.

Gerenciamento de condições com duração em turnos.

3.4.2 Ferramentas de Ataque e Magia (Templates)
Templates de Área: Ferramenta para desenhar áreas de efeito como cones, linhas, círculos e quadrados.

Configuração: O mestre define o tamanho/alcance, a cor e a origem (a partir de um token selecionado ou de uma célula).

Pré-visualização: A área é desenhada sobre o mapa (via SVG), permitindo visualizar exatamente quais células serão afetadas.

3.5 Rolagem de Dados (Motor Estilo "Rollem")
Sintaxe Avançada: O motor de dados suporta notações complexas, como:

2d20kh1+5 (rolar 2d20, manter o maior, somar 5)

4d6! (rolar 4d6, com explosão nos valores máximos)

1d20+3, 2d6*2, etc.

Histórico: Todas as rolagens são registradas com timestamp e detalhamento (valores individuais, mantidos, modificador), permitindo consulta e re-rolagem.

Macros: O mestre pode salvar rolagens frequentes com um nome (ex.: "Ataque com Espada Longa = 1d20+7").

3.6 Gerenciamento de Campanha (O "Cérebro do Mestre")
3.6.1 Biblioteca de Conteúdo
O mestre pode criar e gerenciar suas próprias bibliotecas de:

Texturas: Padrões de preenchimento para terrenos (cores sólidas, gradientes, ou imagens locais).

Terrenos: Tipos de piso com custo de movimento e textura associada.

Objetos (Props): Itens decorativos ou funcionais (paredes, portas, árvores, baús).

Itens: Armas, armaduras, poções, etc., com preço, peso e descrição.

Lojas: Estabelecimentos com um inventário de itens e preços.

Locais: Descrições de cidades, masmorras e pontos de interesse.

3.6.2 Diário de Campanha (Journal)
Notas do Mestre: Anotações privadas que podem ser vinculadas a mapas, tokens ou locais.

Handouts: Documentos (texto ou imagem) que podem ser "entregues" aos jogadores e exibidos em tela cheia.

Log da Sessão: Registro automático de rolagens, movimentações e eventos importantes, criando uma linha do tempo da sessão.

3.6.3 Ferramentas Auxiliares
Geradores Aleatórios: Ferramentas simples para gerar nomes de NPCs, tesouros ou encontros aleatórios baseados em tabelas.

Calendário: Um contador simples de dias, meses e estações do mundo de jogo.

3.7 Áudio e Imersão
Soundboard Local: O mestre pode carregar arquivos de áudio locais (MP3/WAV) e dispará-los com um clique para criar atmosfera (ex.: "porta rangendo", "trovão", "música de taverna").

3.8 Exportação de Mídia
3.8.1 Captura de Tela de Alta Resolução (PNG)
Mecanismo: A biblioteca html2canvas captura o viewport do mapa, renderizando todas as camadas visíveis (grid, terrenos, props, tokens, FOW, SVG) em um único elemento <canvas>.

Alta Resolução: Para gerar imagens nítidas para impressão ou compartilhamento, a opção scale do html2canvas é utilizada. Valores como scale: 2 ou scale: 3 produzem imagens com o dobro ou triplo da resolução da tela.

Fluxo de Uso: O mestre clica em um botão "Capturar Mapa", e o sistema gera um arquivo mapa_aventura.png para download.

3.8.2 Gravação de Movimentações (GIF/WebM - Futuro)
Tecnologia: Bibliotecas como canvas-record ou CCapture.js permitem gravar uma sequência de quadros de um elemento <canvas> e exportar como vídeo (WebM) ou GIF animado diretamente no navegador.

Fluxo de Uso: O mestre ativa o modo "Gravar Movimentação". Enquanto move os tokens pelo mapa, o sistema captura quadros a uma taxa configurável (ex.: 10 fps). Ao finalizar, um arquivo de vídeo/GIF é gerado, mostrando o deslocamento das peças.

4. Otimização para Hardware Modesto (O "PC da Xuxa")
A performance em computadores de baixo poder de processamento é um requisito fundamental. As seguintes estratégias são implementadas:

Virtualização de Grid: Como descrito na seção 3.1.1, esta é a principal otimização. Para um mapa de 100x100 células (10.000 células), apenas ~200-300 são renderizadas a qualquer momento.

Reciclagem de Elementos DOM: As divs que representam as células não são criadas e destruídas a cada movimento de câmera. Elas são mantidas em um pool e reutilizadas, apenas tendo suas propriedades (left, top, background) atualizadas.

Debounce e Throttle em Eventos: Eventos de alta frequência como resize e scroll são controlados com funções debounce ou throttle para limitar o número de vezes que a lógica de re-renderização é acionada, evitando gargalos.

Uso de requestAnimationFrame: Toda a lógica de renderização e atualização visual é encapsulada em chamadas de requestAnimationFrame, garantindo que as operações de pintura do navegador ocorram no momento ideal (sincronizadas com a taxa de atualização da tela), prevenindo jank (travamentos visuais).

Armazenamento Assíncrono com IndexedDB: O uso de IndexedDB para salvar e carregar assets grandes (imagens) é fundamental, pois é uma API assíncrona. Isso significa que a interface do usuário nunca trava enquanto um arquivo está sendo salvo ou lido do disco, ao contrário do localStorage, que é síncrono e bloqueante.

5. Conclusão
O RPG Grid Pro é projetado para ser uma ferramenta robusta, porém incrivelmente leve e responsiva, focada em atender o mestre de RPG que valoriza autonomia, simplicidade e performance. Ao abdicar de funcionalidades complexas de rede, marketplace e IA em sua versão inicial, o projeto concentra seus esforços em entregar uma experiência de mesa virtual tátil e confiável que funciona em qualquer computador, a qualquer hora, sem depender de nada além do navegador.

Esta documentação serve como o guia fundamental para o desenvolvimento, garantindo que todas as decisões de implementação estejam alinhadas com os princípios de local-first, offline-first e performance otimizada.
