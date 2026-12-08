/**
 * 관리자 – 지표의 표 구성 (명세 11 "지표", docs/infra/monitoring-metrics.md)
 *
 * - 서버(GET /admin/weekly-metrics)는 주 · 이름 · 숫자만 준다. 어떤 줄을 어떤 순서로, 어떤 말로 보일지는 여기서 정한다
 * - 숫자를 읽는 규칙(지표 문서): 비율 옆에 건수를 적고, 분모가 30 미만이면 "표본 부족"으로 표시한다
 * - 관찰 기간이 끝나지 않은 숫자(complete=false)는 "집계 중"으로 표시한다
 */
import type { WeeklyMetricItemDto } from '../../api/admin'

/** 칸을 읽는 방식 */
export type MetricKind =
  /** 수 하나 (numerator) */
  | 'count'
  /** 비율: numerator ÷ denominator */
  | 'ratio'
  /** 소수 하나 (value) */
  | 'average'
  /** 중앙값(시간, value)과 건수(numerator) */
  | 'hours'
  /** 사람 수(numerator)와 횟수(value) */
  | 'people'

export interface MetricRow { key: string; label: string; kind: MetricKind; unit?: string; hint?: string }
export interface MetricSection { title: string; note?: string; rows: MetricRow[] }

export const METRIC_SECTIONS: MetricSection[] = [
  {
    title: '활성 사용자와 가입',
    note: '활성 사용자는 로그인한 채로 그 주에 하루라도 들어온 계정이에요.',
    rows: [
      { key: 'active_users', label: '주간 활성 사용자', kind: 'count', unit: '명' },
      { key: 'dau_avg', label: '하루 평균 활성 사용자', kind: 'average', unit: '명' },
      { key: 'mau', label: '최근 30일 활성 사용자', kind: 'count', unit: '명', hint: '그 주의 마지막 날까지 30일. 접속 기록을 모은 지 30일이 되기 전에는 집계 중이에요' },
      { key: 'signups', label: '새로 가입한 계정', kind: 'count', unit: '명' },
      { key: 'onboarded_7d', label: '가입 뒤 7일 안에 온보딩 완료', kind: 'ratio' },
      { key: 'usage_days_1', label: '1일만 온 계정', kind: 'count', unit: '명' },
      { key: 'usage_days_2_3', label: '2 ~ 3일 온 계정', kind: 'count', unit: '명' },
      { key: 'usage_days_4plus', label: '4일 이상 온 계정', kind: 'count', unit: '명' },
      { key: 'active_new', label: '활성 가운데 처음 온 계정', kind: 'count', unit: '명' },
      { key: 'active_returning', label: '활성 가운데 지난주에도 온 계정', kind: 'count', unit: '명' },
      { key: 'active_resurrected', label: '활성 가운데 쉬었다 돌아온 계정', kind: 'count', unit: '명' },
      { key: 'withdrawals', label: '탈퇴', kind: 'count', unit: '명' },
    ],
  },
  {
    title: '첫 재방문과 주차별 잔존',
    note: '재방문은 그 주에 처음 온 계정이, 잔존은 그 주에 가입한 계정이 기준이에요.',
    rows: [
      { key: 'revisit_d1', label: '1일 뒤 다시 옴', kind: 'ratio' },
      { key: 'revisit_d2_3', label: '2 ~ 3일 뒤 다시 옴', kind: 'ratio' },
      { key: 'revisit_d4_7', label: '4 ~ 7일 뒤 다시 옴', kind: 'ratio' },
      { key: 'revisit_none', label: '7일 안에 다시 오지 않음', kind: 'ratio' },
      { key: 'retention_w2', label: '가입 뒤 2주차에 옴', kind: 'ratio' },
      { key: 'retention_w3', label: '가입 뒤 3주차에 옴', kind: 'ratio' },
      { key: 'retention_w4', label: '가입 뒤 4주차에 옴', kind: 'ratio' },
    ],
  },
  {
    title: '로그인 · 가입 단계',
    note: '로그인하기 전의 일이라 계정이 아니라 방문 흐름(탭 하나)으로 세요. 다음 단계의 수가 줄어든 만큼이 이탈이에요.',
    rows: [
      { key: 'login_view', label: '로그인 화면에 들어옴', kind: 'count', unit: '흐름' },
      { key: 'login_attempt', label: '로그인을 시도함', kind: 'count', unit: '흐름' },
      { key: 'login_success', label: '로그인에 성공함', kind: 'count', unit: '흐름' },
      { key: 'signup_view', label: '가입 화면에 들어옴', kind: 'count', unit: '흐름' },
      { key: 'email_code_sent', label: '이메일 인증 코드를 받음', kind: 'count', unit: '흐름' },
      { key: 'email_code_verified', label: '이메일 인증을 통과함', kind: 'count', unit: '흐름' },
      { key: 'ssafy_code_sent', label: 'SSAFY 인증 코드를 받음', kind: 'count', unit: '흐름' },
      { key: 'ssafy_code_verified', label: 'SSAFY 인증을 통과함', kind: 'count', unit: '흐름' },
      { key: 'signup_completed', label: '가입을 마침(계정 생성)', kind: 'count', unit: '건' },
      { key: 'code_resent', label: '인증 코드 재전송', kind: 'count', unit: '건' },
      { key: 'code_mismatch', label: '인증 코드 틀림', kind: 'count', unit: '건' },
      { key: 'code_expired', label: '만료되거나 지워진 코드 입력', kind: 'count', unit: '건' },
      { key: 'mail_sent', label: '보낸 메일', kind: 'count', unit: '통' },
      { key: 'mail_sent_day_max', label: '가장 많이 보낸 날의 메일', kind: 'count', unit: '통', hint: 'Gmail은 하루 500통까지 보내요' },
    ],
  },
  {
    title: '기능별 주간 이용자',
    note: '화면을 연 계정과, 그 기능의 주요 행동을 한 계정이에요.',
    rows: [
      { key: 'meetup_viewers', label: '모임: 화면을 연 계정', kind: 'count', unit: '명' },
      { key: 'meetup_doers', label: '모임: 열거나 신청한 계정', kind: 'count', unit: '명' },
      { key: 'community_viewers', label: '커뮤니티: 화면을 연 계정', kind: 'count', unit: '명' },
      { key: 'post_writers', label: '커뮤니티: 글을 쓴 계정', kind: 'count', unit: '명' },
      { key: 'comment_writers', label: '커뮤니티: 댓글을 쓴 계정', kind: 'count', unit: '명' },
      { key: 'chat_viewers', label: '채팅: 화면을 연 계정', kind: 'count', unit: '명' },
      { key: 'chat_senders', label: '채팅: 메시지를 보낸 계정', kind: 'count', unit: '명' },
      { key: 'explore_viewers', label: '탐색: 화면을 연 계정', kind: 'count', unit: '명' },
      { key: 'explore_doers', label: '탐색: 추천을 받거나 땅굴에 들어간 계정', kind: 'count', unit: '명' },
      { key: 'burrow_visitors', label: '다른 땅굴에 들어간 계정 · 횟수', kind: 'people' },
      { key: 'guestbook_writers', label: '방명록을 쓴 계정 · 횟수', kind: 'people' },
    ],
  },
  {
    title: '기능이 살아 있는지',
    rows: [
      { key: 'first_chat_rate', label: '첫 대화 성사', kind: 'ratio', hint: '그 주에 열린 1:1 방 가운데 두 사람 모두 메시지를 보낸 방' },
      { key: 'chat_request_accept_rate', label: '대화 요청 수락', kind: 'ratio', hint: '그 주에 보낸 요청. 응답 기간 5일이 지나야 정해져요' },
      { key: 'meetup_success_rate', label: '성사 모임', kind: 'ratio', hint: '그 주에 시작한 모임 가운데 취소되지 않고 확정 참여자가 있는 모임' },
      { key: 'meetup_decision_hours', label: '모임 신청 처리 시간(중앙값)', kind: 'hours', hint: '신청부터 수락 · 거절까지' },
      { key: 'meetup_cancel_after_confirm', label: '확정 뒤 취소 · 내보내기', kind: 'ratio', hint: '그 주의 취소 · 내보내기 수 ÷ 그 주의 확정 수' },
      { key: 'post_reply_rate', label: '반응 받은 글', kind: 'ratio', hint: '쓴 지 48시간이 지난 글 가운데 댓글이 달린 글' },
      { key: 'post_likes', label: '글 좋아요', kind: 'count', unit: '건' },
      { key: 'comment_likes', label: '댓글 좋아요', kind: 'count', unit: '건' },
      { key: 'regular_adders', label: '단골로 등록한 계정 · 횟수', kind: 'people' },
      { key: 'guestbook_return_rate', label: '방명록 답방', kind: 'ratio', hint: '방명록을 받은 사람이 7일 안에 상대의 땅굴에 남김' },
      { key: 'isolated_rate', label: '연결 없는 계정', kind: 'ratio', hint: '가입한 지 2주가 지났는데 대화방도 확정된 모임도 없는 계정' },
    ],
  },
]

