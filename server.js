const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// In-memory storage for rooms (as requested, history wiped on restart)
// Structure: { 'room1': [{ user: 'System', text: 'Room created', type: 'system', timestamp: ... }] }
const rooms = new Map();

// Configure Multer for file uploads
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});
const upload = multer({ 
    storage, 
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// File upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({ 
        url: fileUrl, 
        name: req.file.originalname,
        type: req.file.mimetype 
    });
});

// API to get active rooms
app.get('/api/rooms', (req, res) => {
    res.json({ rooms: Array.from(rooms.keys()) });
});

// Routing: all /room/:id paths serve the main index.html
app.get('/room/:roomId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
// Redirect root to a random room
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Socket.io logic
io.on('connection', (socket) => {
    let currentRoom = null;
    let currentUser = null;

    socket.on('join_room', ({ roomId, username }) => {
        currentRoom = roomId;
        currentUser = username;
        
        socket.join(roomId);

        // Auto-create room if not exists
        if (!rooms.has(roomId)) {
            rooms.set(roomId, []);
        }

        // Send chat history
        const history = rooms.get(roomId);
        socket.emit('chat_history', history);

        // Update all clients with new room list
        io.emit('active_rooms', Array.from(rooms.keys()));

        // System notification
        const joinMsg = {
            id: Date.now().toString(),
            user: 'System',
            text: `${username} joined the room.`,
            type: 'system',
            timestamp: new Date().toISOString()
        };
        history.push(joinMsg);
        io.to(roomId).emit('message', joinMsg);
    });

    socket.on('send_message', (msgData) => {
        if (!currentRoom) return;
        
        const message = {
            id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
            user: currentUser,
            text: msgData.text,
            file: msgData.file, // { url, name, type }
            replyTo: msgData.replyTo, // { id, user, text }
            type: 'user',
            timestamp: new Date().toISOString()
        };

        const history = rooms.get(currentRoom);
        if (history) {
            history.push(message);
            // Limit history to 100 messages for memory safety
            if (history.length > 100) history.shift(); 
        }

        io.to(currentRoom).emit('message', message);
    });

    socket.on('typing', (isTyping) => {
        if (currentRoom && currentUser) {
            socket.to(currentRoom).emit('user_typing', {
                user: currentUser,
                isTyping
            });
        }
    });

    socket.on('edit_message', ({ id, newText }) => {
        if (!currentRoom || !currentUser) return;
        const history = rooms.get(currentRoom);
        if (history) {
            const msgIndex = history.findIndex(m => m.id === id && m.user === currentUser);
            if (msgIndex !== -1) {
                history[msgIndex].text = newText;
                history[msgIndex].edited = true;
                io.to(currentRoom).emit('message_edited', { id, newText });
            }
        }
    });

    socket.on('delete_message', ({ id }) => {
        if (!currentRoom || !currentUser) return;
        const history = rooms.get(currentRoom);
        if (history) {
            const msgIndex = history.findIndex(m => m.id === id && m.user === currentUser);
            if (msgIndex !== -1) {
                // Remove from history
                history.splice(msgIndex, 1);
                io.to(currentRoom).emit('message_deleted', { id });
            }
        }
    });

    socket.on('disconnect', () => {
        if (currentRoom && currentUser) {
            const leaveMsg = {
                id: Date.now().toString(),
                user: 'System',
                text: `${currentUser} left the room.`,
                type: 'system',
                timestamp: new Date().toISOString()
            };
            const history = rooms.get(currentRoom);
            if (history) {
                history.push(leaveMsg);
            }
            io.to(currentRoom).emit('message', leaveMsg);
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
