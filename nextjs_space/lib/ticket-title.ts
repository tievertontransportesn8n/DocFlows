import { plain, TICKET_SECTORS } from '@/lib/tickets'

/**
 * Assunto do chamado, montado por regra (sem IA): reconhece do que se trata e o que
 * aconteceu ou foi pedido e escreve uma frase nova, como "Impressora do Faturamento não
 * imprime" ou "Instalação de VPN". Sem reconhecer as duas partes devolve null, e a conversa pergunta
 * o assunto: é melhor perguntar do que registrar um assunto errado.
 *
 * Para ensinar um termo novo, inclua-o nas listas abaixo (sem acentos, em minúsculas).
 */

/** Sistemas. Também servem de complemento: "CT-e com erro no NEO". */
const SYSTEMS: [RegExp, string][] = [
  [/\bneo ?web\b/, 'NEO Web'],
  [/\bneo\b/, 'NEO'],
  [/\bheron\b/, 'Heron'],
  [/\bpower ?bi\b|\bbi\b|\bdashboards?\b/, 'BI'],
  [/\bfleet\b/, 'Fleet'],
  [/\braster\b/, 'Raster'],
  [/\bsascar\b/, 'Sascar'],
  [/\bbuonny\b/, 'Buonny'],
  [/\bextratta\b/, 'Extratta'],
  [/\bdocflows\b/, 'DocFlows'],
]

