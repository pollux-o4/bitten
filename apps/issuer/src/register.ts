// ISS-001: /license 명령을 서버(길드)에 한 번 등록한다. 로컬에서 실행, 봇 토큰은 .env에서만 읽는다.
const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 필요(.env)`);
  return value;
};
const url = `https://discord.com/api/v10/applications/${env('DISCORD_APP_ID')}/guilds/${env('DISCORD_GUILD_ID')}/commands`;
const res = await fetch(url, {
  method: 'PUT',
  headers: { authorization: `Bot ${env('DISCORD_BOT_TOKEN')}`, 'content-type': 'application/json' },
  body: JSON.stringify([{ name: 'license', description: 'bitten Pro 라이선스 받기(후원자)', type: 1 }]),
});
console.log(res.ok ? '/license 등록 완료' : `등록 실패 ${res.status}`);

export {};
