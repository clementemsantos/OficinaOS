# Misto — ficha de reparação, agenda e telefone (03-12-2026)

Entrega incremental sobre `6132a8b`. A versão do pacote mantém-se 1.0.22; a revisão Git identifica as alterações. A publicação do código não instala automaticamente o servidor ou o telemóvel.

## Ficha de reparação

- **Padrão de desbloqueio**: grelha de nove pontos, seleção por toque/arrasto ou teclado, com a sequência visível na ficha interna. Pontos intermédios são inseridos como no Android. Entre quatro e nove pontos diferentes; pode limpar/substituir o padrão. O PIN/palavra-passe mantém um campo separado.
- **Equipamento entregue na loja**: resposta Sim/Não obrigatória na nova ficha e na entrada rápida, sem valor pré-selecionado. Fichas antigas ficam Por confirmar. O mesmo é pedido ao criar uma assistência de garantia a partir de uma devolução. O valor pode ser corrigido ao editar a ficha.
- **Editar ficha**: botão na reparação ativa ou concluída antes da entrega. Edita avaria, estado físico, cor, IMEI/número de série, PIN, padrão, acessórios, valor e data previstos, urgência e entrega do equipamento. Cliente e técnico mantêm as ações específicas já existentes. Alterações ficam auditadas, sem copiar credenciais para o histórico. A interface envia a revisão para detetar edições concorrentes; a atualização é bloqueada se entretanto a reparação tiver sido entregue/cancelada.
- **Reabrir concluída**: pede motivo com pelo menos cinco caracteres e volta a Em reparação. Apaga a validação de qualidade anterior e invalida um eventual código de levantamento, exigindo novo controlo de qualidade e novo código quando aplicável. Não apaga peças, pagamentos, tempos nem histórico.
- **Já entregue**: usar Assistência/devolução na ficha para criar intervenção ligada à original. A entrega assinada e a garantia da intervenção original ficam preservadas; não são reescritas por uma reabertura.

PIN e padrão não entram no acompanhamento público, em listas de reparações ou nas consultas SQL da IA. O documento de entrada assinado regista apenas se foi fornecida uma credencial, nunca o segredo. A declaração de entrega do equipamento é incluída no novo snapshot (versão 3) e na página de assinatura; snapshots históricos mantêm-se inalterados.

## Agenda

Menu **Agenda / marcações**: criar/editar marcações com início, fim, cliente, descrição para cliente e notas internas. A partir da ficha de reparação, **Nova marcação** associa-a à reparação e ao cliente. Consulta mensal em tabela, com limite explícito de 500 eventos por período.

- **Apenas interna**: sem página acessível ao cliente.
- **Visível por ligação**: a equipa pode abrir e enviar uma ligação aleatória de 256 bits. Essa página mostra apenas assunto, datas e descrição para o cliente. Quem tiver a ligação pode consultá-la; não publicar dados sensíveis no assunto/descrição.
- Notas internas, identificadores do cliente e relações internas não são devolvidos pela rota pública.
- Cancelar ou tornar interna uma marcação invalida a consulta pública imediatamente.
- A página pública permite adicionar a marcação ao Google Calendar. É uma cópia manual, não uma sincronização bidirecional; alterações posteriores no OficinaOS não atualizam automaticamente essa cópia.
- A visibilidade não publica o servidor na Internet: o cliente precisa de alcançar o endereço do OficinaOS. Wi-Fi/Tailscale/HTTPS público dependem da instalação da loja.

## Aplicação Android — telefone da loja

Código em `mobile/companion`; APK de teste Android 10+. Indicar o endereço do OficinaOS, iniciar sessão e ativar a função de identificação de chamadas nas permissões do Android. A app não guarda a palavra-passe nem copia contactos para o servidor.

Com a app visível, uma chamada abre a pesquisa e, havendo um único cliente, a respetiva ficha. Em segundo plano, uma notificação mostra o nome e abre a ficha com um toque. O Android pode impedir abrir automaticamente uma janela sobre outras apps. Números partilhados apresentam várias fichas; números anónimos não são identificados. A aplicação nunca bloqueia chamadas. Fichas e nomes dependem de sessão válida e ligação ao servidor.

**SMS automáticos pelo número do SIM**: aproveitar o SMS Gateway for Android e o canal SMS já existente no OficinaOS (Definições → SMS). Requer instalar/configurar esse gateway e ter o módulo `sms` ativo na conta OficinaOS. Esta entrega não concede esse módulo nem contorna a sua verificação. A app acompanhante orienta a instalação; o motor de SMS é a aplicação gateway. Respeitam-se as opções de notificação/consentimento existentes e o tarifário do SIM. Não houve envios reais durante o desenvolvimento.

A app não se liga ao myPOS; o utilizador confirmou que pretendia ligação ao OficinaOS. O APK é assinado para teste, não uma versão publicada na Play Store. Chamadas, permissões e entrega de SMS ainda precisam de ser ensaiadas no aparelho real da loja.

## Validação e atualização

Duas novas migrações, sem alterar anteriores: `20261124000000_repair_pattern_custody` e `20261125000000_private_public_appointments`. As 101 migrações foram exercitadas numa base PostgreSQL compatível temporária, incluindo a manutenção de custódia desconhecida em fichas antigas, restrições de datas e correspondência exata de contactos portugueses/internacionais.

No servidor da loja, atualizar o ramo `inove/release-candidate` preservando `compose.misto.yaml` e executar `scripts/update-misto.sh`. O instalador guarda os dados e ensaia o restauro/migrações antes de trocar a aplicação. Atualizar primeiro o servidor e só depois configurar a app, que utiliza as novas rotas.

Validação final: 1.926 testes web/servidor aprovados (mDNS excluído por limitação do ambiente), tipos, lint e compilação de produção sem erros. Android: APK compilado, assinatura de teste verificada, análise estática sem problemas e teste unitário de validação dos endereços aprovado. Não houve ensaio de chamada real, instalação no telemóvel ou SMS real.