/** Equipamentos, serviços e documentos. Em cada trecho vale o que aparece primeiro. */
const ITEMS: [RegExp, string][] = [
  [/\bassinaturas? (?:de|do|no) e-?mail\b/, 'assinatura de e-mail'],
  [/\blicencas? d[eo] (?:office|excel|word)\b/, 'licença do Office'],
  [/\bteams\b/, 'Teams'],
  [/\bwindows\b/, 'Windows'],
  [/\boffice\b/, 'Office'],
  [/\bword\b/, 'Word'],
  [/\bprojetor(?:es)?\b|\bdata ?show\b/, 'projetor'],
  [/\btablets?\b/, 'tablet'],
  [/\b(?:tv|televisao|televisor)\b/, 'TV'],
  [/\bno-? ?breaks?\b/, 'nobreak'],
  [/\btomadas?\b/, 'tomada'],
  [/\bbaterias?\b/, 'bateria'],
  [/\bcarregador(?:es)?\b/, 'carregador'],
  [/\bcaixa de entrada\b/, 'e-mail'],
  [/\barquivos?\b/, 'arquivo'],
  [/\borde(?:m|ns) de entrega\b/, 'ordem de entrega'],
  [/\bcampos?\b/, 'campo'],
  [/\bimpressoras?\b/, 'impressora'],
  [/\bton+er(?:es|s)?\b|\bcartuchos?\b/, 'toner'],
  [/\bscan+er\b|\bdigitalizadora\b/, 'scanner'],
  [/\bcabos? (?:de )?(?:hdmi|vga|rede|energia|forca)\b/, '@cabo'],
  [/\badaptador(?:es)?\b/, 'adaptador'],
  [/\b(?:segund[ao] (?:tela|monitor)|tela extra)\b/, 'segundo monitor'],
  [/\bmonitor(?:es)?\b/, 'monitor'],
  [/\bteclados?\b/, 'teclado'],
  [/\bmouses?\b/, 'mouse'],
  [/\b(?:head ?set|head ?phones?|fones?(?: de ouvido)?)\b/, 'fone de ouvido'],
  [/\bwebcam\b/, 'webcam'],
  [/\bcameras?\b/, 'câmera'],
  [/\bcelular(?:es)?\b/, 'celular'],
  [/\btelefones?\b|\bram(?:al|ais)\b/, 'telefone'],
  [/\bnotebooks?\b/, 'notebook'],
  [/\b(?:computador(?:es)?|pcs?|minha maquina|desktop)\b/, 'computador'],
  [/\bacesso remoto\b|\barea de trabalho remota\b/, 'acesso remoto'],
  [/\bvpn\b/, 'VPN'],
  [/\bwi-? ?fi\b/, 'Wi-Fi'],
  [/\binternet\b/, 'internet'],
  [/\be-?mails?\b|\boutlook\b/, 'e-mail'],
  [/\bwhats(?:app)?\b/, 'WhatsApp'],
  [/\bplanner\b/, 'Planner'],
  [/\bexcel\b/, 'Excel'],
  [/\bplanilhas?\b/, 'planilha'],
  [/\bcertificados?\b/, 'certificado digital'],
  [/\bsenhas?\b/, 'senha'],
  [/\bct-?es?\b/, 'CT-e'],
  [/\bmdf-?es?\b/, 'MDF-e'],
  [/\bciots?\b/, 'CIOT'],
  [/\bnfs-?e?\b|\bnotas? fisca(?:l|is) de servicos?\b/, 'NFS-e'],
  [/\bnotas? fisca(?:l|is)\b|\bnf-?es?\b|\bnfs?\b/, 'nota fiscal'],
  [/\bduplicatas?\b/, 'duplicata'],
  [/\bboletos?\b/, 'boleto'],
  [/\bmanifestos?\b/, 'manifesto'],
  [/\bromaneios?\b/, 'romaneio'],
  [/\bmultas?\b/, 'multas'],
  [/\brelatorios?(?: d[aeo]s? (?:orde(?:m|ns) de entrega|comiss(?:ao|oes)|fretes?|faturamento|despesas?|abastecimentos?))?\b/, '@relatorio'],
  [/\bmovimentos?\b/, 'movimento'],
  [/\btabelas? de frete\b/, 'tabela de frete'],
  [/\borde(?:m|ns) de (?:coleta|carregamento)\b/, 'ordem de coleta'],
  [/\bacertos? de (?:contas|viagem)\b/, 'acerto de contas'],
  [/\bcadastros? d[eo]s? (?:veiculos?|placas?)\b/, 'cadastro de veículo'],
  [/\bcadastros? d[eo]s? clientes?\b/, 'cadastro de cliente'],
  [/\bcadastros? d[eo]s? motoristas?\b/, 'cadastro de motorista'],
  [/\bcontas? google\b/, 'conta Google'],
  [/\bpastas?\b/, 'pasta'],
  [/\busuarios?\b|\blogins?\b/, 'usuário'],
  [/\bacessos?\b/, 'acesso'],
  [/\bsites?\b|\bnavegador\b|\bchrome\b/, 'site'],
]
const CABLES: [RegExp, string][] = [[/hdmi/, 'cabo HDMI'], [/vga/, 'cabo VGA'], [/rede/, 'cabo de rede'], [/energia|forca/, 'cabo de energia']]
const REPORTS: [RegExp, string][] = [[/entrega/, 'relatório de ordem de entrega'], [/comiss/, 'relatório de comissões'], [/frete/, 'relatório de fretes'], [/faturamento/, 'relatório de faturamento'], [/despesa/, 'relatório de despesas'], [/abastecimento/, 'relatório de abastecimento'], [/relatorio/, 'relatório']]
/** Itens que existem em mais de um setor: o setor citado entra no assunto. */
const BY_SECTOR = /^(?:impressora|toner|scanner|computador|notebook|monitor|projetor|TV|telefone|celular|câmera|pasta|planilha|WhatsApp|internet|Wi-Fi|BI)$/
const FEMININE_SECTORS = /^(?:Direção|Expedição|Frota|Logística|Manutenção|Qualidade|TI)$/
/** Como o item é citado depois de "acesso". */
const ACCESS_TO: Record<string, string> = { VPN: 'à VPN', pasta: 'à pasta', internet: 'à internet', planilha: 'à planilha', câmera: 'às câmeras', site: 'ao site', 'e-mail': 'ao e-mail', WhatsApp: 'ao WhatsApp', 'acesso remoto': 'remoto' }
/** Documentos e cadastros: citam o sistema em que estão. */
const IN_SYSTEM = /^(?:CT-e|MDF-e|CIOT|NFS-e|nota fiscal|duplicata|boleto|manifesto|romaneio|multas|relatório|movimento|tabela|ordem|acerto|cadastro|usuário|acesso$|senha|certificado)/

