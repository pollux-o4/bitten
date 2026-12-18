/** 워크플로 id `<engine>:<경로>.json`을 화면용 이름(파일 이름, 확장자 없음)으로 줄인다. */
export function workflowLabel(id: string): string {
  const path = id.slice(id.indexOf(':') + 1);
  return (path.split('/').pop() ?? path).replace(/\.json$/i, '');
}
