# Documentação — Gerador de Propostas INTERATELL

Aplicação web (wizard) integrada ao **Bitrix24** para montar propostas comerciais, gerar documentos **DOCX/PDF**, gravar itens em **listas do CRM** e controlar **versões** da proposta (banco ou lista Bitrix).

---

## Sumário

1. [Arquitetura](#1-arquitetura)
2. [Como executar](#2-como-executar)
3. [Configuração](#3-configuração)
4. [Fluxo do wizard](#4-fluxo-do-wizard)
5. [Versionamento](#5-versionamento)
6. [Datas e fuso horário](#6-datas-e-fuso-horário)
7. [Variáveis do documento Word](#7-variáveis-do-documento-word)
8. [Referências internas](#8-referências-internas)

---

## 1. Arquitetura

| Camada | Descrição |
|--------|-----------|
| **Frontend** | `index.html` + scripts em `js/` (carregados em cadeia via loader no HTML). Interface: sidebar de negócios, wizard por etapas, geração de proposta. |
| **Backend** | Node.js + Express em `backend/server.js` — API de versões (`/api/versions`), geração DOCX/PDF, painel opcional. |
| **Banco de versões** | Postgres (ex.: Supabase) via `DATABASE_URL` ou SQLite local (`storeVersionsSqlite.js`), conforme variáveis de ambiente. |
| **Bitrix24** | REST (BX24) para negócios, empresas, contatos, produtos, listas 55/59, etc. |
| **Templates DOCX** | Pasta `gerarDoc/generator/templates/` (estrutura em `gerarDoc/generator/templates/ESTRUTURA-DO-TEMPLATE.md` e `gerarDoc/generator/docs/PAYLOAD.md`). |

---

## 2. Como executar

Na raiz do projeto (onde está `package.json`):

```bash
npm install
cd backend && npm install && cd ..
npm start
```

- O script `prestart` gera o bundle CSS; o servidor sobe a partir de `backend/server.js` (porta padrão do `.env` em `backend`, ex.: `3000`).
- Em desenvolvimento local, frontend e API costumam compartilhar a mesma origem; fora disso, use túnel (ex.: ngrok) e alinhe `app-static-origin` e `BACKEND_URL` no `config.js` / `index.html`.
- Arquivos estáticos: `index.html`, `css/`, `js/`.

---

## 3. Configuração

### 3.1 Backend — `backend/.env`

Crie o arquivo a partir de um modelo seguro (não commite segredos). Variáveis comuns:

| Variável | Função |
|----------|--------|
| `PORT` | Porta HTTP do servidor. |
| `DATABASE_URL` | URI PostgreSQL (ex.: pooler Supabase) para tabela de versões. |
| `SUPABASE_POOL_REGION` | Região do pooler (ex.: `sa-east-1`); deve bater com o projeto. |
| `BITRIX_WEBHOOK_URL` | Webhook REST do Bitrix (obrigatório para rotas de geração que chamam o CRM). |
| `VERSIONS_API_KEY` | Opcional: chave para proteger `GET/POST /api/versions` (o front pode enviar `X-API-Key` / `window.VERSION_API_KEY`). |
| `PANEL_ACCESS_KEY` / `PANEL_WRITE_KEY` | Acesso ao painel administrativo, se usado. |

Ajuste caminhos de templates e Chrome/Edge se o `README` do backend indicar.

### 3.2 Frontend — `js/config.js` e `index.html`

- `BACKEND_URL` — origem pública da API (ngrok, etc.).
- `VERSION_STORAGE` — `'database'` (API) ou gravação via lista Bitrix.
- `VERSION_API_BASE` — URL base da API de versões (em localhost vira `location.origin + '/api/versions'`).
- `LIST_ID` (55) e `VERSION_LIST_ID` (59) — IDs das listas de itens e versionamento.
- `meta name="app-static-origin"` no `index.html` — **mesma** URL pública de onde o Bitrix carrega o app (evita 404 e HTML em cache no ngrok).

---

## 4. Fluxo do wizard

Ordem lógica dos passos (IDs no DOM: 0, 1, 2, 3, 4, 6 — não existe passo 5):

| Passo | Conteúdo resumido |
|-------|-------------------|
| 0 — Versão | Histórico de versões (API ou lista 59) + campo de texto da alteração da próxima versão. |
| 1 — Negócio | Dados do deal + objetivo da proposta. |
| 2 — Cliente | Dados da empresa/contato, CNPJs de faturamento/entrega. |
| 3 — Produtos / Serviços | Seleção e ajuste de itens. |
| 4 — Prazos | Forma de pagamento e prazo de entrega. |
| 6 — Revisão | Conferência e geração da proposta (DOCX/PDF). |

O **stepper** pode marcar etapas como concluídas (indicador visual) ao avançar com “Próximo” ou ao saltar **para frente** clicando no próprio passo; voltar etapas não remove o progresso.

---

## 5. Versionamento

- **Modo `database`**: leitura/gravação via `GET/POST` em `/api/versions` (ver `js/versionApi.js` e `backend/`).
- **Modo lista Bitrix**: usa lista `VERSION_LIST_ID` e funções em `js/docs.js` / `js/lists.js`.

Recarregamento da lista no passo 0: ao trocar o negócio, o app emite `app:changed` com origem `deal` para atualizar versões (sem múltiplas cargas desnecessárias de outras origens).

---

## 6. Datas e fuso horário

O Brasil (Calendário **America/Sao_Paulo**) não deve exibir o dia errado por causa de `new Date("YYYY-MM-DD")` (no JavaScript, isso vira meia-noite **UTC** e o dia civil pode cair -1 na exibição local).

- Função central de exibição: `formatDateDisplayBr` em `js/helpers.js` (também usada após ajustes em `docs.js` na montagem das linhas da lista de versão Bitrix).
- Respostas da API de versões enviam `createdAt` em **ISO 8601 com `Z`** para o cliente interpretar o instante corretamente.
- Campos do tipo “só data” `YYYY-MM-DD` são tratados como **dia civil**, sem deslocar por UTC.

---

## 7. Variáveis do documento Word

O template **docx** usa placeholders no estilo docxtemplater, por exemplo:

- Gerais: `{paymentMethod}`, `{objective}`, `{proposalNumber}`, `{companyName}`, etc.
- Tabelas em loop: `{#products} ... {/products}`, `{#services} ... {/services}`, `{#versioning} ... {/versioning}`.

Listagem detalhada:  
`gerarDoc/generator/docs/PAYLOAD.md` e `gerarDoc/generator/templates/ESTRUTURA-DO-TEMPLATE.md`.

**Forma de pagamento, prazo e faturamento** vêm de `window.CLIENT_OPTIONS` (ex.: `proposalPagamento`, `proposalPrazoEntrega`, `proposalCnpjFaturamento`) e são aplicados no payload/gerador conforme a implementação em `js/proposalDocxGenerator.js` e backend.

---

## 8. Referências internas

| Arquivo / pasta | Conteúdo |
|-----------------|----------|
| `gerarDoc/generator/docs/PAYLOAD.md` | Payload e variáveis do template. |
| `gerarDoc/generator/templates/ESTRUTURA-DO-TEMPLATE.md` | Estrutura do `.docx` de referência. |
| `exemplo/ANALISE-PAYLOAD-E-FLUXO.md` | Exemplo de fluxo/payload. |
| `js/config.js` | Constantes e URLs principais. |
| `backend/store.js` / `storeVersionsSqlite.js` | Persistência de versões. |

---

## Manutenção

- Debug de listas 55/59: `window._listSaveDiag`, `window.DEBUG_LIST_SAVE` (ver comentários em `js/config.js`).
- Template DOCX: após editar, evite quebrar tags entre runs no Word; ver dicas no `PAYLOAD.md` sobre `{index}` vazio.

---

*Documento alinhado à estrutura do repositório na data de criação; ajuste IDs de listas, URLs e chaves conforme o ambiente Bitrix/infraestrutura.*
