# ERLMatador Live Tools

## Render + Netlify

No Render, use Node.js 24, build `npm ci && npm run build`, start `npm start` e health check `/health`. Configure:

- `DATABASE_URL` com o Transaction pooler do Supabase.
- `GEMINI_API_KEY` com a chave do Google.
- `ALLOWED_ORIGINS=https://livetools.netlify.app`.
- `APP_PASSWORD` com uma senha longa e exclusiva para o painel.
- `NODE_VERSION=24`.

No Netlify, adicione `VITE_API_URL` com a URL HTTPS do serviço Render e refaça o deploy. Essa variável contém apenas o endereço público da API. A senha do painel é solicitada na interface e fica na sessão da aba. As credenciais do banco e do Gemini ficam no servidor.

A URL gerada pelo menu Overlay inclui uma chave restrita aos alertas. Ao trocar `APP_PASSWORD`, gere a URL novamente. A voz nativa do Windows requer a execução local do servidor. O plano gratuito do Render pode suspender o serviço por inatividade.

## Supabase / PostgreSQL

Configure `DATABASE_URL` no `.env` com a URI do Transaction pooler. Para migrações, use `DIRECT_URL` com a URI do Session pooler. As credenciais ficam no servidor.

- `npm.cmd run setup` gera os clientes SQLite e PostgreSQL.
- `npm.cmd run db:deploy` aplica as migrações em PostgreSQL.
- `npm.cmd run db:import` importa o SQLite para um destino vazio e compara os rankings.

Com `DATABASE_URL` configurada, o servidor utiliza PostgreSQL. Sem ela, utiliza SQLite. Antes da importação, encerre a captura e faça backup do SQLite. Os IDs, horários e lançamentos são preservados. As tabelas PostgreSQL têm RLS ativado e acesso de dados restrito ao servidor.

Painel local para acompanhar a live pública de **@erlmatador** e simular eventos. A interface roda no navegador e o servidor escuta somente no endereço de loopback do Windows.

## Iniciar no Windows

Com o Node.js instalado, dê dois cliques em `Iniciar ERLMatador.cmd`. O arquivo prepara o banco, compila o painel e abre o navegador. Mantenha a janela do servidor aberta enquanto usar o painel.

Use Node.js **24 LTS** ou **22.12+** da linha 22. Abra o PowerShell na pasta do projeto e execute:

```powershell
npm.cmd ci
npm.cmd run setup
npm.cmd run dev
```

