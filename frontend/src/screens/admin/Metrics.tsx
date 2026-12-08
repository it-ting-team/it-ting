import { useState } from 'react'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { useRefreshWeeklyMetrics, useWeeklyMetrics } from '../../api/admin'
import { BUTTON_LABELS, METRIC_SECTIONS, buttonCell, indexMetrics, metricCell, weekLabel, type MetricCell } from './metricsCatalog'
import s from './Admin.module.css'

const WEEK_CHOICES = [4, 8, 12, 26]

function Cell({ cell }: { cell: MetricCell }) {
  return (
    <td className={cell.pending ? s.metricPending : undefined}>
      <span className={cell.small ? s.metricSmall : undefined}>{cell.text}</span>
      {cell.sub && <small className={s.metricSub}>{cell.sub}</small>}
      {cell.pending && <small className={s.metricSub}>집계 중</small>}
    </td>
  )
}

/**
 * 관리자 – 지표 (명세 11 "지표"): 주간 지표를 표로 본다. 그래프는 두지 않는다.
 * - 숫자는 GET /admin/weekly-metrics 하나로 받는다. 서버가 매일 05:10 에 최근 6주를 다시 세어 저장해 둔 값이다
 * - "지금 다시 집계"는 POST /admin/weekly-metrics/refresh 로 그 일을 바로 한다
 * - 비율 옆에 건수를 적고, 분모가 30 미만이면 "표본 부족", 관찰 기간이 끝나지 않았으면 "집계 중"으로 보인다
 * - 서버 상태(CPU · 메모리 · 응답 시간)는 여기 두지 않는다 (GCP 모니터링에서 본다)
 */
export default function Metrics() {
  const [weeks, setWeeks] = useState(8)
  const q = useWeeklyMetrics(weeks)
  const refresh = useRefreshWeeklyMetrics()
  const d = q.data
  const byKey = indexMetrics(d?.items ?? [])
  const buttons = [...new Set((d?.items ?? []).filter((i) => i.metric === 'button').map((i) => i.dimension))].sort()
  const head = d && (
    <thead>
      <tr><th>지표</th>{d.weeks.map((w) => <th key={w}>{weekLabel(w)}</th>)}</tr>
    </thead>
  )
  return (
    <>
      <div className={s.head}>
        <h2 className="display">지표</h2>
        <div className={s.metricTools}>
          <label>
            <span className="sr-only">볼 주의 수</span>
            <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
              {WEEK_CHOICES.map((w) => <option key={w} value={w}>최근 {w}주</option>)}
            </select>
          </label>
          <button className={s.ghost} onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            {refresh.isPending ? '집계하는 중' : '지금 다시 집계'}
          </button>
        </div>
      </div>
      {refresh.isError && <p className={s.notice} role="alert">다시 집계하지 못했어요. 잠시 뒤 다시 눌러 주세요.</p>}
      {q.isPending ? <SkeletonRows count={6} avatar={false} label="지표를 불러오는 중" />
        : q.isError || !d ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : (
          <>
            <p className={s.caption}>
              {d.computedAt ? `마지막 집계: ${new Date(d.computedAt).toLocaleString('ko-KR')}. ` : '아직 집계한 적이 없어요. "지금 다시 집계"를 눌러 주세요. '}
              매일 새벽 5시 10분에 최근 6주를 다시 세요. 한 주는 한국 시간 월요일부터 일요일까지이고, 관리자 계정은 세지 않아요.
            </p>
            {METRIC_SECTIONS.map((section) => (
              <section key={section.title} aria-label={section.title} className={s.metricSection}>
                <div className={s.genHead}><h3 className="display">{section.title}</h3></div>
                {section.note && <p className={s.caption}>{section.note}</p>}
                <div className={s.metricScroll}>
                  <table className={s.table}>
                    {head}
                    <tbody>
                      {section.rows.map((row) => (
                        <tr key={row.key}>
                          <th scope="row" className={s.metricName}>{row.label}{row.hint && <small className={s.metricSub}>{row.hint}</small>}</th>
                          {d.weeks.map((w) => <Cell key={w} cell={metricCell(row.kind, byKey.get(`${w}|${row.key}|`), row.unit)} />)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
            <section aria-label="버튼과 카드" className={s.metricSection}>
              <div className={s.genHead}><h3 className="display">버튼과 카드</h3></div>
              <p className={s.caption}>그 버튼이나 카드를 본 방문 흐름 가운데 누른 흐름의 비율이에요.</p>
              {buttons.length === 0 ? <p className={s.caption}>아직 기록이 없어요.</p> : (
                <div className={s.metricScroll}>
                  <table className={s.table}>
                    {head}
                    <tbody>
                      {buttons.map((b) => (
                        <tr key={b}>
                          <th scope="row" className={s.metricName}>{BUTTON_LABELS[b] ?? b}</th>
                          {d.weeks.map((w) => <Cell key={w} cell={buttonCell(byKey.get(`${w}|button|${b}`))} />)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <p className={s.caption}>
              화면 진입 · 버튼 · 로그인과 가입 단계 · 방명록 · 좋아요 · 단골은 기록을 모으기 시작한 2026년 12월부터의 숫자예요.
              비율의 분모가 30 미만이면 몇 명만 달라져도 크게 흔들려요. 서버 상태는 GCP 모니터링에서 봐요.
            </p>
          </>
        )}
    </>
  )
}
