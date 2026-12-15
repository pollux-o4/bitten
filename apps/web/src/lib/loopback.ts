/** 이 기기 안에서만 닿는 이름(127.0.0.0/8·localhost·IPv6 루프백). 루프백 판정의 정본. */
const LOOPBACK = /^(127(?:\.\d{1,3}){3}|localhost|\[::1\])$/;
export const isLoopbackHost = (hostname: string): boolean => LOOPBACK.test(hostname);
