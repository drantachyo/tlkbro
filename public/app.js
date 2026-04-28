const socket = io();

// DOM Elements
const loginModal = document.getElementById('login-modal');
const loginForm = document.getElementById('login-form');
const nicknameInput = document.getElementById('nickname-input');
const roomInputCreate = document.getElementById('room-input-create');
const roomInputJoin = document.getElementById('room-input-join');
const generateCodeBtn = document.getElementById('generate-code-btn');
const panelCreate = document.getElementById('panel-create');
const panelJoin = document.getElementById('panel-join');
const tabCreate = document.getElementById('tab-create');
const tabJoin = document.getElementById('tab-join');
const connectBtn = document.getElementById('connect-btn');
const chatContainer = document.getElementById('chat-container');
const messagesArea = document.getElementById('messages-area');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const roomNameDisplay = document.getElementById('room-name-display');
const copyLinkBtn = document.getElementById('copy-link-btn');
const attachBtn = document.getElementById('attach-btn');
const fileInput = document.getElementById('file-input');
const uploadProgress = document.getElementById('upload-progress');
const typingIndicator = document.getElementById('typing-indicator');
const emojiBtn = document.getElementById('emoji-btn');
const emojiPicker = document.getElementById('emoji-picker');
const imageModal = document.getElementById('image-modal');
const modalImg = document.getElementById('modal-img');
const sidebar = document.getElementById('sidebar');
const openSidebarBtn = document.getElementById('open-sidebar-btn');
const closeSidebarBtn = document.getElementById('close-sidebar-btn');
const roomNavList = document.getElementById('room-nav-list');
const emptyNavMsg = document.getElementById('empty-nav-msg');
const replyContainer = document.getElementById('reply-container');
const replyUser = document.getElementById('reply-user');
const replyText = document.getElementById('reply-text');
const cancelReplyBtn = document.getElementById('cancel-reply-btn');

let username = '';
let roomId = '';
let typingTimeout = null;
let replyingTo = null;
let currentMode = 'create'; // 'create' or 'join'

// Emojis for the picker
const EMOJIS = ['😀','😂','🥰','😎','🤔','😭','😡','👍','👎','🔥','✨','🎉','❤️','👀','💯','💀','👽','🤖','👻','💩', '🤡', '🥺', '🥶', '🫡', '🤝'];

// Function to generate random code
function generateRoomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Initialize App
async function init() {
    // Get room ID from URL, format: /room/roomId
    const pathParts = window.location.pathname.split('/');
    if (pathParts.length >= 3 && pathParts[1] === 'room') {
        roomId = pathParts[2];
        // Already have a room from the URL, hide modal panels and just ask for nickname
        panelCreate.classList.add('hidden');
        panelJoin.classList.add('hidden');
        tabCreate.parentElement.classList.add('hidden');
        connectBtn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket mr-1"></i> Connect';
    } else {
        roomId = '';
        if (roomInputCreate) {
            roomInputCreate.value = generateRoomCode();
        }
    }
    roomNameDisplay.textContent = roomId ? `#${roomId}` : 'ROOM';

    // Fetch active rooms for sidebar
    try {
        const res = await fetch('/api/rooms');
        const data = await res.json();
        updateRoomNav(data.rooms);
    } catch (err) {
        console.error('Failed to fetch rooms', err);
    }

    // Populate Emojis
    EMOJIS.forEach(emoji => {
        const btn = document.createElement('button');
        btn.className = 'text-2xl hover:bg-gray-700 p-2 rounded transition';
        btn.textContent = emoji;
        btn.onclick = () => {
            messageInput.value += emoji;
            messageInput.focus();
            emojiPicker.classList.add('hidden');
        };
        emojiPicker.appendChild(btn);
    });

    if (generateCodeBtn) {
        generateCodeBtn.addEventListener('click', () => {
            roomInputCreate.value = generateRoomCode();
            const icon = generateCodeBtn.querySelector('i');
            icon.classList.add('fa-spin');
            setTimeout(() => icon.classList.remove('fa-spin'), 500);
        });
    }

    // Tab switching
    if (tabCreate) {
        tabCreate.addEventListener('click', () => {
            currentMode = 'create';
            panelCreate.classList.remove('hidden');
            panelJoin.classList.add('hidden');
            tabCreate.className = 'flex-1 py-2.5 text-sm font-bold rounded-lg transition bg-blue-600 text-white';
            tabJoin.className = 'flex-1 py-2.5 text-sm font-bold rounded-lg transition text-gray-400 hover:text-white';
            connectBtn.innerHTML = '<i class="fa-solid fa-plus mr-1"></i> Create & Connect';
        });
    }
    if (tabJoin) {
        tabJoin.addEventListener('click', () => {
            currentMode = 'join';
            panelCreate.classList.add('hidden');
            panelJoin.classList.remove('hidden');
            tabJoin.className = 'flex-1 py-2.5 text-sm font-bold rounded-lg transition bg-blue-600 text-white';
            tabCreate.className = 'flex-1 py-2.5 text-sm font-bold rounded-lg transition text-gray-400 hover:text-white';
            connectBtn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket mr-1"></i> Join Room';
            if (roomInputJoin) roomInputJoin.focus();
        });
    }
}

