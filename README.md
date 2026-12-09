# Caixa de Texto Online

Uma caixa de texto compartilhada em tempo real, pronta para subir na Vercel.

## Como funciona
- Quem abrir a URL vê a mesma caixa de texto.
- O que uma pessoa digitar ou apagar aparece automaticamente para a outra pessoa.
- Também suporta salas separadas via `?sala=nome` (opcional).

## Rodar localmente
```bash
npm start
```
Acesse `http://localhost:3000`.

## Subir na Vercel
1. Suba esta pasta para um repositório (GitHub/GitLab) e importe na Vercel, ou rode `npx vercel --prod`.
2. Já funciona imediatamente sem configurar nada.

> **Importante para produção na Vercel:** Sem banco de dados conectado, o backend usa memória temporária (`globalThis`), que funciona para testes rápidos, mas funções serverless da Vercel podem reiniciar ou abrir múltiplas instâncias e perder a sincronização. Para sincronização 100% confiável e permanente entre quaisquer computadores, conecte um **Upstash Redis** gratuito direto pelo painel da Vercel (**Storage → Create Database → Upstash Redis**) — o código detecta automaticamente as variáveis `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
