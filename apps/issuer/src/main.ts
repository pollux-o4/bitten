// ISS-001 전송: Discord 슬래시 명령 /license → 발급 핵심(issue.ts) → 본인만 보이는 답.
// 판정·서명·횟수 제한은 issue.ts 한 곳. 여기는 Discord 값을 옮기기만 한다(토큰·키는 로그에 남기지 않는다).
import { Client, Events, GatewayIntentBits, GuildMember, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { type ClaimResult, createIssuer } from './issue.ts';

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 필요(.env)`);
  return value;
};
const issue = createIssuer({ privateKeyPem: env('BITTEN_ISSUER_KEY'), roleId: env('DISCORD_ROLE_ID') });
const guildId = env('DISCORD_GUILD_ID');

const REPLY: Record<'no-role' | 'rate', string> = {
  'no-role': 'Ko-fi 후원 역할이 확인되지 않음 · Ko-fi에서 Discord 역할을 받은 뒤 다시 시도',
  rate: '오늘 받을 수 있는 횟수(3회)를 다 씀 · 내일 다시 시도',
};
const replyFor = (r: ClaimResult) =>
  'token' in r
    ? `bitten 설정 › 이용에 붙여 넣기 (만료 ${new Date(r.expiresAt).toLocaleDateString('ko-KR')})\n\`\`\`\n${r.token}\n\`\`\``
    : REPLY[r.rejected];

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, async (c) => {
  const command = new SlashCommandBuilder().setName('license').setDescription('bitten Pro 라이선스 받기(후원자)');
  await c.guilds.cache.get(guildId)?.commands.set([command]);
  console.log(`발급 봇 준비: ${c.user.tag}`);
});
client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || i.commandName !== 'license' || i.guildId !== guildId) return;
  const roles = i.member instanceof GuildMember ? [...i.member.roles.cache.keys()] : (i.member?.roles ?? []);
  const result = issue({ userId: i.user.id, roles: Array.isArray(roles) ? roles : [] });
  console.log(`license ${i.user.id}: ${'token' in result ? 'issued' : result.rejected}`);
  await i.reply({ content: replyFor(result), flags: MessageFlags.Ephemeral });
});
void client.login(env('DISCORD_BOT_TOKEN'));