/** 분모가 이보다 작으면 비율을 믿기 어렵다 (지표 문서 "숫자를 읽는 규칙" 2) */
export const SMALL_SAMPLE = 30

export interface MetricCell {
  /** 칸에 크게 보일 글. 값이 없으면 '–' */
  text: string
  /** 곁들이는 글 (건수, 표본 부족) */
  sub?: string
  /** 관찰 기간이 끝나지 않음 */
  pending: boolean
  /** 분모가 작아 비율을 믿기 어려움 */
  small: boolean
}

const EMPTY: MetricCell = { text: '–', pending: false, small: false }
const n = (v: number) => v.toLocaleString()
const percent = (a: number, b: number) => `${Math.round((a / b) * 100)}%`

/** 표의 한 칸. item 이 없으면(집계한 적 없는 주) '–' */
export function metricCell(kind: MetricKind, item: WeeklyMetricItemDto | undefined, unit = ''): MetricCell {
  if (!item) return EMPTY
  const pending = !item.complete
  const num = item.numerator ?? 0
  switch (kind) {
    case 'count':
      return { text: `${n(num)}${unit}`, pending, small: false }
    case 'average':
      return item.value == null ? { ...EMPTY, pending } : { text: `${item.value.toFixed(1)}${unit}`, pending, small: false }
    case 'ratio': {
      const den = item.denominator ?? 0
      if (den === 0) return { text: '–', sub: '0건', pending, small: false }
      const small = den < SMALL_SAMPLE
      return { text: percent(num, den), sub: `${n(num)} / ${n(den)}${small ? ' · 표본 부족' : ''}`, pending, small }
    }
    case 'hours':
      return item.value == null ? { text: '–', sub: '0건', pending, small: false }
        : { text: `${item.value.toFixed(1)}시간`, sub: `${n(num)}건${num < SMALL_SAMPLE ? ' · 표본 부족' : ''}`, pending, small: num < SMALL_SAMPLE }
    case 'people':
      return { text: `${n(num)}명`, sub: `${n(item.value ?? 0)}회`, pending, small: false }
  }
}

