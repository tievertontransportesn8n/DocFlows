# DocFlows

Central de documentação corporativa e **visualização de dados do seu banco existente**, orientada a metadados. Você cria telas e mapeia campos por SQL, sem alterar o banco de origem.

---

## 1. O que a aplicação faz

- **Telas dinâmicas**: cada tela é um `SELECT` no seu banco. As colunas retornadas são mapeadas para campos com rótulo, tipo e visibilidade.
- **Filtro por setor no servidor**: se a tela tiver uma coluna de setor, o usuário comum vê apenas as linhas do próprio setor.
- **Permissões por tipo de usuário**: `ADMIN` cria e altera tudo; qualquer outro perfil é somente leitura e restrito ao seu setor.
- **Atalhos de edição de campo**: clique no cabeçalho da coluna e pressione `F2` ou `Ctrl+F4` para abrir o editor daquele campo (somente admin).
- **Integração com banco**: tela para informar host, porta, database, usuário, senha e SSL, com botão **Testar conexão**.
- **Documentação interna**: categorias (Projetos, Regras de Negócio, Automações, Power BI, Infraestrutura, POPs) com editor Markdown e versionamento.
- **Auditoria**: criação/alteração de conexões, telas, campos e documentos registradas em `audit_logs`.

---

## 2. Arquitetura

```
Navegador
   │
   ▼
Next.js (App Router, SSR)
   │  Server Actions / Route Handlers
   │  RBAC no servidor (lib/screen-access.ts)
   ▼
PostgreSQL de metadados  ──►  PostgreSQL/MySQL/MariaDB externo
(usuários, telas, campos)      (somente SELECT, limite de 500 linhas)
```

- **Metadados** (usuários, setores, telas, mapeamentos, auditoria) ficam no banco apontado por `DATABASE_URL`.
- **Dados de negócio** ficam no seu banco, acessado por conexão configurada na interface.
- A senha do banco externo é cifrada com **AES-256-GCM** usando `DOCFLOWS_SECRET` e nunca retorna pela API.

---

## 3. Estrutura de pastas

```
docflows/
├── start.sh                  # inicialização Linux/Ubuntu
├── start.bat                 # inicialização Windows
├── .env.example              # modelo de variáveis
├── README.md
└── nextjs_space/
    ├── app/
    │   ├── (auth)/login       # login (Server Action, sem CSRF no cliente)
    │   ├── (main)/
    │   │   ├── page.tsx       # início
    │   │   ├── telas/[slug]   # tela dinâmica de dados
    │   │   ├── docs/...       # documentação markdown
    │   │   └── admin/
    │   │       ├── integracao # credenciais do banco + testar conexão
    │   │       ├── telas      # telas e mapeamento de campos
    │   │       ├── usuarios   # gestão de usuários
    │   │       └── setores    # gestão de setores
    │   └── api/
    │       ├── admin/datasources/...   # CRUD + teste de conexão
    │       ├── admin/screens/...       # CRUD de telas + campos + colunas
    │       ├── admin/fields/[id]       # atualização de campo
    │       └── screens/[slug]/data     # dados com filtro de setor
    ├── components/
    │   ├── admin/datasource-manager.tsx
    │   ├── admin/screens-manager.tsx
    │   ├── screens/data-screen.tsx     # tabela + atalhos F2 / Ctrl+F4
    │   └── layout/sidebar.tsx
    ├── lib/
    │   ├── crypto.ts          # AES-256-GCM
    │   ├── external-db.ts     # pool, teste, SQL somente leitura
    │   ├── screen-access.ts   # RBAC + auditoria
    │   └── db.ts              # Prisma (metadados)
    └── prisma/schema.prisma
```

---

## 4. Início rápido — Ubuntu / Linux

```bash
# 1. Requisitos: Node.js 20+ e Yarn
node -v

# 2. Entre no diretório do projeto
cd /caminho/para/docflows

# 3. Configure as variáveis
cp .env.example nextjs_space/.env
nano nextjs_space/.env      # ajuste DATABASE_URL, AUTH_SECRET, DOCFLOWS_SECRET

# 4. Inicie
ychmod +x start.sh
./start.sh
```

O script instala dependências, gera o cliente Prisma, sincroniza o schema (aditivo), faz o build e sobe o servidor em `http://SEU_IP:3000`.

