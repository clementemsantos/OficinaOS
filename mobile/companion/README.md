# OficinaOS — Telefone da loja (Android 10+)

Aplicação de teste: consulta o OficinaOS da loja, mantém a sessão normal do utilizador e identifica chamadas pelo número exato do cliente. Não integra nem cobra através do myPOS.

1. Compilar/instalar o APK e indicar o endereço do OficinaOS da loja. O telefone precisa de alcançar esse servidor (Wi-Fi da loja ou Tailscale).
2. Abrir OficinaOS e iniciar sessão com a conta habitual.
3. Em Ligação / permissões, ativar identificação de chamadas e autorizar as notificações. A permissão de contactos serve para o Android também entregar chamadas de contactos guardados ao identificador; a app não lê nem envia a agenda de contactos.
4. Com a app visível, a chamada abre a consulta correspondente. Com a app em segundo plano, a notificação identifica o cliente e permite abrir a ficha com um toque. O Android não permite garantir a abertura automática de uma janela por cima de todas as outras apps. Números partilhados exigem escolher a ficha certa. Chamadas anónimas ficam sem identificação.

**Disponibilidade:** a integração SMS existente exige o módulo `sms` ativo na conta OficinaOS e a configuração do gateway; esta entrega não concede nem contorna esse módulo.

**SMS pelo SIM:** usar o SMS Gateway for Android (https://docs.sms-gate.app/installation/) e a integração já existente em OficinaOS → Definições → SMS. Esta aplicação não duplica o motor de SMS nem lê o histórico pessoal de SMS. Configurar endereço local/Tailscale, utilizador e palavra-passe do gateway no OficinaOS; ativar apenas as notificações pretendidas. O envio usa o tarifário do cartão SIM. Não abrir a API do gateway no router para a Internet.

**Compilar:** JDK 17+, Android SDK 35, Gradle 8.11.1. Na pasta `mobile/companion`, executar `gradle :app:assembleDebug :app:lintDebug`. O APK de teste fica em `app/build/outputs/apk/debug/app-debug.apk`. A versão de distribuição necessita de uma chave de assinatura própria, que não deve ser guardada no repositório. O workflow `android-companion.yml` também gera um APK de teste em Actions.

É necessário testar as permissões e as chamadas reais no modelo de telefone da loja. Não foi realizado nenhum envio real de SMS nem teste de chamada real durante o desenvolvimento.
