/**
 * 목 서버의 관심사 대분류 · 세부 관심사 id = 백엔드 DB 의 id 와 같은 번호.
 *
 * - 대분류 12개: 00 공통 5 표의 순서대로 1 ~ 12 (처음 값, KAN-43 마이그레이션. 명세 dev 9ea6698)
 * - 세부 관심사 1 ~ 90: 처음 값(v3.8 목록 90개)의 표 순서. v3.9 에서 이름이 바뀐 49개도 id 그대로 (KAN-78 마이그레이션 1번)
 *   55 기타언어는 v3.9 에서 숨김 (KAN-78 2번): id 는 남고 목록 · 이 파일의 되돌리기에서는 빠짐
 * - 세부 관심사 91 ~ 200: v3.9 에서 새로 넣은 110개, 마이그레이션이 넣는 순서 (KAN-78 3번, interest_v3_9_migration_draft.sql)
 * - 세부 관심사 201: 발라드 (KAN-144 마이그레이션)
 * 그래서 id 순서와 화면 순서(표 순서, 서버는 display_order)가 다르다. 화면 순서는 앱 표(data/interestTags.ts TAG_TREE)를 따른다.
 *
 * 앱은 여전히 이름으로 잇는다(api/onboarding/interestMap.ts). 이 표는 목 서버가 실제 서버와 같은 id 를 주고받게 할 뿐이다.
 * 자기소개 질문은 이 표에 없다: 백엔드 초안 40개의 문구가 사본에 없고, 앱(목)은 질문 id(food-1 …)를 저장해 쓰므로 목 번호 그대로.
 */
import { TAG_TREE } from '../../data/interestTags'
import { toAppId, toDtoId } from '../common/ids'
import type { Id } from '../common/types'

const CAT_CODES: readonly string[] = TAG_TREE.map((c) => c.id)
/** 세부 관심사 id 순서 (index + 1 = id). 1 ~ 90 처음 값(옛 코드 그대로), 91 ~ 200 v3.9 에서 넣은 순서, 201 발라드 */
const SEED_SUB_CODES: readonly string[] = [
  // 1 ~ 90 처음 값 (v3.8 표 순서)
  'restaurant_tour', 'cafe_coffee', 'liquor', 'healthy_food', 'cooking', 'baking_dessert', 'tea', 'fitness_yoga', 'running', 'climbing',
  'soccer', 'baseball', 'ball_sports', 'racket_sports', 'billiards_bowling', 'ski_board', 'martial_arts', 'water_sports', 'movie',
  'drama_variety', 'animation', 'concert_festival', 'exhibition', 'theater_musical', 'fortune_tarot', 'pc_game', 'mobile_game',
  'board_game', 'escape_room', 'console_game', 'vr_arcade', 'puzzle_cube', 'go_chess', 'kpop', 'pop_song', 'jpop_ost', 'hiphop_rock',
  'jazz_classical', 'dance', 'vocal', 'guitar_bass', 'piano_keys', 'drums_orchestra', 'compose_dj', 'domestic_travel', 'overseas_travel',
  'hiking', 'camping', 'cycling_drive', 'fishing', 'english', 'japanese', 'chinese', 'spanish', 'other_language', 'finance', 'volunteer',
  'novel', 'poem_essay', 'webtoon_comics', 'web_novel', 'current_affairs', 'humanities', 'writing', 'smartphone_photo', 'video_editing',
  'photo_retouch', 'mirrorless_dslr', 'film_compact', 'actioncam_drone', 'drawing_painting', 'needlework', 'candle_diffuser',
  'leather_pottery_wood', 'calligraphy', 'flower_art', 'accessory_etc', 'goods_photocard', 'keyring_doll', 'deco_stationery', 'figure',
  'plamodel_lego', 'lp_album', 'dog', 'cat', 'small_animal', 'fish', 'bird', 'insect_reptile', 'plant_terrarium',
  // 91 ~ 200 v3.9 새 관심사 (KAN-78 마이그레이션이 넣는 순서)
  'dessert', 'coffee', 'soju', 'wine', 'whisky', 'traditional_liquor', 'salad', 'vegan', 'tea_ceremony', 'korean_food', 'chinese_food',
  'japanese_food', 'western_food', 'asian_food', 'convenience_snack', 'pilates', 'yoga', 'marathon', 'volleyball', 'golf', 'tennis',
  'badminton', 'pocket_ball', 'bowling', 'snowboard', 'sledding', 'traditional_martial_arts', 'figure_skating', 'skateboard_inline',
  'swimming', 'variety_show', 'festival', 'exhibition_show', 'musical', 'ott_binge', 'magic', 'documentary', 'comedy', 'coin_karaoke',
  'shopping', 'homebody_rest', 'fps', 'nintendo', 'arcade', 'puzzle_brain', 'janggi', 'chess', 'claw_machine', 'darts', 'card_game', 'ost',
  'rock', 'classical', 'dance_art', 'bass', 'electric_guitar', 'keyboard', 'orchestral', 'dj', 'gugak', 'day_trip', 'motorbike', 'drive',
  'stargazing', 'picnic', 'walk', 'birdwatching', 'german', 'french', 'russian', 'vietnamese', 'coding_dev', 'certificate', 'meditation',
  'book_club', 'essay', 'philosophy', 'liberal_arts', 'blog', 'debate', 'vlog', 'toy_camera', 'drone', 'photo_outing', 'archiving',
  'youtube_streaming', 'painting', 'knitting', 'fabric', 'pottery', 'woodworking', 'glass_craft', 'nail_art', 'origami', 'makeup',
  'photocard', 'plush_doll', 'stationery', 'lego', 'album', 'sneakers', 'mineral_fossil', 'dinosaur', 'model_railway', 'guinea_pig',
  'rabbit', 'reptile', 'terrarium', 'gardening_bonsai', 'other_pets',
  // 201 KAN-144 마이그레이션이 더하는 발라드
  'ballad',
]
/** 지금 목록에 있는 세부 관심사 (숨긴 기타언어 빠짐) */
const LIVE_SUBS: ReadonlySet<string> = new Set(TAG_TREE.flatMap((c) => c.subs.map(([code]) => code)))

/** 대분류 코드 → 처음 값 id (1 ~ 12). 표에 없는 코드는 목 번호 */
export const categorySeedId = (code: string): Id => {
  const i = CAT_CODES.indexOf(code)
  return i >= 0 ? i + 1 : toDtoId(code)
}
/** 세부 관심사 코드 → DB id (1 ~ 200). 표에 없는 코드는 목 번호 */
export const interestSeedId = (code: string): Id => {
  const i = SEED_SUB_CODES.indexOf(code)
  return i >= 0 ? i + 1 : toDtoId(code)
}
/** 처음 값 id → 대분류 코드 (목 번호면 되돌림, 없으면 null) */
export const categoryCodeOfSeed = (id: Id): string | null => {
  const byIndex = Number.isInteger(id) ? CAT_CODES[id - 1] : undefined
  if (byIndex) return byIndex
  const app = toAppId(id)
  return CAT_CODES.includes(app) ? app : null
}
/** DB id → 세부 관심사 코드 (목 번호면 되돌림, 숨긴 것 · 없으면 null) */
export const interestCodeOfSeed = (id: Id): string | null => {
  const byIndex = Number.isInteger(id) ? SEED_SUB_CODES[id - 1] : undefined
  const code = byIndex ?? toAppId(id)
  return LIVE_SUBS.has(code) ? code : null
}
