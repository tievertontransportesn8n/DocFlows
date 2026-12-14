import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  // 1. Roles
  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: { name: 'ADMIN', label: 'Administrador', description: 'Acesso total ao sistema', canViewAll: true, canCreateDocs: true, canEditDocs: true, canPublishDocs: true, canManageUsers: true, canManageStructure: true },
  })
  const editorRole = await prisma.role.upsert({
    where: { name: 'EDITOR' },
    update: {},
    create: { name: 'EDITOR', label: 'Editor', description: 'Cria e edita docs dos seus setores', canViewAll: false, canCreateDocs: true, canEditDocs: true, canPublishDocs: true, canManageUsers: false, canManageStructure: false },
  })
  const leitorRole = await prisma.role.upsert({
    where: { name: 'LEITOR' },
    update: {},
    create: { name: 'LEITOR', label: 'Leitor', description: 'Leitura dos docs liberados', canViewAll: false, canCreateDocs: false, canEditDocs: false, canPublishDocs: false, canManageUsers: false, canManageStructure: false },
  })

  // 2. Sectors
  const sectorTI = await prisma.sector.upsert({ where: { slug: 'ti' }, update: {}, create: { name: 'TI', slug: 'ti', description: 'Tecnologia da Informação' } })
  const sectorLog = await prisma.sector.upsert({ where: { slug: 'logistica' }, update: {}, create: { name: 'Logística', slug: 'logistica', description: 'Operações logísticas' } })
  const sectorFin = await prisma.sector.upsert({ where: { slug: 'financeiro' }, update: {}, create: { name: 'Financeiro', slug: 'financeiro', description: 'Gestão financeira' } })

  // 3. Coordinations
  const coordInfra = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorTI.id, name: 'Infraestrutura' } }, update: {}, create: { name: 'Infraestrutura', slug: 'infraestrutura', sectorId: sectorTI.id, description: 'Servidores, redes e ambientes' } })
  const coordDev = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorTI.id, name: 'Desenvolvimento' } }, update: {}, create: { name: 'Desenvolvimento', slug: 'desenvolvimento', sectorId: sectorTI.id, description: 'Desenvolvimento de sistemas' } })
  const coordOps = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorLog.id, name: 'Operações' } }, update: {}, create: { name: 'Operações', slug: 'operacoes', sectorId: sectorLog.id, description: 'Operações logísticas' } })
  const coordFat = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorLog.id, name: 'Faturamento' } }, update: {}, create: { name: 'Faturamento', slug: 'faturamento', sectorId: sectorLog.id, description: 'Faturamento e notas fiscais' } })
  const coordCP = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorFin.id, name: 'Contas a Pagar' } }, update: {}, create: { name: 'Contas a Pagar', slug: 'contas-a-pagar', sectorId: sectorFin.id, description: 'Pagamentos e contas' } })
  const coordCont = await prisma.coordination.upsert({ where: { sectorId_name: { sectorId: sectorFin.id, name: 'Contabilidade' } }, update: {}, create: { name: 'Contabilidade', slug: 'contabilidade', sectorId: sectorFin.id, description: 'Escrituração contábil' } })

  // 4. Users
  const hash = await bcrypt.hash('8WybAeNWG#', 10)
  const hashDemo = await bcrypt.hash('admin123', 10)
  const hashEditor = await bcrypt.hash('editor123', 10)
  const hashLeitor = await bcrypt.hash('leitor123', 10)

  // Hidden test account
  await prisma.user.upsert({
    where: { email: 'abacus-1a49fa31@example.com' },
    update: {},
    create: { name: 'Test Account', email: 'abacus-1a49fa31@example.com', passwordHash: hash, roleId: adminRole.id, sectorId: sectorTI.id, coordinationId: coordDev.id, jobTitle: 'Test Admin', isActive: true },
  })

  // Demo admin
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@docflows.local' },
    update: { username: 'admin' },
    create: { name: 'Carlos Administrador', username: 'admin', email: 'admin@docflows.local', passwordHash: hashDemo, roleId: adminRole.id, sectorId: sectorTI.id, coordinationId: coordDev.id, jobTitle: 'Gerente de TI', isActive: true },
  })

  const editorUser = await prisma.user.upsert({
    where: { email: 'editor@docflows.local' },
    update: { username: 'editor' },
    create: { name: 'Ana Editora', username: 'editor', email: 'editor@docflows.local', passwordHash: hashEditor, roleId: editorRole.id, sectorId: sectorLog.id, coordinationId: coordOps.id, jobTitle: 'Coordenadora de Operações', isActive: true },
  })

  const leitorUser = await prisma.user.upsert({
    where: { email: 'leitor@docflows.local' },
    update: { username: 'leitor' },
    create: { name: 'Pedro Leitor', username: 'leitor', email: 'leitor@docflows.local', passwordHash: hashLeitor, roleId: leitorRole.id, sectorId: sectorFin.id, coordinationId: coordCP.id, jobTitle: 'Analista Financeiro', isActive: true },
  })

  // 5. Documents
  const docs = [
    {
      title: 'Fluxo de Importação de Arquivos TXT — n8n',
      slug: 'fluxo-importacao-txt-n8n',
      category: 'AUTOMACOES' as const,
      summary: 'Documentação do fluxo automatizado de importação de arquivos TXT via n8n para o banco de dados.',
      visibility: 'PUBLICA' as const,
      content: `## Visão Geral

Este fluxo automatiza a importação diária de arquivos \`.txt\` depositados no diretório SFTP \`/imports/daily\` para a tabela \`staging_imports\` do banco de dados PostgreSQL.

## Arquitetura do Fluxo

\`\`\`mermaid
graph LR
  A[SFTP Trigger] --> B[Read File]
  B --> C[Parse CSV/TXT]
  C --> D[Transform Data]
  D --> E[PostgreSQL Insert]
  E --> F[Notificação Slack]
\`\`\`

## Configuração do Nó SFTP Trigger

\`\`\`json
{
  "host": "sftp.empresa.com.br",
  "port": 22,
  "path": "/imports/daily",
  "filePattern": "*.txt",
  "pollInterval": 300
}
\`\`\`

## Transformação de Dados

O nó de transformação aplica as seguintes regras:

| Campo Origem | Campo Destino | Regra |
|---|---|---|
| COD_PRODUTO | product_code | Trim + uppercase |
| QTD | quantity | parseInt, default 0 |
| VLR_UNIT | unit_price | parseFloat, 2 decimais |
| DT_REGISTRO | registered_at | Formato DD/MM/YYYY → ISO 8601 |

> [!NOTA] O fluxo processa até 50.000 linhas por execução. Arquivos maiores são divididos automaticamente.

## Script de Validação

\`\`\`sql
SELECT COUNT(*) AS total_imported,
       MIN(registered_at) AS oldest,
       MAX(registered_at) AS newest
FROM staging_imports
WHERE imported_at >= CURRENT_DATE;
\`\`\`

> [!AVISO] Em caso de falha, o fluxo tenta 3 retries com backoff exponencial antes de notificar o canal #alertas-ti.
`,
    },
    {
      title: 'Painel de Indicadores Logísticos — Power BI',
      slug: 'painel-indicadores-logisticos-pbi',
      category: 'POWER_BI' as const,
      summary: 'Documentação do dashboard de KPIs logísticos com métricas de entrega, devolução e SLA.',
      visibility: 'PUBLICA' as const,
      content: `## Objetivo

O painel centraliza os principais indicadores de performance logística em tempo real, consumindo dados do ERP via Direct Query.

## KPIs Principais

- **Taxa de Entrega On-Time:** percentual de entregas dentro do prazo (meta: ≥ 95%)
- **Lead Time Médio:** dias corridos entre pedido e entrega
- **Taxa de Devolução:** percentual de devoluções sobre total embarcado
- **Custo por Entrega:** custo médio de frete por remessa

## Fonte de Dados

\`\`\`sql
SELECT
  o.order_id,
  o.ship_date,
  o.delivery_date,
  DATEDIFF(day, o.ship_date, o.delivery_date) AS lead_time,
  o.freight_cost,
  CASE WHEN o.delivery_date <= o.promised_date THEN 1 ELSE 0 END AS on_time
FROM orders o
WHERE o.status = 'DELIVERED'
  AND o.ship_date >= DATEADD(month, -3, GETDATE())
\`\`\`

## Filtros Disponíveis

| Filtro | Tipo | Valores |
|---|---|---|
| Período | Slicer de data | Últimos 7/30/90 dias |
| Região | Dropdown | Sul, Sudeste, Norte, Nordeste, Centro-Oeste |
| Transportadora | Dropdown | Lista dinâmica |
| Status | Botões | Entregue, Em trânsito, Devolvido |

> [!DICA] Use Ctrl+Click para selecionar múltiplas transportadoras e comparar performance.
`,
    },
    {
      title: 'Regra de Negócio: Comissão por Carga Logística',
      slug: 'regra-comissao-carga-logistica',
      category: 'REGRAS_DE_NEGOCIO' as const,
      summary: 'Cálculo de comissão variável dos motoristas baseado em faixas de carga e performance.',
      visibility: 'SETOR' as const,
      sectorId: sectorLog.id,
      content: `## Descrição

A comissão variável dos motoristas é calculada mensalmente com base no volume de cargas entregues e no índice de satisfação do cliente (CSAT).

## Faixas de Comissão

| Faixa | Volume (cargas/mês) | Comissão Base | Bônus CSAT ≥ 4.5 |
|---|---|---|---|
| Bronze | 1 – 50 | 2.0% | +0.5% |
| Prata | 51 – 120 | 2.5% | +0.8% |
| Ouro | 121 – 200 | 3.0% | +1.0% |
| Diamante | 201+ | 3.5% | +1.5% |

## Fórmula

\`\`\`python
def calcular_comissao(volume: int, csat: float, faturamento: float) -> float:
    faixas = [
        (50,  0.020, 0.005),
        (120, 0.025, 0.008),
        (200, 0.030, 0.010),
        (999999, 0.035, 0.015),
    ]
    for limite, base, bonus in faixas:
        if volume <= limite:
            taxa = base + (bonus if csat >= 4.5 else 0)
            return round(faturamento * taxa, 2)
    return 0.0
\`\`\`

> [!AVISO] Motoristas com CSAT abaixo de 3.0 por dois meses consecutivos têm comissão suspensa para revisão.

## Exceções

- Cargas de **carga perigosa** recebem adicional de 15% sobre a comissão base
- Entregas em **regiões remotas** (códigos postais classificados como zona 4+) recebem adicional de R$ 25,00/entrega
`,
    },
    {
      title: 'POP: Backup e Rotação de Logs de Servidores',
      slug: 'pop-backup-rotacao-logs',
      category: 'POPS' as const,
      summary: 'Procedimento padrão para backup automatizado e rotação de logs dos servidores de produção.',
      visibility: 'COORDENACAO' as const,
      sectorId: sectorTI.id,
      coordinationId: coordInfra.id,
      content: `## Objetivo

Padronizar o backup e rotação de logs em todos os servidores Linux de produção.

## Escopo

Aplica-se a todos os servidores com sistema operacional Ubuntu Server 22.04+ e CentOS 8+ gerenciados pela coordenação de Infraestrutura.

## Procedimento

### 1. Configuração do Logrotate

\`\`\`bash
# /etc/logrotate.d/app-logs
/var/log/app/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 www-data adm
    sharedscripts
    postrotate
        systemctl reload nginx > /dev/null 2>&1 || true
    endscript
}
\`\`\`

### 2. Script de Backup para S3

\`\`\`bash
#!/bin/bash
# backup-logs.sh
DATE=$(date +%Y-%m-%d)
BUCKET="s3://empresa-logs-backup"
SERVER=$(hostname)

tar -czf /tmp/logs-$\{SERVER\}-$\{DATE\}.tar.gz /var/log/app/
aws s3 cp /tmp/logs-$\{SERVER\}-$\{DATE\}.tar.gz $\{BUCKET\}/$\{SERVER\}/$\{DATE\}/
rm -f /tmp/logs-$\{SERVER\}-$\{DATE\}.tar.gz

echo "Backup concluído: $\{SERVER\} - $\{DATE\}"
\`\`\`

### 3. Crontab

\`\`\`bash
# Execução diária às 02:00
0 2 * * * /opt/scripts/backup-logs.sh >> /var/log/backup-logs.log 2>&1
\`\`\`

## Retenção

| Destino | Retenção | Responsabilidade |
|---|---|---|
| Servidor local | 30 dias | Logrotate |
| S3 Standard | 90 dias | Lifecycle policy |
| S3 Glacier | 1 ano | Lifecycle policy |

> [!PERIGO] Nunca exclua logs dos últimos 7 dias manualmente. Em caso de incidente de segurança, os logs são a principal fonte de evidência.
`,
    },
    {
      title: 'Projeto: Migração ERP para Cloud',
      slug: 'projeto-migracao-erp-cloud',
      category: 'PROJETOS' as const,
      summary: 'Planejamento e cronograma da migração do ERP on-premise para infraestrutura cloud AWS.',
      visibility: 'PUBLICA' as const,
      content: `## Resumo Executivo

Migração do ERP legado (on-premise) para AWS, visando redução de custos de infraestrutura em 40% e melhoria de disponibilidade para 99.95%.

## Cronograma

| Fase | Descrição | Início | Fim | Status |
|---|---|---|---|---|
| 1 | Assessment e Discovery | 01/01/2026 | 28/02/2026 | Concluído |
| 2 | Prova de Conceito (PoC) | 01/03/2026 | 30/04/2026 | Concluído |
| 3 | Migração de Dados | 01/05/2026 | 31/07/2026 | Em andamento |
| 4 | Testes e Validação | 01/08/2026 | 30/09/2026 | Pendente |
| 5 | Go-Live e Estabilização | 01/10/2026 | 30/11/2026 | Pendente |

## Arquitetura Cloud

\`\`\`mermaid
graph TB
  subgraph AWS
    ALB[Application Load Balancer]
    subgraph ECS Cluster
      APP1[ERP App - Container 1]
      APP2[ERP App - Container 2]
    end
    RDS[(RDS PostgreSQL\nMulti-AZ)]
    S3[(S3 - Documentos)]
    CF[CloudFront CDN]
  end
  ALB --> APP1
  ALB --> APP2
  APP1 --> RDS
  APP2 --> RDS
  APP1 --> S3
  CF --> S3
\`\`\`

## Riscos Identificados

1. **Downtime durante cutover** — Mitigação: migração em fim de semana com rollback plan
2. **Incompatibilidade de versões** — Mitigação: testes extensivos na PoC
3. **Capacitação da equipe** — Mitigação: treinamento AWS em paralelo à fase 2

> [!NOTA] O orçamento aprovado para o projeto é de R$ 850.000,00. Despesas extras requerem aprovação da diretoria.
`,
    },
    {
      title: 'Arquitetura de Rede — Data Center Principal',
      slug: 'arquitetura-rede-datacenter',
      category: 'INFRAESTRUTURA' as const,
      summary: 'Documentação da topologia de rede, VLANs e políticas de firewall do data center principal.',
      visibility: 'COORDENACAO' as const,
      sectorId: sectorTI.id,
      coordinationId: coordInfra.id,
      content: `## Topologia de Rede

Arquitetura em 3 camadas (Core, Distribuição, Acesso) com redundância completa.

## VLANs

| VLAN ID | Nome | Sub-rede | Descrição |
|---|---|---|---|
| 10 | MGMT | 10.0.10.0/24 | Gerenciamento de equipamentos |
| 20 | SERVERS | 10.0.20.0/22 | Servidores de produção |
| 30 | DMZ | 10.0.30.0/24 | Zona desmilitarizada |
| 40 | USERS | 10.0.40.0/22 | Estações de trabalho |
| 50 | VOIP | 10.0.50.0/24 | Telefonia IP |
| 99 | QUARANTINE | 10.0.99.0/24 | Dispositivos não autorizados |

## Regras de Firewall (resumo)

\`\`\`bash
# Permitir HTTP/HTTPS da DMZ para a Internet
iptables -A FORWARD -i eth1 -o eth0 -p tcp --dport 80 -j ACCEPT
iptables -A FORWARD -i eth1 -o eth0 -p tcp --dport 443 -j ACCEPT

# Bloquear acesso direto de USERS para SERVERS (exceto porta 443)
iptables -A FORWARD -s 10.0.40.0/22 -d 10.0.20.0/22 -p tcp ! --dport 443 -j DROP

# Permitir MGMT para qualquer destino
iptables -A FORWARD -s 10.0.10.0/24 -j ACCEPT
\`\`\`

> [!PERIGO] Qualquer alteração nas regras de firewall deve ser aprovada pelo Coordenador de Infraestrutura e registrada no sistema de change management.
`,
    },
  ]

  for (const d of docs) {
    const existing = await prisma.document.findUnique({ where: { slug: d.slug } })
    if (existing) continue
    const doc = await prisma.document.create({
      data: {
        title: d.title,
        slug: d.slug,
        category: d.category,
        summary: d.summary,
        content: d.content,
        status: 'PUBLICADO',
        visibility: d.visibility,
        sectorId: (d as any).sectorId ?? null,
        coordinationId: (d as any).coordinationId ?? null,
        authorId: adminUser.id,
        currentVersion: 1,
        publishedAt: new Date(),
      },
    })
    await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        version: 1,
        title: doc.title,
        content: doc.content,
        summary: doc.summary,
        authorId: adminUser.id,
        changeMessage: 'Versão inicial',
      },
    })
  }

  console.log('Seed concluído com sucesso!')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
