#!/usr/bin/env bash
# 서버에서 도는 스크립트(deploy/server-env.sh, deploy/set-env.sh)가 테스트 서버와 운영 서버를 제대로 고르는지,
# 지표 표를 만드는 스크립트(deploy/metrics_report.py)가 제대로 세는지 본다.
# 임시 폴더에 deploy/ 를 복사하고 가짜 .env를 만들어 확인한다. Docker는 쓰지 않는다.
# 사용: bash scripts/ci/check-deploy-scripts.sh
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

failed=0
check() {
  # check <설명> <기대한 값> <실제 값>
  if [ "$2" = "$3" ]; then
    echo "통과: $1"
  else
    echo "::error::실패: $1 (기대 '$2', 실제 '$3')"
    failed=1
  fi
}

# 폴더 하나에 deploy/ 를 새로 복사한다. .env는 없는 상태다.
fresh() {
  rm -rf "$work/deploy"
  cp -r "$repo/deploy" "$work/deploy"
  find "$work/deploy" -name .env -delete
}

# resolve_server_env의 결과를 "<끝난 값>:<SERVER_ENV>"로 돌려준다.
resolve() {
  (
    # shellcheck source=deploy/server-env.sh
    source "$work/deploy/server-env.sh"
    SERVER_ENV=""
    if resolve_server_env "$work/deploy" 2> /dev/null; then
      echo "0:$SERVER_ENV"
    else
      echo "1:"
    fi
  )
}

echo "== 서버 고르기 (server-env.sh)"
fresh
check ".env가 없으면 멈춘다" "1:" "$(resolve)"

fresh
cp "$work/deploy/test/.env.example" "$work/deploy/test/.env"
check "test/.env만 있으면 테스트 서버" "0:test" "$(resolve)"
check "test/.env만 있는데 DEPLOY_ENV=prod면 멈춘다" "1:" "$(DEPLOY_ENV=prod resolve)"

fresh
cp "$work/deploy/prod/.env.example" "$work/deploy/prod/.env"
check "prod/.env만 있으면 운영 서버" "0:prod" "$(resolve)"

cp "$work/deploy/test/.env.example" "$work/deploy/test/.env"
check ".env가 둘 다 있으면 멈춘다" "1:" "$(resolve)"
check "둘 다 있어도 DEPLOY_ENV=prod면 운영 서버" "0:prod" "$(DEPLOY_ENV=prod resolve)"
check "DEPLOY_ENV가 test · prod가 아니면 멈춘다" "1:" "$(DEPLOY_ENV=dev resolve)"

echo "== .env에서 값 읽기 (read_env_value)"
fresh
printf 'PROD_HOST=example.com\nBACKUP_BUCKET=\nMYSQL_PASSWORD=a=b$c\n' > "$work/deploy/prod/.env"
# shellcheck source=deploy/server-env.sh
source "$work/deploy/server-env.sh"
check "값을 읽는다" "example.com" "$(read_env_value "$work/deploy/prod/.env" PROD_HOST)"
check "빈 값은 빈 문자열" "" "$(read_env_value "$work/deploy/prod/.env" BACKUP_BUCKET)"
# shellcheck disable=SC2016
check "값의 = 와 \$ 를 그대로 둔다" 'a=b$c' "$(read_env_value "$work/deploy/prod/.env" MYSQL_PASSWORD)"
check "없는 이름은 빈 문자열" "" "$(read_env_value "$work/deploy/prod/.env" NOT_THERE)"

echo "== 값 넣기 (set-env.sh)"
fresh
cp "$work/deploy/prod/.env.example" "$work/deploy/prod/.env"
printf 'ITTING_MAIL_FROM=no-reply@example.com\nPROD_HOST=evil.example.com\nMYSQL_PASSWORD=x\nMAILPIT_UI_AUTH=a:b\n' \
  | bash "$work/deploy/set-env.sh" > /dev/null
check "운영 서버: 받는 이름은 들어간다" "no-reply@example.com" "$(read_env_value "$work/deploy/prod/.env" ITTING_MAIL_FROM)"
check "운영 서버: 주소는 받지 않는다" "" "$(read_env_value "$work/deploy/prod/.env" PROD_HOST)"
check "운영 서버: DB 값은 받지 않는다" "" "$(read_env_value "$work/deploy/prod/.env" MYSQL_PASSWORD)"
check "운영 서버: 테스트 서버의 이름은 받지 않는다" "" "$(read_env_value "$work/deploy/prod/.env" MAILPIT_UI_AUTH)"

fresh
cp "$work/deploy/test/.env.example" "$work/deploy/test/.env"
printf 'ITTING_PUSH_SUBJECT=mailto:team@example.com\nTEST_HOST=evil.example.com\nBACKUP_BUCKET=x\n' \
  | bash "$work/deploy/set-env.sh" > /dev/null
