#!/usr/bin/env bash
# 서버에서 백엔드 지표와 프록시 접근 로그를 표로 본다. 테스트 서버와 운영 서버가 함께 쓴다.
# 설명: docs/infra/prod-server.md의 "지표 보기"
#
# 사용(서버에서, deploy 사용자로):
#   bash /opt/it-ting/metrics.sh api [글자]    API별 요청 수 · 실패 수 · 응답 시간 p95. 글자를 주면 그 글자가 든 주소만
#   bash /opt/it-ting/metrics.sh deps          DB 연결, 메일 · Mattermost 발송, Redis 명령
#   bash /opt/it-ting/metrics.sh access [기간] 프록시 접근 로그. 기간은 docker logs --since 값(기본 1h. 예: 15m, 24h)
#   bash /opt/it-ting/metrics.sh raw           백엔드가 내보내는 지표 글 그대로
#
# - api · deps · raw는 백엔드를 띄운 뒤부터의 합계다. 배포하면 0부터 다시 센다.
# - 지표 주소(/actuator/prometheus)는 서버 안에서만 열린다. 그래서 백엔드 컨테이너 안에서 부른다.
# - access는 프록시(Caddy) 로그를 읽는다. 로그 파일은 20MB씩 5개까지 남는다(deploy/edge/compose.yaml).
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"

# shellcheck source=deploy/server-env.sh
source "$dir/server-env.sh"
resolve_server_env "$dir"
env_file="$dir/$SERVER_ENV/.env"

usage() {
  sed -n '4,9p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 1
}

# 백엔드 컨테이너 안에서 지표 주소를 부른다. 이미지에 curl이 없어 bash의 /dev/tcp를 쓴다.
# 응답의 머리말(빈 줄까지)을 떼고 본문만 내보낸다. 200이 아니면 실패한다.
scrape() {
  docker compose --project-directory "$dir/$SERVER_ENV" -f "$dir/$SERVER_ENV/compose.yaml" --env-file "$env_file" \
    exec -T backend bash -c '
      exec 3<>/dev/tcp/127.0.0.1/8080 || exit 1
      printf "GET /actuator/prometheus HTTP/1.0\r\nHost: localhost\r\n\r\n" >&3
      IFS= read -r status <&3
      case "$status" in
        *" 200"*) ;;
        *) echo "지표 주소가 200으로 답하지 않았습니다: $status" >&2; exit 1 ;;
      esac
      while IFS= read -r line <&3; do
        [ "$line" = $'"'"'\r'"'"' ] && break
      done
      cat <&3
    '
}

mode="${1:-}"
case "$mode" in
  api)
    echo "== ${SERVER_LABEL} API 지표"
    scrape | python3 "$dir/metrics_report.py" api "${2:-}"
    ;;
  deps)
    echo "== ${SERVER_LABEL} 의존 서비스 지표"
    scrape | python3 "$dir/metrics_report.py" deps
    ;;
  raw)
    scrape
    ;;
  access)
    since="${2:-1h}"
    echo "== ${SERVER_LABEL} 프록시 접근 로그 (최근 ${since})"
    docker compose --project-directory "$dir/edge" -f "$dir/edge/compose.yaml" --env-file "$env_file" \
      logs --no-log-prefix --since "$since" caddy 2> /dev/null \
      | { grep -F '"logger":"http.log.access' || true; } \
      | python3 "$dir/metrics_report.py" access
    ;;
  *)
    usage
    ;;
esac
