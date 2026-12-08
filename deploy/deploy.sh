#!/usr/bin/env bash
# 서버에서 이미지를 받아 다시 띄운다. GitHub Actions(deploy-test.yml, deploy-prod.yml)가 SSH로 부른다.
# 테스트 서버와 운영 서버가 함께 쓴다. 어느 서버인지는 .env가 있는 폴더(test/ 또는 prod/)로 안다.
# 사용: IMAGE_TAG=<커밋 SHA> bash /opt/it-ting/deploy.sh
#   IMAGE_TAG   받을 이미지의 태그. 없으면 test 또는 prod(가장 최근에 올린 것)
#   DEPLOY_ENV  test | prod. 없으면 .env가 있는 쪽을 고른다
#   SKIP_PULL   1이면 이미지를 받지 않고, 끝에 옛 이미지도 지우지 않는다(내 PC에서 만든 이미지로 확인할 때)
set -euo pipefail
cd "$(dirname "$0")"

# shellcheck source=deploy/server-env.sh
source ./server-env.sh
resolve_server_env .
env_file="$SERVER_ENV/.env"

# 프록시가 읽을 설정 파일과, 그 파일이 쓰는 주소 이름. 주소가 비어 있으면 프록시가 뜨지 못하므로 먼저 본다.
case "$SERVER_ENV" in
  test)
    export EDGE_CADDYFILE=Caddyfile
    required_hosts=(TEST_HOST TEST_MAIL_HOST)
    ;;
  prod)
    export EDGE_CADDYFILE=Caddyfile.prod
    required_hosts=(PROD_HOST)
    ;;
esac
for name in "${required_hosts[@]}"; do
  if [ -z "$(read_env_value "$env_file" "$name")" ]; then
    echo "$env_file 에 ${name}가 필요합니다." >&2
    exit 1
  fi
done

export IMAGE_TAG="${IMAGE_TAG:-$SERVER_ENV}"

# 프록시와 서버 묶음이 함께 쓰는 네트워크. 없을 때만 만든다.
docker network inspect it-ting-edge > /dev/null 2>&1 || docker network create it-ting-edge > /dev/null

app_compose=(docker compose --project-directory "$SERVER_ENV" -f "$SERVER_ENV/compose.yaml")
edge_compose=(docker compose --project-directory edge -f edge/compose.yaml --env-file "$env_file")

echo "== ${SERVER_LABEL} (이미지 태그: ${IMAGE_TAG})"
if [ "${SKIP_PULL:-0}" != "1" ]; then
  "${app_compose[@]}" pull
fi
# 백엔드 헬스체크가 통과할 때까지 기다린다. 실패하면 여기서 멈춘다.
"${app_compose[@]}" up -d --remove-orphans --wait --wait-timeout 300

echo "== 프록시 (${EDGE_CADDYFILE})"
"${edge_compose[@]}" up -d --wait --wait-timeout 60
# 설정 파일이 바뀌었으면 끊김 없이 다시 읽는다.
"${edge_compose[@]}" exec -T caddy caddy reload --config "/etc/caddy/${EDGE_CADDYFILE}" --adapter caddyfile

# 쓰지 않는 옛 이미지를 지운다. 디스크가 차지 않게 한다.
if [ "${SKIP_PULL:-0}" != "1" ]; then
  docker image prune -f > /dev/null
fi
echo "== 끝"
