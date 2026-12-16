# Segurança e capacidade do SHEREX

Revisão feita antes de divulgar o link público do jogo
(<https://1victorneves2.github.io/XEREX/>).

## Resumo: pode divulgar?

**Sim.** O SHEREX é um jogo que roda inteiro no navegador de quem joga. Ele não tem
servidor próprio, banco de dados, login, cadastro nem formulário. Não guarda e não
envia nenhum dado do jogador para lugar nenhum. Com isso, quase todos os riscos
comuns de um site (vazamento de dados, senha roubada, servidor invadido ou fora do
ar por excesso de acesso) simplesmente não existem aqui.

A revisão não achou nenhuma falha. Mesmo assim, foram aplicados três reforços
pequenos (veja abaixo). Antes de divulgar, só falta **decidir o nome final do
repositório**, porque esse nome faz parte do endereço do site (veja "Riscos que
ficam").

## O que foi verificado

| Item | Resultado |
|---|---|
| Bibliotecas usadas pelo jogo (`npm audit`) | 0 vulnerabilidades conhecidas |
| Senhas, chaves ou segredos no código | Nenhum. Também não há arquivo `.env` |
| Conexão do site | Só HTTPS (cadeado), com HSTS de 1 ano: o navegador se recusa a abrir a versão sem cadeado |
| Arquivos entregues | Comprimidos (gzip) e com cache, servidos pela CDN do GitHub Pages |
| Carregamento do site publicado | ~0,9 s, 24 arquivos, ~544 KB por jogador, nenhum erro |
| Sites de terceiros | Nenhum. Tudo vem de `1victorneves2.github.io`. Fontes vêm junto com o jogo, sem Google Fonts nem rastreadores |
| Dados do jogador | O jogo não lê nem grava nada no aparelho (sem cookies, sem `localStorage`). Na rede, ele só baixa os próprios arquivos e nunca envia nada |
| Campos de texto | Não há campo onde o jogador escreva algo (só uma caixinha de marcar). Logo, não dá para "injetar" código pelo jogo |
| Endereço da página (`?arena=`, `?final=`) | O valor só é comparado com palavras fixas (`treino`, `gringo`, `justica`, `traicao`). Nunca aparece na tela |
| Textos inseridos na tela (46 pontos com `innerHTML`) | Todos usam textos fixos do próprio jogo ou números calculados pelo jogo. Nenhum usa algo vindo do endereço ou do jogador |
| Código perigoso (`eval`, `new Function`) | Não existe, nem no código do jogo nem no pacote final |
| Link externo | Um só: o Instagram da Snowdrop, que abre em outra aba |
| Ferramenta de depuração `window.sherex` | Só existe na versão de desenvolvimento. Não vai para o site público |

## Reforços aplicados

1. **Política de Segurança de Conteúdo (CSP)** em `index.html`. É uma regra que o
   navegador obedece: "esta página só pode carregar arquivos do próprio site". Se um
   dia alguém conseguisse colocar um código estranho na página, o navegador se
   recusaria a executá-lo ou a enviar dados para outro endereço. A regra ficou assim:

   ```
   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
   img-src 'self'; font-src 'self' data:; connect-src 'self'; worker-src 'self';
   media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'
   ```

   Ela ficou mais fechada do que o ponto de partida sugerido. Cada exceção foi
   testada e só ficou o que o jogo realmente precisa:
   - `style-src 'unsafe-inline'`: o jogo pinta algumas coisas direto no HTML
     (a cor do nome de quem fala, a largura das barras de memória e de vida).
     Sem essa permissão o navegador bloqueou 64 desses estilos e a interface
     ficou quebrada. Estilo não executa código, então o risco é baixo.
   - `font-src data:`: uma das fontes é pequena e vai embutida dentro do arquivo
     de estilos, e não como arquivo separado. Sem isso o navegador bloqueou essa
     fonte.
   - `data:` e `blob:` em imagens, conexões, áudio e workers foram **retirados**.
     As texturas do jogo são desenhadas na hora e o som é gerado pelo próprio
     navegador, então nada disso é usado. Foi testado: nenhuma violação.
   - `frame-ancestors` não foi usado porque não funciona nesse formato (`<meta>`).
     O GitHub Pages não deixa configurar cabeçalhos próprios.

2. **Política de referência** (`<meta name="referrer" content="strict-origin-when-cross-origin">`):
   quando alguém sai do jogo por um link, o outro site recebe no máximo o
   endereço principal, nunca o endereço completo da página.

3. **Link do Instagram** com `rel="noopener noreferrer"`: a aba do Instagram não
   consegue mexer na aba do jogo e não recebe de qual página o jogador veio.

## Como foi testado

Com a versão de produção (`npm run build -- --base=./`, igual à publicada), servida
localmente, num navegador Chromium automatizado que registrava todo erro de console
e toda violação da CSP:

- Tela inicial: clique para jogar e quarto 3D aparecendo, com fontes e estilos corretos.
- `/?arena`: cartão "LUTAR!", luta começando, andando e atacando por alguns segundos.
- `/?arena=gringo`: luta direto contra o chefe.
- `/?final=justica`: falas, cartão do final, créditos e cena pós-créditos. O link do
  Instagram foi clicado: abriu em outra aba, sem acesso à aba do jogo e sem enviar a
  página de origem.
- Computador do quarto (gerenciador de tarefas, arquivos, mensagens e lixeira), testado
  com a mesma CSP na versão de desenvolvimento, que é a única que tem o atalho para
  abri-lo direto.

Resultado: **0 violações de CSP e 0 erros de console** em todos os caminhos.
`npx tsc --noEmit` e `npm run build` rodaram sem erros.

## Aguenta muitos jogadores ao mesmo tempo?

**Sim. Na prática, não existe limite de jogadores simultâneos.**

- O jogo roda **inteiro no computador ou celular de cada jogador**. O "servidor" (GitHub
  Pages) só entrega os arquivos do jogo, como se fosse um download. Toda a
  "inteligência" (gráficos, luta, história, som) acontece no aparelho do jogador.
- Esses arquivos são estáticos e saem da CDN do GitHub Pages (Fastly), uma rede de
  servidores espalhada pelo mundo e feita para aguentar muito tráfego. Mil pessoas
  jogando ao mesmo tempo não pesam mais no servidor do que mil pessoas abrindo uma
  página comum.
- Não há servidor nosso que possa cair, ficar lento ou "lotar".

### O limite real: banda mensal do GitHub Pages

O GitHub Pages tem um **limite flexível de 100 GB de transferência por mês**.
"Flexível" quer dizer que ele não corta o site no primeiro byte a mais. É uma
referência de uso aceitável.

Conta aproximada:

- Cada visita nova baixa cerca de **544 KB**.
- 100 GB ÷ 544 KB ≈ 100.000.000 KB ÷ 544 KB ≈ **184 mil visitas por mês**.
  Pela conta em binário (1 GB = 1.048.576 KB) dá ≈ 193 mil.
- Ou seja, **algo na ordem de 180 a 190 mil visitas por mês**, ou mais de 6 mil por dia,
  todos os dias.
- Na prática rende mais: quem volta ao jogo aproveita o cache do navegador. Ele só
  pergunta ao servidor se algo mudou e, se não mudou, não baixa tudo de novo.

### E se passar do limite?

- O GitHub costuma **avisar por e-mail** e, em caso de abuso persistente, pode
  **limitar a velocidade** ou pedir para mover o site. Não há cobrança surpresa: o
  GitHub Pages não cobra por banda.
- Se o jogo "viralizar" de verdade, dá para publicar os mesmos arquivos (a pasta `dist`)
  em outro serviço gratuito para sites estáticos, como **Cloudflare Pages** (banda sem
  limite no plano grátis), **Netlify** ou **Vercel**. A mudança leva minutos, porque o
  jogo não depende de nada do GitHub.

### Desempenho depende do aparelho de cada jogador

Como o jogo roda no aparelho de quem joga, a fluidez depende do **computador ou
celular de cada um**, e não do servidor. É um jogo 3D pensado para **computador com
teclado e mouse**. Em PCs muito antigos ou celulares pode ficar lento ou difícil de
controlar. Vale avisar isso na divulgação ("melhor no computador").

## Riscos que ficam (todos baixos)

1. **Atalhos de teste ficam acessíveis no site público.** `?arena`, `?arena=treino`,
   `?arena=gringo`, `?final=justica` e `?final=traicao` deixam qualquer pessoa pular
   direto para a luta ou para um final.
   - Por que é inofensivo: o jogo é para um jogador só, não tem placar online, ranking
     nem prêmio. Pular etapas só "estraga a surpresa" de quem escolhe fazer isso. Os
     valores são comparados com palavras fixas e nunca aparecem na tela, então não
     abrem brecha de segurança.
   - **Recomendação: manter.** Eles são úteis para testar o jogo, para gravar vídeos
     de divulgação e para quem quer rever a luta ou o final sem jogar tudo de novo.
     Se um dia houver placar ou conquistas, aí sim vale escondê-los da versão pública.

2. **Renomear o repositório muda o endereço do site.** O endereço do GitHub Pages usa o
   nome do repositório: hoje é `https://1victorneves2.github.io/XEREX/`. Se o repositório
   for renomeado para `SHEREX`, o site passa a ser `https://1victorneves2.github.io/SHEREX/`
   e **os links antigos param de funcionar** (o GitHub não redireciona sites do Pages).
   **Decida o nome antes de divulgar.** Se quiser um endereço que nunca mude, dá para
   usar um domínio próprio (ex.: `sherex.com.br`) apontando para o GitHub Pages.

3. **Outros sites podem colocar o jogo dentro de uma moldura (iframe).** Para impedir isso
   é preciso um cabeçalho que o GitHub Pages não permite configurar. Como o jogo não tem
   login, compra nem nenhum botão sensível, isso não causa dano. No máximo alguém
   "exibe" o jogo em outro site.

4. **A segurança da conta do GitHub é a segurança do site.** Quem entrar na conta
   `1victorneves2` pode trocar o jogo publicado. Recomendado: autenticação em dois
   fatores (2FA) ligada na conta do GitHub.