/** 버튼 · 카드 한 칸: 본 흐름 가운데 누른 흐름의 비율, 곁들여 총 클릭 수 */
export function buttonCell(item: WeeklyMetricItemDto | undefined): MetricCell {
  if (!item) return EMPTY
  const seen = item.denominator ?? 0
  const clicked = item.numerator ?? 0
  const clicks = item.value ?? 0
  const small = seen < SMALL_SAMPLE
  if (seen === 0) return { text: '–', sub: `클릭 ${n(clicks)}번`, pending: !item.complete, small: false }
  return { text: percent(clicked, seen), sub: `${n(clicked)} / ${n(seen)} 흐름 · 클릭 ${n(clicks)}번${small ? ' · 표본 부족' : ''}`, pending: !item.complete, small }
}

/** 버튼 이름에 붙일 말. 모르는 이름은 그대로 보인다 */
export const BUTTON_LABELS: Record<string, string> = {
  'landing.signup': '첫 화면: 가입',
  'landing.look': '첫 화면: 둘러보기',
  'start-header.look': '상단: 둘러보기',
  'start-header.login': '상단: 로그인',
  'start-header.signup': '상단: 가입',
  'recommend.draw': '추천 받기',
  'recommend.card': '추천 카드',
  'meetup-list.apply': '모임 목록: 신청',
  'meetup.apply': '모임 상세: 신청',
}

/** '2026-12-07' → '12/7 주' */
export function weekLabel(weekStart: string): string {
  const [, m, d] = weekStart.split('-').map(Number)
  return `${m}/${d} 주`
}

/** (주, 이름, 나누는 값) → 줄 */
export function indexMetrics(items: WeeklyMetricItemDto[]): Map<string, WeeklyMetricItemDto> {
  return new Map(items.map((i) => [`${i.weekStart}|${i.metric}|${i.dimension}`, i]))
}