// Join Logic
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = nicknameInput.value.trim();
    if (!name) return;
    
    username = name;
    
    if (!roomId) {
        if (currentMode === 'create') {
            roomId = roomInputCreate.value.trim() || generateRoomCode();
        } else {
            // Join mode
            const joinCode = roomInputJoin.value.trim();
            if (!joinCode) {
                roomInputJoin.style.borderColor = '#ef4444';
                roomInputJoin.placeholder = 'Please enter a code!';
                setTimeout(() => {
                    roomInputJoin.style.borderColor = '';
                    roomInputJoin.placeholder = 'e.g. X7K9P2';
                }, 2000);
                return;
            }
            roomId = joinCode;
        }
        window.history.pushState({}, '', `/room/${roomId}`);
        roomNameDisplay.textContent = `#${roomId}`;
    }

    loginModal.classList.add('hidden');
    chatContainer.classList.remove('hidden');
    
    // Connect to room
    socket.emit('join_room', { roomId, username });
    messageInput.focus();
});

// Auto-resize textarea
messageInput.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = (this.scrollHeight) + 'px';
    
    // Typing indicator logic
    socket.emit('typing', true);
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        socket.emit('typing', false);
    }, 1500);
});

// Send Message
function sendMessage() {
    const text = messageInput.value.trim();
    if (text || fileInput.files.length > 0) { // Allow sending just files
        socket.emit('send_message', { text, file: null, replyTo: replyingTo });
        messageInput.value = '';
        messageInput.style.height = 'auto';
        socket.emit('typing', false);
        cancelReply();
    }
}

function cancelReply() {
    replyingTo = null;
    if(replyContainer) replyContainer.classList.add('hidden');
}

if (cancelReplyBtn) {
    cancelReplyBtn.addEventListener('click', cancelReply);
}

sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Socket Events
socket.on('chat_history', (history) => {
    messagesArea.innerHTML = '';
    history.forEach(msg => appendMessage(msg));
});

socket.on('message', (msg) => {
    appendMessage(msg);
});

socket.on('active_rooms', (rooms) => {
    updateRoomNav(rooms);
});

function updateRoomNav(rooms) {
    if (rooms.length === 0) {
        emptyNavMsg.classList.remove('hidden');
        // keep empty msg but clear others
        Array.from(roomNavList.children).forEach(child => {
            if (child.id !== 'empty-nav-msg') child.remove();
        });
        return;
    }

    emptyNavMsg.classList.add('hidden');
    
    // Clear existing
    Array.from(roomNavList.children).forEach(child => {
        if (child.id !== 'empty-nav-msg') child.remove();
    });

    rooms.forEach(rm => {
        const a = document.createElement('a');
        a.href = `/room/${rm}`;
        a.className = `block px-4 py-2 rounded-xl transition text-sm flex items-center gap-2 ${
            rm === roomId 
            ? 'bg-gray-800 text-blue-400 font-bold border border-gray-700' 
            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
        }`;
        a.innerHTML = `<i class="fa-solid fa-hashtag text-xs"></i> <span class="truncate">${rm}</span>`;
        roomNavList.appendChild(a);
    });
}

