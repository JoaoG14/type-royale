# Type Royale

[English](README.md) · **Português (Brasil)**

Type Royale é um jogo de digitação no navegador. Você tem 15 segundos para digitar o máximo que conseguir de um trecho. Treine por conta própria ou dispute uma partida com outra pessoa digitando o mesmo texto.

- **Practice** mostra sua velocidade em palavras por minuto (WPM), sua precisão e um mapa de calor com as teclas que você mais usou.
- **Multiplayer → Random** encontra o próximo adversário disponível.
- **Multiplayer → Private Room** permite convidar um amigo com um código de seis caracteres.

## Como executar localmente

Com o Node.js e o npm instalados, execute os comandos na raiz do repositório.

```bash
npm ci
npm run dev
```

Abra [localhost:3000](http://localhost:3000). O comando de desenvolvimento inicia o Next.js e o Socket.IO juntos.

## Como testar uma partida com um adversário simulado

Escolha **Multiplayer → Private Room → Create Room**. Deixe o servidor em execução e abra um segundo terminal. Substitua `ABC123` pelo código que aparece na tela.

```bash
npm run demo:opponent -- ABC123
```

Depois de três segundos, o [Demo Rival](scripts/demo-opponent.ts) entra na sala, digita cerca de 42 palavras por minuto e se desconecta ao fim da partida.

Se a porta 3000 estiver ocupada, inicie o servidor em outra porta e use o mesmo endereço para o adversário. Execute cada comando em um terminal separado.

```bash
PORT=3100 npm run dev
TYPE_ROYALE_URL=http://localhost:3100 npm run demo:opponent -- ABC123
```

## Como funciona o modo multijogador

O [cliente em React](app/page.tsx) calcula a velocidade e a precisão enquanto você digita. O [servidor em Node.js](server.ts) mantém a fila de jogadores e as salas em memória. Assim que os dois participantes entram, o servidor envia o mesmo texto para ambos e inicia uma contagem regressiva de três segundos.

Durante a partida, cada cliente envia ao servidor a quantidade de caracteres digitados, a velocidade e a precisão. O servidor repassa esses dados ao adversário. A partida acaba quando o tempo se esgota ou quando os dois terminam de digitar. Vence quem digitar mais palavras por minuto. Se as velocidades forem iguais, a partida termina empatada.

O cliente e o servidor compartilham as [definições dos eventos e as constantes de tempo em TypeScript](lib/socket-events.ts).

## Produção

```bash
npm run build
npm start
```

O modo multijogador precisa de um processo Node.js em execução para manter as conexões do Socket.IO. Use `npm start` para iniciar o servidor personalizado. Reiniciar o servidor apaga as salas ativas e a fila de jogadores.

## Dados de uso

O [PostHog](https://posthog.com/docs/libraries/next-js) é inicializado em [`instrumentation-client.ts`](instrumentation-client.ts). Ele registra visualizações de página, saídas e interações no projeto Type Royale (US Cloud, projeto 643977). Visitantes anônimos não recebem perfis identificados. A gravação de sessões oculta os valores dos campos de entrada e depende das configurações de gravação e do limite de gastos do projeto.

O token incluído é público e permite apenas o envio de eventos. Para usar outro projeto, defina `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` e `NEXT_PUBLIC_POSTHOG_HOST` antes de compilar. Para desativar a coleta, defina o token como uma string vazia. Nunca use uma chave de API pessoal ou secreta nessas variáveis.

Cada evento inclui a propriedade `environment` para que você possa excluir o tráfego de desenvolvimento das análises.
