// Máy chủ của game trên Cloudflare: phục vụ bản build tĩnh (assets trong wrangler.jsonc) và phòng đấu với bạn.
// Mỗi mã phòng là một Durable Object chỉ chuyển tin giữa hai máy trong phòng. Trận đấu do chính hai máy mô phỏng
// (src/features/pvp/pvp-session.js) nên máy chủ không cần biết luật chơi.
import { DurableObject } from 'cloudflare:workers';

const ROOM_PATH = /^\/pvp\/([A-Z0-9]{6})$/;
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
    const role = new URL(request.url).searchParams.get('role') === GUEST_ROLE ? GUEST_ROLE : HOST_ROLE;
    const sockets = this.ctx.getWebSockets();
    const hasHost = this.ctx.getWebSockets(HOST_ROLE).length > 0;
    let closeCode = 0;
    if (role === HOST_ROLE && sockets.length) closeCode = CLOSE_CODE_TAKEN;
    else if (role === GUEST_ROLE && !hasHost) closeCode = CLOSE_NO_ROOM;
    else if (sockets.length >= 2) closeCode = CLOSE_ROOM_FULL;

    const [client, server] = Object.values(new WebSocketPair());
    if (closeCode) {
      server.accept();
      server.close(closeCode, 'Rejected');
    } else {
      // Hibernation API: phòng chờ bạn vào không tốn thời gian chạy; vai được giữ trong tag của kết nối
      this.ctx.acceptWebSocket(server, [role]);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, message) {
    if (typeof message !== 'string' || message.length > MAX_MESSAGE_LENGTH) return;
    const peer = this.findPeer(socket);
    if (message === JOIN_MESSAGE) {
      // khách đã vào và chủ phòng còn đó: cả hai nhận cùng một seed để mô phỏng cùng một trận
      if (!peer || !this.ctx.getTags(socket).includes(GUEST_ROLE)) return;
      const paired = JSON.stringify({ t: 'paired', seed: crypto.getRandomValues(new Uint32Array(1))[0] });
      sendSafely(peer, paired);
      sendSafely(socket, paired);
      return;
    }
    if (peer) sendSafely(peer, message);
  }

  webSocketClose(socket) {
    this.leaveRoom(socket);
  }

  webSocketError(socket) {
    this.leaveRoom(socket);
  }

  leaveRoom(socket) {
    const peer = this.findPeer(socket);
    if (peer) sendSafely(peer, LEFT_MESSAGE);
    try {
      socket.close(1000, 'Left the room');
    } catch (error) {
      console.warn('PvP room: socket was already closed.', error);
    }
  }

  findPeer(socket) {
    return this.ctx.getWebSockets().find((other) => other !== socket) || null;
  }
}

export default {
  async fetch(request, env) {
    const match = new URL(request.url).pathname.match(ROOM_PATH);
    if (!match) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket connection', { status: 426 });
    return env.PVP_ROOMS.get(env.PVP_ROOMS.idFromName(match[1])).fetch(request);
  },
};
