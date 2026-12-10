import type { InjectionKey, Ref } from 'vue';

/** BPhotoFlow → BPhotoGroup: 화면 전체 열 수. 묶음은 이것으로 칸 폭을 정해 나란히 놓여도 열이 맞는다. */
export const PHOTO_COLS: InjectionKey<Readonly<Ref<number>>> = Symbol('photo-cols');
