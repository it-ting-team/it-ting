#!/usr/bin/env bash
# 새 서버(Debian 12)를 배포받을 수 있게 준비한다. 처음 한 번 실행하고, 다시 실행해도 안전하다.
# 테스트 서버와 운영 서버가 함께 쓴다. 이 파일이 든 deploy/ 폴더를 통째로 서버에 올린 뒤 실행한다
# (docs/infra/test-server.md와 docs/infra/prod-server.md의 "서버 준비").
#
# 사용:
#   sudo bash setup-server.sh test <배포용 공개 키 파일> <TEST_HOST> <TEST_MAIL_HOST>
#   sudo bash setup-server.sh prod <배포용 공개 키 파일> <PROD_HOST> <BACKUP_BUCKET>
#   예: sudo bash deploy/setup-server.sh test it-ting-deploy.pub test.example.com mail-test.example.com
#   예: sudo bash deploy/setup-server.sh prod it-ting-prod-deploy.pub example.com example-prod-backup
#
# 하는 일
#   1. Docker 설치(없을 때만)
#   2. 배포 전용 사용자 deploy: docker 그룹에 넣고 공개 키를 등록한다
#   3. 배포 폴더 /opt/it-ting 에 이 폴더의 설정을 복사한다
#   4. /opt/it-ting/<test|prod>/.env 를 만든다(없을 때만). 주소를 채우고 DB(테스트 서버는 메일 화면도)의
#      비밀번호를 서버에서 무작위로 만든다. 만든 값은 화면에 찍지 않는다. 나머지 값은 사람이 넣는다
#   5. 운영 서버만: DB 백업 타이머(it-ting-backup.timer)를 설치하고 켠다
#   6. 운영 서버만: 서버 상태 감시 타이머(it-ting-monitor.timer)를 설치하고 켠다
set -euo pipefail

usage() {
  echo "사용: sudo bash setup-server.sh test <배포용 공개 키 파일> <TEST_HOST> <TEST_MAIL_HOST>" >&2
  echo "      sudo bash setup-server.sh prod <배포용 공개 키 파일> <PROD_HOST> <BACKUP_BUCKET>" >&2
  exit 1
}

if [ "$(id -u)" -ne 0 ]; then
  echo "sudo로 실행하세요." >&2
  exit 1
fi
if [ "$#" -ne 4 ]; then
  usage
fi
server_env="$1"
key_file="$2"
src_dir="$(cd "$(dirname "$0")" && pwd)"

case "$server_env" in
  test)
    hosts=("$3" "$4")
    other_env=prod
    ;;
  prod)
    hosts=("$3")
    backup_bucket="$4"
    other_env=test
    if ! printf '%s' "$backup_bucket" | grep -qE '^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$'; then
      echo "버킷 이름은 gs:// 없이 이름만 적습니다: $backup_bucket" >&2
      exit 1
    fi
    ;;
  *)
    usage
    ;;
esac

if [ ! -f "$key_file" ] || ! grep -qE '^(ssh-ed25519|ssh-rsa|ecdsa-sha2-[a-z0-9-]+) ' "$key_file"; then
  echo "공개 키 파일(.pub)이 아닙니다: $key_file" >&2
  exit 1
fi
for host in "${hosts[@]}"; do
  if ! printf '%s' "$host" | grep -qE '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'; then
    echo "주소는 https:// 없이 이름만 적습니다: $host" >&2
    exit 1
  fi
done
# 서버 한 대에는 묶음 하나만 둔다. 다른 서버의 .env가 있으면 deploy.sh가 어느 쪽인지 고르지 못한다.
if [ -f "/opt/it-ting/$other_env/.env" ]; then
  echo "이 서버에는 이미 /opt/it-ting/$other_env/.env 가 있습니다. $server_env 서버는 다른 VM에 만듭니다." >&2
  exit 1
fi

echo "== 1. Docker"
if ! command -v docker > /dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
docker --version
docker compose version

echo "== 2. 배포 사용자 deploy"
id deploy > /dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
# 등록된 키를 이 공개 키 하나로 맞춘다.
install -m 600 -o deploy -g deploy "$key_file" /home/deploy/.ssh/authorized_keys

echo "== 3. 배포 폴더 /opt/it-ting"
install -d -o deploy -g deploy /opt/it-ting
# 서버의 .env는 건드리지 않는다. 목 사이트용 폴더와 다른 서버의 폴더는 이 서버에 필요 없다.
tar -C "$src_dir" --exclude=./mock --exclude="./$other_env" --exclude='.env' -cf - . | tar -C /opt/it-ting -xf -
chown -R deploy:deploy /opt/it-ting

echo "== 4. /opt/it-ting/$server_env/.env"
env_file="/opt/it-ting/$server_env/.env"
if [ -f "$env_file" ]; then
  echo "이미 있어 그대로 둡니다."
else
  random_hex() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
  if [ "$server_env" = "test" ]; then
    sed \
      -e "s|^TEST_HOST=.*|TEST_HOST=${hosts[0]}|" \
      -e "s|^TEST_MAIL_HOST=.*|TEST_MAIL_HOST=${hosts[1]}|" \
      -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(random_hex 24)|" \
      -e "s|^MYSQL_PASSWORD=.*|MYSQL_PASSWORD=$(random_hex 24)|" \
      -e "s|^MAILPIT_UI_AUTH=.*|MAILPIT_UI_AUTH=team:$(random_hex 8)|" \
      /opt/it-ting/test/.env.example > "$env_file"
    echo "만들었습니다. 주소와 DB · 메일 화면의 비밀번호를 채웠습니다(값은 여기에 찍지 않습니다)."
  else
    sed \
      -e "s|^PROD_HOST=.*|PROD_HOST=${hosts[0]}|" \
      -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(random_hex 24)|" \
      -e "s|^MYSQL_PASSWORD=.*|MYSQL_PASSWORD=$(random_hex 24)|" \
      -e "s|^BACKUP_BUCKET=.*|BACKUP_BUCKET=${backup_bucket}|" \
      /opt/it-ting/prod/.env.example > "$env_file"
    echo "만들었습니다. 주소, DB 비밀번호, 백업 버킷 이름을 채웠습니다(값은 여기에 찍지 않습니다)."
  fi
  chown deploy:deploy "$env_file"
  chmod 600 "$env_file"
fi
echo "아직 빈 값:"
grep -E '^[A-Z0-9_]+=$' "$env_file" | cut -d= -f1 | sed 's/^/  /' || true

if [ "$server_env" = "prod" ]; then
  echo "== 5. DB 백업 타이머"
  install -m 644 /opt/it-ting/prod/it-ting-backup.service /etc/systemd/system/it-ting-backup.service
  install -m 644 /opt/it-ting/prod/it-ting-backup.timer /etc/systemd/system/it-ting-backup.timer
  systemctl daemon-reload
  systemctl enable --now it-ting-backup.timer
  systemctl list-timers it-ting-backup.timer --no-pager || true

  echo "== 6. 서버 상태 감시 타이머"
  install -m 644 /opt/it-ting/prod/it-ting-monitor.service /etc/systemd/system/it-ting-monitor.service
  install -m 644 /opt/it-ting/prod/it-ting-monitor.timer /etc/systemd/system/it-ting-monitor.timer
  systemctl daemon-reload
  systemctl enable --now it-ting-monitor.timer
  systemctl list-timers it-ting-monitor.timer --no-pager || true
fi

echo "== 디스크와 메모리"
df -h / | tail -1
grep -E '^(MemTotal|SwapTotal):' /proc/meminfo
echo "== 끝"