const NOT = '\\b(?:nao|nem)(?: \\w+){0,3}? '
/** O que aconteceu. Em cada frase vale o que aparece primeiro. */
const PROBLEMS: [RegExp, string][] = [
  [/\bimprim\w+ (?:\w+ )?em branco\b|\b(?:manch(?:a|as|ad\w+|ando)|borr(?:ad\w+|ando)|riscos|riscad\w+)\b/, 'com falha na impressão'],
  [/\btela azul\b/, 'com tela azul'],
  [/\b(?:reinicia(?:ndo)?|reiniciou)\b/, 'reiniciando'],
  [/\bpisca(?:ndo)?\b/, 'piscando'],
  [/\bapita(?:ndo)?\b/, 'apitando'],
  [/\bparou\b(?: de funcionar)?|\bpararam\b(?: de funcionar)?/, 'não funciona'],
  [/\bfech(?:a|ando|ou) sozinh\w/, 'fechando sozinho'],
  [/\b(?:pede|pedindo|solicitando) (?:a )?senha\b/, 'pedindo senha'],
  [/\b(?:pede|pedindo|solicitando) (?:a )?ativacao\b/, 'pedindo ativação'],
  [/\b(?:expirou|expirad[oa]|venceu|vencid[oa]|vencendo)\b/, 'com validade vencida'],
  [/\brejei(?:tad\w+|cao|tou|tando)\b/, 'com rejeição'],
  [/\b(?:esta|ta|ficou) (?:\w+ )?chei[oa]\b|\bsem espaco\b/, 'sem espaço'],
  [/\bsinal (?:\w+ )?(?:fraco|ruim)\b|\bfrac[oa]\b/, 'com sinal fraco'],
  [/\bsem linha\b/, 'sem linha'],
  [/\bsem imagem\b/, 'sem imagem'],
  [/\b(?:chiado|chiando|ruido)\b/, 'com ruído'],
  [/\bfora do ar\b/, 'fora do ar'],
  [/\bem branco\b/, 'em branco'],
  [/\bsuspeit[oa]s?\b|\bvirus\b|\bphishing\b/, 'com suspeita de vírus'],
  [new RegExp(`${NOT}(?:digitaliz\\w+|escane\\w+)\\b`), 'não digitaliza'],
  [new RegExp(`${NOT}(?:faz|fazer|fazendo|recebe|completa) (?:as )?(?:ligac\\w+|chamadas)\\b`), 'não faz ligações'],
  [new RegExp(`${NOT}(?:sai|saindo|tem) (?:o )?(?:som|audio)\\b`), 'sem som'],
  [new RegExp(`${NOT}segura (?:a )?carga\\b`), 'não segura carga'],
  [new RegExp(`${NOT}sincroniz\\w+\\b`), 'não sincroniza'],
  [new RegExp(`${NOT}encerr\\w+\\b`), 'com falha no encerramento'],
  [new RegExp(`${NOT}cancel\\w+\\b`), 'com falha no cancelamento'],
  [new RegExp(`${NOT}anex\\w+\\b`), 'com falha ao anexar arquivo'],
  [new RegExp(`${NOT}(?:traz(?:endo)?|mostra(?:ndo)?|exib(?:e|indo)|puxa(?:ndo)?)\\b`), 'com dados faltando'],
  [/\bpapel (?:preso|enroscad\w|atolad\w|trancad\w)|\b(?:tranc|enrosc|atol|prend|amass|pux)(?:a|ando|ou) (?:o )?papel/, 'com papel preso'],
  [new RegExp(`${NOT}(?:imprim\\w+|saindo a impressao)`), 'não imprime'],
  [new RegExp(`${NOT}(?:liga|ligar|ligando|ligou)\\b`), 'não liga'],
  [new RegExp(`${NOT}(?:abre|abrir|abrindo|abriu|abrem)\\b`), 'não abre'],
  [new RegExp(`${NOT}(?:conecta\\w*|conectou)\\b`), 'não conecta'],
  [new RegExp(`${NOT}(?:carrega\\w*|carregou)\\b`), 'não carrega'],
  [new RegExp(`${NOT}(?:acess(?:ar|o|a|ando)|entra(?:r|ndo)?|logar|navega(?:r|ndo)?)\\b`), 'sem acesso'],
  [new RegExp(`${NOT}(?:aparec\\w+|localiz(?:ar|a|ando)|encontr(?:ar|a|ando|o)|ach(?:ar|o|ando))\\b`), 'não aparece'],
  [new RegExp(`${NOT}funciona\\w*\\b`), 'não funciona'],
  [new RegExp(`${NOT}atualiz(?:a|ar|ando|ou)\\b`), 'não atualiza'],
  [new RegExp(`${NOT}salv(?:a|ar|ando|ou)\\b`), 'não salva'],
  [new RegExp(`${NOT}envi(?:a|ar|ando|ou|ad[oa]s?)\\b`), 'com falha no envio'],
  [new RegExp(`${NOT}receb(?:e|er|endo|eu)\\b`), 'com falha no recebimento'],
  [new RegExp(`${NOT}(?:emit(?:e|ir|indo)|ger(?:a|ar|ando|ou))\\b`), 'com falha na emissão'],
  [new RegExp(`${NOT}(?:inclu(?:i|ir|indo)|lanc(?:a|ar|ando)|cadastr(?:a|ar|ando))\\b`), 'não permite lançamento'],
  [new RegExp(`${NOT}(?:alter(?:a|ar|ando)|edit(?:a|ar|ando))\\b`), 'não permite alteração'],
  [/\b(?:sem|perdi o?|perdeu o?) acesso\b|\bacesso negado\b/, 'sem acesso'],
  [/\bsem (?:internet|rede|sinal|conexao)\b/, 'sem conexão'],
  [/\bsem (?:som|audio)\b/, 'sem som'],
  [/\b(?:lent[oa]s?|lentidao|demora(?:ndo)?)\b/, 'com lentidão'],
  [/\btrav(?:a|ando|ou|ad[oa])\b/, 'travando'],
  [/\bca(?:i|indo|iu)\b|\boscil\w+|\binstave(?:l|is)\b|\binstabilidade\b/, 'com instabilidade'],
  [/\b(?:queimad[oa]|queimou|quebrad[oa]|quebrou|danificad[oa]|defeito|estragad[oa]|estragou|ruim|ma[ul] contato)\b/, 'com defeito'],
  [/\bdeslig(?:a|ando|ou)\b(?! [oa]s? )(?!.*\bnao liga\b)/, 'desligando'],
  [/\bbloquead[oa]s?\b|\bbloqueou\b/, 'com bloqueio'],
  [/\b(?:erros?|falhas?|bug|inconsistencia|invalid[oa]s?)\b/, 'com erro'],
  [/\bdivergen\w+|\bincorret[oa]s?\b|\b(?:valor|calculo|data)(?:es|s)? errad[oa]s?\b/, 'com divergência'],
]

