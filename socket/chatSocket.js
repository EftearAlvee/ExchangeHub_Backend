const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');

// Banned words filter
const bannedWords = [
  /(\+88)?01[3-9]\d{8}/g, // Phone numbers
  /(facebook|twitter|instagram|linkedin)\.com\/[^\s]+/g, // Social media links
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g // Email addresses
];

function filterBannedWords(text) {
  let filteredText = text;
  bannedWords.forEach(pattern => {
    filteredText = filteredText.replace(pattern, '***');
  });
  return filteredText;
}

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // User goes online
    socket.on('userOnline', async (userId) => {
      try {
        await User.findByIdAndUpdate(userId, { 
          isOnline: true,
          lastSeen: new Date()
        });
        socket.broadcast.emit('userStatusUpdate', { userId, isOnline: true });
      } catch (error) {
        console.error('Error updating user online status:', error);
      }
    });

    // Join conversation
    socket.on('joinConversation', (conversationId) => {
      socket.join(conversationId);
      console.log(`User ${socket.id} joined conversation ${conversationId}`);
    });

    // Leave conversation
    socket.on('leaveConversation', (conversationId) => {
      socket.leave(conversationId);
      console.log(`User ${socket.id} left conversation ${conversationId}`);
    });

    // Send message
    socket.on('sendMessage', async (data) => {
      try {
        const { conversationId, senderId, content, image } = data;
        
        let filteredContent = content;
        if (content) {
          filteredContent = filterBannedWords(content);
        }

        const message = new Message({
          conversation: conversationId,
          sender: senderId,
          content: filteredContent,
          image: image
        });

        await message.save();
        await message.populate('sender', 'name profilePicture');

        // Update conversation last message and timestamp
        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date()
        });

        // Emit to all users in the conversation room
        io.to(conversationId).emit('newMessage', message);
        
        // Also emit a conversation update for the sidebar
        io.to(conversationId).emit('conversationUpdated', conversationId);
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // User goes offline
    socket.on('disconnect', async () => {
      console.log('User disconnected:', socket.id);
    });
  });
};