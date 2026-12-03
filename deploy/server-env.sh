#!/usr/bin/env bash
# 이 서버가 테스트 서버인지 운영 서버인지 정한다. deploy.sh와 set-env.sh가 불러 쓴다(source).
# 서버 한 대에는 묶음 하나만 올라간다: 테스트 서버에는 test/.env, 운영 서버에는 prod/.env만 있다.
#
# 쓰는 법: source server-env.sh 뒤에 resolve_server_env <deploy 폴더>
#   DEPLOY_ENV가 있으면 그 값(test | prod)을 쓴다. 없으면 .env가 있는 쪽을 고른다.
#   정하면 변수 SERVER_ENV(test | prod)와 SERVER_LABEL(화면에 찍는 이름)을 채운다.
#   .env가 둘 다 없거나 둘 다 있으면 고르지 못하고 1로 끝난다.

resolve_server_env() {
  local dir="$1" found=() name
  if [ -n "${DEPLOY_ENV:-}" ]; then
    SERVER_ENV="$DEPLOY_ENV"
  else
    for name in test prod; do
      if [ -f "$dir/$name/.env" ]; then
        found+=("$name")
      fi
    done
    if [ "${#found[@]}" -eq 0 ]; then
      echo "test/.env도 prod/.env도 없습니다. setup-server.sh를 먼저 실행하세요." >&2
      return 1
    fi
    if [ "${#found[@]}" -gt 1 ]; then
      echo "test/.env와 prod/.env가 둘 다 있습니다. DEPLOY_ENV=test 또는 DEPLOY_ENV=prod로 정해 주세요." >&2
      return 1
    fi
    SERVER_ENV="${found[0]}"
  fi
  case "$SERVER_ENV" in
    test) SERVER_LABEL="테스트 서버" ;;
    prod) SERVER_LABEL="운영 서버" ;;
    *)
      echo "DEPLOY_ENV는 test나 prod여야 합니다: $SERVER_ENV" >&2
      return 1
      ;;
  esac
  if [ ! -f "$dir/$SERVER_ENV/.env" ]; then
    echo "$SERVER_ENV/.env가 없습니다. $SERVER_ENV/.env.example을 복사해 채우세요." >&2
    return 1
  fi
}

# .env에서 이름 하나의 값을 읽는다. 파일을 셸로 실행하지 않는다(값에 특수 문자가 있어도 안전하다).
# 쓰는 법: read_env_value <.env 파일> <이름>
read_env_value() {
  sed -n "s/^$2=//p" "$1" | tail -n 1
}
