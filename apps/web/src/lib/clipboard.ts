/** 글을 복사한다. 보안 연결이 아니면(휴대폰의 http 주소) navigator.clipboard가 없어 옛 방식으로 복사한다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** 글을 공유 시트로 건넨다. 공유 시트가 없으면 복사로 대신한다. 사용자가 시트를 닫으면 'cancelled'. */
export async function shareOrCopy(text: string): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}
