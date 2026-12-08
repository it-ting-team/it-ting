import { Link } from '@/lib/nav'
import { CONTACT_EMAIL } from '../../components/Contact'
import { privacyDoc, termsDoc, type LegalBlock, type LegalDoc } from '../../data/legal'
import s from './Legal.module.css'

/**
 * 약관 전문 화면 (00 공통 23, KAN-106): /terms 이용약관 · /privacy 개인정보처리방침.
 * 로그인하지 않아도, 휴대폰에서도 읽을 수 있어야 해서 로그인 검사 · PC 전용 묶음 밖에 둔다 (app/terms, app/privacy).
 * 글은 data/legal.ts
 */
export function TermsPage() { return <LegalView doc={termsDoc(CONTACT_EMAIL)} /> }
export function PrivacyPage() { return <LegalView doc={privacyDoc(CONTACT_EMAIL)} /> }

function Block({ b }: { b: LegalBlock }) {
  if ('p' in b) return <p>{b.p}</p>
  if ('ul' in b) return <ul>{b.ul.map((x) => <li key={x}>{x}</li>)}</ul>
  return (
    <div className={s.tableWrap}>
      <table>
        <thead><tr>{b.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{b.table.rows.map((r) => <tr key={r.join('|')}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export function LegalView({ doc }: { doc: LegalDoc }) {
  return (
    <main className={s.page}>
      <header className={s.top}>
        <Link to="/" className={`display ${s.logo}`}>디굴디굴</Link>
        <nav className={s.tabs} aria-label="약관 종류">
          <Link to="/terms" className={doc.id === 'terms' ? s.tabOn : s.tab} aria-current={doc.id === 'terms' ? 'page' : undefined}>이용약관</Link>
          <Link to="/privacy" className={doc.id === 'privacy' ? s.tabOn : s.tab} aria-current={doc.id === 'privacy' ? 'page' : undefined}>개인정보처리방침</Link>
        </nav>
      </header>
      <article className={s.doc}>
        <h1 className="display">{doc.title}</h1>
        <p className={s.lead}>{doc.lead}</p>
        <p className={s.effective}>시행일 {doc.effective}</p>
        {doc.sections.map((sec) => (
          <section key={sec.title}>
            <h2>{sec.title}</h2>
            {sec.blocks.map((b, i) => <Block key={i} b={b} />)}
          </section>
        ))}
      </article>
    </main>
  )
}
