# Estrutura do Template proposta-base.docx

Crie um arquivo Word (.docx) chamado `proposta-base.docx` nesta pasta com a seguinte estrutura.

**Documentação completa:** veja `docs/PAYLOAD.md` para a estrutura do payload e todas as variáveis.

## Variáveis simples – Empresa / Cliente

| Variável | Descrição |
|----------|-----------|
| `{companyName}` | Nome da empresa |
| `{companyDocument}` | CNPJ/CPF do cliente |
| `{companyAddress}` | Endereço da empresa |
| `{business}` | Negócio |
| `{companyContact}` | Contato da empresa |
| `{responsible}` | Responsável |
| `{responsibleEmail}` | Email do responsável |
| `{responsiblePhone}` | Telefone do responsável |
| `{responsibleExtension}` | Ramal do responsável |

## Variáveis simples – Engenheiro responsável

| Variável | Descrição |
|----------|-----------|
| `{engineerName}` | Engenheiro responsável |
| `{engineerEmail}` | Email do engenheiro |
| `{engineerPhone}` | Telefone do engenheiro |
| `{engineerExtension}` | Ramal do engenheiro |

## Variáveis simples – Supervisor responsável

| Variável | Descrição |
|----------|-----------|
| `{supervisorName}` | Supervisor responsável |
| `{supervisorEmail}` | Email do supervisor |
| `{supervisorPhone}` | Telefone do supervisor |
| `{supervisorExtension}` | Ramal do supervisor |

## Variáveis simples – Outros

| Variável | Descrição |
|----------|-----------|
| `{proposalNumber}` | Número da proposta |
| `{objective}` | Objetivo da proposta |
| `{paymentMethod}` | Forma de pagamento |
| `{deliveryAddress}` | Endereço de entrega |
| `{billingAddress}` | Endereço de faturamento |
| `{productsTotal}` | Total de todos os produtos |
| `{servicesTotal}` | Total de todos os serviços |
| `{grandTotal}` | Total geral |

## Tabela de versionamento (loop)

Crie uma tabela no Word com cabeçalho e uma linha de dados:

```
{#versioning}
{versionDate}	{version}	{versionChange}
{/versioning}
```

| Variável | Descrição |
|----------|-----------|
| `{versionDate}` | Data da versão (formatada pt-BR) |
| `{version}` | Número da versão |
| `{versionChange}` | Alteração da versão |

## Tabela de produtos (loop)

Crie uma tabela no Word com cabeçalho e uma linha de dados:

```
{#products}
{index}	{sku}	{partNumber}	{description}	{qty}	{unitPrice}	{total}	{billing}	{deliveryDeadline}
{/products}
```

| Variável | Descrição |
|----------|-----------|
| `{index}` ou `{itemNumber}` | Número do item (1, 2, 3...) |
| `{sku}` | SKU do produto |
| `{partNumber}` | Part Number do produto |
| `{description}` | Descrição do produto |
| `{qty}` | Quantidade |
| `{unitPrice}` | Valor unitário (R$ formatado) |
| `{total}` | Valor total (R$ formatado) |
| `{billing}` ou `{faturamento}` | Faturamento (por item, repetível no loop) |
| `{deliveryDeadline}` | Prazo de entrega |

## Tabela de serviços (loop)

```
{#services}
{index}	{sku}	{partNumber}	{description}	{qty}	{unitPrice}	{total}	{billing}	{deliveryDeadline}
{/services}
```

Mesmas variáveis da tabela de produtos (inclui `{index}`).

## Exemplo de layout no Word

```
PROPOSTA COMERCIAL Nº {proposalNumber}

EMPRESA
Nome: {companyName}
Negócio: {business}
Contato: {companyContact}

RESPONSÁVEL
Nome: {responsible}
Email: {responsibleEmail}
Telefone: {responsiblePhone}
Ramal: {responsibleExtension}

ENGENHEIRO RESPONSÁVEL
Nome: {engineerName}
Email: {engineerEmail}
Telefone: {engineerPhone}
Ramal: {engineerExtension}

SUPERVISOR RESPONSÁVEL
Nome: {supervisorName}
Email: {supervisorEmail}
Telefone: {supervisorPhone}
Ramal: {supervisorExtension}

VERSIONAMENTO
| Data | Versão | Alteração |
|------|--------|-----------|
{#versioning}
| {versionDate} | {version} | {versionChange} |
{/versioning}

OBJETIVO
{objective}

PRODUTOS
| SKU | Part Number | Descrição | Qtd | Valor Unit. | Total | Faturamento | Prazo Entrega |
|-----|-------------|-----------|-----|-------------|-------|-------------|---------------|
{#products}
| {sku} | {partNumber} | {description} | {qty} | {unitPrice} | {total} | {billing} | {deliveryDeadline} |
{/products}

Subtotal produtos: {productsTotal}

SERVIÇOS
| SKU | Part Number | Descrição | Qtd | Valor Unit. | Total | Faturamento | Prazo Entrega |
|-----|-------------|-----------|-----|-------------|-------|-------------|---------------|
{#services}
| {sku} | {partNumber} | {description} | {qty} | {unitPrice} | {total} | {billing} | {deliveryDeadline} |
{/services}

Subtotal serviços: {servicesTotal}

TOTAL GERAL: {grandTotal}

FORMA DE PAGAMENTO
{paymentMethod}

ENDEREÇOS
Entrega: {deliveryAddress}
Faturamento: {billingAddress}
```

**Importante:** As tabelas são versionamento, produtos e serviços. Coloque cada variável em uma célula separada. O Docxtemplater repete a linha para cada item.

### Estrutura correta – Produtos e Serviços separados

O `{/products}` deve fechar **imediatamente** após a última célula da linha de produtos. A seção SERVIÇOS deve ficar **fora** do loop de produtos:

```
PRODUTOS
| Cabeçalho... |
{#products}
| {sku} | {partNumber} | ... | {deliveryDeadline} | {/products}   ← {/products} na última célula
Subtotal: {productsTotal}

SERVIÇOS          ← Esta seção inteira deve estar FORA do loop de produtos
| Cabeçalho... |
{#services}
| {sku} | ... | {/services}
Subtotal: {servicesTotal}
```

**Erro comum:** Se a tabela de Serviços ficar entre `{#products}` e `{/products}`, os serviços aparecerão misturados com os produtos.

### Evite R$ duplicado

As variáveis `{unitPrice}` e `{total}` já vêm formatadas como "R$ 10.000,00". **Não** use `R$ {unitPrice}` no template – use apenas `{unitPrice}`.
