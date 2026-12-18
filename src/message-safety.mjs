import {createHmac,timingSafeEqual} from 'node:crypto';
export {safeText,inspectMessage,finalizeReply,safeKnowledgeContent} from './reply-safety.mjs';
// Future ingress only: no public endpoint is enabled by this module.
export function verifyWebhook(raw,signature,secret){if(!Buffer.isBuffer(raw)||raw.length>256000||typeof secret!=='string'||secret.length<20||!/^sha256=[a-f0-9]{64}$/i.test(signature||''))return false;const expected=createHmac('sha256',secret).update(raw).digest();return timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex'));}