/** O problema já diz qual é o equipamento, mesmo sem citá-lo: "não consigo imprimir". */
const IMPLIED: Record<string, string> = {
  'não imprime': 'impressora', 'com papel preso': 'impressora', 'com falha na impressão': 'impressora',
  'não digitaliza': 'scanner', 'não faz ligações': 'telefone', 'sem som': 'computador', 'com tela azul': 'computador',
}
/** Falhas do sistema inteiro, e não do documento que a pessoa estava fazendo. */
const SYSTEM_WIDE = /^(?:travando|com lentidão|fora do ar|com instabilidade|fechando sozinho)$/

/** Situações que só fazem sentido com a frase inteira. */
const SCENARIOS: [RegExp, string][] = [
  [/\b(?:admissao|nov[oa]s? (?:funcionari[oa]|colaborador\w*|contratad[oa]))\b(?=.*\b(?:inicia|comeca|entra|usuario|acessos?|login)\b)/, 'Acessos para novo colaborador'],
  [/\b(?:funcionari[oa]|colaborador[a]?|usuari[oa]) (?:foi )?(?:desligad[oa]|demitid[oa])\b|\bdesligamento d[eoa] (?:funcionari|colaborador)\w*|\bdemissao\b/, 'Bloqueio de acessos de colaborador desligado'],
  [/\b(?:apaguei|apagou|apagaram|exclui|excluiu|sumiu|sumiram|perdi)\b.{0,20}\barquivos?\b|\barquivos? (?:\w+ )?(?:sumiu|sumiram|foi apagado)\b/, 'Recuperação de arquivo'],
  [/\b(?:apaguei|apagou|apagaram|exclui|excluiu|sumiu|perdi)\b.{0,20}\bplanilhas?\b|\bplanilhas? (?:\w+ )?(?:sumiu|sumiram|foi apagada)\b/, 'Recuperação de planilha'],
  [/\b(?:apaguei|apagou|apagaram|exclui|excluiu|sumiu|perdi)\b.{0,20}\bpastas?\b|\bpastas? (?:\w+ )?(?:sumiu|sumiram|foi apagada)\b/, 'Recuperação de pasta'],
]

