#!/usr/bin/env bash
# 백업 파일(backup.sh가 만든 .sql.gz)로 운영 DB를 되돌린다. 지금 DB의 내용은 지워지고, 모든 사용자가 로그아웃된다.
# 순서와 주의할 점은 docs/infra/prod-server.md의 "DB 백업과 복구".
#
# 사용: RESTORE_CONFIRM=<DB 이름> bash /opt/it-ting/prod/restore.sh <백업 파일.sql.gz>
#   RESTORE_CONFIRM  prod/.env의 MYSQL_DATABASE와 같은 값을 적어야 돈다. 실수로 돌리지 않게 하는 확인이다
#
# 하는 일
#   1. 백업 파일이 끝까지 만들어진 것인지 본다
#   2. 백엔드를 멈춘다(복구하는 동안 쓰지 못하게)
#   3. 지금 DB를 같은 폴더에 한 번 더 떠 둔다(before-restore-<시각>.sql.gz). 잘못 되돌렸을 때 이 파일로 다시 되돌린다
#   4. DB를 지우고 새로 만든 뒤 백업 파일을 넣는다
#   5. Redis를 비운다(로그인 세션, 비밀번호 재설정 링크, 가입 중이던 인증 상태).
#      DB를 되돌리면 계정 id 번호도 되돌아가 새로 가입한 사람이 옛 id를 다시 받는다. Redis에 남은 세션과 링크는
#      계정 id만 기억하므로, 남겨 두면 옛 쿠키가 다른 사람의 계정에 붙는다
#   6. 백엔드를 다시 켜고 헬스체크를 기다린다. 백업보다 뒤에 생긴 마이그레이션은 이때 다시 적용된다
set -euo pipefail
dir="$(cd "$(dirname "$0")/.." && pwd)"

# shellcheck source=deploy/server-env.sh
source "$dir/server-env.sh"
env_file="$dir/prod/.env"
if [ ! -f "$env_file" ]; then
  echo "$env_file 이 없습니다. 운영 서버에서만 돌립니다." >&2
  exit 1
fi
if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "사용: RESTORE_CONFIRM=<DB 이름> bash restore.sh <백업 파일.sql.gz>" >&2
  exit 1
fi
file="$1"
database="$(read_env_value "$env_file" MYSQL_DATABASE)"
if [ -z "$database" ] || [ "${RESTORE_CONFIRM:-}" != "$database" ]; then
  echo "지금 DB의 내용이 지워집니다. 계속하려면 RESTORE_CONFIRM에 DB 이름을 적어 다시 실행하세요." >&2
  exit 1
fi
# 컨테이너를 Compose가 붙인 라벨로 찾는다. docker compose 명령을 쓰지 않으므로 지금 떠 있는 이미지가 바뀌지 않는다.
container_id() {
  docker ps --all --quiet \
    --filter label=com.docker.compose.project=it-ting-prod \
    --filter "label=com.docker.compose.service=$1" | head -n 1
}
mysql_id="$(container_id mysql)"
redis_id="$(container_id redis)"
backend_id="$(container_id backend)"
if [ -z "$mysql_id" ] || [ -z "$redis_id" ] || [ -z "$backend_id" ]; then
  echo "MySQL, Redis, 백엔드 컨테이너 가운데 없는 것이 있습니다. 먼저 배포하세요(bash $dir/deploy.sh)." >&2
  exit 1
fi
# 비밀번호는 컨테이너 안의 환경 변수로만 넘긴다.
mysql_in_container() {
  docker exec -i "$mysql_id" sh -c "MYSQL_PWD=\"\$MYSQL_ROOT_PASSWORD\" exec $1"
}

echo "== 1. 백업 파일 확인"
if ! gzip -t "$file" || ! gzip -dc "$file" | tail -n 1 | grep -q "Dump completed"; then
  echo "끝까지 만들어진 백업 파일이 아닙니다: $file" >&2
  exit 1
fi

echo "== 2. 백엔드 멈추기"
# 여기부터 도중에 멈추면 백엔드가 꺼진 채로 남는다. 그때 무엇을 하면 되는지 알려 준다.
keep=""
db_changed=0
finished=0
on_exit() {
  if [ "$finished" -eq 1 ]; then
    return
  fi
  if [ "$db_changed" -eq 0 ]; then
    # DB를 건드리기 전에 멈췄다. 세션과 DB가 그대로 맞으므로 백엔드를 다시 켠다.
    echo "복구를 시작하지 못했습니다. DB는 그대로이고 백엔드를 다시 켭니다." >&2
    docker start "$backend_id" > /dev/null || echo "백엔드를 켜지 못했습니다: docker start $backend_id" >&2
    return
  fi
  echo "복구가 도중에 멈췄습니다. 백엔드는 멈춰 있습니다. 원인을 고치고 같은 명령을 다시 돌리세요." >&2
  echo "백엔드를 손으로 켜지 않습니다. DB만 되돌아가고 로그인 세션이 남으면 옛 쿠키가 다른 계정에 붙을 수 있습니다." >&2
  if [ -n "$keep" ] && [ -f "$keep" ]; then
    echo "원래대로 돌아가려면 떠 둔 파일로 같은 명령을 돌립니다: $keep" >&2
  fi
}
trap on_exit EXIT
docker stop "$backend_id" > /dev/null

echo "== 3. 지금 DB를 떠 두기"
keep="$(dirname "$file")/before-restore-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
# shellcheck disable=SC2016
if ! mysql_in_container 'mysqldump -uroot --single-transaction --routines --triggers --no-tablespaces "$MYSQL_DATABASE"' \
  | gzip > "$keep" \
  || ! gzip -dc "$keep" | tail -n 1 | grep -q "Dump completed"; then
  echo "지금 DB를 떠 두지 못해 멈춥니다. DB는 그대로입니다." >&2
  rm -f "$keep"
  exit 1
fi
echo "떠 둔 파일: $keep"

echo "== 4. DB를 비우고 백업 넣기"
db_changed=1
# shellcheck disable=SC2016
mysql_in_container 'mysql -uroot -e "DROP DATABASE IF EXISTS \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\`"'
# shellcheck disable=SC2016
gzip -dc "$file" | mysql_in_container 'mysql -uroot "$MYSQL_DATABASE"'

echo "== 5. Redis 비우기(모든 사용자가 다시 로그인한다)"
# 실패하면 여기서 멈춘다. 옛 세션이 남은 채로 백엔드를 켜지 않는다.
docker exec "$redis_id" redis-cli FLUSHALL > /dev/null
left="$(docker exec "$redis_id" redis-cli DBSIZE | tr -dc '0-9')"
if [ "$left" != "0" ]; then
  echo "Redis가 비워지지 않았습니다(남은 키 ${left}개)." >&2
  exit 1
fi

echo "== 6. 백엔드 켜기"
docker start "$backend_id" > /dev/null
finished=1
for _ in $(seq 1 60); do
  status="$(docker inspect --format '{{.State.Health.Status}}' "$backend_id")"
  if [ "$status" = "healthy" ]; then
    echo "== 끝: 백엔드가 떴습니다."
    exit 0
  fi
  sleep 5
done
echo "백엔드가 5분 안에 뜨지 않았습니다. 로그를 보세요: docker logs --tail 200 $backend_id" >&2
exit 1