let typers = new Set();
socket.on('user_typing', ({ user, isTyping }) => {
    if (isTyping) {
        typers.add(user);
    } else {
        typers.delete(user);
    }
    
    if (typers.size > 0) {
        const typersArr = Array.from(typers);
        const text = typersArr.length > 2 
            ? 'Several people are typing...' 
            : `${typersArr.join(' and ')} ${typersArr.length === 1 ? 'is' : 'are'} typing...`;
        typingIndicator.textContent = text;
        typingIndicator.classList.remove('hidden');
    } else {
        typingIndicator.classList.add('hidden');
    }
});

// UI Helpers
function appendMessage(msg) {
    const isMe = msg.user === username;
    const isSystem = msg.type === 'system';
    const div = document.createElement('div');
    if (msg.id) div.id = `msg-${msg.id}`;
    
    if (isSystem) {
        div.className = 'text-center text-xs text-gray-500 my-2 animate-pop-in';
        div.textContent = msg.text;
    } else {
        div.className = `flex flex-col max-w-[80%] ${isMe ? 'self-end items-end' : 'self-start items-start'} animate-pop-in mt-2 relative`;
        
        // Nickname
        if (!isMe) {
            const nameEl = document.createElement('span');
            nameEl.className = 'text-xs text-gray-400 mb-1 ml-1';
            nameEl.textContent = msg.user;
            div.appendChild(nameEl);
        }

        const bubble = document.createElement('div');
        
        const isOnlyEmojis = msg.text && /^[\p{Extended_Pictographic}\s]+$/u.test(msg.text) && msg.text.trim().length > 0;
        
        let bubbleClass = isMe 
            ? 'bg-blue-600 text-white' 
            : 'bg-gray-800 border border-gray-700 text-gray-100';

        if (isOnlyEmojis && !msg.file) {
            bubbleClass = 'text-5xl bg-transparent px-4 py-2 relative group';
        } else {
            const rounding = isMe ? 'rounded-2xl rounded-br-sm' : 'rounded-2xl rounded-bl-sm';
            bubbleClass += ` px-4 py-2.5 relative group msg-bubble min-w-[80px] pb-5 shadow-sm ${rounding}`;
        }
        
        bubble.className = bubbleClass;
        
        // Reply Box
        if (msg.replyTo) {
            const replyBox = document.createElement('div');
            replyBox.className = `text-[10px] text-gray-300 mb-2 px-2 py-1 bg-black/20 rounded-lg border-l-2 border-gray-400 cursor-pointer truncate max-w-full hover:bg-black/30 transition`;
            replyBox.innerHTML = `<span class="font-bold mr-1">@${msg.replyTo.user}</span> ${msg.replyTo.text.substring(0, 50)}${msg.replyTo.text.length > 50 ? '...' : ''}`;
            replyBox.onclick = () => {
                const target = document.getElementById(`msg-${msg.replyTo.id}`);
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            };
            bubble.appendChild(replyBox);
        }

        // Text
        const textContainer = document.createElement('div');
        textContainer.id = `text-${msg.id}`;
        if (msg.text) {
            textContainer.innerHTML = parseMessageContent(msg.text);
            if (msg.edited) {
                textContainer.innerHTML += ' <span class="text-[9px] text-gray-400 italic ml-1" id="edited-${msg.id}">(edited)</span>';
            }
            bubble.appendChild(textContainer);
        }

        // Attachment
        if (msg.file) {
            const fileUrl = msg.file.url;
            if (msg.file.type.startsWith('image/')) {
                const img = document.createElement('img');
                img.src = fileUrl;
                img.className = 'max-w-full max-h-64 mt-2 cursor-zoom-in hover:opacity-90 transition object-cover border border-gray-600';
                img.onclick = () => openImageModal(fileUrl);
                bubble.appendChild(img);
            } else {
                const link = document.createElement('a');
                link.href = fileUrl;
                link.download = msg.file.name;
                link.className = `flex items-center gap-2 p-3 mt-2 bg-black/20 hover:bg-black/30 transition text-sm ${isMe ? 'text-blue-100' : 'text-gray-200'} border border-white/10`;
                link.innerHTML = `<i class="fa-solid fa-file-arrow-down text-xl"></i> <span class="truncate max-w-[150px]">${msg.file.name}</span>`;
                bubble.appendChild(link);
            }
        }
        
        // Timestamp
        const timeEl = document.createElement('span');
        const d = new Date(msg.timestamp);
        timeEl.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        if (isOnlyEmojis && !msg.file) {
            timeEl.className = 'text-xs text-gray-500 mt-1 block text-right';
        } else {
            timeEl.className = 'text-[10px] opacity-70 absolute right-2 bottom-1';
        }
        bubble.appendChild(timeEl);

        // Hover Actions
        if (msg.id) {
            const actions = document.createElement('div');
            actions.className = `absolute top-1 ${isMe ? 'right-full mr-2' : 'left-full ml-2'} opacity-0 group-hover:opacity-100 transition flex gap-1 bg-gray-800 border border-gray-700 rounded-lg p-1 shadow-lg z-10`;
            
            const replyBtn = document.createElement('button');
            replyBtn.innerHTML = '<i class="fa-solid fa-reply"></i>';
            replyBtn.className = 'w-6 h-6 rounded hover:bg-gray-700 text-gray-400 hover:text-white flex items-center justify-center text-xs';
            replyBtn.onclick = () => {
                replyingTo = { id: msg.id, user: msg.user, text: msg.text };
                replyUser.textContent = msg.user;
                replyText.textContent = msg.text || (msg.file ? 'Attachment' : '');
                replyContainer.classList.remove('hidden');
                messageInput.focus();
            };
            actions.appendChild(replyBtn);

            if (isMe) {
                const editBtn = document.createElement('button');
                editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
                editBtn.className = 'w-6 h-6 rounded hover:bg-gray-700 text-gray-400 hover:text-blue-400 flex items-center justify-center text-xs';
                editBtn.onclick = () => startEdit(msg.id, msg.text);
                actions.appendChild(editBtn);

                const deleteBtn = document.createElement('button');
                deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
                deleteBtn.className = 'w-6 h-6 rounded hover:bg-gray-700 text-gray-400 hover:text-red-400 flex items-center justify-center text-xs';
                deleteBtn.onclick = () => {
                    if (confirm('Delete message?')) socket.emit('delete_message', { id: msg.id });
                };
                actions.appendChild(deleteBtn);
            }
            
            bubble.appendChild(actions);
        }
        
        div.appendChild(bubble);
    }

    messagesArea.appendChild(div);
    scrollToBottom();
}