/** Só vale quando a frase não diz nada mais específico. */
const VAGUE = /\bproblemas?\b/
/** Distância, em letras, entre o pedido ou problema e o item. Mais longe, costuma ser outro assunto. */
const REQUEST_REACH = 28
const PROBLEM_REACH = 45

/** O que foi pedido. */
const REQUESTS: [RegExp, string][] = [
  [/\b(?:troc|mud)\w*(?= .{0,30}\bde (?:lugar|sala|local|mesa)\b)/, 'Mudança de local de'],
  [/\bdesbloque\w+\b/, 'Desbloqueio de'],
  [/\b(?:recuper(?:ar|e|em|acao)|restaur(?:ar|e|em|acao))\b/, 'Recuperação de'],
  [/\bcolo(?:car|quem|que)\b(?= (?:\w+ ){0,2}campo)/, 'Inclusão de'],
  [/\binstal(?:ar|e|em|acao|asse)\b/, 'Instalação de'],
  [/\b(?:troc(?:ar|a|quem)|troquem?|substitu(?:ir|icao|am))\b/, 'Troca de'],
  [/\b(?:liber(?:ar|e|em|acao)|habilit(?:ar|e|em|acao))\b/, 'Liberação de'],
  [/\b(?:cri(?:ar|e|em|acao))\b/, 'Criação de'],
  [/\b(?:configur(?:ar|e|em|acao))\b/, 'Configuração de'],
  [/\b(?:atualiz(?:ar|e|em|acao))\b/, 'Atualização de'],
  [/\b(?:ajust(?:ar|e|em|es)|corrig(?:ir|am)|corrij(?:a|am)|correcao)\b/, 'Ajuste de'],
  [/\b(?:alter(?:ar|e|em|acao)|mud(?:ar|anca|em))\b/, 'Alteração de'],
  [/\b(?:exclu(?:ir|am|sao)|delet(?:ar|e|em)|remov(?:er|am)|remocao|desativ(?:ar|em|acao))\b/, 'Exclusão de'],
  [/\b(?:cancel(?:ar|e|em|amento))\b/, 'Cancelamento de'],
  [/\b(?:inclu(?:a|sao)|adicion(?:ar|e|em)|inser(?:ir|am|cao))\b|\bincluir\b/, 'Inclusão de'],
  [/\b(?:compr(?:ar|a|em)|orcamento|cotacao)\b/, 'Compra de'],
  [/\b(?:transfer(?:ir|encia)|migr(?:ar|acao))\b/, 'Transferência de'],
  [/\b(?:reset(?:ar|e|em)?|redefin(?:ir|icao|am))\b|\besqueci\b/, 'Redefinição de'],
  [/\bduvidas?\b/, 'Dúvida sobre'],
]
/** Pedido direto de um item: "preciso de um mouse". */
const ASK = /\b(?:precis(?:o|a|amos|ando)|necessit(?:o|amos)|solicit(?:o|amos|ar)|gostaria|queria|consegu(?:e|em)|falta|providenciar)(?: (?:de|por|me|nos|ver|arrumar|um|uma|uns|umas|outro|outra|novo|nova|mais|\d+))* $/

