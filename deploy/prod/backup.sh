#!/usr/bin/env bash
# 운영 DB(MySQL)를 mysqldump로 떠서 GCS 버킷에 올린다. 서버의 systemd 타이머(it-ting-backup.timer)가 매일 돌린다.
# 복구하는 법과 버킷을 만드는 순서는 docs/infra/prod-server.md의 "DB 백업과 복구".
#
# 사용: bash /opt/it-ting/prod/backup.sh
#   BACKUP_DRY_RUN  1이면 올리지 않고 파일만 만든다(내 PC에서 확인할 때)
#   BACKUP_OUT_DIR  BACKUP_DRY_RUN일 때 파일을 둘 폴더. 없으면 지금 폴더
#
# - 올리는 곳: gs://<BACKUP_BUCKET>/mysql/itting-<UTC 시각>.sql.gz. 오래된 파일은 버킷의 수명 규칙이 지운다.
# - 올릴 때는 이 VM의 서비스 계정 권한을 쓴다. 키 파일을 서버에 두지 않는다.
# - 실패하면 0이 아닌 값으로 끝나고, prod/.env에 BACKUP_ALERT_WEBHOOK_URL이 있으면 Discord로 알린다.
# - 아직 한 번도 배포하지 않은 서버(MySQL 컨테이너가 없음)에서는 아무것도 하지 않고 끝난다.
set -euo pipefail
dir="$(cd "$(dirname "$0")/.." && pwd)"

# shellcheck source=deploy/server-env.sh
source "$dir/server-env.sh"
env_file="$dir/prod/.env"
if [ ! -f "$env_file" ]; then
  echo "$env_file 이 없습니다. 운영 서버에서만 돌립니다." >&2
  exit 1
fi
bucket="$(read_env_value "$env_file" BACKUP_BUCKET)"
webhook="$(read_env_value "$env_file" BACKUP_ALERT_WEBHOOK_URL)"
dry_run="${BACKUP_DRY_RUN:-0}"

# 실패를 Discord로 알린다. 웹후크 주소는 명령 인자로 넘기지 않는다(프로세스 목록에 보이지 않게 한다).
notify_failure() {
  if [ -z "$webhook" ] || [ "$dry_run" = "1" ]; then
    return 0
  fi
  local payload
  payload=$(printf '{"content":"❌ **운영 DB 백업 실패** (%s)\\n서버에서 확인: journalctl -u it-ting-backup -n 50","allowed_mentions":{"parse":[]}}' "$1")
  printf 'url = "%s"\n' "$webhook" \
    | curl --config - --fail --silent --show-error --max-time 15 \
      -H "Content-Type: application/json" -d "$payload" > /dev/null \
    || echo "실패 알림을 보내지 못했습니다." >&2
}

fail() {
  echo "백업 실패: $1" >&2
  notify_failure "$1"
  exit 1
}

# MySQL 컨테이너를 Compose가 붙인 라벨로 찾는다. docker compose 명령을 쓰지 않으므로 .env의 다른 값이 비어 있어도 백업은 돈다.
if ! mysql_id="$(docker ps --all --quiet \
  --filter label=com.docker.compose.project=it-ting-prod \
  --filter label=com.docker.compose.service=mysql | head -n 1)"; then
  fail "docker를 부르지 못했습니다"
fi
if [ -z "$mysql_id" ]; then
  echo "MySQL 컨테이너가 없습니다. 아직 배포 전이라 백업을 건너뜁니다."
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="itting-${stamp}.sql.gz"
file="$work/$name"

# 테이블을 잠그지 않고 한 시점의 내용을 뜬다(InnoDB). 비밀번호는 컨테이너 안의 환경 변수로만 넘긴다.
# shellcheck disable=SC2016
if ! docker exec "$mysql_id" sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --no-tablespaces "$MYSQL_DATABASE"' \
  | gzip > "$file"; then
  fail "mysqldump가 실패했습니다"
fi
# 끝까지 떴는지 본다. 도중에 끊기면 마지막 줄의 "Dump completed"가 없다.
if ! gzip -dc "$file" | tail -n 1 | grep -q "Dump completed"; then
  fail "덤프가 끝까지 만들어지지 않았습니다"
fi
size="$(wc -c < "$file" | tr -d ' ')"

if [ "$dry_run" = "1" ]; then
  out_dir="${BACKUP_OUT_DIR:-.}"
  mkdir -p "$out_dir"
  cp "$file" "$out_dir/$name"
  echo "백업 파일을 만들었습니다(올리지 않음): $out_dir/$name (${size} bytes)"
  exit 0
fi

if ! printf '%s' "$bucket" | grep -qE '^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$'; then
  fail "prod/.env의 BACKUP_BUCKET이 비었거나 버킷 이름이 아닙니다"
fi

# 이 VM의 서비스 계정 토큰을 메타데이터 서버에서 받는다. 토큰은 화면에 찍지 않는다.
token="$(curl --fail --silent --show-error --max-time 10 -H "Metadata-Flavor: Google" \
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token" \
  | sed -n 's/.*"access_token" *: *"\([^"]*\)".*/\1/p')" || true
if [ -z "$token" ]; then
  fail "VM의 서비스 계정 토큰을 받지 못했습니다"
fi

# 토큰도 명령 인자가 아니라 표준 입력으로 넘긴다(-H @-). 파일은 메모리에 올리지 않고 흘려보낸다.
if ! printf 'Authorization: Bearer %s\n' "$token" \
  | curl --fail --silent --show-error --max-time 600 -X POST \
    -H @- -H "Content-Type: application/gzip" --upload-file "$file" \
    "https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=media&name=mysql%2F${name}" \
    > /dev/null; then
  fail "GCS 버킷(${bucket})에 올리지 못했습니다"
fi

# 마지막으로 성공한 시각을 남긴다. 감시 스크립트(monitor.py)가 읽어 백업이 오래 돌지 않았는지 알린다.
mkdir -p "$dir/prod/.state"
date +%s > "$dir/prod/.state/backup-last-success"

echo "백업 완료: gs://${bucket}/mysql/${name} (${size} bytes)"
