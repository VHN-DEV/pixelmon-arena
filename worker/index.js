// Máy chủ của game trên Cloudflare: phục vụ bản build tĩnh (assets trong wrangler.jsonc), phòng đấu và đấu xếp hạng.
// Mỗi mã phòng là một Durable Object chỉ chuyển tin giữa hai máy trong phòng. Trận đấu do chính hai máy mô phỏng
// (src/features/pvp/pvp-session.js) nên máy chủ không cần biết luật chơi.
// Đấu xếp hạng (ghép trận, điểm rank, trọng tài) ở worker/matchmaker.js; trận xếp hạng cũng diễn ra trong một phòng ở đây.
// Bạn bè (tin nhắn, quà, lời mời, người ở gần) ở worker/social-hub.js.
import { DurableObject } from 'cloudflare:workers';
import { NETWORK_HEADER } from './social-hub.js';
import { findNetworkKey } from '../src/features/social/social-rules.js';

export { Matchmaker } from './matchmaker.js';
export { SocialHub } from './social-hub.js';

// Mã 6 ký tự: phòng đấu với bạn. Mã 16 ký tự: phòng của trận xếp hạng, do matchmaker.js tạo và chỉ báo cho hai người được ghép.
const ROOM_PATH = /^\/pvp\/([A-Z0-9]{6}|[A-Z0-9]{16})$/;
const FRIEND_ROOM_CODE_LENGTH = 6;
const RANKED_PATH = '/ranked';
const SOCIAL_PATH = '/social';
// Cả game dùng chung một hàng chờ xếp hạng và một máy chủ Bạn bè
const MATCHMAKER_NAME = 'global';
const SOCIAL_HUB_NAME = 'global';
const HOST_ROLE = 'host';
const GUEST_ROLE = 'guest';
// lời chào kèm đội 6 con khoảng 2 KB, lệnh mỗi bước dưới 100 byte: tin dài hơn nhiều là bất thường
const MAX_MESSAGE_LENGTH = 16384;
const JOIN_MESSAGE = '{"t":"join"}';
const LEFT_MESSAGE = '{"t":"left"}';
// Mã đóng kết nối khi từ chối vào phòng; pvp-session.js đổi ra lời giải thích cho người chơi
const CLOSE_ROOM_FULL = 4001;
const CLOSE_NO_ROOM = 4004;
const CLOSE_CODE_TAKEN = 4009;
const CLOSE_REJOIN_EXPIRED = 4010;
// Rớt mạng (không phải rời phòng hẳn): giữ chỗ chừng này để người đó vào lại với đúng khoá của mình
// (pvp-session.js thử vào lại trong 20 giây). Rời phòng (đóng mã 1000) hay đóng trang (1001) thì báo bạn ngay.
const RECONNECT_GRACE_MS = 25_000;
const DELIBERATE_CLOSE_CODES = [1000, 1001];
const MAX_KEY_LENGTH = 64;

function closeQuietly(socket) {
  try {
    socket.close(1000, 'Left the room');
  } catch (error) {
    console.warn('PvP room: socket was already closed.', error);
  }
}

function sendSafely(socket, message) {
  try {
    socket.send(message);
  } catch (error) {
    // máy kia vừa ngắt: tin này không còn ai nhận, webSocketClose sẽ dọn phòng
    console.warn('PvP room: could not send to a closed socket.', error);
  }
}