/** Linhas de formulário ("Empresa: 001"), links e assinaturas não contam. */
const FORM_LINE = /^\s*(?:https?:|www\.|[\p{L} ]{2,25}:\s*\S{0,30}\s*$|att\b|obrigad|grat[oa]\b)/iu

type Found = { index: number; end: number; label: string }
function first(list: [RegExp, string][], text: string): Found | null {
  let best: Found | null = null
  for (const [pattern, label] of list) {
    const m = pattern.exec(text)
    if (m && (!best || m.index < best.index)) best = { index: m.index, end: m.index + m[0].length, label }
  }
  if (best?.label === '@relatorio') best.label = first(REPORTS, text.slice(best.index, best.end).replace(/^relatorios? (?=d)/, ''))!.label
  if (best?.label === '@cabo') best.label = first(CABLES, text.slice(best.index, best.end))!.label
  return best
}

/** "impressora" + " do faturamento…" → "impressora do Faturamento". */
function withSector(item: Found, text: string): string {
  if (!BY_SECTOR.test(item.label)) return item.label
  const rest = text.slice(item.end).replace(/^ da impressora(?= d[aeo] )/, '')
  const name = /^ d[aeo] (?:setor d[aeo] )?(.+)/.exec(rest)?.[1]
  const sector = name && TICKET_SECTORS.find((s) => new RegExp(`^${plain(s)}\\b`).test(name))
  return sector ? `${item.label} ${FEMININE_SECTORS.test(sector) ? 'da' : 'do'} ${sector}` : item.label
}

