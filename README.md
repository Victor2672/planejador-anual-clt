# 📅 Planejador de renda anual CLT

Mostra quanto cai na conta em cada mês do ano, somando salário, férias, 13º e aumento, e quanto vai para o FGTS.

**[Testar online](https://victorsa.com.br/projetos/planejador-anual-clt/)**

![Ano completo de um salário de R$ 5.000 com aumento em março](tela.png)

## Decisões

- **O cálculo do salário é reaproveitado** do projeto [salario-liquido-clt](https://github.com/Victor2672/salario-liquido-clt), sem repetir fórmula de INSS e IRRF.
- **As tabelas ficam em um só arquivo**, com a fonte e a data da conferência.
- **O cálculo não toca na página**, então dá para testar sem abrir o navegador.

## Como rodar

Baixe o repositório e abra o `index.html` no navegador. Não há dependências nem etapa de build.

## Testes

Precisa do Node.js 20 ou mais novo.

```bash
npm test
```

São 16 casos. Eles conferem, por exemplo, se a soma dos meses fecha com o total do ano e se o 13º bate com as duas parcelas.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `tabelas-clt.js` | Tabelas de INSS e IRRF de 2026 |
| `salario-calculo.js` | Salário líquido do mês |
| `planejador-calculo.js` | Os 12 meses, férias, 13º e FGTS |
| `planejador-anual.js` | Tela |
| `numeros-br.js` | Lê e formata números como `1.234,56` |

## Limitações

- É uma estimativa e não substitui o holerite.
- Não inclui horas extras, comissões nem regras de convenção coletiva.

Feito com apoio de IA na programação.
