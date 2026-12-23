// Фотографии уроков: файлы в public/lessons, все с Pixabay (бесплатная лицензия). Похожие уроки делят один снимок.
const PHOTOS: Record<string, string> = {
  // Английский
  l01: 'london', l02: 'family', l03: 'cottage', l04: 'morning', l05: 'writing',
  l06: 'cafe', l07: 'apples', l08: 'soup', l09: 'clothes', l10: 'vegetables',
  l11: 'sign', l12: 'bus', l13: 'hotel', l14: 'airport', l15: 'city',
  l16: 'doctor', l17: 'rain', l18: 'autumn', l19: 'phone', l20: 'pencils',
  // Корейский
  k01: 'hanok', k02: 'family', k03: 'snowhouse', k04: 'morning', k05: 'writing',
  k06: 'cafe', k07: 'market', k08: 'soup', k09: 'clothes', k10: 'banchan',
  k11: 'seoul', k12: 'train', k13: 'hotel', k14: 'airport', k15: 'coast',
  k16: 'doctor', k17: 'rain', k18: 'autumn', k19: 'phone', k20: 'palace',
  // Учебник: азбука и уроки
  ka1: 'oldstreet', ka2: 'trees', ka3: 'pencils',
  kb01: 'night', kb02: 'notebooks', kb03: 'cafe', kb04: 'calendar', kb05: 'wedding',
  kb06: 'morning', kb07: 'family', kb08: 'bibimbap', kb09: 'apples', kb10: 'jeju',
  kb11: 'snow', kb12: 'train', kb13: 'guests', kb14: 'paints', kb15: 'phone',
}
export const lessonPhoto = (id: string): string | undefined => (PHOTOS[id] ? `/lessons/${PHOTOS[id]}.jpg` : undefined)