Abra [o painel local](http://127.0.0.1:5173). Com a live pública no ar, clique em **Conectar ao TikTok**. Para experimentar sem uma live ativa, clique em um dos cinco botões de **Simulador de eventos**. O alerta aparece no próprio painel e o evento entra no feed com a origem **Simulado**.

Para usar o painel compilado com um único servidor local:

```powershell
npm.cmd run build
npm.cmd start
```

Nesse modo, abra [o painel compilado](http://127.0.0.1:4173). Use **Ctrl+C** para encerrar. Para executar os testes, rode `npm.cmd test`.

## Leitor do chat

No painel **Leitor do chat**, selecione uma voz local em português e clique em **Testar voz**. **Ativar leitura** toca uma amostra e começa a ler as próximas mensagens do chat. Para testar sem live, clique em **Mensagem** no simulador após ativar a leitura.

O navegador usa as vozes locais que o Windows disponibiliza, com preferência por português do Brasil no modo automático. Se a lista estiver vazia, adicione uma voz portuguesa nas configurações de **Fala** do Windows e reabra o Edge ou Chrome. O áudio sai pelo dispositivo de reprodução do navegador. Para capturar esse áudio na transmissão, use a captura de áudio correspondente no LIVE Studio.

A opção **Voz do Windows (português do Brasil)** usa diretamente a síntese local e a saída padrão do Windows. O leitor também recorre a essa opção se a voz do navegador falhar.

Para usar as vozes do Google, crie uma chave no [Google AI Studio](https://aistudio.google.com/api-keys) e salve `GEMINI_API_KEY=sua_chave` no arquivo `.env` da pasta do projeto. O Git ignora esse arquivo. Em **Leitor do chat → Voz e áudio**, use **Gerar amostra** para comparar as vozes. Para ler o chat, escolha uma voz do grupo **Google Gemini** no campo **Voz** e ative a leitura. Cada leitura Gemini envia ao Google o texto após os filtros e usa uma chamada da API. Se houver falha ou limite de cota, o leitor passa a usar a voz do Windows. Clique em **Retomar Gemini** para tentar novamente. A voz Google escolhida fica salva no navegador.

Marque **Ler o nome do espectador** para editar **O que o bot fala**. Use `{nome}` para o espectador e `{mensagem}` para o texto do chat, como em `{nome} fala: {mensagem}`. O botão **Testar voz** lê uma amostra com a frase escolhida.

É possível ajustar voz, velocidade, volume e tamanho máximo da mensagem. O leitor pode ignorar links e bloquear termos ou usuários separados por vírgulas. Termos são comparados por trecho, sem distinguir maiúsculas e acentos. A fila aceita até 20 mensagens em espera, com controles para pular a atual ou limpar todas. As preferências ficam salvas no navegador e a leitura é reativada ao conectar ao TikTok quando a opção correspondente estiver marcada.

## Alertas da live

Em **Simulador**, dispare um evento individual ou use **Iniciar sequência** para enviar os cinco tipos com intervalo configurável. **Interromper sequência** cancela os próximos envios. Sair do menu também encerra a sequência. Eventos simulados não entram nos rankings, nas metas ou no histórico.

Em **Overlay**, escolha a posição, copie a URL e cole na fonte **Link** do LIVE Studio, se disponível. O [overlay padrão](http://127.0.0.1:4173/?overlay=alerts) cobre os quatro tipos, e a URL anterior de presentes continua disponível. Mantenha o ERLMatador aberto no mesmo computador. A página é transparente e fica vazia entre alertas. Os botões da prévia enviam testes também às fontes abertas. Atualize a URL no LIVE Studio se mudar a posição, os tipos habilitados ou a duração.

No menu **Alertas**, ative ou desative presentes, seguidores, curtidas e compartilhamentos e ajuste a duração de cada tipo. **Testar alerta** usa o simulador e funciona sem live. Os alertas dos eventos reais aparecem no canto inferior direito em qualquer menu. A fila exibe um alerta por vez e prioriza os outros eventos quando há muitas curtidas. As preferências ficam salvas no navegador.

## Ranking de presentes

Abra **Ranking de presentes** para consultar hoje, este mês, este ano ou todo o histórico. Ordene por diamantes ou quantidade de presentes. Os períodos seguem o horário de Brasília. Presentes simulados ficam fora do ranking.

Escolha **Personalizado** para informar data inicial e final, ambas incluídas. Em **Lançamentos manuais**, registre espectador, data, quantidade e, se souber, diamantes. Os lançamentos entram nos totais e podem ser removidos pela própria lista. Ao atualizar uma instalação existente, rode `npm.cmd run setup` antes de iniciar o servidor para aplicar a migração.

## Dados locais

Em **Alertas**, personalize animações, mensagens e sons por tipo. Nas mensagens, use `{nome}` e `{mensagem}`. Habilite o áudio no painel com um clique. Para usar as novas opções na cena, atualize a URL em **Overlay**. O som da fonte depende da permissão de reprodução automática.

Em **Metas**, configure alvos para eventos de presente, novos seguidores, eventos de curtida e compartilhamentos. O painel conta os eventos reais recebidos desde a abertura ou o último reset. Um combo ou lote conta como um evento. Os alvos ficam salvos no navegador. O progresso reinicia ao recarregar.

Em **Ranking de curtidas**, os totais somam os incrementos com quantidade informada pelo TikTok. Em **Ranking de participação**, cada mensagem, evento de presente, evento de curtida, novo seguidor ou compartilhamento capturado conta uma vez. Os dois menus usam os eventos reais gravados no SQLite e oferecem os filtros Hoje, Este mês, Este ano e Histórico completo no horário de Brasília. Participação não representa tempo assistido.

O comando `setup` gera o Prisma Client e aplica a migração versionada em `prisma/live-tools.db`. O SQLite registra sessões de captura e eventos reais. Eventos simulados, os contadores do painel e as 40 entradas recentes ficam em memória. O horário exibido na sessão é o início da captura local. Uma interrupção abrupta do processo pode deixar o horário de encerramento em branco. Os dados incluem nomes de usuário e mensagens públicas recebidas durante a captura.

## Limitações da conexão

### Boas-vindas por TTS

Em **Leitor do chat → Novos seguidores**, ative ou desative as boas-vindas e personalize a frase (até 300 caracteres). Use `{usuario}` ou `{nome}` para inserir o nome do seguidor. A frase de exemplo vem preenchida e a preferência fica salva no navegador. O botão **Testar boas-vindas** usa “Fulano” e a voz selecionada. Eventos de seguidores reais ou simulados entram na mesma fila do chat, com os mesmos controles de voz, volume, velocidade e recuperação. A leitura precisa estar ativa; usuários bloqueados não recebem anúncio. Mensagens de chat continuam seguindo seus filtros e frase próprios. A captura de seguidores depende da integração não oficial e a fila permanece limitada a 20 mensagens.

### Recuperação do leitor de chat

Falhas de voz não desativam a leitura nem alteram a preferência salva. Se o Gemini falhar, o leitor tenta o Windows do servidor quando disponível, ou uma voz local em português do navegador do espectador que está operando o painel. Na hospedagem Linux do Render, a alternativa é a voz do navegador, não a síntese do Windows no servidor. Sem alternativa, a fila limitada a 20 mensagens aguarda a nova tentativa automática. Falhas temporárias aguardam 30 segundos; respostas de cota aguardam de 60 segundos até 15 minutos, aumentando o intervalo a cada falha. Não há garantia de recuperação enquanto a cota estiver esgotada.

Se o navegador bloquear áudio, clique em **Testar voz** e confira a permissão de som do site. O aviso fica visível no painel; a leitura permanece ativa. Uma mensagem cuja voz local falha pode ser pulada para não travar as seguintes. **Desativar leitura** continua interrompendo a fila e as tentativas pendentes.

### Sons dos presentes

Em **Alertas → Áudio → Presentes**, escolha **Toque curto**, **Toque duplo**, **Vitória** ou **Áudio enviado**. Use **Ouvir som** para testar e ajuste o volume. Novas configurações usam Toque curto para presentes; preferências existentes são mantidas. A opção Sem som e volume zero silenciam o alerta.

Envie um arquivo MP3, WAV ou OGG de até 1 MB. Prefira sons curtos. Um arquivo por vez fica salvo no banco (tabela auxiliar `AlertAudio`, criada automaticamente), inclusive no Supabase, sem depender do disco temporário do Render. Um novo upload substitui o anterior. O envio exige acesso ao painel; a fonte pode apenas ler o áudio. Se o personalizado não puder ser carregado, o sistema tenta Toque curto. Um novo áudio interrompe o personalizado anterior para evitar sobreposição.

Depois de escolher o som, copie novamente a URL em **Overlay** e atualize a fonte do LIVE Studio com **Ativar som** ligado. Para ouvir no painel, use **Habilitar som no painel**; navegadores podem bloquear reprodução automática sem interação. Evite reproduzir simultaneamente painel e fonte na captura para não duplicar o som. Combos usam o evento final capturado, não um toque por atualização parcial do combo.

### Overlay do ranking mensal

No menu **Overlay**, use **Overlay do ranking mensal** para selecionar Top 1 a Top 10 (padrão Top 5), ordenar por Diamantes ou Quantidade de presentes e copiar a URL para uma fonte **Link** do TikTok LIVE Studio. O link é independente dos alertas, tem fundo externo transparente e dispensa login na fonte. Ele contém uma chave somente de leitura: compartilhe apenas onde deseja exibir o ranking.

Os dados são consultados a cada 15 segundos, usam o mês atual de Brasília e mudam automaticamente na virada do mês. A consulta reutiliza o ranking do painel, incluindo lançamentos manuais e excluindo simulações. Se houver falha, a fonte mostra indisponibilidade e tenta novamente, sem apresentar valores antigos como atuais. O ranking depende dos eventos efetivamente capturados; não recupera presentes perdidos durante desconexões. Ao alterar quantidade ou classificação, atualize o link no Studio. Sugestão: largura de 480 px e altura de 770 px para Top 5, ou 1370 px para Top 10.

O controle **Transparência do fundo** vai de 0% (sólido) a 100% (sem preenchimento), com padrão de 50%. Ele mantém os textos visíveis, atualiza a prévia e salva a preferência neste navegador. Copie novamente a URL para aplicar a escolha no LIVE Studio. Links anteriores, sem esse parâmetro, continuam usando 50%.

Os seletores **Cor dos nomes** e **Cor da pontuação** permitem escolher cores independentes, com prévia e preferência salva neste navegador. As cores são incluídas na URL: depois de escolher, copie o novo link para o LIVE Studio. Links anteriores mantêm nomes brancos e pontuação ciano.

- O [TikTok-Live-Connector 2.5.0](https://github.com/zerodytrash/TikTok-Live-Connector/releases/tag/v2.5.0) é uma biblioteca não oficial. A captura anônima é de leitura e usa o nome público do perfil. A etapa não solicita senha, cookies privados ou tokens e não envia mensagens ao TikTok.
- A conexão real exige internet e depende do TikTok e do serviço de assinatura Euler Stream usado pelo conector. Mudanças no protocolo, limites do provedor, restrições da sala e indisponibilidade podem impedir a conexão anônima. A aplicação local e seu simulador não exigem assinatura paga.
- Eventos estão sujeitos a omissões e interrupções. A captura começa ao conectar, não recupera o intervalo perdido e requer uma nova tentativa manual após uma queda. Combos de presentes identificados são gravados no evento de encerramento do combo. Quantidades ausentes são mantidas em branco.
- O TikTok pode agrupar ou omitir curtidas. O sistema guarda o incremento recebido, quando informado. Os eventos registrados não permitem medir tempo de permanência individual com confiabilidade.

## Organização

- `src/` — painel React, componentes locais no padrão shadcn/ui e Tailwind CSS.
- `server/` — servidor Node.js, Socket.IO, conector TikTok e simulador.
- `shared/` — tipos de status e eventos compartilhados.
- `prisma/` — esquema e migração SQLite.

Em **Histórico de lives**, consulte as sessões de captura e filtre seus eventos por tipo. Os horários indicam quando o ERLMatador começou e encerrou a captura. Uma reconexão pode gerar outra sessão para a mesma live. Sessões interrompidas podem aparecer como **Sem encerramento registrado**.