Para outra porta: `PORT=8080 ./start.sh`

---

## 5. Início rápido — Windows

1. Instale **Node.js 20+** (https://nodejs.org).
2. Copie a pasta do projeto para o servidor.
3. Copie `.env.example` para `nextjs_space\.env` e edite `DATABASE_URL`, `AUTH_SECRET` e `DOCFLOWS_SECRET`.
4. Dê duplo clique em **`start.bat`** (ou execute no Prompt de Comando).
5. Acesse `http://localhost:3000` ou `http://IP-DO-SERVIDOR:3000`.

Para liberar acesso externo, permita a porta no Firewall do Windows:

```cmd
netsh advfirewall firewall add rule name="DocFlows 3000" dir=in action=allow protocol=TCP localport=3000
```

---

## 6. Primeiro acesso

| Perfil | Usuário | Senha |
|---|---|---|
| Administrador | `admin` | `admin123` |

O login é feito por **usuário + senha**. O administrador define perfil e setor em **Administração → Usuários**, que lê os usuários direto do banco configurado (seção 8.1). A senha fica na tabela `users` (bcrypt) ou na tabela do seu banco, via login externo (seção 8.2).

---

## 7. Configurar a integração com o seu banco

1. Entre como admin e abra **Administração → Integração**.
2. Clique em **Nova conexão**, escolha o **tipo de banco** (PostgreSQL ou MySQL/MariaDB) e informe nome, host, porta, database, usuário e senha.
3. Marque **Usar SSL** se o servidor exigir.
4. Clique em **Salvar e testar** — a conexão é validada na hora.
5. Use **Testar** a qualquer momento para revalidar.

> Recomendado: crie no seu banco um usuário **somente leitura** para o DocFlows.
> ```sql
> CREATE USER docflows_ro WITH PASSWORD 'senha_forte';
> GRANT CONNECT ON DATABASE producao TO docflows_ro;
> GRANT USAGE ON SCHEMA public TO docflows_ro;
> GRANT SELECT ON ALL TABLES IN SCHEMA public TO docflows_ro;
> ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO docflows_ro;
> ```

---

## 8. Criar uma tela e mapear campos

1. **Administração → Telas e campos → Nova tela**.
2. Informe nome, slug (vira a URL `/telas/slug`), fonte de dados e o **SQL base**:
   ```sql
   SELECT id, nome_cliente, setor, valor_total, dt_emissao FROM clientes
   ```
3. Em **Coluna de setor**, informe o nome da coluna que identifica o setor (ex.: `setor`).
4. Opcionalmente vincule a tela a um setor em **Setor da tela**.
5. Clique em **Campos → Detectar colunas** e mapeie cada coluna, ou crie manualmente.
6. Cada campo tem: coluna SQL, rótulo, tipo (`text`, `number`, `date`, `datetime`, `boolean`, `badge`, `currency`), visibilidade, editabilidade e ordem.

### Atalhos na tela de dados
| Atalho | Ação |
|---|---|
| `F2` | Edita o campo da coluna selecionada |
| `Ctrl+F4` | Mesma ação, alternativa |
| Clique no cabeçalho | Seleciona a coluna |

Os atalhos só funcionam para `ADMIN`.

O editor aberto pelo `F2` permite alterar **rótulo**, **chave (coluna)**, **SQL do campo**, **tipo**, **ordem**, **visível** e **editável**. O botão **Editar campo** faz o mesmo sem teclado (em Windows/Linux o `Ctrl+F4` costuma ser capturado pelo sistema).

### Telas de exemplo já criadas

| Tela | URL | SQL base | Filtro de setor |
|---|---|---|---|
| Automações | `/telas/automacoes` | `SELECT * FROM automacoes` | coluna `setor` |
| Usuários por setor | `/telas/usuarios-por-setor` | `SELECT ... FROM users` | coluna `setor` |

A tabela `automacoes` é um **exemplo** criado no banco interno para demonstrar a tela; ao apontar a tela para o seu banco, troque o SQL base para a sua tabela real.

> A antiga tela `usuarios` foi desativada: os usuários agora são lidos direto do banco na aba **Administração → Usuários** (seção 8.1).

---

## 8.1 Usuários direto do banco (Administração → Usuários)

A aba **Administração → Usuários** não usa telas: ela executa um `SELECT` na fonte de dados configurada e mostra o resultado na própria aba.

1. Abra **Administração → Usuários** e clique em **Origem dos dados**.
2. Escolha a **fonte de dados** (cadastrada em **Administração → Integração**).
3. Informe o `SELECT` dos usuários. A consulta padrão lê a base do ERP (`appusu`):
   ```sql
   select u.nomecomplusa                                                as nome,
          u.nomeusa                                                     as usuario,
          u.senhausa                                                    as senha,
          case when u.ativousa = 'S' then 'Ativo' else 'Inativo' end    as situacao,
          u.emailusa                                                    as email
     from appusu u
    where (u.ativousa = 'S' or u.ativousa = 'A')
   ```
   A coluna `senha` é lida pela consulta, mas nunca é devolvida pela API nem exibida.
4. Clique em **Salvar consulta e carregar campos**. As colunas retornadas são mapeadas automaticamente e os campos da consulta anterior que deixaram de existir são removidos (campos com SQL próprio são mantidos).
5. Clique no cabeçalho de uma coluna e pressione `F2` (ou `Ctrl+F4`) para ajustar **rótulo**, **chave**, **SQL do campo**, **tipo**, **ordem** e visibilidade.
6. Clique em **Editar** na linha para definir **nome**, **cargo**, **setor**, **coordenação**, **perfil**, **nível**, **status** e **o que o usuário pode usar**.

O banco externo serve apenas como carga de dados e **nunca é alterado**. Depois de carregado, o cadastro editado no DocFlows prevalece sobre a origem.

Como funciona a gravação: todos os dados da edição são gravados na tabela local `users`, usando somente o **usuário** da linha como chave (o e-mail é apenas exibido). Se o usuário ainda não existir localmente, ele é criado. Por isso o `SELECT` precisa devolver uma coluna de usuário (`username`, `usuario` ou `login`).

A consulta é somente leitura (`SELECT`/`WITH`), com limite de 500 linhas e timeout de 15s.

### 8.1.1 Banco externo x banco interno

No topo da aba **Administração → Usuários** há um seletor:

- **Banco externo (Integração)**: usuários lidos do banco integrado.
- **Banco interno (DocFlows)**: usuários gravados no DocFlows, criados manualmente ou já carregados do banco externo. Aqui ficam o botão **Adicionar usuário** e a troca de senha local.

Usuário é obrigatório e único (3 a 60 caracteres); senha com mínimo de 6, gravada em bcrypt. Rotas: `GET/POST /api/users` e `PUT /api/users/[id]` (somente ADMIN, com auditoria).

### 8.1.2 Módulos por usuário

Na edição, marque o que o usuário pode usar: Chamados, Organograma, Lembretes, Kanban, EVA IA e cada categoria de documentação. Sem configuração, tudo fica liberado; `ADMIN` acessa sempre tudo. A regra vale no servidor (páginas, APIs e busca) e mudanças de perfil, setor, módulos ou inativação têm efeito imediato, sem novo login. Os módulos bloqueados ficam em `users.blocked_modules` (`lib/modules.ts`).

---

## 8.1.3 Logs do sistema (Administração → Logs do sistema)

Histórico de acessos e ações, visível somente para `ADMIN`.

- **Atividades**: login, logout, tentativas recusadas e criações, alterações e exclusões em cada tela. Filtros por tela, período, usuário e tipo de ação.
- **Sessões**: início, fim e tempo de sessão. O navegador envia um sinal por minuto; sem sinal pelo tempo configurado (padrão de 15 minutos), a sessão é encerrada no último sinal.
- **Configurar**: prazo de guarda (padrão de 1 semana; os registros mais antigos são apagados automaticamente), tempo para encerrar a sessão e registro do Kanban e dos Lembretes.
- **Exportar CSV**: baixa o resultado dos filtros atuais (até 50 mil registros).

Senhas, nomes de quadros, listas e tarefas do Kanban e o texto dos lembretes nunca são gravados.

Em um banco já existente, crie a estrutura com o script aditivo (não use `db push --accept-data-loss`). Na pasta `nextjs_space`:

```bash
yarn install
yarn prisma db execute --file prisma/logs-sistema.sql --schema prisma/schema.prisma
yarn prisma generate
```

---

## 8.1.4 Novidades (página inicial e Administração → Cadastrar Novidades)

**Novidades** é a primeira página após o login, para todos os usuários. No topo ficam sempre as boas-vindas com o nome do usuário, a data e a hora. Cada uma das outras partes só aparece se houver algo em vigor:

- **Carrossel** (topo): somente imagens. Avança sozinho e tem setas para ir e voltar.
- **Novidades em texto** (à esquerda): só o título; ao clicar, abre a descrição formatada.
- **Cards de notícia** (à direita): título, resumo e capa opcionais, e o destino do clique. Endereços externos abrem em nova aba.

Com espaço, os dois painéis ficam lado a lado com o mesmo tamanho; em telas estreitas, um abaixo do outro. Sem nada em vigor, a página mostra só as boas-vindas e o aviso de que não há novidades.

Em **Cadastrar Novidades**, somente `ADMIN` cria, edita e exclui. A entrada em vigor pode ser imediata ou programada, e a expiração pode ter data e hora ou ser indefinida. Páginas abertas se atualizam em até um minuto.

As imagens (PNG, JPG, GIF ou WebP, até 5 MB) ficam no banco (`announcement_images`) e só abrem para usuários autenticados. As que nenhuma novidade usa são apagadas depois de 24 horas, na próxima gravação.

Em um banco já existente, crie a estrutura com o script aditivo, com o sistema parado. Na pasta `nextjs_space`:

```bash
yarn prisma db execute --file prisma/novidades.sql --schema prisma/schema.prisma
yarn prisma generate
```

---

## 8.1.5 Central de avisos (sininho no topo)

Recados com prioridade: o aviso novo abre no centro da tela do destinatário e fica no sininho até ser confirmado (`Entendi`), encerrado ou vencer o prazo de exibição.

- **Quem envia:** administradores (para todos os logados no momento ou para usuários escolhidos) e usuários com nível **Gestor** ou **Coordenador** no organograma (somente usuários escolhidos do próprio setor). Administradores não recebem avisos. A regra é validada no servidor e relida do banco a cada envio.
- **Tipos:** Informativo, Atenção, Urgente e Manutenção / Sistema fora (`lib/notices.ts`).
- **Tela de gestão:** `/avisos` (menu Ferramentas do Usuário → Avisos, só para quem pode enviar): envio, prazo opcional, acompanhamento de quem confirmou e "Encerrar agora".
- **Banco:** aplicar `prisma/avisos.sql` (aditivo e idempotente) e gerar o cliente. Na pasta `nextjs_space`:

```bash
yarn prisma db execute --file prisma/avisos.sql --schema prisma/schema.prisma
yarn prisma generate
```

---

## 8.1.6 Chamados

Menu **Chamados**. O colaborador vê somente os chamados dele; `ADMIN` vê todos, com notas internas, e forma a equipe de atendimento. A regra vale no servidor (`lib/ticket-service.ts`).

- **Abrir chamado**: conversa guiada, sem IA, que pede a descrição do problema e o impacto. O **assunto** é montado por regra (`lib/ticket-title.ts`), que reconhece o equipamento, sistema ou documento e o problema ou pedido e escreve uma frase nova, como "Impressora do Faturamento não imprime" ou "Instalação de VPN". Quando não reconhece, a conversa pergunta o assunto. Ele também pode ser trocado na revisão. Para ensinar termos novos, inclua-os nas listas desse arquivo. O impacto define a prioridade inicial, visível só para administradores, e o texto sugere a categoria. Setor e e-mail vêm do cadastro do usuário no DocFlows e só são perguntados a quem não os tem. Sem anexo, pede confirmação antes de enviar.
- **Categorias e assuntos**: em **Administração → Configurar chamados**. São as opções oferecidas na abertura; o assunto é opcional e pertence a uma categoria.
- **Resumo**: montado por regra (`summarize` em `lib/tickets.ts`): tira a saudação e mantém as primeiras frases. Aparece na revisão e no topo do chamado, junto com o relato completo.
- **E-mail no primeiro acesso**: depois do login, cada pessoa informa o começo do e-mail; o domínio é fixo (`COMPANY_EMAIL_DOMAIN` em `lib/company-email.ts`). Fica em `users.email`, só no DocFlows, e pode ser trocado no menu do usuário → *Meu e-mail*. Quem escolhe *Informar depois* é perguntado no próximo login.
- **Anydesk**: o informado em um chamado fica em `users.anydesk` e preenche os próximos. Pode ser trocado na abertura ou pelo administrador em **Usuários → Editar**.
- **Atendimento**: respostas, campo **Nota** (só administradores veem; SQL e código são indentados por `lib/note-format.ts`), anexos de até 10 MB, situação, prioridade, categoria e responsável. A tela é uma conversa em balões, com um ícone (fone para a equipe, pessoa para o solicitante) e o nome de quem escreveu ao lado (`components/tickets/ticket-chat.tsx`): à direita ficam as mensagens de quem está lendo (para administradores, as de toda a equipe) e à esquerda as da outra pessoa. Enter envia e Shift+Enter quebra a linha.
- **Chamado resolvido**: o botão **Problema resolvido**, no topo do chamado, aparece para o solicitante e para a equipe. A conversa é encerrada e o colaborador não pode reabrir; se o problema voltar, abre outro chamado. Somente um administrador pode corrigir a situação, no painel lateral.
- **Histórico de mudanças**: situação, prioridade, categoria e responsável ficam nos Logs do sistema e não aparecem na conversa.
- **Avisos no sininho**: com o som escolhido nos Lembretes (o botão de silenciar também vale aqui). O dono do chamado é avisado quando a equipe responde ou muda a situação; os administradores, somente quando um chamado é aberto. Clicar abre o chamado. Notas, prioridade, categoria e responsável não geram aviso. Ficam em `ticket_alerts` (`lib/ticket-alerts.ts`) e são consultados a cada 15 segundos.
- **E-mail**: abertura, respostas e mudanças de situação, categoria ou responsável vão para o e-mail informado no chamado. Notas e mudanças de prioridade nunca são enviadas. A conta de envio fica no `.env` (reinicie o servidor depois de mudar); sem `CHAMADOS_SMTP_HOST` e `CHAMADOS_SMTP_FROM`, nenhum aviso sai:
  ```env
  CHAMADOS_SMTP_HOST=smtp.office365.com
  CHAMADOS_SMTP_PORT=587
  # starttls | ssl | none
  CHAMADOS_SMTP_SECURITY=starttls
  CHAMADOS_SMTP_USER=
  CHAMADOS_SMTP_PASS=
  CHAMADOS_SMTP_FROM=
  CHAMADOS_SMTP_FROM_NAME=Chamados TI
  # Opcionais: caixa da equipe e endereço usado no botão do e-mail
  CHAMADOS_EMAIL_EQUIPE=
  CHAMADOS_APP_URL=
  ```
- **Chamados antigos (HESK)**: ao salvar ou testar a conexão MySQL/MariaDB do HESK em **Administração → Integração**, os chamados são copiados na hora, sem alterar a origem, e o resultado aparece na tela. O banco é reconhecido pela estrutura das tabelas (`lib/ticket-import.ts`). A rota `POST /api/admin/tickets/import` faz o mesmo. Pode ser repetida: traz os novos e não sobrescreve os já alterados no DocFlows. Os arquivos anexados continuam no servidor do HESK; só os nomes são trazidos.
- **Vínculo**: cada pessoa do sistema antigo é ligada a um usuário pela rota `PATCH /api/admin/tickets/requesters`, também sem tela. Sem vínculo, só administradores veem os chamados dela.

Em um banco já existente, crie a estrutura com o script aditivo. Na pasta `nextjs_space`:

```bash
yarn install
yarn prisma db execute --file prisma/chamados.sql --schema prisma/schema.prisma
yarn prisma generate
```

---

## 8.2 Login usando a tabela de usuários do seu banco

1. **Administração → Integração → editar a conexão**.
2. Ative **Login por esta tabela de usuários**.
3. Informe o SQL de autenticação, que recebe o login em `$1`:
   ```sql
   select u.nomecomplusa as nome, u.nomeusa as usuario, u.senhausa as senha
     from appusu u
    where u.ativousa = 'S'
      and lower(u.nomeusa) = lower($1)
   ```
4. Salve. O login tenta primeiro a tabela local e, se não encontrar, valida no banco externo.

Regras: a senha precisa estar em **MD5 hexadecimal** (formato de `appusu.senhausa`) ou **bcrypt**; senhas em texto puro são recusadas. A senha externa nunca é copiada para o DocFlows, e usuários inativados no DocFlows continuam bloqueados mesmo com a senha certa. Colunas aceitas: `password_hash` (ou `senha`/`password`), `username` (ou `usuario`/`login`), `name` (ou `nome`) e `role` (ou `perfil`) — `ADMIN` concede administração, qualquer outro valor entra como `LEITOR`. O usuário validado é espelhado na tabela local para a sessão e o filtro de setor funcionarem.

---

## 9. Permissões

| Capacidade | ADMIN | Demais perfis |
|---|---|---|
| Ver qualquer tela | ✅ | apenas o próprio setor |
| Criar/editar telas e campos | ✅ | ❌ |
| Gerenciar conexões de banco | ✅ | ❌ |
| Gerenciar usuários e setores | ✅ | ❌ |
| Editar documentos | ✅ | ❌ (leitura) |

O filtro de setor é aplicado **no servidor**, dentro da consulta SQL — não depende da interface.

---

## 10. Camadas de segurança

1. **Sessão JWT** assinada; rotas e APIs validam `auth()` no servidor.
2. **RBAC no servidor** (`lib/screen-access.ts`), nunca só no cliente.
3. **Credenciais cifradas** com AES-256-GCM; a senha nunca é devolvida pela API.
4. **SQL somente leitura**: apenas `SELECT`/`WITH`, sem `;` múltiplo, com bloqueio de `INSERT/UPDATE/DELETE/DROP/ALTER/...`.
5. **Limite de 500 linhas** e timeout de 15s por consulta.
6. **Identificadores validados** (`^[A-Za-z_][A-Za-z0-9_]*$`) antes de entrar no SQL.
7. **Auditoria** de ações administrativas em `audit_logs`.
8. **Pool efêmero** (máx. 2 conexões) encerrado após cada consulta.

---

## 11. Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `DATABASE_URL` | Banco de metadados do DocFlows |
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | Assinatura da sessão |
| `DOCFLOWS_SECRET` | Chave de cifra das credenciais externas |
| `HOST` | Interface de escuta (padrão `0.0.0.0`) |
| `PORT` | Porta (padrão `3000`) |

Gere segredos com:

```bash
openssl rand -base64 32
```

---

## 12. API

| Método | Rota | Descrição |
|---|---|---|
| GET/POST | `/api/admin/datasources` | lista / cria conexão |
| PUT/DELETE | `/api/admin/datasources/[id]` | atualiza / remove |
| POST | `/api/admin/datasources/[id]/test` | testa conexão |
| GET/POST | `/api/admin/screens` | lista / cria tela |
| PUT/DELETE | `/api/admin/screens/[id]` | atualiza / remove tela |
| GET/POST | `/api/admin/screens/[id]/fields` | lista / cria campo |
| POST | `/api/admin/screens/[id]/columns` | detecta colunas do SQL |
| PUT/DELETE | `/api/admin/fields/[id]` | atualiza / remove campo |
| GET | `/api/screens/[slug]/data?q=&sector=` | dados com filtro de setor |

---

## 13. Problemas comuns

**“Usuário ou senha incorretos”** — confirme o usuário no banco (`SELECT username, is_active FROM users;`) e que a senha foi gravada em bcrypt.

**“Tabela não encontrada no database …”** — a conexão funciona, mas aponta para o database errado (ex.: `postgres` em vez de `Rodoeverton_Homologacao`). Corrija o campo **Database** em **Administração → Integração**. O botão **Testar** acusa databases sem tabelas e lista os demais do servidor.

**“Falha ao consultar o banco externo”** — use **Testar** na tela de Integração; verifique firewall entre o servidor do DocFlows e o banco, e se o usuário tem `SELECT`.

**Depois de um `git pull`** — rode `yarn install` e inicie normalmente. `yarn dev` e `yarn start` aplicam sozinhos todos os `prisma/*.sql` no banco do DocFlows (`scripts/update-db.mjs`); para aplicar sem iniciar, use `yarn db:update`. Em produção, rode também `yarn build`. Todo script novo em `prisma/` deve ser aditivo e poder rodar várias vezes.

**Tela em branco / erro de schema** — rode `yarn prisma db push --skip-generate` dentro de `nextjs_space`.

**Porta ocupada** — `PORT=8080 ./start.sh` (Linux) ou `set PORT=8080 && start.bat` (Windows).

---

## 14. Instalação local com executáveis

O projeto é distribuído em dois pacotes que já contêm a aplicação compilada, o runtime Node.js e os scripts de banco:

| Sistema | Arquivo | Banco local |
|---|---|---|
| Windows 10/11 x64 | `DocFlows-Setup-1.0.0-x64.exe` | PostgreSQL 17 na porta 5433, serviço `docflows-pg` |
| Ubuntu 22.04/24.04 x64 | `docflows-linux-x64.run` | PostgreSQL do sistema na porta 5432 |

Windows: execute o `.exe` como administrador; ele instala em `C:\Program Files\DocFlows`, cria o banco e os atalhos. Se a etapa "Configurando PostgreSQL local e banco de dados" falhar, use **Menu Iniciar → DocFlows → Reparar banco de dados** e consulte `setup.log`, `pg-install.log` e `pg-install.err.log` em `C:\Program Files\DocFlows`.

Linux:

```bash
chmod +x docflows-linux-x64.run
sudo ./docflows-linux-x64.run          # --port 3000 | --db-password SENHA | --uninstall
sudo start                             # inicia e confirma a aplicação
sudo docflows start|stop|restart|status|logs|url
```

O banco próprio guarda documentos, permissões e auditoria; a base de usuários continua vindo do banco externo configurado em **Administração → Integração** e mapeada com **F2 em Administração → Usuários**.

### Organograma

A aba **Organograma** (menu lateral, seção Empresa) monta a estrutura hierárquica a partir dos usuários: Diretoria, Gestores, Coordenadores e Colaboradores agrupados por setor. O administrador clica no cartão da pessoa e define nível, cargo, setor, coordenação e ordem. Os níveis ficam em `users.org_level` (`OrgLevel`: DIRETOR, GESTOR, COORDENADOR, COLABORADOR) e a ordem em `users.org_order`. A API é `GET/PUT /api/organograma` (escrita restrita a ADMIN).

### Identidade visual

Paleta em tons de cinza, preto e amarelo da Rodoeverton (`--primary: 43 96% 47%`). Os arquivos `public/rodoeverton-logo.png` (logo completa, usada no login) e `public/rodoeverton-icon.png` (marca, usada na sidebar, no organograma e como favicon) são os ativos da marca.

### DBeaver

| Campo | Windows | Linux |
|---|---|---|
| Host | `127.0.0.1` | `127.0.0.1` |
| Porta | `5433` | `5432` |
| Banco | `docflows` | `docflows` |
| Usuário | `docflows` | `docflows` |
| Senha | `docflows` | `docflows` (ou a de `--db-password`) |

As senhas padrão são de primeira instalação e devem ser trocadas com `ALTER ROLE docflows PASSWORD '...'`, atualizando depois `DATABASE_URL` no `.env`.

---

## 15. Desenvolvimento

### Windows com PostgreSQL no Docker Desktop

O Compose usa PostgreSQL 17 e publica o banco somente em `127.0.0.1:5433`, conforme a porta Windows documentada acima. Na raiz do projeto:

```powershell
docker compose up -d postgres
```

Configure `nextjs_space\.env` (copie `.env.example` se ainda não existir), usando:

```env
DATABASE_URL="postgresql://docflows:docflows@127.0.0.1:5433/docflows?schema=public"
```

Defina também valores seguros para `AUTH_SECRET` e `DOCFLOWS_SECRET`. Depois, com Node.js 20.9+ e Yarn instalados:

```powershell
cd nextjs_space
yarn install
yarn setup
yarn dev
```

A aplicação fica em `http://localhost:3000`. O volume `docflows-postgres-data` preserva os dados; para parar o banco sem removê-los, execute `docker compose stop postgres`.

Para alterar a senha do banco, defina `POSTGRES_PASSWORD` no arquivo `.env` da raiz antes de criar o volume e use a mesma senha em `DATABASE_URL`.

### Comandos de desenvolvimento

```bash
cd nextjs_space
yarn install
yarn prisma generate
yarn prisma db push --skip-generate
yarn dev        # http://localhost:3000
yarn build      # build de produção
yarn lint       # eslint
```
