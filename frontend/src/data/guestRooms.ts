/**
 * 둘러보기(비로그인)의 견본 방 (02 명세 F1 · 둘러보기 · 견본 방, N-83).
 * 팀이 만들어 둔 예시 방이고 실제 사용자의 땅굴이 아니다. 비로그인은 캠퍼스-층을 고르지 않고 이 견본 방으로 채운 들판 하나만 본다.
 * 관심사는 data/interests.ts 의 소분류 이름 (가구 배치에 씀, 2026-11-18 확정본 이름으로 옮김).
 * 방 카드의 관심사 요약은 관심사에서 계산한다(data/guestRoomTags.ts). 자기소개 · Q&A · 꾸밈은 그 방의 관심사 이야기 안에서만 (hotfix-v1 5)
 */
export interface GuestRoom {
  id: string
  /** 방 이름 (팻말·방 카드·방노트 제목) */
  name: string
  /** 주인 이름 (방마다 다름, hotfix-v1 5) */
  owner: string
  intro: string
  interests: string[]
  qna: { q: string; a: string }[]
  worn: string[]
}

export const GUEST_ROOMS: GuestRoom[] = [
  {
    id: 'sample-a', name: '내굴', owner: '내굴 주인',
    intro: '게임하고 소설 읽는 걸 좋아해요.\n주말엔 가끔 캠핑도 가요.',
    interests: ['플레이스테이션', '보드게임', '소설', '캠핑/글램핑', '영화'],
    qna: [
      { q: '요즘 하는 게임은?', a: '친구들이랑 협동 게임을 하나씩 깨고 있어요.' },
      { q: '밤새 읽은 소설은?', a: '추리 소설이요. 범인이 궁금해서 멈출 수가 없었어요.' },
      { q: '캠핑 가면 꼭 챙기는 건?', a: '보드게임 하나랑 따뜻한 담요요.' },
    ],
    worn: ['headphones', 'glasses_round', 'prop_gamepad'],
  },
  {
    id: 'sample-b', name: '책굴', owner: '책굴 주인',
    intro: '조용한 데서 책 읽고 커피 내리는 걸 좋아해요.\n좋아하는 시집이 있으면 알려 주세요.\n창가에 화분도 몇 개 키워요.',
    interests: ['시', '글쓰기/필사', '카페', '필름카메라', '반려식물/식집사'],
    qna: [
      { q: '요즘 읽는 책은?', a: '여름이 끝날 무렵에 읽기 좋은 시집이요.' },
      { q: '커피는 어떻게 마셔요?', a: '핸드드립으로 산미 있는 원두를 좋아해요.' },
      { q: '주말에 꼭 하는 일은?', a: '동네 서점 한 바퀴 돌기요.' },
    ],
    worn: ['hat_straw', 'glasses_round', 'camera_neck', 'prop_book'],
  },
  {
    id: 'sample-c', name: '그림굴', owner: '그림굴 주인',
    intro: '수채화로 매일 한 장씩 그리는 중이에요.\n고양이 사진 자랑도 환영해요.\n좋아하는 애니메이션 장면을 따라 그리기도 해요.',
    interests: ['드로잉', '베이킹', '고양이', '애니메이션'],
    qna: [
      { q: '가장 아끼는 물건은?', a: '처음 산 24색 수채 물감이요.' },
      { q: '자신 있는 요리는?', a: '버터 듬뿍 스콘이요.' },
      { q: '고양이 이름은?', a: '두부예요. 하얗고 말랑해요.' },
    ],
    worn: ['hat_beret', 'scarf_stripe', 'prop_palette'],
  },
]

/** 비로그인은 방 3개까지 구경 (02 명세 "제안") */
export const GUEST_FREE = 3

/* 구경한 방 수: 로그인 화면에 다녀와도 남게 (탭 안에서만) */
const SEEN_KEY = 'digul.guestSeen'
let seen: number | null = null
export function getGuestSeen() {
  if (seen != null) return seen
  try { seen = Number(sessionStorage.getItem(SEEN_KEY) ?? 0) || 0 } catch { seen = 0 }
  return seen
}
export function setGuestSeen(n: number) {
  seen = n
  try { sessionStorage.setItem(SEEN_KEY, String(n)) } catch { /* 저장소가 막힌 곳 */ }
}
