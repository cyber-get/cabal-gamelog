# Checklist de Testes - Jogador

Servidor: **Server01** | Data: ___/___/______
Testador: ________________________
Personagem: ______________________ | Nivel: ______
Segundo jogador (se disponivel): ______________________

> **Como funciona:** Execute cada acao no jogo, anote o horario do servidor e marque se conseguiu executar.
> Nao precisa esperar entre os testes — faca tudo de uma vez.
> Ao terminar, entregue este checklist preenchido ao admin para validacao nos logs.

---

## Preparacao

- [ ] Anotar o nome do personagem e o canal/channel em que esta jogando
- [ ] Confirmar com o admin que o sistema de logs esta rodando
- [ ] Ter no inventario: 1 pocao, 1 equipamento que possa vender, 1 item descartavel
- [ ] Ter ALZ suficiente para compras de NPC (~50.000)

---

## Teste 1 — Login e Selecao de Personagem

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 1.1 | Fechar o jogo completamente | ___:___ | [ ] | |
| 1.2 | Abrir o jogo e fazer login | ___:___ | [ ] | Anotar o IP da sua conexao |
| 1.3 | Na tela de selecao, clicar em outro personagem e voltar | ___:___ | [ ] | |
| 1.4 | Entrar no mundo com o personagem de teste | ___:___ | [ ] | Anotar o canal |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 2 — Itens Basicos (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 2.1 | Usar uma pocao (HP ou MP) | ___:___ | [ ] | Anotar nome da pocao |
| 2.2 | Equipar uma arma ou armadura | ___:___ | [ ] | Anotar nome do item |
| 2.3 | Desequipar o mesmo item | ___:___ | [ ] | |
| 2.4 | Ir ate um NPC vendedor e comprar um item barato | ___:___ | [ ] | Anotar nome e preco |
| 2.5 | Vender um item para o NPC | ___:___ | [ ] | Anotar nome e preco |
| 2.6 | Jogar um item no chao (dropar do inventario) | ___:___ | [ ] | Anotar nome do item |
| 2.7 | Pegar o item de volta do chao | ___:___ | [ ] | |
| 2.8 | Deletar um item do inventario (lixeira) | ___:___ | [ ] | Anotar nome do item |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 3 — Combate e Loot (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 3.1 | Matar um mob comum e pegar o drop | ___:___ | [ ] | Anotar nome do mob e item |
| 3.2 | Matar um mob e NAO pegar o drop (deixar no chao) | ___:___ | [ ] | |
| 3.3 | Matar um boss (se possivel) e pegar o drop | ___:___ | [ ] | Anotar nome do boss |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 4 — Craft e Upgrade (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 4.1 | Usar um core de upgrade em um equipamento | ___:___ | [ ] | Anotar resultado: sucesso/falha |
| 4.2 | Usar um enchant core em um equipamento | ___:___ | [ ] | Anotar resultado: sucesso/falha |
| 4.3 | Quebrar/desmontar um item (disintegrate) | ___:___ | [ ] | Anotar nome do item |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 5 — Teleporte (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 5.1 | Usar warp (GPS/portal/Return Stone) | ___:___ | [ ] | Anotar mapa de origem e destino |
| 5.2 | Trocar de canal | ___:___ | [ ] | Anotar canal antigo e novo |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 6 — Dungeon (solo ou grupo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 6.1 | Entrar em uma dungeon instanciada | ___:___ | [ ] | Anotar nome da dungeon |
| 6.2 | Completar a dungeon (ou sair) | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 7 — Cash Shop (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 7.1 | Abrir o cash shop e comprar um item | ___:___ | [ ] | Anotar item e valor |
| 7.2 | Usar um item de cash (se possivel) | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 8 — Item Collection (solo)

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 8.1 | Registrar um item na Item Collection | ___:___ | [ ] | Anotar item |
| 8.2 | Resgatar recompensa da Item Collection | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 9 — Trade (requer 2 jogadores)

> Pular se nao houver segundo jogador disponivel.

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 9.1 | Jogador A solicita trade com Jogador B | ___:___ | [ ] | |
| 9.2 | Jogador B aceita o trade | ___:___ | [ ] | |
| 9.3 | Jogador A coloca um item na janela | ___:___ | [ ] | Anotar item |
| 9.4 | Jogador B coloca ALZ na janela | ___:___ | [ ] | Anotar valor |
| 9.5 | Ambos confirmam e completam o trade | ___:___ | [ ] | |
| 9.6 | Iniciar outro trade e CANCELAR | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 10 — Correio / Mail (requer 2 jogadores)

> Pular se nao houver segundo jogador disponivel.

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 10.1 | Jogador A envia mail com item para Jogador B | ___:___ | [ ] | Anotar item |
| 10.2 | Jogador A envia mail com ALZ para Jogador B | ___:___ | [ ] | Anotar valor |
| 10.3 | Jogador B abre o mail e retira o item | ___:___ | [ ] | |
| 10.4 | Jogador B abre o mail e retira o ALZ | ___:___ | [ ] | |
| 10.5 | Jogador B devolve um mail (return) | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 11 — Personal Shop (requer 2 jogadores)

> Pular se nao houver segundo jogador disponivel.

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 11.1 | Jogador A abre personal shop com 1 item | ___:___ | [ ] | Anotar item e preco |
| 11.2 | Jogador B compra o item da shop | ___:___ | [ ] | |
| 11.3 | Jogador A fecha a shop | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Teste 12 — PvP (requer 2 jogadores em area PvP)

> Pular se nao houver segundo jogador disponivel.
> Ambos devem estar em area que permite PvP.

| # | Acao | Horario | OK? | Observacao |
|---|------|---------|-----|------------|
| 12.1 | Jogador A mata Jogador B | ___:___ | [ ] | |
| 12.2 | Jogador B revive | ___:___ | [ ] | |
| 12.3 | Jogador B mata Jogador A (inverter) | ___:___ | [ ] | |

**Horario do servidor ao concluir este bloco:** ___:___

---

## Resumo Final

| Bloco | Testes | Passou | Falhou | N/A |
|-------|--------|--------|--------|-----|
| 1. Login | 4 | | | |
| 2. Itens basicos | 8 | | | |
| 3. Combate/Loot | 3 | | | |
| 4. Craft/Upgrade | 3 | | | |
| 5. Teleporte | 2 | | | |
| 6. Dungeon | 2 | | | |
| 7. Cash Shop | 2 | | | |
| 8. Item Collection | 2 | | | |
| 9. Trade | 6 | | | |
| 10. Mail | 5 | | | |
| 11. Personal Shop | 3 | | | |
| 12. PvP | 3 | | | |
| **TOTAL** | **43** | | | |

Assinatura do testador: ________________________ Data: ___/___/______
Assinatura do admin: ________________________ Data: ___/___/______

---

> **Importante:** Anote sempre o horario do servidor (nao o do seu PC) em cada acao.
> Faca todos os testes de uma vez, sem parar entre eles.
> Se algo nao funcionar no jogo, marque como falhou e siga em frente.
> Ao terminar, entregue este checklist preenchido ao admin.