type Topic = { label: string; index: number }
/** Do que se trata: o item e, para documentos, o sistema; sem item, o próprio sistema. */
function topic(text: string, forRequest = false): Topic | null {
  let item = first(ITEMS, text)
  // "Usuário", "acesso" e "senha" dizem pouco sozinhos em um problema: prefere o que vier junto.
  if (item && !forRequest && /^(?:usuário|acesso)$/.test(item.label)) {
    item = first(ITEMS.filter(([, l]) => l !== item!.label && !/^(?:usuário|acesso|senha)$/.test(l)), text) ?? (first(SYSTEMS, text) ? null : item)
  }
  const system = first(SYSTEMS, text)
  const named = system && { label: withSector(system, text), index: system.index }
  if (!item) {
    const generic = /\bsistemas?\b/.exec(text)
    return named ?? (generic && { label: 'sistema', index: generic.index })
  }
  if (item.label === 'acesso') {
    const rest = text.slice(item.end)
    const target = first(ITEMS, rest)
    if (target && ACCESS_TO[target.label] && (!system || item.end + target.index < system.index)) {
      return { label: `acesso ${ACCESS_TO[target.label]}${withSector(target, rest).slice(target.label.length)}`, index: item.index }
    }
    return { label: named ? `acesso ao ${named.label}` : 'acesso', index: item.index }
  }
  if (!IN_SYSTEM.test(item.label)) {
    // Pedido sobre um sistema que cita o equipamento depois: "instalar o Heron no notebook".
    return named && named.index < item.index ? named : { label: withSector(item, text), index: item.index }
  }
  return { label: system ? `${item.label} no ${system.label}` : item.label, index: item.index }
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Abreviações e erros de digitação comuns, e o trecho negado em "não é a internet, é o NEO". */
const tidy = (sentence: string) => plain(sentence)
  .replace(/\bn\b/g, 'nao')
  .replace(/\bimpres+ora/g, 'impressora')
  .replace(/\b(?:conputador|compultador|computado)\b/g, 'computador')
  .replace(/\b(?:notbook|note book)\b/g, 'notebook')
  .replace(/\bnao (?:e|era) (?:[ao] |n[ao] )?[\w-]+,? (?:e|mas)(?: sim)? (?=[ao] |n[ao] )/g, '')

function describe(about: Topic, trouble: string, s: string): string | null {
  const system = first(SYSTEMS, s)
  if (trouble === 'com bloqueio' && /\b(?:usuarios?|logins?|acessos?)\b/.test(s)) return `Usuário bloqueado${system ? ` no ${system.label}` : ''}`
  if (/^senha/.test(about.label)) {
    const state = trouble === 'com validade vencida' ? 'expirada' : trouble === 'com bloqueio' ? 'bloqueada' : null
    return state && `Senha ${state}${system ? ` no ${system.label}` : ''}`
  }
  if (/^usuário/.test(about.label)) return null
  if (system && SYSTEM_WIDE.test(trouble) && about.label.endsWith(` no ${system.label}`)) {
    const item = about.label.slice(0, -` no ${system.label}`.length)
    return `${system.label} ${trouble}${/\bemi(?:tir|ssao|tindo)\b/.test(s) ? ` na emissão de ${item}` : ''}`
  }
  return capital(`${about.label} ${trouble === 'sem acesso' && /^acesso/.test(about.label) ? 'indisponível' : trouble}`)
}

export function suggestTitle(problem: string): string | null {
  const sentences = problem.split(/\n+|(?<=[.!?;])\s+/).filter((s) => !FORM_LINE.test(s)).map(tidy).filter(Boolean).slice(0, 8)
  /** "Estou com problema na impressora": serve se o resto do relato não disser nada melhor. */
  let vague: string | null = null
  /** Item da frase anterior: "É sobre a impressora. Ela não imprime." */
  let previous: Topic | null = null

  for (const s of sentences) {
    const scenario = first(SCENARIOS, s)
    if (scenario) return scenario.label

    const trouble = first(PROBLEMS, s)
    const request = first(REQUESTS, s)

    if (request && (!trouble || request.index < trouble.index)) {
      const about = topic(s.slice(request.end, request.end + REQUEST_REACH), true)
      // "Alteração de NEO" não diz o que mudar: um sistema sozinho só serve para alguns pedidos.
      const bare = about && (about.label === 'sistema' || SYSTEMS.some(([, label]) => label === about.label))
      if (about && (!bare || /^(?:Instalação|Atualização|Configuração|Dúvida)/.test(request.label))) return `${request.label} ${about.label}`
    }
    const mentioned = topic(s)
    if (trouble) {
      const near = s.slice(Math.max(0, trouble.index - PROBLEM_REACH), trouble.end + PROBLEM_REACH)
      const implied = IMPLIED[trouble.label]
      const about = topic(near) ?? (mentioned ? null : previous ?? (implied ? { label: implied, index: 0 } : null))
      const title = about && describe(about, trouble.label, s)
      if (title) return title
    }
    const item = first(ITEMS, s)
    if (item && ASK.test(s.slice(0, item.index))) {
      const access = item.label === 'acesso' || item.label === 'usuário'
      return `${access ? 'Liberação' : 'Solicitação'} de ${topic(s.slice(item.index), true)!.label}`
    }
    if (!vague && mentioned && VAGUE.test(s)) vague = capital(`${mentioned.label} com problema`)
    previous = mentioned
  }
  return vague
}
