import { useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { ConfirmDialog, Toast } from '../../components/Feedback'
import {
  ADMIN_ERRORS, useAddWebhook, useAdminGenerations, useCreateGeneration, useDeleteWebhook, useSendTestMessage, useSetVerification,
  type AdminGenerationDto, type MattermostWebhookDto,
} from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import { dotDate, parseIso } from '../../lib/time'
import s from './Admin.module.css'

const MEMO_MAX = 20
const URL_MAX = 500

/**
 * 관리자 – SSAFY 인증 (명세 11): 기수 추가, 기수별 SSAFY 인증 켜고 끄기, Mattermost 웹후크 등록 · 삭제 · 시험 보내기.
 * - 켜진 기수만 회원가입 3의 기수 목록에 나온다. 켜진 기수에는 웹후크가 하나 이상 있어야 해서,
 *   웹후크가 없으면 켤 수 없고 켜진 기수의 마지막 웹후크는 지울 수 없다 (버튼을 막고 까닭을 적음. 서버도 409 로 막음)
 * - 웹후크 주소는 비밀값이라 서버가 끝 4글자만 준다. 고칠 수 없어서 바꾸려면 지우고 새로 등록한다
 */
export default function SsafyVerification() {
  const q = useAdminGenerations()
  const setVerification = useSetVerification()
  const deleteWebhook = useDeleteWebhook()
  const sendTest = useSendTestMessage()
  const [adding, setAdding] = useState(false)
  const [webhookFor, setWebhookFor] = useState<number | null>(null)
  const [removing, setRemoving] = useState<{ generation: number; webhook: MattermostWebhookDto } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  /** 지금 시험 보내는 웹후크 id (그 줄의 버튼만 "보내는 중") */
  const [testing, setTesting] = useState<number | null>(null)

  const fail = (e: unknown) => setToast(errorText(e, ADMIN_ERRORS))
  const toggle = (g: AdminGenerationDto) => setVerification.mutate(
    { generation: g.generation, on: !g.isVerificationEnabled },
    { onSuccess: () => setToast(g.isVerificationEnabled ? `${g.generation}기 SSAFY 인증을 껐어요` : `${g.generation}기 SSAFY 인증을 켰어요`), onError: fail },
  )
  const test = (generation: number, w: MattermostWebhookDto) => {
    setTesting(w.id)
    sendTest.mutate({ generation, webhookId: w.id }, {
      onSuccess: () => setToast('시험 메시지를 보냈어요. 내 Mattermost를 확인해 주세요'),
      onError: fail,
      onSettled: () => setTesting(null),
    })
  }

  return (
    <>
      <div className={s.head}>
        <h2 className="display">SSAFY 인증</h2>
        <button className={s.primary} onClick={() => setAdding(true)}>기수 추가</button>
      </div>
      <p className={s.caption}>켜진 기수만 회원가입의 기수 목록에 나와요. 꺼도 이미 가입한 사람에게는 영향이 없어요.</p>

      {q.isPending ? <SkeletonRows count={3} avatar={false} label="기수를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : !q.data.length ? <p className={s.caption}>등록된 기수가 없어요. 기수 추가로 더해 주세요.</p>
        : q.data.map((g) => {
          const last = g.isVerificationEnabled && g.webhooks.length === 1
          return (
            <section key={g.generation} className={s.genCard} aria-label={`${g.generation}기`}>
              <div className={s.genHead}>
                <h3 className="display">{g.generation}기</h3>
                <span className={g.isVerificationEnabled ? s.badge : s.badgeWait}>{g.isVerificationEnabled ? '켜짐' : '꺼짐'}</span>
                <span className={s.genActs}>
                  <button className={s.ghost} onClick={() => setWebhookFor(g.generation)}>웹후크 등록</button>
                  <button
                    className={g.isVerificationEnabled ? s.ghost : s.primary}
                    role="switch" aria-checked={g.isVerificationEnabled} aria-label={`${g.generation}기 SSAFY 인증`}
                    disabled={setVerification.isPending || (!g.isVerificationEnabled && !g.webhooks.length)}
                    title={!g.isVerificationEnabled && !g.webhooks.length ? '웹후크를 먼저 등록해 주세요' : undefined}
                    onClick={() => toggle(g)}
                  >{g.isVerificationEnabled ? '끄기' : '켜기'}</button>
                </span>
              </div>
              {g.webhooks.length ? (
                <table className={s.table}>
                  <thead><tr><th>메모</th><th>주소</th><th>등록한 날</th><th>작업</th></tr></thead>
                  <tbody>
                    {g.webhooks.map((w) => (
                      <tr key={w.id}>
                        <td>{w.memo}</td>
                        <td>····{w.urlTail}</td>
                        <td>{dotDate(parseIso(w.createdAt))}</td>
                        <td className={s.acts}>
                          <button className={s.link} disabled={testing !== null} onClick={() => test(g.generation, w)}>{testing === w.id ? '보내는 중' : '시험 보내기'}</button>
                          <button className={s.link} disabled={last} title={last ? '켜진 기수의 마지막 웹후크예요. 먼저 SSAFY 인증을 꺼 주세요' : undefined}
                            onClick={() => setRemoving({ generation: g.generation, webhook: w })}>삭제</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className={s.caption}>등록된 웹후크가 없어요. 웹후크를 등록해야 켤 수 있어요.</p>}
              {last && <p className={s.caption}>마지막 웹후크는 SSAFY 인증을 끈 뒤에 지울 수 있어요.</p>}
            </section>
          )
        })}

      <AddGenerationModal open={adding} onClose={() => setAdding(false)} onDone={(n) => setToast(`${n}기를 더했어요. 웹후크를 등록하고 켜 주세요`)} />
      <AddWebhookModal generation={webhookFor} onClose={() => setWebhookFor(null)} onDone={() => setToast('웹후크를 등록했어요. "시험 보내기"로 확인해 주세요')} />
      <ConfirmDialog
        open={!!removing}
        title="웹후크를 지울까요?"
        desc={removing ? `${removing.generation}기의 "${removing.webhook.memo}" 웹후크로는 더 이상 인증 코드를 보내지 않아요.` : ''}
        onConfirm={() => {
          if (!removing) return
          deleteWebhook.mutate({ generation: removing.generation, webhookId: removing.webhook.id }, { onSuccess: () => setToast('웹후크를 지웠어요'), onError: fail })
        }}
        onClose={() => setRemoving(null)}
      />
      <Toast open={!!toast} title={toast ?? ''} onClose={() => setToast(null)} />
    </>
  )
}

/** 기수 추가: 번호(1 ~ 99)만 받는다. 더한 기수는 꺼진 상태 */
function AddGenerationModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (generation: number) => void }) {
  const create = useCreateGeneration()
  const [value, setValue] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const n = Number(value)
  const valid = /^\d{1,2}$/.test(value) && n >= 1
  const close = () => { setValue(''); setErr(null); onClose() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid || create.isPending) return
    create.mutate(n, { onSuccess: () => { onDone(n); close() }, onError: (x) => setErr(errorText(x, ADMIN_ERRORS)) })
  }
  return (
    <Modal open={open} onClose={close} width={380} labelledBy="gen-title">
      <form className={s.form} onSubmit={submit}>
        <h3 id="gen-title" className="display">기수 추가</h3>
        <label>기수 (1 ~ 99)
          <input value={value} inputMode="numeric" maxLength={2} placeholder="예: 17" onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setErr(null) }} />
        </label>
        {err && <p className={s.formError} role="alert">{err}</p>}
        <div className={s.formActions}>
          <button type="button" className={s.ghost} onClick={close}>취소</button>
          <button type="submit" className={s.primary} disabled={!valid || create.isPending}>더하기</button>
        </div>
      </form>
    </Modal>
  )
}

