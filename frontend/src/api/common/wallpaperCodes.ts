/**
 * 땅굴 벽지 코드 (명세 04 "꾸미기 모드", KAN-161): 서버로는 고른 벽지의 코드만 보낸다.
 * 코드 모양은 두더지 아이템과 같이 영어 대문자 · 숫자 · 밑줄 30자 이하(WALLPAPER_02_STARS). 앱의 벽지 id(data/wallpapers)는 소문자
 * (wallpaper_02_stars)라 **보낼 때 대문자로, 받을 때 소문자로** 바꿔 앱 벽지를 찾는다.
 * 서버는 코드의 모양만 보므로, 모르는 코드(나중에 뺀 벽지 등)는 "고르지 않음"(null = 대표 관심사를 따름)으로 그린다.
 */
import { WALLPAPERS } from '../../data/wallpapers'

/** 코드 모양 (서버가 검사하는 것과 같음) */
export const WALLPAPER_CODE = /^[A-Z0-9_]{1,30}$/

/** 앱 벽지 id → 서버 코드. 고르지 않았으면("자동") null */
export const wallpaperCodeOf = (wallpaperId: string | null | undefined): string | null => (wallpaperId ? wallpaperId.toUpperCase() : null)

/** 서버 코드 → 앱 벽지 id (고르지 않았거나 모르는 코드면 null) */
export const wallpaperIdOfCode = (code: string | null | undefined): string | null => {
  if (!code) return null
  const id = code.toLowerCase()
  return WALLPAPERS.some((w) => w.id === id) ? id : null
}