check "테스트 서버: 받는 이름은 들어간다" "mailto:team@example.com" "$(read_env_value "$work/deploy/test/.env" ITTING_PUSH_SUBJECT)"
check "테스트 서버: 주소는 받지 않는다" "" "$(read_env_value "$work/deploy/test/.env" TEST_HOST)"
check "테스트 서버: 운영 서버의 이름은 받지 않는다" "" "$(read_env_value "$work/deploy/test/.env" BACKUP_BUCKET)"

echo "== 지표 표 만들기 (metrics_report.py)"
prom='http_server_requests_seconds_count{method="GET",status="200",uri="/api/v1/meetups"} 19
http_server_requests_seconds_count{method="GET",status="500",uri="/api/v1/meetups"} 1
http_server_requests_seconds_bucket{method="GET",status="200",uri="/api/v1/meetups",le="0.1"} 10
http_server_requests_seconds_bucket{method="GET",status="200",uri="/api/v1/meetups",le="0.5"} 19
http_server_requests_seconds_bucket{method="GET",status="200",uri="/api/v1/meetups",le="+Inf"} 19
hikaricp_connections_pending{pool="HikariPool-1"} 3
itting_external_send_seconds_count{result="failure",target="mail"} 2'
api_row="$(printf '%s\n' "$prom" | python3 "$repo/deploy/metrics_report.py" api | tail -n 1 | tr -s ' ')"
check "API 한 줄: 요청 20, 2xx 19, 5xx 1, p95 500ms" "20 19 0 1 500ms GET /api/v1/meetups" "$api_row"
deps_out="$(printf '%s\n' "$prom" | python3 "$repo/deploy/metrics_report.py" deps | tr -s ' ')"
check "의존 서비스: 연결을 기다리는 요청 3" "1" "$(printf '%s\n' "$deps_out" | grep -c '^연결을 기다리는 요청 3$')"
check "의존 서비스: 메일 실패 2" "1" "$(printf '%s\n' "$deps_out" | grep -c '^mail 0 2 ')"
access_out="$(printf '%s\n' \
  '{"logger":"http.log.access.log0","request":{"method":"GET","uri":"/"},"duration":0.01,"status":200}' \
  '{"logger":"http.log.access.log0","request":{"method":"POST","uri":"/api/v1/login"},"duration":1.5,"status":502}' \
  | python3 "$repo/deploy/metrics_report.py" access | tr -s ' ')"
check "접근 로그: 요청 2건" "1" "$(printf '%s\n' "$access_out" | grep -c '^요청 2건')"
check "접근 로그: 502가 목록에 나온다" "1" "$(printf '%s\n' "$access_out" | grep -c '^1 502 POST /api/v1/login$')"

echo "== 서버 상태 읽기 (prod/monitor.py)"
monitor_out="$(python3 "$repo/scripts/ci/check_monitor.py" "$repo/deploy/prod")"
check "디스크 사용률" "disk=0.20" "$(printf '%s
' "$monitor_out" | sed -n 1p)"
check "Redis 사용률" "redis=0.50" "$(printf '%s
' "$monitor_out" | sed -n 2p)"
check "컨테이너 메모리 사용률" "memory=0.49" "$(printf '%s
' "$monitor_out" | sed -n 3p)"
check "끝난 적 있는 작업은 마지막 성공 뒤 흐른 시간" "job_done=60" "$(printf '%s
' "$monitor_out" | sed -n 4p)"
check "끝난 적 없는 작업은 띄운 뒤 흐른 시간" "job_never=100" "$(printf '%s
' "$monitor_out" | sed -n 5p)"
check "푸시 실패 건수" "push=2" "$(printf '%s
' "$monitor_out" | sed -n 6p)"
check "접근 로그의 요청 수와 5xx 수" "requests=2 errors=1" "$(printf '%s
' "$monitor_out" | sed -n 7p)"
check "멈춘 컨테이너도 꺼짐으로 보내고 메모리는 실행 중인 것만" "stopped=0 running=1 stats=aaa" "$(printf '%s
' "$monitor_out" | sed -n 8p)"
check "접근 로그의 4xx는 상태 코드별 건수와 비율" "4xx_401=2 4xx_404=0 4xx_418=1 4xx_502=None ratio=0.60" "$(printf '%s
' "$monitor_out" | sed -n 9p)"
check "요청이 없던 5분에는 4xx 비율을 보내지 않는다" "ratio_without_requests=False" "$(printf '%s
' "$monitor_out" | sed -n 10p)"

if [ "$failed" -ne 0 ]; then
  exit 1
fi
echo "모두 통과"
