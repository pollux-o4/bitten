// ISS-001 4: 서명 키 한 쌍을 .env 한 줄 형식으로 출력한다. 개인키는 발급 봇 PC의 .env에만, 공개키는 앱 빌드에.
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
console.log(`BITTEN_ISSUER_KEY=${privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')}`);
console.log(`BITTEN_LICENSE_KEY=${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}`);
