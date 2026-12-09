# Crônicas da Taverna Online — RPG Medieval Colaborativo

RPG narrativo com Gemini unido à caixa de texto compartilhada online em tempo real.

## Como funciona
- Quem abrir a URL (ou a mesma sala `?sala=nome`) vê a mesma aventura e a mesma caixa de texto em tempo real.
- O que uma pessoa digitar ou apagar aparece automaticamente na caixa de texto da outra pessoa.
- **Envio dinâmico por presença:** o servidor detecta quantos jogadores estão conectados na sala naquele momento:
  - **1 jogador online:** ao clicar em **Enviar**, a mensagem vai direto para o Mestre do RPG.
  - **2 ou mais jogadores online:** todos os jogadores conectados (`2/2`, `3/3`, `N/N`) precisam clicar em **Enviar** para mandar a mensagem. Se alguém editar o texto antes de todos confirmarem, a confirmação é reiniciada.
- A conversa e os reinícios da aventura também ficam sincronizados entre os jogadores da sala.

## Rodar localmente
```bash
npm install
npm start
```
Acesse `http://localhost:3000` em duas abas ou dois dispositivos.

## Subir na Vercel
1. Suba esta pasta para um repositório (GitHub/GitLab) e importe na Vercel, ou rode `npx vercel --prod`.
2. Para sincronização 100% persistente entre múltiplas instâncias serverless na Vercel, conecte um **Upstash Redis** (**Storage → Create Database → Upstash Redis**) — as variáveis `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL` / `KV_REST_API_TOKEN`) são detectadas automaticamente. Opcionalmente, defina `GEMINI_API_KEY`.