export class PvpRoom extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role') === GUEST_ROLE ? GUEST_ROLE : HOST_ROLE;
    const key = (url.searchParams.get('key') || '').slice(0, MAX_KEY_LENGTH);
    // Phòng xếp hạng: hai người được báo cùng lúc nên ai vào trước cũng được. Phòng với bạn: chủ phòng phải vào trước.
    const isFriendRoom = url.pathname.length === '/pvp/'.length + FRIEND_ROOM_CODE_LENGTH;
    const sockets = this.ctx.getWebSockets();
    const hasHost = this.ctx.getWebSockets(HOST_ROLE).length > 0;
    let closeCode = 0;
    if (url.searchParams.get('rejoin') === '1') closeCode = (await this.prepareRejoin(role, key)) ? 0 : CLOSE_REJOIN_EXPIRED;
    else if (sockets.length >= 2) closeCode = CLOSE_ROOM_FULL;
    else if (this.ctx.getWebSockets(role).length || (isFriendRoom && role === HOST_ROLE && sockets.length)) closeCode = CLOSE_CODE_TAKEN;
    else if (isFriendRoom && role === GUEST_ROLE && !hasHost) closeCode = CLOSE_NO_ROOM;
    else if (await this.ctx.storage.get(`away:${role}`)) closeCode = CLOSE_CODE_TAKEN;   // chỗ đang giữ cho người rớt mạng

    const [client, server] = Object.values(new WebSocketPair());
    if (closeCode) {
      server.accept();
      server.close(closeCode, 'Rejected');
    } else {
      // Hibernation API: phòng chờ bạn vào không tốn thời gian chạy; vai được giữ trong tag của kết nối
      this.ctx.acceptWebSocket(server, [role]);
      server.serializeAttachment({ key });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, message) {
    if (typeof message !== 'string' || message.length > MAX_MESSAGE_LENGTH) return;
    const peer = this.findPeer(socket);
    if (message === JOIN_MESSAGE) {
      // người vào sau thấy người kia còn đó: cả hai nhận cùng một seed để mô phỏng cùng một trận
      if (!peer) return;
      const paired = JSON.stringify({ t: 'paired', seed: crypto.getRandomValues(new Uint32Array(1))[0] });
      sendSafely(peer, paired);
      sendSafely(socket, paired);
      return;
    }
    if (peer) sendSafely(peer, message);
  }

  // Vào lại sau khi rớt mạng: phải đúng khoá của chỗ đó. Máy chủ có thể chưa biết kết nối cũ đã chết: đóng nó, không báo bạn.
  async prepareRejoin(role, key) {
    if (!key) return false;
    const stale = this.ctx.getWebSockets(role);
    const away = await this.ctx.storage.get(`away:${role}`);
    const owns = stale.length ? stale.every((old) => (old.deserializeAttachment() || {}).key === key)
      : Boolean(away && away.key === key && away.until > Date.now());
    if (!owns) return false;
    for (const old of stale) {
      old.serializeAttachment({ key, replaced: true });
      closeQuietly(old);
    }
    await this.ctx.storage.delete(`away:${role}`);
    return true;
  }

  async webSocketClose(socket, code) {
    const { key, replaced } = socket.deserializeAttachment() || {};
    if (replaced) return;   // đã có kết nối mới thay chỗ (prepareRejoin)
    if (DELIBERATE_CLOSE_CODES.includes(code) || !key) { this.leaveRoom(socket); return; }
    // rớt mạng giữa chừng: chưa báo bạn, giữ chỗ cho người này vào lại (alarm báo bạn nếu hết giờ)
    const [role] = this.ctx.getTags(socket);
    const until = Date.now() + RECONNECT_GRACE_MS;
    await this.ctx.storage.put(`away:${role}`, { key, until });
    const alarm = await this.ctx.storage.getAlarm();
    if (!alarm || alarm > until) await this.ctx.storage.setAlarm(until);
    closeQuietly(socket);
  }

  webSocketError(socket) {
    return this.webSocketClose(socket, 1006);
  }

  // Hết giờ giữ chỗ mà người rớt mạng chưa vào lại: báo người còn lại như khi rời phòng
  async alarm() {
    const now = Date.now();
    let next = Infinity;
    for (const role of [HOST_ROLE, GUEST_ROLE]) {
      const away = await this.ctx.storage.get(`away:${role}`);
      if (!away) continue;
      if (away.until > now) { next = Math.min(next, away.until); continue; }
      await this.ctx.storage.delete(`away:${role}`);
      for (const other of this.ctx.getWebSockets()) sendSafely(other, LEFT_MESSAGE);
    }
    if (next < Infinity) await this.ctx.storage.setAlarm(next);
  }

  leaveRoom(socket) {
    const peer = this.findPeer(socket);
    if (peer) sendSafely(peer, LEFT_MESSAGE);
    closeQuietly(socket);
  }

  findPeer(socket) {
    return this.ctx.getWebSockets().find((other) => other !== socket) || null;
  }
}

export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(ROOM_PATH);
    if (!match && pathname !== RANKED_PATH && pathname !== SOCIAL_PATH) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket connection', { status: 426 });
    if (pathname === SOCIAL_PATH) {
      // mạng của máy do Worker tự đọc từ địa chỉ Cloudflare thấy, ghi đè mọi giá trị máy người chơi tự gửi
      const headers = new Headers(request.headers);
      headers.set(NETWORK_HEADER, findNetworkKey(request.headers.get('CF-Connecting-IP')));
      return env.SOCIAL_HUB.get(env.SOCIAL_HUB.idFromName(SOCIAL_HUB_NAME)).fetch(new Request(request, { headers }));
    }
    if (!match) return env.MATCHMAKER.get(env.MATCHMAKER.idFromName(MATCHMAKER_NAME)).fetch(request);
    return env.PVP_ROOMS.get(env.PVP_ROOMS.idFromName(match[1])).fetch(request);
  },
};