/** 웹후크 등록: 주소(https://…)와 메모. 주소는 등록한 뒤 다시 볼 수 없다 */
function AddWebhookModal({ generation, onClose, onDone }: { generation: number | null; onClose: () => void; onDone: () => void }) {
  const add = useAddWebhook()
  const [url, setUrl] = useState('')
  const [memo, setMemo] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const urlOk = /^https:\/\/\S+$/.test(url.trim()) && url.trim().length <= URL_MAX
  const valid = urlOk && !!memo.trim()
  const close = () => { setUrl(''); setMemo(''); setErr(null); onClose() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (generation == null || !valid || add.isPending) return
    add.mutate({ generation, req: { url: url.trim(), memo: memo.trim() } }, {
      onSuccess: () => { onDone(); close() },
      onError: (x) => setErr(fieldErrorText(x, 'url') ?? fieldErrorText(x, 'memo') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <Modal open={generation != null} onClose={close} width={480} labelledBy="hook-title">
      <form className={s.form} onSubmit={submit} autoComplete="off">
        <h3 id="hook-title" className="display">{generation}기 웹후크 등록</h3>
        <label>웹후크 주소 ({generation}기 Mattermost의 Incoming Webhook)
          <input value={url} maxLength={URL_MAX} placeholder="https://…/hooks/…" spellCheck={false} autoComplete="off" onChange={(e) => { setUrl(e.target.value); setErr(null) }} />
        </label>
        {!!url.trim() && !urlOk && <p className={s.formError}>https://로 시작하는 주소를 넣어 주세요.</p>}
        <label>메모 (누구 계정에서 만든 웹후크인지, {MEMO_MAX}자까지)
          <input value={memo} maxLength={MEMO_MAX} placeholder="예: 준환 계정" onChange={(e) => { setMemo(e.target.value); setErr(null) }} />
        </label>
        <p className={s.caption}>주소는 등록한 뒤 다시 볼 수 없어요. 끝 4글자와 메모로 알아봐요.</p>
        {err && <p className={s.formError} role="alert">{err}</p>}
        <div className={s.formActions}>
          <button type="button" className={s.ghost} onClick={close}>취소</button>
          <button type="submit" className={s.primary} disabled={!valid || add.isPending}>등록</button>
        </div>
      </form>
    </Modal>
  )
}