function scrollToBottom() {
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

// File Uploads
attachBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Reset input
    fileInput.value = '';

    const formData = new FormData();
    formData.append('file', file);

    try {
        uploadProgress.classList.remove('hidden');
        const res = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        
        if (!res.ok) throw new Error('Upload failed');
        
        const data = await res.json();
        
        // Send via socket
        socket.emit('send_message', {
            text: '', // No caption for now
            file: data,
            replyTo: replyingTo
        });
        cancelReply();

    } catch (err) {
        alert('Failed to upload file. Max size is 10MB.');
        console.error(err);
    } finally {
        uploadProgress.classList.add('hidden');
    }
});

// UI Interactions
copyLinkBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(window.location.href);
    const origHtml = copyLinkBtn.innerHTML;
    copyLinkBtn.innerHTML = '<i class="fa-solid fa-check text-green-400"></i> Copied!';
    setTimeout(() => {
        copyLinkBtn.innerHTML = origHtml;
    }, 2000);
});

emojiBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    emojiPicker.classList.toggle('hidden');
});

document.addEventListener('click', (e) => {
    if (!emojiPicker.contains(e.target) && e.target !== emojiBtn && !emojiBtn.contains(e.target)) {
        emojiPicker.classList.add('hidden');
    }
});

function openImageModal(src) {
    modalImg.src = src;
    imageModal.classList.remove('hidden');
    imageModal.classList.add('flex');
    // Animate image in
    setTimeout(() => {
        modalImg.classList.remove('scale-95');
        modalImg.classList.add('scale-100');
    }, 10);
}

