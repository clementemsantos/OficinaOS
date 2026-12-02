# Misto 1.0.22 — código recuperado da aplicação instalada

## Origem e integração

O servidor estava a executar uma imagem identificada como 1.0.22, enquanto o checkout local permanecia em `821f5fd` (1.0.21). A imagem não tinha uma referência Git. Por isso, reconstruir diretamente o ramo antigo teria removido correções que já estavam instaladas.

A integração utiliza o arquivo de código fornecido pelo proprietário da instalação. Não representa a verificação de um commit/tag original v1.0.22. Foram recuperados:

- Configuração das origens da página e da API, incluindo mDNS.
- Links de reposição que regressam à página correta e apenas a origens aprovadas.
- Informação honesta sobre disponibilidade de recuperação por email.
- Exibição da palavra-passe temporária até o administrador fechar o modal.
- Invalidação de sessões na reposição de palavra-passe.
- `server/lib/reset-link.ts` e `server/scripts/recover-access.ts`, que não existiam no checkout antigo.
- Versão 1.0.22 e alterações de dependências presentes na imagem instalada. O lockfile foi regenerado porque o recuperado não incluía todas as dependências próprias do Misto; a instalação frozen deve passar.

As traduções foram combinadas por chave contra a base 821f5fd, preservando as alterações de peças/produtos de `7dd0977`. O CLI recuperado usa agora o AppError partilhado, mantendo os motivos apresentados ao operador. Não é executado pelo instalador.

Mantêm-se as encomendas mistas (peças e produtos), fornecedores, custos, preços, IVA e margens. Nenhum ficheiro de ambiente ou dados de clientes foi incluído nesta publicação.

## Instalar no servidor

Na sessão `clemente@servidor`, uma linha de cada vez:

```sh
cd ~/OficinaOS-misto
```

```sh
git pull --ff-only origin inove/release-candidate
```

```sh
bash scripts/update-misto.sh
```

O script permite a alteração local de `compose.misto.yaml`, preserva configuração, anexos e dump da base em `/var/backups/oficinaos-misto/antes-v1.0.22-<data-hora>`. Guarda também a imagem anterior com uma tag `oficinaos-misto-reserva:antes-<data-hora>`.

Depois de construir a nova imagem, restaura o dump numa **base temporária distinta**, no mesmo servidor PostgreSQL. Executa apenas Prisma contra essa cópia, sem iniciar a aplicação, mensagens ou integrações. Se o restauro ou as migrações falharem, não recria a aplicação da loja. O script tenta remover a base temporária mesmo após erro e avisa caso a remoção falhe.

A nova imagem recebe uma etiqueta OCI com o commit Git usado na construção, para ser possível identificar o código instalado nas próximas atualizações.

Só depois desse teste recria a aplicação Misto, sem voltar a construir nem descarregar outra imagem. Confirma a versão esperada e o health dentro do contentor. Não usa down, não apaga volumes, não altera os projetos das portas 4000/4001 e não substitui a base da loja pela cópia.

Executar numa janela sem alterações para maior consistência entre o dump e os ficheiros. A cópia local não substitui backup externo. O teste de migrações não equivale a uma revisão funcional completa dos dados ou dos ecrãs.

No fim: Ctrl+F5, confirmar login, abrir encomenda, escolher Peças e produtos, adicionar/editar uma linha e verificar os totais. Não é necessário alterar a palavra-passe para instalar esta atualização.

## Verificações de desenvolvimento

Instalação Bun 1.4.4 com lockfile válido, geração Prisma, lint, typecheck e build. Suite geral e testes dedicados para links de recuperação, permissões da recuperação local, modal da palavra-passe temporária e instalador com comandos Docker/sudo simulados. O teste mDNS que depende das interfaces do sistema foi excluído por limitação do ambiente.

O restauro com o dump real da loja e a construção Docker ocorrem no servidor durante a instalação; não foram executados a partir deste ambiente de desenvolvimento.
