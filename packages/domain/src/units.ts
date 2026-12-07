// 메모리 단위의 단일 원본(HOST-001). GB는 2^30바이트(nvidia-smi·free·df와 같은 이진 단위), 소수 한 자리.
const GIB = 2 ** 30;

/** 바이트 → GB(소수 한 자리). */
export const toGB = (bytes: number) => Math.round((bytes / GIB) * 10) / 10;
