# Lembretes — guia de uso

**Menu → Empresa → Lembretes** (o selo mostra quantos lembretes estão ativos).

- **Criar:** botão *Novo lembrete* ou `Ctrl+Shift+9` em qualquer tela. Escreva a mensagem, escolha um atalho (`+15min`, `+30min`, `+1h`, `+3h`, `Amanhã 9h`) ou uma data/hora, e clique em *Salvar*.
- **Gerenciar:** abas Ativos / Atrasados / Concluídos; cada item pode ser concluído, adiado (5 min, 15 min, 30 min, 1 h), editado ou excluído.
- **Alerta:** no horário (+1 a 3 s de variação anti-bloqueio) toca um sino suave e abre um pop-up persistente com *Concluir*, *Adiar 5 min* e *Adiar 15 min*. Lembretes que venceram com o app fechado disparam ao abri-lo.
- **Trocar o toque:** na página de Lembretes, em *Toque do alerta*, clique em Sino, Cristal, Harpa, Gota, Marimba ou Aurora; o toque toca na hora e fica salvo para o usuário. Os arquivos ficam em `public/sounds/` e podem ser regerados com `node scripts/gen-lembrete-sounds.cjs`.
- **Silenciar / testar som:** na página de Lembretes, botão *Som ativado/silenciado* e *Testar som*.
- **Por cima de outras janelas:** ative *Notificações do sistema* na página (o SO mostra o aviso sobre qualquer aplicativo) e/ou use *Manter sobre outras janelas* no pop-up (Picture-in-Picture; Chrome/Edge).

## Detalhes técnicos
- Código: `lib/reminders.ts`, `components/reminders/*`, rota `app/(main)/lembretes`.
- Dados em `localStorage`, por usuário (`docflows:reminders:<id>`); sincronizados entre abas.
- Verificação a cada 2 s num Web Worker (não sofre o throttle de abas em segundo plano).
- Áudio: `public/sounds/lembrete-*.wav`, pré-carregado e tocado via `AudioContext`, destravado na primeira interação.

## Limitações
- Navegador: o alerta só dispara com o DocFlows aberto (aba pode estar em segundo plano). Com a aba/navegador fechados não há aviso.
- Sobreposição "sempre no topo" real exige notificação do SO ou PiP; o PiP só abre por clique do usuário (regra do navegador). Em Electron/Tauri use `alwaysOnTop: true`.
- Os dados ficam no navegador, não em um backend.