imageModal.addEventListener('click', () => {
    modalImg.classList.remove('scale-100');
    modalImg.classList.add('scale-95');
    setTimeout(() => {
        imageModal.classList.add('hidden');
        imageModal.classList.remove('flex');
    }, 200);
});

// Sidebar interactions
if (openSidebarBtn) {
    openSidebarBtn.addEventListener('click', () => {
        sidebar.classList.remove('-translate-x-full');
    });
}

if (closeSidebarBtn) {
    closeSidebarBtn.addEventListener('click', () => {
        sidebar.classList.add('-translate-x-full');
    });
}

// Markdown & Editing functions
function parseMessageContent(text) {
    if (!text) return '';
    // Escape HTML to prevent XSS
    let safeText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    
    // Parse ```code``` blocks
    const codeRegex = /```([\s\S]*?)```/g;
    safeText = safeText.replace(codeRegex, (match, codeGroup) => {
        const uniqueId = 'code-' + Math.random().toString(36).substr(2, 9);
        return `<div class="relative bg-gray-900 rounded-md my-2 border border-gray-700 font-mono text-sm text-left">
            <div class="flex justify-between items-center bg-gray-800 px-3 py-1 rounded-t-md border-b border-gray-700 text-xs text-gray-400">
                <span>Code</span>
                <button onclick="copyCode('${uniqueId}')" class="hover:text-white transition flex items-center gap-1"><i class="fa-regular fa-copy"></i> Copy</button>
            </div>
            <pre class="p-3 overflow-x-auto custom-scrollbar text-blue-300"><code id="${uniqueId}">${codeGroup.trim()}</code></pre>
        </div>`;
    });
    
    // Replace newlines with <br> outside code blocks
    // Since we did string replacement, doing basic <br> everywhere except inside <pre> is tricky.
    // For simplicity, we can use whitespace-pre-wrap on the container, which handles newlines natively.
    return `<div class="whitespace-pre-wrap">${safeText}</div>`;
}

window.copyCode = function(id) {
    const el = document.getElementById(id);
    if (el) {
        navigator.clipboard.writeText(el.innerText);
    }
};

window.startEdit = function(id, oldText) {
    const textContainer = document.getElementById(`text-${id}`);
    if (!textContainer) return;
    
    // Store original to cancel
    textContainer.setAttribute('data-orig', oldText);
    
    textContainer.innerHTML = `
        <div class="flex flex-col gap-2 mt-2">
            <textarea id="edit-input-${id}" class="w-full bg-gray-900 border border-gray-600 rounded p-2 text-sm text-white resize-none" rows="3">${oldText}</textarea>
            <div class="flex justify-end gap-2">
                <button onclick="cancelEdit('${id}')" class="text-xs text-gray-400 hover:text-white">Cancel</button>
                <button onclick="saveEdit('${id}')" class="text-xs bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-400">Save</button>
            </div>
        </div>
    `;
    document.getElementById(`edit-input-${id}`).focus();
};

window.cancelEdit = function(id) {
    const textContainer = document.getElementById(`text-${id}`);
    if (textContainer) {
        const orig = textContainer.getAttribute('data-orig');
        textContainer.innerHTML = parseMessageContent(orig);
    }
};

window.saveEdit = function(id) {
    const input = document.getElementById(`edit-input-${id}`);
    if (input) {
        const newText = input.value.trim();
        if (newText) {
            socket.emit('edit_message', { id, newText });
        }
    }
};

socket.on('message_edited', ({ id, newText }) => {
    const textContainer = document.getElementById(`text-${id}`);
    if (textContainer) {
        textContainer.innerHTML = parseMessageContent(newText) + ' <span class="text-[9px] text-gray-400 italic ml-1">(edited)</span>';
        
        // Update the edit action button data
        const editBtn = document.querySelector(`#msg-${id} .fa-pen`)?.parentElement;
        if(editBtn) {
            editBtn.onclick = () => startEdit(id, newText);
        }
    }
});

socket.on('message_deleted', ({ id }) => {
    const msgDiv = document.getElementById(`msg-${id}`);
    if (msgDiv) {
        msgDiv.remove();
    }
});

// Run Init
init();
