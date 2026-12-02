#!/usr/bin/env bash
# Run after pulling the validated inove/release-candidate branch.
set -Eeuo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[[ -f compose.misto.yaml && -f .env.misto ]] || { echo "Faltam compose.misto.yaml ou .env.misto. Não foi alterado nenhum serviço."; exit 1; }
git merge-base --is-ancestor 7dd0977d975608806ab9ef619c3a4416c98fef92 HEAD || { echo "É necessário obter primeiro a atualização Misto com peças e produtos."; exit 1; }
changes=$(git diff --name-only HEAD -- . ':!compose.misto.yaml')
[[ -z "$changes" ]] || { echo "Existem alterações locais ao código. Rever antes de instalar:"; printf '%s\n' "$changes"; exit 1; }
target_version=$(python3 -c 'import json; print(json.load(open("package.json"))["version"])')
sudo -v
compose=(sudo docker compose -p oficinaos-misto --env-file .env.misto -f compose.misto.yaml)
db=oficinaos-misto-db-1
app=oficinaos-misto-app-1
stamp=$(date +%Y%m%d-%H%M%S)
backup="/var/backups/oficinaos-misto/antes-v$target_version-$stamp"
reserve="oficinaos-misto-reserva:antes-$stamp"
sudo docker inspect "$db" "$app" > /dev/null
sudo install -d -m 700 "$backup" "$backup/uploads"
echo "A guardar base de dados, anexos e configuração..."
sudo docker exec "$db" sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | sudo tee "$backup/database.dump" > /dev/null
sudo test -s "$backup/database.dump"
sudo bash -c 'docker exec -i "$1" pg_restore --list < "$2/database.dump" > /dev/null' bash "$db" "$backup"
sudo docker cp "$app:/app/uploads/." "$backup/uploads/"
for file in compose.misto.yaml .env.misto .env Dockerfile.node; do
  if [[ -f "$file" ]]; then sudo cp -- "$file" "$backup/$file"; fi
done
previous_image=$(sudo docker inspect "$app" --format '{{.Image}}')
printf '%s\n' "$previous_image" | sudo tee "$backup/previous-image.txt" > /dev/null
sudo docker image tag "$previous_image" "$reserve"
printf '%s\n' "$reserve" | sudo tee "$backup/reserve-image.txt" > /dev/null
sudo chmod -R go-rwx "$backup"
echo "Backup criado e índice do dump verificado: $backup"
echo "Imagem anterior preservada: $reserve"
echo "A construir a aplicação. O serviço atual continua disponível durante a construção."
"${compose[@]}" build --build-arg "OFICINAOS_REVISION=$(git rev-parse HEAD)" app

# Restore into a separate temporary database, never over the shop database.
# Only Prisma runs against this copy: no web server or messaging workers start.
test_db="oficinaos_updatecheck_$(date +%Y%m%d%H%M%S)_$$"
test_created=false
cleanup_test_db() {
  if [[ "$test_created" == true ]]; then
    if ! sudo docker exec "$db" sh -c 'dropdb --if-exists -U "$POSTGRES_USER" "$1"' sh "$test_db"; then
      echo "Não foi possível remover a base temporária $test_db. A base da loja não foi substituída." >&2
    fi
  fi
}
trap cleanup_test_db EXIT
sudo docker exec "$db" sh -c 'createdb -U "$POSTGRES_USER" "$1"' sh "$test_db"
test_created=true
sudo cat "$backup/database.dump" | sudo docker exec -i "$db" sh -c 'pg_restore --exit-on-error --no-owner --no-acl -U "$POSTGRES_USER" -d "$1"' sh "$test_db"
# Capture credentials without printing them or writing them into the checkout.
test_url=$(sudo docker exec "$app" node -e 'const u=new URL(process.env.DATABASE_URL);u.pathname="/"+process.argv[1];console.log(u.href)' "$test_db")
echo "A validar migrações na cópia restaurada..."
"${compose[@]}" run --rm --no-deps -T -e DATABASE_URL="$test_url" app sh -c './node_modules/.bin/prisma migrate deploy && ./node_modules/.bin/prisma migrate status'
cleanup_test_db
test_created=false
trap - EXIT
echo "Restauro e migrações de teste concluídos. A aplicar a imagem à aplicação da loja..."
"${compose[@]}" up -d --no-deps --no-build --pull never --force-recreate app
echo "A aguardar o arranque e as migrações..."
for attempt in {1..30}; do
  if sudo docker exec "$app" node -e 'if(require("./package.json").version!==process.argv[1])process.exit(1);fetch("http://127.0.0.1:4000/health",{signal:AbortSignal.timeout(3000)}).then(r=>r.ok?r.json():Promise.reject()).then(d=>process.exit(d.status==="ok"?0:1)).catch(()=>process.exit(1))' "$target_version" > /dev/null 2>&1; then
    echo "Atualização concluída: health OK. Versão $target_version. Atualize o navegador com Ctrl+F5."
    exit 0
  fi
  sleep 2
done
echo "O arranque não foi confirmado. Backup disponível em: $backup"
"${compose[@]}" logs --tail=60 app
exit 1
