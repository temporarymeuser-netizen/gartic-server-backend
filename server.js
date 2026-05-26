const express = require('express');
const app = express();
const server = require('http').createServer(app);
const io = require('socket.io')(server, {
    cors: {
        origin: "*", // 允許任何前端網址連線（包含你的 Netlify）
        methods: ["GET", "POST"]
    }
});

// 記錄目前線上的所有房間與對應的房主 Socket ID
const rooms = {};

io.on('connection', (socket) => {
    // 1. 房主建立房間
    socket.on('create_room', (roomCode) => {
        socket.join(roomCode);
        socket.roomCode = roomCode;
        rooms[roomCode] = { hostId: socket.id };
        console.log(`房間 ${roomCode} 建立成功，房主 ID: ${socket.id}`);
    });

    // 2. 玩家加入房間
    socket.on('join_room', (roomCode) => {
        socket.join(roomCode);
        socket.roomCode = roomCode;
        console.log(`玩家 ${socket.id} 加入房間 ${roomCode}`);
        
        // 通知該房間的房主：有新客戶端連線了
        if (rooms[roomCode]) {
            io.to(rooms[roomCode].hostId).emit('client_joined', { clientId: socket.id });
        }
    });

    // 3. 玩家傳送資料給房主（如：猜題、出題）
    socket.on('send_to_host', (data) => {
        if (rooms[socket.roomCode]) {
            io.to(rooms[socket.roomCode].hostId).emit('data_from_client', { clientId: socket.id, ...data });
        }
    });

    // 4. 房主廣播資料給房間內所有人（核心優化：由伺服器幫忙分發流量！）
    socket.on('host_broadcast', (data) => {
        io.to(socket.roomCode).emit('data_from_host', data);
    });

    // 5. 房主踢除特定玩家
    socket.on('host_kick', (clientId) => {
        io.to(clientId).emit('data_from_host', { type: 'kicked' });
    });

    // 6. 斷線處理
    socket.on('disconnect', () => {
        const roomCode = socket.roomCode;
        if (rooms[roomCode]) {
            if (rooms[roomCode].hostId === socket.id) {
                // 如果是房主斷線，解散房間
                io.to(roomCode).emit('host_left');
                delete rooms[roomCode];
                console.log(`房主離開，房間 ${roomCode} 已解散`);
            } else {
                // 如果是普通玩家斷線，通知房主處理
                io.to(rooms[roomCode].hostId).emit('client_left', socket.id);
                console.log(`玩家 ${socket.id} 離開房間 ${roomCode}`);
            }
        }
    });
});

// 監聽雲端平台提供的連接埠，預設為 3000
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Gartic 後端伺服器正在運作中，連接埠： ${PORT}`);
});
